/**
 * The dashboard page: one self-contained HTML document.
 *
 * The live server and the static export serve the same page. Styles, the logo and the browser script are inlined, so
 * the exported file opens offline. A static export also embeds the model as JSON; the live page has none and loads
 * it from `/api/model`.
 */

const fs = require('fs');
const path = require('path');

const TEMPLATE_DIR = path.join(__dirname, '../report-template');

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

/** JSON safe inside a <script> element: `<` is escaped so the data cannot close the element. */
function embedJson(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

/**
 * @param {{ mode: 'live'|'static', model?: object, title?: string }} options
 * @returns {string} HTML document.
 */
function renderPage({ mode, model = null, title = 'Test Dashboard' }) {
  const logo = fs.readFileSync(path.join(TEMPLATE_DIR, 'logo.png')).toString('base64');
  const data = model ? `<script id="dashboard-data" type="application/json">${embedJson(model)}</script>` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:image/png;base64,${logo}">
<title>${title.replaceAll('<', '&lt;')}</title>
<style>${read(path.join(TEMPLATE_DIR, 'tokens.css'))}</style>
<style>${read(path.join(__dirname, 'dashboard.css'))}</style>
</head>
<body data-mode="${mode}">
<header class="topbar">
  <img class="logo" alt="" src="data:image/png;base64,${logo}">
  <div class="topbar-title"><h1>${title.replaceAll('<', '&lt;')}</h1><p class="muted" id="project-line"></p></div>
  <div class="topbar-actions" id="topbar-actions"></div>
</header>
<nav class="tabs" id="tabs" aria-label="Dashboard sections"></nav>
<div id="notice" role="status" aria-live="polite"></div>
<main id="view"><p class="muted">Loading…</p></main>
${data}
<script>${read(path.join(__dirname, 'app.js'))}</script>
</body>
</html>
`;
}

module.exports = { renderPage, embedJson };
