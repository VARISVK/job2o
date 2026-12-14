import json
import time
import unittest
from io import BytesIO
from unittest.mock import patch,Mock
from uuid import uuid4

import form_agent as agent


class AgentTests(unittest.TestCase):
    def setUp(self):
        self.studio=agent.Studio()
        self.studio.token=str(uuid4())
        self.studio.sid='synthetic'
        self.studio.last=time.monotonic()
        self.studio.host='stripe.com'
        self.studio.cmd=Mock(return_value='https://stripe.com/jobs/test')
        self.studio.scan=Mock(return_value={'full_name':'one','email':'two'})

    def call(self,op,**kw):
        return self.studio.run(dict(token=self.studio.token,op=op,**kw),'unit-test')

    def test_manual_setup_and_session_token(self):
        with self.assertRaises(agent.Notice):
            self.call('plan',facts={})
        with self.assertRaises(agent.Notice):
            self.studio.run(dict(token=str(uuid4()),op='ready'),None)
        self.studio.cmd.assert_not_called()

    def test_reject_login_or_linkedin(self):
        self.call('ready')
        for u in ['https://www.linkedin.com/jobs/view/123','http://stripe.com/jobs/1',
                  'https://stripe.com@evil.example/jobs/1','https://stripe.com/login',
                  'https://stripe.com.evil.example/jobs/1']:
            with self.assertRaises(agent.Notice):
                self.call('open',url=u)
        self.studio.cmd.assert_not_called()
        self.assertEqual(agent.site('https://stripe.com/careers/listing/accounting-analyst/8401662'),'stripe.com')

    def test_form_change_invalidates_plan(self):
        self.call('ready')
        self.call('plan',facts={'email':'x@example.org'})
        self.studio.scan.return_value={'email':'new'}
        with self.assertRaises(agent.Notice):
            self.call('next')
        self.assertIsNone(self.studio.plan)
        self.assertTrue(any(c.args[0]=='/url' for c in self.studio.cmd.call_args_list))

    def test_only_categories_sent_to_model_and_one_step_at_a_time(self):
        self.call('ready')
        reply={'status':'completed','output':[{'type':'message','content':[{'type':'output_text','text':'{"order":["email","full_name"]}'}]}]}
        with patch.object(agent,'urlopen',return_value=BytesIO(json.dumps(reply).encode())) as send:
            self.call('plan',ai=True,facts={'email':'test@example.org','full_name':'Test Student'})
            payload=json.loads(send.call_args.args[0].data)
            self.assertEqual(json.loads(payload['input']),{'controls':['full_name','email'],'available':['full_name','email']})
            self.assertNotIn('Test Student',str(payload))
            self.assertNotIn('test@example.org',str(payload))
        self.assertTrue(self.call('next')['more'])
        self.studio.cmd.assert_any_call('/element/two/value',{'text':'test@example.org'})
        self.call('cancel')
        with self.assertRaises(agent.Notice):
            self.call('next')

    def test_model_cannot_submit(self):
        reply={'status':'completed','output':[{'type':'message','content':[{'type':'output_text','text':'{"order":["submit"]}'}]}]}
        with patch.object(agent,'urlopen',return_value=BytesIO(json.dumps(reply).encode())):
            with self.assertRaises(agent.Notice):
                agent.choose(['email'],['email'],'unit-test')

    def test_scan_supports_cover_letter_and_textarea(self):
        self.assertIn('letter',agent.KINDS)
        self.assertIn('textarea',agent.SCAN)
        self.assertIn('cover',agent.SCAN)
        self.assertNotIn('cover letter/.test',agent.SCAN)

    def test_reject_webdriver_key_sequences(self):
        self.call('ready')
        with self.assertRaises(ValueError):
            self.call('plan',facts={'email':'example@example.org\ue007'})
        self.assertIsNone(self.studio.plan)
