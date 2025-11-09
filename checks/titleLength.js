// checks/titleLength.js
module.exports = {
  async validate(article, params) {
    const title = (article.title || '').trim();
    if (!title) return { ok: false, code: 'TITLE_MISSING', message: 'Title is missing', field: 'title', hint: 'Add a headline' };
    const max = params.max || 120;
    if (title.length <= max) return { ok: true, code: 'TITLE_OK', message: 'Title length OK', meta: { length: title.length } };
    return { ok: false, code: 'TITLE_TOO_LONG', message: `Title is ${title.length} chars, max ${max}`, field: 'title', hint: `Shorten headline to <= ${max} chars` };
  }
};
