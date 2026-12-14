import unittest
from unittest import mock

from job2o import config
from job2o.linkedin import agent as li
from tests.py.helpers import temp_home


class LinkedInTest(unittest.TestCase):
    def setUp(self):
        temp_home(self)
        self.agent = li.Agent()

    def test_profile_url(self):
        self.assertEqual(li.profile_url('https://in.linkedin.com/in/Some-One/?x=1'), 'https://www.linkedin.com/in/some-one/')
        for bad in ('http://linkedin.com/in/a', 'https://evil.com/in/a', 'https://linkedin.com/company/a', ''):
            self.assertEqual(li.profile_url(bad), '')

    def test_requires_setup(self):
        with self.assertRaises(li.LinkedInError) as ctx:
            self.agent.send('https://www.linkedin.com/in/a/', 'Hi', 'connect')
        self.assertEqual(ctx.exception.status, 412)

    def test_note_length(self):
        self.agent._save_state(connected=True)
        with self.assertRaises(li.LinkedInError):
            self.agent.send('https://www.linkedin.com/in/a/', 'x' * 301, 'connect')

    def test_daily_limit_in_auto_mode(self):
        self.agent._save_state(connected=True)
        config.update({'linkedin_mode': 'auto', 'linkedin_daily_invites': 2})
        for _ in range(2):
            self.agent.log.add('connect', 'https://www.linkedin.com/in/a/', 'auto', 'sent')
        with self.assertRaises(li.LinkedInError) as ctx:
            self.agent.send('https://www.linkedin.com/in/b/', 'Hi', 'connect')
        self.assertEqual(ctx.exception.status, 429)

    def test_assist_mode_ignores_limit_and_starts_browser(self):
        self.agent._save_state(connected=True)
        with mock.patch.object(self.agent, '_run') as run:
            self.assertEqual(self.agent.send('https://www.linkedin.com/in/b/', 'Hi', 'message'), {'mode': 'assist'})
        run.assert_called_once()
        self.assertFalse(run.call_args.args[4])  # auto flag

    def test_status(self):
        s = self.agent.status()
        self.assertFalse(s['connected'])
        self.assertEqual(s['mode'], 'assist')
