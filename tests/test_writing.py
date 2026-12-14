import unittest
from unittest.mock import patch
from io import BytesIO
import cv_ai

class WritingTest(unittest.TestCase):
    @patch('cv_ai.urlopen')
    def test_note(self, url):
        url.return_value=BytesIO(b'{"status":"completed","output":[{"type":"message","content":[{"type":"output_text","text":"Draft"}]}]}')
        self.assertEqual(cv_ai.writing(dict(task='message',text='Hi'),'fake'),dict(text='Draft'))
        self.assertNotIn(b'fake',url.call_args.args[0].data)
        with self.assertRaises(ValueError):
            cv_ai.writing(dict(task='submit',text='Hi'),'fake')
        self.assertEqual(url.call_count,1)
