import os
import stat
import unittest

from job2o import config
from tests.py.helpers import temp_home


class ConfigTest(unittest.TestCase):
    def setUp(self):
        self.home = temp_home(self)

    def test_key_saved_to_data_folder_only(self):
        with self.assertRaises(ValueError):
            config.save_openai_key('not-a-key')
        config.save_openai_key('sk-' + 'a' * 40)
        self.assertEqual(config.openai_key(), 'sk-' + 'a' * 40)
        path = self.home / '.env'
        self.assertTrue(path.is_file())
        if os.name != 'nt':
            self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)
        config.save_openai_key('')
        self.assertEqual(config.openai_key(), '')

    def test_settings_validation(self):
        self.assertEqual(config.load().linkedin_mode, 'assist')
        config.update({'linkedin_mode': 'auto', 'linkedin_daily_invites': 10})
        self.assertEqual(config.load().linkedin_mode, 'auto')
        for bad in ({'linkedin_mode': 'spam'}, {'linkedin_daily_invites': 500}, {'linkedin_daily_invites': '5'},
                    {'unknown': 1}, {'greenhouse_boards': ['../x']}, {'headless': 1}):
            with self.assertRaises(ValueError, msg=bad):
                config.update(bad)
