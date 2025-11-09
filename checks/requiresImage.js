// checks/requiresImage.js
module.exports = {
  async validate(article, params) {
    const imgs = Array.isArray(article.assets) ? article.assets.filter(a => a && (a.url || a.filename)) : [];
    const need = params.minImages || 1;
    if (imgs.length >= need) return { ok: true, code: 'IMAGES_OK', message: `Has required images (${imgs.length})` };
    return { ok: false, code: 'IMAGES_MISSING', message: `Needs at least ${need} image(s)`, hint: 'Add a hero image' };
  }
};
