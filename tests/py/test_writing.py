import unittest
from io import BytesIO
from unittest.mock import patch

from job2o import ai

OK = b'{"status":"completed","output":[{"type":"message","content":[{"type":"output_text","text":"Draft"}]}]}'


class WritingTest(unittest.TestCase):
    @patch('job2o.ai.urlopen')
    def test_note(self, url):
        url.return_value = BytesIO(OK)
        self.assertEqual(ai.writing(dict(task='message', text='Hi'), 'fake'), dict(text='Draft'))
        self.assertNotIn(b'fake', url.call_args.args[0].data)
        with self.assertRaises(ValueError):
            ai.writing(dict(task='submit', text='Hi'), 'fake')
        self.assertEqual(url.call_count, 1)

    @patch('job2o.ai.urlopen')
    def test_rewrite_limits(self, url):
        url.return_value = BytesIO(OK)
        self.assertEqual(ai.rewrite(dict(draft='Hello'), 'fake'), dict(text='Draft'))
        with self.assertRaises(ValueError):
            ai.rewrite(dict(draft='x' * 3001), 'fake')
