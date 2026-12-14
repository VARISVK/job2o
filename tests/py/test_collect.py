import json
import unittest
from unittest.mock import patch

from job2o import leads
from tests.py.helpers import temp_home


class FilterTest(unittest.TestCase):
    def test_greenhouse_filter(self):
        rows = [dict(title=t, location={'name': l}, content='&lt;p&gt;Audit &amp; tax&lt;/p&gt;', absolute_url='https://example.org')
                for t, l in [('Finance Analyst', 'Jaipur, India'), ('Engineer', 'India'), ('Audit Associate', 'London')]]
        result = list(leads.extract('demo', {'jobs': rows}))
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]['description'], 'Audit & tax')

    def test_untrusted_source(self):
        for bad in ('../other', 'lever:../x', 'workday:acme', ''):
            with self.assertRaises(ValueError):
                leads.fetch(bad)

    def test_wanted(self):
        self.assertTrue(leads.wanted('Senior Accountant', 'Bengaluru, Karnataka'))
        self.assertTrue(leads.wanted('Tax Analyst', 'Remote'))
        self.assertFalse(leads.wanted('Software Engineer', 'Bengaluru'))
        self.assertFalse(leads.wanted('Accountant', 'London, UK'))


class SourcesTest(unittest.TestCase):
    @patch('job2o.leads._get')
    def test_lever(self, get):
        get.return_value = [
            {'text': 'Finance Manager', 'hostedUrl': 'https://jobs.lever.co/cred/1', 'descriptionPlain': 'Close the books',
             'categories': {'location': 'Bengaluru', 'allLocations': ['Bengaluru', 'Mumbai']}},
            {'text': 'Designer', 'hostedUrl': 'https://jobs.lever.co/cred/2', 'categories': {'location': 'Bengaluru'}}]
        out = leads.fetch('lever:cred')
        self.assertEqual([r['title'] for r in out], ['Finance Manager'])
        self.assertEqual(out[0]['city'], 'Bengaluru, Mumbai')
        self.assertEqual(out[0]['source'], 'lever:cred')

    @patch('job2o.leads._get')
    def test_ashby(self, get):
        get.return_value = {'jobs': [
            {'title': 'Accounts Payable Specialist', 'location': 'Pune', 'jobUrl': 'https://jobs.ashbyhq.com/x/1', 'descriptionPlain': 'Pay invoices'},
            {'title': 'Tax Lead', 'location': '', 'isRemote': True, 'jobUrl': 'https://jobs.ashbyhq.com/x/2', 'descriptionHtml': '<p>Tax</p>'},
            {'title': 'Tax Lead', 'location': 'Berlin', 'jobUrl': 'https://jobs.ashbyhq.com/x/3'}]}
        out = leads.fetch('ashby:x')
        self.assertEqual([r['city'] for r in out], ['Pune', 'Remote'])

    @patch('job2o.leads._get')
    def test_adzuna(self, get):
        get.return_value = {'results': [
            {'title': 'Audit <b>Assistant</b>', 'company': {'display_name': 'Cedar & Co'}, 'location': {'display_name': 'Kochi, Kerala'},
             'redirect_url': 'https://www.adzuna.in/land/ad/1', 'description': 'ACCA part qualified'},
            {'title': 'Bad', 'redirect_url': 'http://insecure.example/1'}]}
        out = leads.adzuna('id', 'key')
        self.assertEqual(len(out), 1)
        self.assertEqual((out[0]['title'], out[0]['company'], out[0]['city']), ('Audit Assistant', 'Cedar & Co', 'Kochi, Kerala'))
        self.assertIn('app_id=id', get.call_args.args[0])
        self.assertEqual(get.call_count, len(leads.ADZUNA_QUERIES))

    def test_default_sources_are_valid(self):
        sources = leads.default_sources()
        self.assertGreaterEqual(len(sources), 15)
        for s in sources:
            self.assertRegex(s, leads.SPEC)


class FeedTest(unittest.TestCase):
    def setUp(self):
        temp_home(self)

    def test_refresh_tolerates_failures(self):
        def fake(spec):
            if spec.endswith('razorpay'):
                return [{'title': 'Accountant', 'city': 'Pune', 'company': 'Razorpay', 'url': 'https://x.example/1', 'description': 'd', 'source': spec}]
            raise OSError('blocked')
        feed = leads.Feed()
        with patch('job2o.leads.fetch', side_effect=fake):
            feed.refresh()
        status = feed.status()
        self.assertEqual(status['roles'], 1)
        self.assertEqual(status['reachable'], 1)
        self.assertGreater(status['total'], 1)
        self.assertFalse(status['refreshing'])
        self.assertFalse(feed.snapshots['greenhouse:razorpay']['stale'])
        self.assertTrue(feed.snapshots['greenhouse:postman']['stale'])
        self.assertIn('OSError', feed.errors['greenhouse:postman'])

    def test_user_sources_and_adzuna(self):
        from job2o import config
        config.update({'job_sources': ['lever:mine'], 'skip_default_sources': True})
        config.save_secret('ADZUNA_APP_ID', 'abc')
        config.save_secret('ADZUNA_APP_KEY', 'def')
        self.assertEqual(leads.all_sources(), ['lever:mine'])
        feed = leads.Feed()
        with patch('job2o.leads.fetch', return_value=[]), patch('job2o.leads.adzuna', return_value=[{'title': 'T'}]):
            feed.refresh()
        status = feed.status()
        self.assertTrue(status['adzuna'])
        self.assertEqual({s['id'] for s in status['sources']}, {'lever:mine', 'adzuna'})
