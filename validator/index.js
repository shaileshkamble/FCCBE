// validator/index.js
const feedConfigs = require('../feedConfigs.json');
const registry = require('./registry');

async function runValidation(article, feedKey) {
  const feed = feedConfigs[feedKey];
  if (!feed) throw new Error('Unknown feed: ' + feedKey);

  const results = [];

  for (const ch of feed.checks) {
    const impl = registry[ch.name];
    if (!impl) throw new Error(`Check implementation missing: ${ch.name}`);
    const res = await impl.validate(article, ch.params || {});
    if (Array.isArray(res)) results.push(...res); else results.push(res);

    // if check failed and it's marked fatal, stop further checks
    if (res && !res.ok && ch.params && ch.params.fatal) break;
  }

  const ok = results.length > 0 ? results.every(r => r.ok) : true;
  return { ok, results };
}

module.exports = { runValidation };
