const express  = require('express');
const path     = require('path');
const rateLimit = require('express-rate-limit');
const helmet   = require('helmet');
const handler  = require('./api/index');

const app = express();

// ── Security headers (disables CSP so inline scripts work) ──────────────
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));

// ── Body parsing ─────────────────────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));

// ── Rate limiting on API ─────────────────────────────────────────────────
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300,                  // 300 requests per window per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many requests — please slow down and try again.' },
});

// ── Health check ─────────────────────────────────────────────────────────
// `build` is read straight out of api/index.js, so opening /health in a browser
// tells you which version of the API is actually running on the server.
const API_BUILD = (() => {
  try {
    const src = require('fs').readFileSync(path.join(__dirname, 'api', 'index.js'), 'utf8');
    const m = /const API_BUILD = '([^']+)'/.exec(src);
    return m ? m[1] : 'unknown';
  } catch { return 'unknown'; }
})();

app.get('/health', (req, res) =>
  res.json({ status: 'ok', build: API_BUILD, ts: new Date().toISOString() }));

// ── Portal landing page (root entry point) ───────────────────────────────
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'landing.html')));

// ── FYP system (served at /fyp) ──────────────────────────────────────────
app.get('/fyp', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

// ── Meeting Organizer ────────────────────────────────────────────────────
app.get('/meetings', (req, res) => res.sendFile(path.join(__dirname, 'public', 'meetings', 'index.html')));

// ── FYP Projects Organizer ───────────────────────────────────────────────
app.get('/organizer', (req, res) => res.sendFile(path.join(__dirname, 'public', 'organizer', 'index.html')));

// ── AI Tool Creator ──────────────────────────────────────────────────────
app.get('/tool-creator', (req, res) => res.sendFile(path.join(__dirname, 'public', 'tool-creator', 'index.html')));

// ── Static files (js, css, images, html pages) ───────────────────────────
// Font files never change under the same name, so browsers may keep them for a year
app.use('/fonts', express.static(path.join(__dirname, 'public', 'fonts'), {
  setHeaders: (res, file) => {
    if (file.endsWith('.woff2')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
}));
app.use(express.static(path.join(__dirname, 'public')));

// ── Named routes for special pages ──────────────────────────────────────
app.get('/examiner', (req, res) => res.sendFile(path.join(__dirname, 'public', 'examiner.html')));
app.get('/peer',     (req, res) => res.sendFile(path.join(__dirname, 'public', 'peer.html')));

// ── ECE Department Resources ─────────────────────────────────────────────
app.get('/ece-resources',      (req, res) => res.sendFile(path.join(__dirname, 'public', 'ece-resources', 'index.html')));
app.get('/ece-resources/epme', (req, res) => res.sendFile(path.join(__dirname, 'public', 'ece-resources', 'epme', 'index.html')));
app.get('/ece-resources/cee',  (req, res) => res.sendFile(path.join(__dirname, 'public', 'ece-resources', 'cee',  'index.html')));
app.get('/ece-resources/ce',   (req, res) => res.sendFile(path.join(__dirname, 'public', 'ece-resources', 'ce',   'index.html')));
app.get('/ece-resources/bme',  (req, res) => res.sendFile(path.join(__dirname, 'public', 'ece-resources', 'bme',  'index.html')));

// ── API ───────────────────────────────────────────────────────────────────
app.post('/api', apiLimiter, handler);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`FYP server running on port ${PORT}`));
