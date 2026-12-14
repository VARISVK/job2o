import unittest
import json
from io import BytesIO
from unittest.mock import patch, Mock
from urllib.error import HTTPError
import cv_ai


class CVTest(unittest.TestCase):
    def setUp(self):
        self.data = dict(stage="ACCA affiliate",title="Audit",experience="test@example.org Intern",name="Private",skills=["Excel"],certifications=["Cert A"])

    @patch("cv_ai.urlopen")
    def test_cv(self, post):
        draft = dict(skills=[0], certifications=[0])
        msg = dict(type="message", content=[dict(type="output_text", text=json.dumps(draft))])
        post.return_value = BytesIO(json.dumps(dict(status="completed", output=[msg])).encode())
        self.assertEqual(cv_ai.generate(self.data, "fake"), draft)
        req = post.call_args.args[0]
        self.assertEqual(req.get_header("Authorization"), "Bearer fake")
        self.assertNotIn(b"test@example.org", req.data)
        self.assertNotIn(b"Private", req.data)
        self.assertFalse(json.loads(req.data)["store"])

    @patch("cv_ai.urlopen")
    def test_invented_credentials_rejected(self, post):
        for value in ([1], [-1], ["Fake qualification"]):
            draft = dict(skills=[], certifications=value)
            msg = dict(type="message",content=[dict(type="output_text",text=json.dumps(draft))])
            post.return_value = BytesIO(json.dumps(dict(status="completed",output=[msg])).encode())
            with self.assertRaises(RuntimeError):
                cv_ai.generate(self.data,"fake")

    @patch("cv_ai.urlopen")
    def test_invalid(self, post):
        with self.assertRaises(ValueError):
            cv_ai.generate({}, "fake")
        post.assert_not_called()

    @patch("cv_ai.urlopen")
    def test_errors(self, post):
        for code in (401,429,502):
            post.side_effect = HTTPError("url",code,"sensitive",{},None)
            data=json.dumps(self.data).encode()
            handler=Mock(headers={"Content-Length":len(data)},rfile=BytesIO(data))
            cv_ai.handle(handler,"fake")
            handler.reply.assert_called_once_with(b"{}",code)
