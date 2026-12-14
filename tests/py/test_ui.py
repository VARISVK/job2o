"""Loads the real app page in a browser and checks basic flows raise no errors or alerts."""
import os
import unittest

from fastapi.testclient import TestClient

from job2o import server
from tests.py.helpers import temp_home
from tests.py.test_autofill import browser

URL = 'http://127.0.0.1:4174/'


class UITest(unittest.TestCase):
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
        server.configure('127.0.0.1', 4174)
        client = TestClient(server.app, base_url=URL.rstrip('/'))
        self.page = self.browser.new_page()
        self.addCleanup(self.page.close)
        self.problems = []
        self.page.on('dialog', lambda d: (self.problems.append('dialog: ' + d.message), d.dismiss()))
        self.page.on('pageerror', lambda e: self.problems.append('error: ' + str(e)))

        def handle(route):
            req = route.request
            path = req.url[len(URL) - 1:]
            res = client.request(req.method, path, content=req.post_data_buffer,
                                 headers={'Content-Type': req.headers.get('content-type', ''), 'Origin': URL.rstrip('/'),
                                          'Host': '127.0.0.1:4174'})
            route.fulfill(status=res.status_code, body=res.content, content_type=res.headers.get('content-type'))
        self.page.route(URL + '**', handle)
        self.page.goto(URL)
        self.page.wait_for_timeout(500)

    def test_profile_save_persists(self):
        self.page.evaluate("()=>{db.demo=false;db.profile.name='Asha Nair';save()}")
        self.page.reload()
        self.page.wait_for_timeout(300)
        self.assertEqual(self.page.evaluate('()=>db.profile.name'), 'Asha Nair')
        self.assertEqual(self.problems, [])

    def test_pages_render(self):
        self.page.evaluate("()=>{db.demo=false;save()}")
        for nav in ('jobs', 'network', 'tracker', 'followups', 'linkedin', 'settings'):
            self.page.click(f'nav [data-action={nav}]')
            self.page.wait_for_timeout(250)
        self.page.click('nav [data-action=jobs]')
        self.page.click('button[data-action=letter]')
        self.page.click('#letterSave')
        self.assertEqual(self.problems, [])

    def test_tailor_without_key_points_to_settings(self):
        self.page.evaluate("()=>{db.demo=false;save()}")
        self.page.click('button[data-action=cv]')
        self.page.click('#modal [data-action=tailor]')
        self.assertIn('OpenAI API key', self.page.inner_text('#cvState'))
        self.page.click('#cvState [data-action=settings]')
        self.assertEqual(self.page.evaluate("()=>document.querySelector('h1').innerText"), 'Settings')
        self.assertFalse(self.page.evaluate("()=>document.querySelector('#modal').open"))
        self.assertEqual(self.problems, [])

    def test_jobs_appear_from_feed_and_automation_button_shows(self):
        from job2o import leads
        rows = [{'title': 'Audit Associate', 'city': 'Kochi', 'company': 'Cedar Co', 'url': 'https://jobs.lever.co/cedar/1',
                 'description': 'Audit and IFRS work. 0 years needed.', 'source': 'lever:cedar'}]
        leads.feed.snapshots = {'lever:cedar': {'checked': 1.0, 'rows': rows, 'stale': False}}
        leads.feed.last_run = 1.0
        self.addCleanup(lambda: setattr(leads.feed, 'snapshots', {}))
        self.page.evaluate("()=>{db.demo=false;db.jobs=[];db.profile.roles='';db.profile.cities='';save();page='jobs';render()}")
        self.page.wait_for_selector('.listing', timeout=8000)
        self.assertIn('Audit Associate', self.page.inner_text('#results'))
        self.assertIn('Start automation', self.page.inner_text('#runBar'))
        self.assertIn('1 roles from 1 of 1 job boards', self.page.inner_text('#incoming'))
        self.assertEqual(self.problems, [])

    def test_empty_state_offers_add_from_link(self):
        self.page.evaluate("()=>{db.demo=false;db.jobs=[];db.profile.roles='';db.profile.cities='';save();page='jobs';render()}")
        self.page.wait_for_selector('[data-action=addlink]', timeout=8000)
        self.page.click('#results [data-action=addlink]')
        self.assertTrue(self.page.is_visible('#linkUrl'))
        self.page.fill('#linkUrl', 'http://localhost/nope')
        self.page.click('#linkGo')
        self.assertIn('https', self.page.inner_text('#linkState'))
        self.assertEqual(self.problems, [])
