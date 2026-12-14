import json
import tempfile
import unittest
from pathlib import Path

from job2o.rag.store import Store


class StoreTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.learned = Path(tmp.name) / 'learned.json'
        self.store = Store(learned=self.learned)

    def test_all_patterns_are_valid(self):
        self.assertGreaterEqual(len(self.store.portals), 10)
        for p in self.store.portals.values():
            for key in ('id', 'name', 'match', 'description'):
                self.assertIn(key, p)
            for kind in p.get('fields', {}):
                self.assertIn(kind, ('first_name', 'last_name', 'full_name', 'email', 'phone', 'city',
                                     'linkedin', 'years', 'resume', 'letter'))

    def test_detect_by_host(self):
        cases = {'https://acme.wd3.myworkdayjobs.com/en-US/careers/job/123': 'workday',
                 'https://boards.greenhouse.io/acme/jobs/1': 'greenhouse',
                 'https://jobs.lever.co/acme/abc': 'lever',
                 'https://www.naukri.com/job-listings-123': 'naukri',
                 'https://jobs.ashbyhq.com/acme/1': 'ashby'}
        for url, portal in cases.items():
            self.assertEqual(self.store.detect(url)['id'], portal, url)

    def test_detect_embedded_by_markers(self):
        html = '<div id="grnhse_app"></div><script src="https://boards.greenhouse.io/embed/job_board/js"></script>'
        self.assertEqual(self.store.detect('https://careers.example.com/job/1', html)['id'], 'greenhouse')
        self.assertIsNone(self.store.detect('https://careers.example.com/job/1', '<html>plain</html>'))

    def test_selectors_for_portal(self):
        portal = self.store.detect('https://acme.wd1.myworkdayjobs.com/x')
        sels = self.store.selectors(portal, 'https://acme.wd1.myworkdayjobs.com/x', 'next')
        self.assertTrue(any('bottom-navigation-next-button' in s for s in sels))

    def test_keyword_search_finds_portal_step(self):
        hits = self.store.search('workday next button continue', k=3)
        self.assertEqual(hits[0][0].portal, 'workday')
        self.assertEqual(hits[0][0].kind, 'step:next')

    def test_classify_labels(self):
        self.assertEqual(self.store.classify_label('Mobile number *'), 'phone')
        self.assertEqual(self.store.classify_label('Upload your CV'), 'resume')
        self.assertEqual(self.store.classify_label('Surname'), 'last_name')
        self.assertIsNone(self.store.classify_label('Do you require visa sponsorship?'))

    def test_learning_persists(self):
        url = 'https://careers.unknown-firm.com/apply/9'
        self.store.learn(url, 'email', '#candidate_email')
        self.assertEqual(self.store.selectors(None, url, 'email'), ['#candidate_email'])
        again = Store(learned=self.learned)
        self.assertEqual(again.selectors(None, url, 'email'), ['#candidate_email'])
        self.assertIn('careers.unknown-firm.com', json.loads(self.learned.read_text()))
