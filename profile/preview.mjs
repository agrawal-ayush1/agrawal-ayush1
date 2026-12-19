import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

function renderReadmeColumn(readmeHtml, mode) {
  // Convert <picture> blocks into explicit <img> for the requested theme mode
  // so both Light and Dark GitHub README widths can be previewed simultaneously.
  const withoutComments = readmeHtml.replace(/<!--[\s\S]*?-->/g, '');
  const transformed = withoutComments.replace(
    /<picture>\s*<source[^>]*srcset="([^"]+)"[^>]*>\s*<img\s+src="([^"]+)"([^>]*)>\s*<\/picture>/g,
    (_, darkSrc, lightSrc, rest) => {
      const chosen = mode === 'dark' ? darkSrc : lightSrc;
      return `<img src="/${chosen}"${rest}>`;
    }
  );
  return transformed;
}

function buildPreviewHtml(readmeRaw) {
  const lightHtml = renderReadmeColumn(readmeRaw, 'light');
  const darkHtml = renderReadmeColumn(readmeRaw, 'dark');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>GitHub Profile README Preview — agrawal-ayush1</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #0d1117;
      color: #e6edf3;
    }
    header.toolbar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 24px;
      background: #161b22;
      border-bottom: 1px solid #30363d;
    }
    header.toolbar h1 {
      margin: 0;
      font-size: 14px;
      font-weight: 600;
    }
    .tabs { display: flex; gap: 8px; }
    .tabs button {
      border: 1px solid #30363d;
      background: #21262d;
      color: #e6edf3;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .tabs button.active {
      background: #E1141A;
      border-color: #E1141A;
      color: #fff;
    }
    main {
      padding: 28px 20px 60px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 36px;
    }
    .gh-frame {
      width: 100%;
      max-width: 896px;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid #30363d;
    }
    .gh-frame.light {
      background: #ffffff;
      color: #1f2328;
      border-color: #d0d7de;
    }
    .gh-frame.dark {
      background: #0d1117;
      color: #e6edf3;
      border-color: #30363d;
    }
    .gh-bar {
      padding: 10px 16px;
      font-size: 12px;
      font-weight: 600;
      border-bottom: 1px solid inherit;
      display: flex;
      justify-content: space-between;
    }
    .gh-frame.light .gh-bar { background: #f6f8fa; border-color: #d0d7de; }
    .gh-frame.dark .gh-bar { background: #161b22; border-color: #30363d; }
    .gh-body {
      padding: 24px 32px;
      line-height: 1.5;
    }
    .gh-body p {
      margin: 0 0 12px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 8px 0;
    }
    .gh-body p a { display: contents; }
    .gh-body > img,
    .gh-body > picture {
      display: block;
      margin-bottom: 12px;
    }
    .gh-body img {
      display: inline-block;
      height: auto;
      vertical-align: top;
    }
    .hidden { display: none !important; }
  </style>
</head>
<body>
  <header class="toolbar">
    <h1>agrawal-ayush1/README.md — GitHub Width Preview (896px)</h1>
    <div class="tabs">
      <button class="active" data-view="both">Light &amp; Dark</button>
      <button data-view="light">Light Only</button>
      <button data-view="dark">Dark Only</button>
    </div>
  </header>
  <main>
    <section class="gh-frame light" id="frame-light">
      <div class="gh-bar">
        <span>agrawal-ayush1 / README.md</span>
        <span>Light Mode (896px)</span>
      </div>
      <div class="gh-body">${lightHtml}</div>
    </section>

    <section class="gh-frame dark" id="frame-dark">
      <div class="gh-bar">
        <span>agrawal-ayush1 / README.md</span>
        <span>Dark Mode (896px)</span>
      </div>
      <div class="gh-body">${darkHtml}</div>
    </section>
  </main>
  <script>
    const buttons = document.querySelectorAll('.tabs button');
    const light = document.getElementById('frame-light');
    const dark = document.getElementById('frame-dark');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        buttons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const v = btn.dataset.view;
        light.classList.toggle('hidden', v === 'dark');
        dark.classList.toggle('hidden', v === 'light');
      });
    });
  </script>
</body>
</html>`;
}

const server = createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  try {
    if (urlPath === '/' || urlPath === '/index.html') {
      const readme = await readFile(path.join(ROOT, 'README.md'), 'utf8');
      res.writeHead(200, { 'Content-Type': MIME['.html'] });
      res.end(buildPreviewHtml(readme));
      return;
    }

    const safeRel = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
    const target = path.join(ROOT, safeRel);
    if (!target.startsWith(ROOT)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    const buf = await readFile(target);
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(buf);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Profile README preview running at http://127.0.0.1:${PORT}/`);
});
