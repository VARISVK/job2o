"""Permission and failure handling. No network calls."""
import unittest
from unittest.mock import Mock
from tempfile import TemporaryDirectory
from pathlib import Path
from time import monotonic
from record_once import Recording, Halt, canonical, text


class OnceTests(unittest.TestCase):
    def setUp(self):
        directory=TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.driver=Mock()
        self.r=Recording(self.driver,None,Path(directory.name))
        self.dest='https://www.linkedin.com/in/test-person/'
        self.r.plan=dict(kind='note',url=self.dest,href=self.dest,started=True,
                         facts={},written=True,note='Test',name='Test Person')
        self.r.left=5
        self.r.expires=monotonic()+60
        self.r.armed=True
        self.r.proof='test-proof'
        self.r.scan=Mock(return_value='invite')
        self.r.element=Mock(return_value='/element/1')
        self.r.check=Mock(return_value=self.dest)
        self.request={'op':'record_step','proof':'test-proof'}

    def test_never_retry_on_unknown_result(self):
        self.driver.cmd.side_effect=TimeoutError()
        with self.assertRaisesRegex(Halt,'Result unknown'):
            self.r.run(self.request)
        self.assertIsNone(self.r.plan)
        with self.assertRaises(Halt):
            self.r.run(self.request)
        self.driver.cmd.assert_called_once_with('/element/1/click',{})
        other=Recording(self.driver,None,self.r.folder)
        self.assertEqual(other.available(),{'note':False,'easy':True})
        with self.assertRaises(Halt):
            other.run(dict(op='record_inspect',kind='note',url=self.dest,name='Test Person'))
        self.driver.cmd.assert_called_once()

    def test_proof_cannot_be_replayed(self):
        with self.assertRaises(Halt):
            self.r.run({**self.request,'proof':'different'})
        with self.assertRaises(Halt):
            self.r.run(self.request)
        self.driver.cmd.assert_not_called()

    def test_expired_and_cancelled_runs(self):
        self.r.expires=monotonic()-1
        with self.assertRaises(Halt):
            self.r.run(self.request)
        self.r.run({'op':'record_cancel'})
        with self.assertRaises(Halt):
            self.r.run(self.request)
        self.driver.cmd.assert_not_called()

    def test_inspection_does_not_arm(self):
        self.r.armed=False
        with self.assertRaises(Halt):
            self.r.run(self.request)
        self.driver.cmd.assert_not_called()

    def test_target_is_exact(self):
        self.assertEqual(canonical('https://linkedin.com/jobs/view/audit-123?tracking=1','easy'),
                         'https://www.linkedin.com/jobs/view/123/')
        self.assertEqual(canonical(self.dest+'?tracking=4','note'),self.dest)
        for bad in ['https://www.linkedin.com@other.example/in/x',
                    'https://other.example/in/test-person','http://linkedin.com/in/test',
                    'https://www.linkedin.com/in/test/%2e%2e/other',
                    'https://www.linkedin.com:4000/in/x','https://linkedin.com/jobs/view/3']:
            with self.assertRaises(Halt):
                canonical(bad,'note')

    def test_note_cannot_send_keyboard_commands(self):
        for value in ['','x'*201,'Test\nsend','Test\ue007']:
            with self.assertRaises(Halt):
                text(value,200)

if __name__=='__main__':
    unittest.main()
