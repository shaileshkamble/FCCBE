// checks/prohibitedTerms.js
module.exports = {
  async validate(article, params) {
    const text = ((article.title || '') + '\n' + (article.body || '')).toLowerCase();
    const terms = (params.terms || []).map(t => t.toLowerCase());
    const found = [];
    for (const t of terms) {
      if (!t) continue;
      if (text.includes(t)) found.push(t);
    }
    if (found.length === 0) return { ok: true, code: 'PROHIBITED_OK', message: 'No prohibited terms found' };
    return { ok: false, code: 'PROHIBITED_FOUND', message: `Prohibited terms found: ${found.join(', ')}`, meta: { found } };
  }
};
