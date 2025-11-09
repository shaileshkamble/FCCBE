// checks/assetAttribution.js
module.exports = {
  async validate(article, params) {
    if (!params.required) return { ok: true, code: 'ATTR_NOT_REQ', message: 'Attribution not required' };
    const imgs = Array.isArray(article.assets) ? article.assets : [];
    if (imgs.length === 0) return { ok: false, code: 'NO_IMAGES', message: 'No images present', hint: 'Add at least one image with attribution' };

    const missing = imgs.filter(i => !i.credit);
    if (missing.length > 0) {
      return { ok: false, code: 'ATTR_MISSING', message: 'Some images missing credit', meta: { missingCount: missing.length } };
    }
    return { ok: true, code: 'ATTR_OK', message: 'All images have attribution' };
  }
};
