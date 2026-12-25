"""Runs the real autofill against local HTML forms. Skipped when no browser is installed."""
import base64
import os
import unittest

from job2o.browser import session as S
from tests.py.helpers import temp_home

PDF = base64.b64encode(b'%PDF-1.4\n%test\n').decode()

GREENHOUSE = '''<form id="application_form"><div id="grnhse_app"></div>
<label for="first_name">First Name *</label><input id="first_name">
<label for="last_name">Last Name *</label><input id="last_name">
<label for="email">Email *</label><input id="email" type="email">
<label for="phone">Phone</label><input id="phone" type="tel">
<label for="resume">Resume/CV *</label><input id="resume" type="file" accept=".pdf,.doc">
<label for="q1">Are you legally authorised to work in India?</label><input id="q1">
<button type="submit">Submit application</button></form>'''

UNKNOWN = '''<form><label>Candidate name<input name="cand_nm" autocomplete="name"></label>
<label>Mail id<input name="mail" type="email"></label><label>Mobile number<input name="mob"></label>
<label>Upload CV<input name="cvfile" type="file"></label></form>'''


def browser():
    from playwright.sync_api import sync_playwright
    pw = sync_playwright().start()
    for opts in ({}, {'channel': 'chrome'}):
        try:
            return pw, pw.chromium.launch(headless=True, **opts)
        except Exception:
            continue
    pw.stop()
    raise unittest.SkipTest('No Chromium available')


class AutofillTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.getenv('JOB2O_SKIP_BROWSER'):
            raise unittest.SkipTest('browser tests disabled')
        cls.pw, cls.browser = browser()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        temp_home(self)

    def run_fill(self, html, url, **job):
        page = self.browser.new_page()
        self.addCleanup(page.close)
        page.route('**/*', lambda route: route.fulfill(content_type='text/html', body=html)
                   if route.request.url == url else route.abort())
        page.goto(url)
        s = S.LiveSession({'token': 'x' * 36, 'url': url, 'autofill': True, 'name': 'Asha Nair',
                           'email': 'asha@example.org', 'city': 'Kochi', 'pdf': PDF,
                           'facts': {'first_name': 'Asha', 'last_name': 'Nair', 'phone': '9000000000'}, **job})
        s.page = page
        s.portal = S.store().detect(url, page.content())
        s.fill()
        return s, page

    def test_greenhouse_form(self):
        s, page = self.run_fill(GREENHOUSE, 'https://boards.greenhouse.io/acme/jobs/1')
        self.assertEqual(s.portal['id'], 'greenhouse')
        self.assertEqual(page.input_value('#first_name'), 'Asha')
        self.assertEqual(page.input_value('#last_name'), 'Nair')
        self.assertEqual(page.input_value('#email'), 'asha@example.org')
        self.assertEqual(page.input_value('#phone'), '9000000000')
        self.assertEqual(page.eval_on_selector('#resume', 'e => e.files[0].name'), 'CV.pdf')
        self.assertEqual(s.state['questions'], ['Are you legally authorised to work in India?'])
        self.assertIn('PDF attached', s.state['note'])
        self.assertIn('Submit yourself', s.state['note'])

    def test_never_submits_when_filling_again(self):
        html = ('<form onsubmit="window.sent=1;return false"><label>Full name<input id="name"></label>'
                '<label>Email<input type="email" id="email"></label><label>Notice period?<input id="q1"></label>'
                '<button>Apply</button></form>')
        s, page = self.run_fill(html, 'https://boards.greenhouse.io/acme/jobs/3')
        s.job['answers'] = [{'label': 'Notice period?', 'value': '30 days'}]
        s.fill()
        s.fill()
        self.assertEqual(page.input_value('#q1'), '30 days')
        self.assertIsNone(page.evaluate('window.sent'))

    def test_never_clicks_apply_inside_a_filled_form(self):
        html = ('<form onsubmit="window.sent=1;return false"><input type="email" value="a@example.org">'
                '<button>Apply</button></form>')
        _, page = self.run_fill(html, 'https://boards.greenhouse.io/acme/jobs/4')
        self.assertIsNone(page.evaluate('window.sent'))

    def test_unknown_site_is_learned(self):
        url = 'https://careers.unknown-firm.example/apply'
        s, page = self.run_fill(UNKNOWN, url)
        self.assertIsNone(s.portal)
        self.assertEqual(page.input_value('[name=cand_nm]'), 'Asha Nair')
        self.assertEqual(page.input_value('[name=mob]'), '9000000000')
        self.assertEqual(S.store().learned_for(url)['fields']['email'], ['input[name="mail"]'])

    def test_answers_fill_questions(self):
        s, page = self.run_fill(GREENHOUSE, 'https://boards.greenhouse.io/acme/jobs/2',
                                answers=[{'label': 'Are you legally authorised to work in India?', 'value': 'Yes'}])
        self.assertEqual(page.input_value('#q1'), 'Yes')
