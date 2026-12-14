import unittest

from job2o.browser.safety import public_https, sign_in_page


class SafetyTest(unittest.TestCase):
    def test_public_https(self):
        for url in ('https://boards.greenhouse.io/a/jobs/1', 'https://acme.wd3.myworkdayjobs.com/x'):
            self.assertTrue(public_https(url), url)
        for url in ('http://example.com', 'https://localhost/x', 'https://127.0.0.1/', 'https://10.0.0.5/',
                    'https://user:pw@example.com', 'https://example.com:8443/', 'https://printer.local/',
                    'file:///etc/passwd', 'javascript:alert(1)', 'https://intranet'):
            self.assertFalse(public_https(url), url)

    def test_sign_in(self):
        self.assertTrue(sign_in_page('https://x.com/account/login'))
        self.assertFalse(sign_in_page('https://x.com/jobs/123'))
