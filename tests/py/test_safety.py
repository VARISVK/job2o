import unittest
from unittest import mock

from job2o.browser.session import LiveSession
from job2o.browser.safety import public_host, public_https, sign_in_page


class SafetyTest(unittest.TestCase):
    def test_public_https(self):
        for url in ('https://boards.greenhouse.io/a/jobs/1', 'https://acme.wd3.myworkdayjobs.com/x'):
            self.assertTrue(public_https(url), url)
        for url in ('http://example.com', 'https://localhost/x', 'https://127.0.0.1/', 'https://10.0.0.5/',
                    'https://user:pw@example.com', 'https://example.com:8443/', 'https://printer.local/',
                    'file:///etc/passwd', 'javascript:alert(1)', 'https://intranet'):
            self.assertFalse(public_https(url), url)

    def test_disguised_local_addresses(self):
        for url in ('https://localhost./x', 'https://127.1/', 'https://0x7f.0.0.1/', 'https://[::1]/',
                    'https://[::ffff:127.0.0.1]/', 'https://169.254.169.254/'):
            self.assertFalse(public_https(url), url)

    def test_name_resolving_to_private_address(self):
        for address in ('127.0.0.1', '192.168.1.1', '::1'):
            with mock.patch('socket.getaddrinfo', return_value=[(0, 0, 0, '', (address, 0))]):
                self.assertFalse(public_https('https://jobs.example.com/'), address)
                self.assertFalse(public_host('http://jobs.example.com/'), address)

    def test_redirect_to_private_address_is_left(self):
        live = LiveSession({'token': 'x' * 36})
        live.page = mock.Mock(url='https://127.0.0.1/admin')
        live._leave_private_page()
        live.page.goto.assert_called_once_with('about:blank')

    def test_sign_in(self):
        self.assertTrue(sign_in_page('https://x.com/account/login'))
        self.assertFalse(sign_in_page('https://x.com/jobs/123'))
