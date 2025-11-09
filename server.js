// server.js (fixed)
const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

const LOG_FILE = path.join(__dirname, 'publish_logs.jsonl');

function ensureLogDir() {
  const dir = path.dirname(LOG_FILE);
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  } catch (err) {
    // best-effort; don't throw here
    console.error('Failed to ensure log dir exists:', err && err.message);
  }
}

function appendLog(obj) {
  try {
    ensureLogDir();
    // Avoid trying to stringify huge/circular objects.
    const safe = JSON.stringify(obj, replacer);
    fs.appendFileSync(LOG_FILE, safe + '\n', 'utf8');
  } catch (err) {
    console.error('Failed to write log:', err && err.message);
  }
}

// replacer to avoid circular references and trim large strings
function replacer() {
  const seen = new WeakSet();
  return function (key, value) {
    if (typeof value === 'string' && value.length > 1000) {
      return value.slice(0, 1000) + '...[truncated]';
    }
    if (value && typeof value === 'object') {
      if (seen.has(value)) return '[Circular]';
      seen.add(value);
    }
    return value;
  };
}

const app = express();
app.use(cors());
// Use built-in JSON parser; set limit
app.use(express.json({ limit: '4mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// helper: safe require with helpful error
function safeRequire(relPath) {
  try {
    const full = path.join(__dirname, relPath);
    return require(full);
  } catch (err) {
    console.error(`Failed to require ${relPath}:`, err && err.message);
    return null;
  }
}

// Attempt to load validator and publisher modules (fail early with explicit log)
const validatorModule = safeRequire('./validator');
const publishModule = safeRequire('./publish/msnAdapter');

const runValidation = validatorModule && typeof validatorModule.runValidation === 'function'
  ? validatorModule.runValidation
  : null;

const publishToMSN = publishModule && typeof publishModule.publishToMSN === 'function'
  ? publishModule.publishToMSN
  : null;

if (!runValidation) {
  console.error('validator.runValidation not available. Ensure validator/index.js exports runValidation.');
}
if (!publishToMSN) {
  console.error('publish/msnAdapter.publishToMSN not available. Ensure publish/msnAdapter.js exports publishToMSN.');
}

// Health
app.get('/health', (req, res) => res.json({ ok: true }));

// List feeds and rules
app.get('/api/feeds', (req, res) => {
  try {
    const cfgPath = path.join(__dirname, 'feedConfigs.json');
    if (!fs.existsSync(cfgPath)) {
      return res.status(500).json({ ok: false, error: 'feedConfigs.json missing' });
    }
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const cfg = JSON.parse(raw);
    return res.json({ ok: true, feeds: cfg });
  } catch (err) {
    console.error('Error reading feedConfigs.json:', err && err.message);
    return res.status(500).json({ ok: false, error: 'Failed to load feed configs' });
  }
});

// Publish endpoint
app.post('/api/publish', async (req, res) => {
  const attemptId = uuidv4();
  const ts = new Date().toISOString();
  const { article, feed, dryRun } = req.body || {};

  const baseLog = {
    attemptId,
    timestamp: ts,
    feed: feed || null,
    dryRun: !!dryRun,
    articleSummary: {
      title: typeof article?.title === 'string' ? article.title.slice(0, 300) : null,
    },
    rawRequest: {
      // keep minimal to avoid huge logs/circulars
      receivedAt: ts,
    }
  };

  if (!article || !feed) {
    const out = { ...baseLog, ok: false, error: 'Missing article or feed in request' };
    appendLog(out);
    return res.status(400).json({ ok: false, error: 'Missing article or feed' });
  }

  if (!runValidation) {
    const out = { ...baseLog, ok: false, error: 'Validator module not available' };
    appendLog(out);
    return res.status(500).json({ ok: false, error: 'Server misconfiguration: validator missing' });
  }

  try {
    const validation = await runValidation(article, feed);
    baseLog.validation = validation && validation.results ? validation.results : validation;

    // If not OK or dry-run, do not call publisher.
    if (!validation || !validation.ok || dryRun) {
      baseLog.ok = !!(validation && validation.ok);
      baseLog.publishResult = null;
      appendLog(baseLog);
      return res.json({ attemptId, ok: !!(validation && validation.ok), validation: validation?.results || validation });
    }

    // All checks passed: call publisher adapter
    if (!publishToMSN) {
      const out = { ...baseLog, ok: false, error: 'Publisher adapter not configured for MSN' };
      appendLog(out);
      return res.status(500).json({ attemptId, ok: false, publishResult: { ok: false, error: 'Publisher adapter not configured' } });
    }

    let publishResult;
    if (feed === 'msn') {
      try {
        publishResult = await publishToMSN(article);
      } catch (err) {
        publishResult = { ok: false, error: String(err) };
      }
    } else {
      publishResult = { ok: false, error: 'No publisher adapter for feed: ' + feed };
    }

    baseLog.ok = !!publishResult.ok;
    baseLog.publishResult = publishResult;
    appendLog(baseLog);

    if (publishResult.ok) return res.json({ attemptId, ok: true, publishResult });
    return res.status(500).json({ attemptId, ok: false, publishResult });
  } catch (err) {
    console.error('Unhandled error in /api/publish:', err && (err.stack || err.message || err));
    const out = { ...baseLog, ok: false, error: String(err) };
    appendLog(out);
    return res.status(500).json({ ok: false, error: String(err) });
  }
});

// Simple log viewer (last ~200 lines, newest first)
app.get('/logs', (req, res) => {
  try {
    const content = fs.existsSync(LOG_FILE) ? fs.readFileSync(LOG_FILE, 'utf8').trim() : '';
    if (!content) return res.set('Content-Type', 'text/plain').send('');
    const lines = content.split('\n').filter(Boolean);
    const out = lines.slice(-200).reverse().join('\n');
    res.set('Content-Type', 'text/plain').send(out);
  } catch (err) {
    console.error('Error reading logs:', err && err.message);
    res.status(500).send(String(err));
  }
});

// graceful error logging for unhandled rejections
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection at:', reason && (reason.stack || reason));
  appendLog({ level: 'error', msg: 'unhandledRejection', reason: String(reason), timestamp: new Date().toISOString() });
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err && (err.stack || err.message));
  appendLog({ level: 'fatal', msg: 'uncaughtException', error: String(err), timestamp: new Date().toISOString() });
  // optional: process.exit(1); // decide based on your deployment strategy
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Backend listening on http://localhost:${PORT}`));

