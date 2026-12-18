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

// Runs in the page head, before the first paint, so a dark theme never flashes light. It resolves the stored choice
// (system, light or dark) to data-theme on <html> and follows the system setting while the choice is "system".
const THEME_SCRIPT = `(() => {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const stored = () => { try { return localStorage.getItem('dashboard.theme') || 'system'; } catch { return 'system'; } };
  const apply = (choice) => {
    const theme = choice === 'dark' || (choice === 'system' && media.matches) ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  };
  media.addEventListener('change', () => apply(stored()));
  window.dashboardTheme = { apply };
  apply(stored());
})();`;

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
  // The dark theme's logo: the same mark with a light wordmark. A project without it shows the light logo.
  const darkLogoPath = path.join(TEMPLATE_DIR, 'logo-dark.png');
  const darkLogo = fs.existsSync(darkLogoPath) ? fs.readFileSync(darkLogoPath).toString('base64') : logo;
  const data = model ? `<script id="dashboard-data" type="application/json">${embedJson(model)}</script>` : '';
  const multiViewPath = path.join(__dirname, 'multi/view.js');
  const multiViewScript = fs.existsSync(multiViewPath) ? `<script>${read(multiViewPath)}</script>\n` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<script>${THEME_SCRIPT}</script>
<link rel="icon" href="data:image/png;base64,${logo}">
<title>${title.replaceAll('<', '&lt;')}</title>
<style>${read(path.join(TEMPLATE_DIR, 'tokens.css'))}</style>
<style>${read(path.join(__dirname, 'dashboard.css'))}</style>
</head>
<body data-mode="${mode}">
<header class="topbar">
  <img class="logo logo-light" alt="" src="data:image/png;base64,${logo}">
  <img class="logo logo-dark" alt="" src="data:image/png;base64,${darkLogo}">
  <div class="topbar-title"><h1>${title.replaceAll('<', '&lt;')}</h1><p class="muted" id="project-line"></p></div>
  <div class="topbar-actions" id="topbar-actions"></div>
</header>
<nav class="tabs" id="tabs" aria-label="Dashboard sections"></nav>
<div id="notice" role="status" aria-live="polite"></div>
<main id="view"><p class="muted">Loading…</p></main>
${data}
${multiViewScript}<script>${read(path.join(__dirname, 'app.js'))}</script>
</body>
</html>
`;
}

module.exports = { renderPage, embedJson };
