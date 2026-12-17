// Génère le dossier statique dist-surge/ prêt à déployer sur Surge.sh (mode démo navigateur, zéro secret).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public');
const OUT = path.join(ROOT, 'dist-surge');
const MOCK_TAG = '<script src="/js/surge-mock.js?v=7"></script>';

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(PUB, OUT, { recursive: true });
fs.copyFileSync(path.join(import.meta.dirname, 'surge-mock.js'), path.join(OUT, 'js', 'surge-mock.js'));

const injectMock = (html) => html.replace('<script type="module"', `${MOCK_TAG}\n<script type="module"`);

// Injecter surge-mock.js dans les HTML qui appellent /api/*
for (const name of ['index.html', 'app.html', 'terrain.html', 'sign.html', 'cert.html']) {
  const p = path.join(OUT, name);
  fs.writeFileSync(p, injectMock(fs.readFileSync(p, 'utf8')), 'utf8');
}

// Pages verticales en URL propre (/btp, /electricien, /agence, /architecte, /garage, /event)
const idxHtml = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
for (const slug of ['btp', 'electricien', 'agence', 'architecte', 'garage', 'event']) {
  fs.writeFileSync(path.join(OUT, `${slug}.html`), idxHtml, 'utf8');
}

// Extracteur minimal pour 200.html (routes dynamiques /t/:tok, /s/:tok, /c/:tok)
const extract = (file) => {
  const raw = fs.readFileSync(path.join(PUB, file), 'utf8');
  const title = raw.match(/<title>([\s\S]*?)<\/title>/)?.[1] || 'ExtraFlow';
  const style = raw.match(/<style>([\s\S]*?)<\/style>/)?.[1] || '';
  const body = (raw.match(/<body>([\s\S]*?)<\/body>/)?.[1] || '').replace(/<script[\s\S]*?<\/script>/g, '').trim();
  const mod = raw.match(/<script type="module" src="([^"]+)"/)?.[1] || '';
  return { title, style, body, mod };
};
const views = {
  t: extract('terrain.html'),
  s: extract('sign.html'),
  c: extract('cert.html'),
  app: { ...extract('app.html'), css: '/app.css?v=7' },
};

const router200 = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>ExtraFlow</title>
<meta name="theme-color" content="#0b1324">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/styles.css?v=7">
${MOCK_TAG}
<script>
window.__EF_VIEWS = ${JSON.stringify(views).replace(/<\//g, '<\\/')};
</script>
</head>
<body>
<script>
(() => {
  const p = location.pathname;
  let key = null;
  if (/^\\/t\\//.test(p)) key = 't';
  else if (/^\\/s\\//.test(p)) key = 's';
  else if (/^\\/c\\//.test(p)) key = 'c';
  else if (/^\\/app\\/?$/.test(p)) key = 'app';
  const v = key && window.__EF_VIEWS[key];
  if (!v) {
    document.body.innerHTML = '<div style="font-family:system-ui;display:grid;place-items:center;height:100vh;text-align:center"><div><h1>404</h1><p>Page introuvable.</p><a href="/">Retour à l’accueil</a></div></div>';
    return;
  }
  document.title = v.title;
  if (v.css) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = v.css; document.head.appendChild(l); }
  if (v.style) { const st = document.createElement('style'); st.textContent = v.style; document.head.appendChild(st); }
  document.body.innerHTML = v.body;
  if (v.mod) { const sc = document.createElement('script'); sc.type = 'module'; sc.src = v.mod; document.body.appendChild(sc); }
})();
</script>
</body>
</html>`;
fs.writeFileSync(path.join(OUT, '200.html'), router200, 'utf8');

// Garde-fou : aucune fuite de clé .env dans dist-surge
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) {
  const secrets = fs.readFileSync(envPath, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && l.includes('=')).map((l) => l.slice(l.indexOf('=') + 1).trim()).filter((v) => v.length >= 12);
  const scan = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) scan(full);
      else if (/\.(html|js|css|json|svg|webmanifest)$/.test(ent.name)) {
        const txt = fs.readFileSync(full, 'utf8');
        for (const sec of secrets) if (txt.includes(sec)) throw new Error(`Secret détecté dans ${full} !`);
      }
    }
  };
  scan(OUT);
}

console.log('✓ dist-surge/ généré :', fs.readdirSync(OUT).length, 'entrées racine (zéro secret détecté).');
