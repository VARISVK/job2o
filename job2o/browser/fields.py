"""In-page field classification. Runs inside the employer page via Playwright.

The script returns only a field category, its visible label and a selector
hint. No page text is sent to OpenAI by this step.
"""

DESCRIBE = r"""
e => {
 const type = e.tagName === 'TEXTAREA' ? 'textarea' : (e.type || 'text');
 if (!e.isConnected || e.disabled || e.readOnly || e.value || e.closest('[inert]') ||
     !['text','tel','email','number','url','file','textarea'].includes(type)) return null;
 const form = e.form || e.closest('form,[role="form"],[data-automation-id*="application" i],main') ;
 const root = form || document;
 if (root.querySelector('input[type=password],input[autocomplete=one-time-code]')) return null;
 if (type !== 'file' && (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden')) return null;
 const labelledBy = (e.getAttribute('aria-labelledby') || '').split(/\s+/)
   .map(id => document.getElementById(id)?.textContent || '').join(' ').trim();
 const wrapper = e.closest('label,[data-automation-id*="formField" i],.field,.form-group,.application-question');
 const label = (e.labels?.[0]?.innerText || e.getAttribute('aria-label') || labelledBy || e.placeholder ||
   wrapper?.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 360);
 const tag = [label, e.id, e.name, e.autocomplete, e.placeholder, e.getAttribute('data-automation-id')].join(' ')
   .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[_-]/g, ' ').toLowerCase();
 if (/newsletter|subscribe|referr|reference|emergency|verification|login|password|sign in|consent|i agree|signature|one time|captcha|confirm email|search/.test(tag)) return null;
 let kind = '';
 if (/\bcover\s*letter\b|\bmotivation letter\b/.test(tag)) {
   if (/\b(resume|curriculum vitae|cv)\b/.test(tag) || !['file','textarea'].includes(type)) return null;
   kind = 'letter';
 } else if (type === 'file') {
   if (/\b(resume|curriculum vitae|cv)\b|resum/.test(tag)) kind = 'resume'; else return null;
 } else if (/\blinkedin\b/.test(tag)) kind = 'linkedin';
 else if (/years of (?:work )?experience|total (?:work )?experience|overall experience/.test(tag)) kind = 'years';
 else if (/\b(first ?name|given name|forename)\b/.test(tag)) kind = 'first_name';
 else if (/\b(last ?name|family name|surname)\b/.test(tag)) kind = 'last_name';
 else if (/\bfull ?name\b|^name\b|\byour name\b/.test(tag) || e.autocomplete === 'name') kind = 'full_name';
 else if (type === 'email' || /\be ?mail\b/.test(tag)) kind = 'email';
 else if (type === 'tel' || /\b(phone|mobile|contact number)\b/.test(tag)) kind = 'phone';
 else if (!/preferred|desired|relocat|work location/.test(tag) && /\bcity\b|^location\b|current location/.test(tag)) kind = 'city';
 else kind = 'question';
 if (kind === 'question' && !label) return null;
 let selector = '';
 if (e.id && !/^\d|:/.test(e.id) && document.querySelectorAll('#' + CSS.escape(e.id)).length === 1) selector = '#' + CSS.escape(e.id);
 else if (e.name) selector = e.tagName.toLowerCase() + '[name="' + e.name.replace(/"/g, '\\"') + '"]';
 const forms = Array.from(document.querySelectorAll('form,[role="form"]'));
 return {kind, label, type, file: type === 'file', selector,
   required: e.required || e.getAttribute('aria-required') === 'true',
   accept: e.accept || '', maxLength: e.maxLength,
   group: form ? forms.indexOf(form) : -1};
}
"""

CANDIDATES = 'input, textarea'

APPLY_TEXT = r'^\s*(apply|apply now|apply for this (job|position|role)|apply online|easy apply|start (your )?application|i.?m interested)\s*$'

NAMES = {'first_name': 'First name', 'last_name': 'Last name', 'full_name': 'Full name', 'email': 'Email',
         'phone': 'Phone', 'city': 'Location', 'linkedin': 'LinkedIn profile', 'years': 'Overall experience',
         'resume': 'Résumé', 'letter': 'Cover letter'}
