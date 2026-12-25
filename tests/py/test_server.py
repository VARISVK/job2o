import json
import unittest

from fastapi.testclient import TestClient

from job2o import server
from tests.py.helpers import temp_home

ORIGIN = {'Origin': 'http://127.0.0.1:4174', 'Host': '127.0.0.1:4174'}


class ServerTest(unittest.TestCase):
    def setUp(self):
        temp_home(self)
        server.configure('127.0.0.1', 4174)
        self.client = TestClient(server.app, base_url='http://127.0.0.1:4174')

    def test_page_bundles_all_modules(self):
        res = self.client.get('/')
        self.assertEqual(res.status_code, 200)
        for marker in ('function settingsPage', 'function linkedinPage', 'function letterPanel', 'window.cvAI=false'):
            self.assertIn(marker, res.text)
        self.assertNotIn('/*JS*/', res.text)

    def test_rejects_foreign_host_and_cross_site_post(self):
        self.assertEqual(self.client.get('/', headers={'Host': 'evil.example:4174'}).status_code, 403)
        res = self.client.post('/api/settings', json={}, headers={'Origin': 'https://evil.example', 'Host': '127.0.0.1:4174'})
        self.assertEqual(res.status_code, 403)

    def test_rejects_cross_site_reads_of_the_api(self):
        for site in ('cross-site', 'same-site'):
            res = self.client.get('/api/rag/search', params={'q': 'resume'}, headers={'Sec-Fetch-Site': site})
            self.assertEqual(res.status_code, 403, site)
        self.assertEqual(self.client.get('/', headers={'Sec-Fetch-Site': 'cross-site'}).status_code, 200)
        self.assertEqual(self.client.get('/api/health', headers={'Sec-Fetch-Site': 'same-origin'}).status_code, 200)

    def test_settings_round_trip_hides_key(self):
        res = self.client.post('/api/settings', json={'openai_key': 'sk-' + 'b' * 40, 'linkedin_mode': 'assist'}, headers=ORIGIN)
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body['has_key'])
        self.assertNotIn('b' * 20, res.text)
        self.assertEqual(body['key_hint'], '…bbbb')

    def test_ai_needs_key(self):
        res = self.client.post('/cover-letter', json={'profile': {}, 'job': {}}, headers=ORIGIN)
        self.assertEqual(res.status_code, 503)

    def test_rag_search(self):
        res = self.client.get('/api/rag/search', params={'q': 'greenhouse resume upload'})
        self.assertEqual(res.json()['results'][0]['portal'], 'greenhouse')

    def test_computer_rejects_bad_token(self):
        self.assertEqual(self.client.post('/computer', json={'action': 'poll', 'token': 'x'}, headers=ORIGIN).status_code, 400)

    def test_jobs_status_and_settings(self):
        res = self.client.get('/api/jobs/status')
        self.assertEqual(res.status_code, 200)
        self.assertIn('sources', res.json())
        body = self.client.post('/api/settings', json={'adzuna_app_id': 'abc', 'adzuna_app_key': 'secretkey1', 'job_sources': ['lever:acme']},
                                headers=ORIGIN).json()
        self.assertTrue(body['has_adzuna'])
        self.assertEqual(body['job_sources'], ['lever:acme'])
        self.assertNotIn('secretkey1', json.dumps(body))
        bad = self.client.post('/api/settings', json={'job_sources': ['evil:x']}, headers=ORIGIN)
        self.assertEqual(bad.status_code, 422)
        self.assertEqual(self.client.post('/api/job-from-url', json={'url': 'http://localhost/x'}, headers=ORIGIN).status_code, 422)
