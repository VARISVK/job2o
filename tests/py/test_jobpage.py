import json
import unittest

from job2o.browser import jobpage


class ParseTest(unittest.TestCase):
    def test_structured_data(self):
        ld = json.dumps({'@context': 'https://schema.org', '@type': 'JobPosting', 'title': 'Audit Associate',
                         'hiringOrganization': {'@type': 'Organization', 'name': 'Northstar'},
                         'description': '<p>Test &amp; review <b>balances</b></p>',
                         'jobLocation': {'@type': 'Place', 'address': {'addressLocality': 'Kochi', 'addressRegion': 'Kerala'}}})
        out = jobpage.parse({'ld': ['not json', ld], 'text': 'ignored'}, 'https://x.example/job/1')
        self.assertEqual((out['title'], out['company'], out['city']), ('Audit Associate', 'Northstar', 'Kochi, Kerala'))
        self.assertEqual(out['description'], 'Test & review balances')
        self.assertEqual(out['source'], 'structured')

    def test_graph_and_remote(self):
        ld = json.dumps({'@graph': [{'@type': 'WebSite'}, {'@type': ['JobPosting'], 'title': 'Tax Analyst',
                                     'hiringOrganization': 'Acme', 'jobLocationType': 'TELECOMMUTE'}]})
        out = jobpage.parse({'ld': [ld]}, 'https://x.example/2')
        self.assertEqual((out['company'], out['city']), ('Acme', 'Remote'))

    def test_fallback_to_page(self):
        out = jobpage.parse({'ld': [], 'h1': 'Junior Accountant', 'title': 'Junior Accountant - Cedar Co', 'text': 'Great role ' * 5},
                            'https://x.example/3')
        self.assertEqual((out['title'], out['company'], out['source']), ('Junior Accountant', 'Cedar Co', 'page'))

    def test_rejects_non_public_links(self):
        for url in ('http://example.com/j', 'https://localhost/j', 'https://10.0.0.1/j', 'file:///etc/passwd'):
            with self.assertRaises(ValueError):
                jobpage.read(url)
