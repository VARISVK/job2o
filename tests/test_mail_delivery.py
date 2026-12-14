import unittest,tempfile,sqlite3
from unittest.mock import Mock
from pathlib import Path
from base64 import b64encode,urlsafe_b64decode
from mail_delivery import deliver

class Delivery(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path=Path(tmp.name)/'delivery.sqlite'
        self.session=Mock()
        self.data=dict(job='job1',recipient='pilot@example.org',subject='Example',body='Review my CV',base64=b64encode(b'%PDF-1.7 test').decode())
    def test_success(self):
        self.session.post.return_value.json.return_value={'id':'receipt1'}
        self.assertEqual(deliver(self.data,self.session,self.path),'receipt1')
        message=urlsafe_b64decode(self.session.post.call_args.kwargs['json']['raw'])
        self.assertIn(b'application/pdf',message)
        self.assertIn(b'pilot@example.org',message)
        with self.assertRaises(sqlite3.IntegrityError):
            deliver(self.data,self.session,self.path)
        self.session.post.assert_called_once()
    def test_uncertain_blocks_retry(self):
        self.session.post.side_effect=TimeoutError()
        with self.assertRaises(TimeoutError):
            deliver(self.data,self.session,self.path)
        with self.assertRaises(sqlite3.IntegrityError):
            deliver(self.data,self.session,self.path)
        self.session.post.assert_called_once()
    def test_invalid(self):
        for bad in [dict(base64='YWJj'),dict(recipient='a@example.org\nBcc: b@example.org')]:
            with self.assertRaises(ValueError):
                deliver({**self.data,**bad},self.session,self.path)
        self.session.post.assert_not_called()
