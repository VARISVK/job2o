import json
import unittest
from io import BytesIO
from unittest.mock import patch
from urllib.error import HTTPError

from job2o import ai


def reply(text):
    msg = dict(type='message', content=[dict(type='output_text', text=text)])
    return BytesIO(json.dumps(dict(status='completed', output=[msg])).encode())


class RankTest(unittest.TestCase):
    def setUp(self):
        self.data = dict(stage='ACCA affiliate', title='Audit', experience='test@example.org Intern', name='Private',
                         skills=['Excel'], certifications=['Cert A'])

    @patch('job2o.ai.urlopen')
    def test_rank_sends_no_personal_fields(self, post):
        post.return_value = reply(json.dumps(dict(skills=[0], certifications=[0])))
        self.assertEqual(ai.generate(self.data, 'fake'), dict(skills=[0], certifications=[0]))
        req = post.call_args.args[0]
        self.assertEqual(req.get_header('Authorization'), 'Bearer fake')
        self.assertNotIn(b'test@example.org', req.data)
        self.assertNotIn(b'Private', req.data)
        self.assertFalse(json.loads(req.data)['store'])

    @patch('job2o.ai.urlopen')
    def test_invented_credentials_rejected(self, post):
        for value in ([1], [-1]):
            post.return_value = reply(json.dumps(dict(skills=[], certifications=value)))
            with self.assertRaises(ai.AIError):
                ai.generate(self.data, 'fake')

    @patch('job2o.ai.urlopen')
    def test_invalid_input_never_calls_openai(self, post):
        with self.assertRaises(ValueError):
            ai.generate({}, 'fake')
        post.assert_not_called()

    @patch('job2o.ai.urlopen')
    def test_http_errors_map_to_status(self, post):
        for code, expected in ((401, 401), (429, 429), (500, 502)):
            post.side_effect = HTTPError('url', code, 'sensitive', {}, None)
            with self.assertRaises(ai.AIError) as ctx:
                ai.generate(self.data, 'fake')
            self.assertEqual(ctx.exception.status, expected)

    def test_missing_key(self):
        with self.assertRaises(ai.AIError) as ctx:
            ai.respond('x', 'y', '')
        self.assertEqual(ctx.exception.status, 503)


class CoverLetterTest(unittest.TestCase):
    profile = dict(stage='ACCA affiliate', skills=['Excel', 'IFRS'], email='private@example.org', name='Hidden Name')
    job = dict(title='Audit Associate', company='Northstar', description='Year-end audits')

    @patch('job2o.ai.urlopen')
    def test_letter_uses_only_profile_facts(self, post):
        post.return_value = reply(json.dumps(dict(paragraphs=['One.', 'Two.', 'Three.'])))
        out = ai.cover_letter(dict(profile=self.profile, job=self.job), 'fake')
        self.assertEqual(out, dict(paragraphs=['One.', 'Two.', 'Three.']))
        sent = post.call_args.args[0].data
        self.assertNotIn(b'private@example.org', sent)
        self.assertNotIn(b'Hidden Name', sent)

    @patch('job2o.ai.urlopen')
    def test_unusable_letter_rejected(self, post):
        post.return_value = reply(json.dumps(dict(paragraphs=['Only one'])))
        with self.assertRaises(ai.AIError):
            ai.cover_letter(dict(profile=self.profile, job=self.job), 'fake')

    def test_job_required(self):
        with self.assertRaises(ValueError):
            ai.cover_letter(dict(profile=self.profile, job={}), 'fake')
