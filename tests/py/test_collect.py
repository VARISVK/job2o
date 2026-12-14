from unittest import TestCase
from job2o.leads import extract, fetch

class TestFeed(TestCase):
    def test_filter(self):
        rows = [dict(title=t,location={'name':l},content='&lt;p&gt;Audit &amp; tax&lt;/p&gt;',absolute_url='https://example.org')
                for t,l in [('Finance Analyst','Jaipur, India'),('Engineer','India'),('Audit Associate','London')]]
        result = list(extract('demo', {'jobs':rows}))
        self.assertEqual(len(result),1)
        self.assertEqual(result[0]['description'],'Audit & tax')

    def test_untrusted_board(self):
        with self.assertRaises(ValueError):
            fetch('../other')

