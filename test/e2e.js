// Test de bout en bout : parcours pro → terrain → client → paiement → preuve
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://localhost:${PORT}`;
const dataDir = path.join(import.meta.dirname, '..', 'data', 'test-' + Date.now());
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server.js'], {
  cwd: path.join(import.meta.dirname, '..'),
  env: { ...process.env, PORT: String(PORT), BASE_URL: BASE, DATA_DIR: dataDir, TWILIO_ACCOUNT_SID: '', BREVO_API_KEY: '', STRIPE_SECRET_KEY: '', GEMINI_API_KEY: '', GROQ_API_KEY: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = ''; srv.stdout.on('data', (d) => { logs += d; }); srv.stderr.on('data', (d) => { logs += d; });

let cookie = '';
async function call(method, p, body, headers = {}) {
  const r = await fetch(BASE + p, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  const text = await r.text(); let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: r.status, body: json, headers: r.headers };
}
let passed = 0;
async function t(name, fn) { try { await fn(); passed++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name, '\n   ', e.message); console.error(logs.slice(-2000)); srv.kill(); process.exit(1); } }

for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/api/health'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
console.log(`\nExtraFlow E2E sur ${BASE}\n`);

fs.mkdirSync(dataDir, { recursive: true });
process.env.DATA_DIR = dataDir; process.env.DB_FILE = 'unit.db';
const { localParse } = await import('../lib/services.js');
await t('IA locale : quantités, prix catalogue, délai', () => {
  const r = localParse('Ajout de 3 prises dans la cuisine et 4 mètres de saignée, plus un jour de délai', [{ label: 'Prise', unit: 'u', unit_price: 6500, keywords: 'prise,prises' }, { label: 'Saignée', unit: 'ml', unit_price: 3500, keywords: 'saignée' }]);
  assert.equal(r.delay_days, 1);
  assert.equal(r.lines.length, 2);
  assert.equal(r.lines[0].qty, 3); assert.equal(r.lines[0].unit_price, 6500);
  assert.equal(r.lines[1].qty, 4); assert.equal(r.lines[1].unit_price, 3500);
});
await t('IA locale : prix dicté global et unitaire', () => {
  const a = localParse('deux pages supplémentaires pour 900 euros');
  assert.equal(a.lines[0].qty, 2); assert.equal(a.lines[0].unit_price, 45000);
  const b = localParse('6 spots à 90 euros chacun');
  assert.equal(b.lines[0].qty, 6); assert.equal(b.lines[0].unit_price, 9000);
  const c = localParse('Le client veut une prise USB en plus près du lit');
  assert.equal(c.lines.length, 1);
});

await t('Pages publiques & métiers servies + CSP sans Google Fonts', async () => {
  for (const p of ['/', '/btp', '/electricien', '/agence', '/architecte', '/garage', '/event', '/app', '/s/abc', '/c/abc', '/t/abc', '/mentions', '/styles.css', '/fonts/inter.css', '/fonts/inter-latin.woff2', '/js/app.js']) assert.equal((await call('GET', p)).status, 200, p);
  assert.equal((await call('GET', '/../server.js')).status, 404);
  const h = await call('GET', '/');
  const csp = h.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self'/);
  assert.ok(!csp.includes('fonts.googleapis.com'), 'CSP ne doit plus autoriser Google Fonts');
});
await t('Accès protégé sans session', async () => { assert.equal((await call('GET', '/api/dashboard')).status, 401); });
await t('Inscription + validation CGU/DPA obligatoire', async () => {
  assert.equal((await call('POST', '/api/auth/signup', { company: 'Test', email: 'bad', password: '12345678', accept_terms: true })).status, 400);
  const noTerms = await call('POST', '/api/auth/signup', { company: 'Élec Test SARL', name: 'Paul', email: 'paul@test.fr', password: 'motdepasse1' });
  assert.equal(noTerms.status, 400); assert.match(noTerms.body.error, /CGU/);
  const r = await call('POST', '/api/auth/signup', { company: 'Élec Test SARL', name: 'Paul', email: 'paul@test.fr', password: 'motdepasse1', phone: '06 00 00 00 99', accept_terms: true });
  assert.equal(r.status, 201); assert.ok(cookie.startsWith('ef_sess='));
  assert.equal((await call('POST', '/api/auth/signup', { company: 'X', email: 'paul@test.fr', password: 'motdepasse1', accept_terms: true })).status, 409);
  const me = await call('GET', '/api/me');
  assert.equal(me.body.company.terms_version, '2026-12'); assert.ok(me.body.company.terms_accepted_at);
});
await t('Connexion : mauvais puis bon mot de passe', async () => {
  cookie = '';
  assert.equal((await call('POST', '/api/auth/login', { email: 'paul@test.fr', password: 'faux' })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { email: 'paul@test.fr', password: 'motdepasse1' })).status, 200);
  const me = await call('GET', '/api/me');
  assert.equal(me.body.company.name, 'Élec Test SARL'); assert.equal(me.body.trial.plan, 'trial');
});
await t('Protection CSRF (origine étrangère refusée)', async () => {
  assert.equal((await call('POST', '/api/clients', { name: 'x', phone: '0611111111' }, { Origin: 'https://evil.example' })).status, 403);
});

let client, av;
await t('Client : numéro validé et normalisé', async () => {
  assert.equal((await call('POST', '/api/clients', { name: 'Mme Durand', phone: '123' })).status, 400);
  const r = await call('POST', '/api/clients', { name: 'Mme Durand', phone: '06 12 34 56 78', kind: 'b2c', project: 'Maison' });
  assert.equal(r.status, 201); assert.equal(r.body.phone, '+33612345678'); client = r.body;
});
await t('Piège : envoi d’un avenant sans prix refusé', async () => {
  const r = await call('POST', '/api/avenants', { client_id: client.id, title: 'Sans prix', lines: [{ label: 'Truc', qty: 1, unit_price: 0 }], send: true });
  assert.equal(r.status, 400); assert.match(r.body.error, /prix/);
});
await t('Création + envoi SMS (3 lignes, TVA 10 %)', async () => {
  const r = await call('POST', '/api/avenants', { client_id: client.id, title: 'Prises <script>', description: 'Ajout', lines: [{ label: 'Prise', qty: 3, unit: 'u', unit_price: 6500 }, { label: 'Saignée', qty: 4, unit: 'ml', unit_price: 3500 }], vat_rate: 10, delay_days: 1, send: true });
  assert.equal(r.status, 201); av = r.body;
  assert.equal(av.status, 'sent'); assert.equal(av.total_ht, 33500); assert.equal(av.total_ttc, 36850); assert.equal(av.doc_hash.length, 64);
  const d = await call('GET', '/api/dashboard');
  assert.ok(d.body.sms.some((s) => s.kind === 'avenant' && s.body.includes('/s/' + av.token)));
});
await t('Avenant envoyé verrouillé', async () => { assert.equal((await call('PUT', `/api/avenants/${av.id}`, { lines: [] })).status, 409); });

const pro = cookie;
await t('Client : ouverture → statut « vu »', async () => {
  cookie = '';
  const r = await call('GET', `/api/sign/${av.token}`);
  assert.equal(r.status, 200); assert.equal(r.body.status, 'viewed'); assert.equal(r.body.plan.mode, 'full'); assert.equal(r.body.plan.amount, 36850);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal((await call('GET', '/api/sign/inexistant')).status, 404);
});
let code;
await t('OTP : envoi, mauvais code, rétractation obligatoire en B2C', async () => {
  const o = await call('POST', `/api/sign/${av.token}/otp`);
  assert.equal(o.status, 200); code = o.body.demo_code; assert.match(code, /^\d{6}$/);
  const sig = 'data:image/png;base64,' + 'A'.repeat(3000);
  const bad = await call('POST', `/api/sign/${av.token}/confirm`, { code: code === '000000' ? '111111' : '000000', signature: sig, signer_name: 'Claire Durand', accept: true, waiver: true });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /incorrect/);
  const nowaiver = await call('POST', `/api/sign/${av.token}/confirm`, { code, signature: sig, signer_name: 'Claire Durand', accept: true, waiver: false });
  assert.equal(nowaiver.status, 400); assert.match(nowaiver.body.error, /immédiate/);
  const nosig = await call('POST', `/api/sign/${av.token}/confirm`, { code, signature: 'data:image/png;base64,AA', signer_name: 'Claire Durand', accept: true, waiver: true });
  assert.equal(nosig.status, 400);
});
await t('Signature valide → preuve SHA-256', async () => {
  const r = await call('POST', `/api/sign/${av.token}/confirm`, { code, signature: 'data:image/png;base64,' + 'iVBOR'.repeat(800), signer_name: 'Claire Durand', accept: true, waiver: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const again = await call('POST', `/api/sign/${av.token}/confirm`, { code, signature: 'x', signer_name: 'x', accept: true, waiver: true });
  assert.equal(again.status, 409);
  const c = await call('GET', `/api/cert/${av.token}`);
  assert.equal(c.status, 200); assert.ok(c.body.integrity.document); assert.ok(c.body.integrity.proof); assert.ok(c.body.waiver);
  assert.ok(c.body.events.some((e) => e.type === 'otp_verified')); assert.ok(c.body.events.some((e) => e.type === 'waiver'));
});
await t('Paiement (démo) → statut payé', async () => {
  const p = await call('POST', `/api/sign/${av.token}/pay`, { method: 'card' });
  assert.equal(p.status, 200); assert.ok(p.body.demo);
  assert.equal((await call('POST', `/api/sign/${av.token}/demo-pay`)).status, 200);
  const s = await call('GET', `/api/sign/${av.token}`);
  assert.equal(s.body.status, 'paid'); assert.equal(s.body.paid_amount, 36850);
});
await t('Tableau de bord : argent sécurisé + non facturé', async () => {
  cookie = pro;
  const d = await call('GET', '/api/dashboard');
  assert.equal(d.body.stats.secured_month, 36850); assert.equal(d.body.stats.collected, 36850); assert.equal(d.body.stats.not_invoiced, 1);
  assert.equal((await call('POST', `/api/avenants/${av.id}/invoiced`)).status, 200);
  assert.equal((await call('GET', '/api/dashboard')).body.stats.not_invoiced, 0);
});
await t('Export CSV comptable', async () => {
  const r = await call('GET', '/api/export.csv');
  assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/csv/); assert.ok(String(r.body).includes(av.number));
});

let field;
await t('Terrain : lien magique, mode 2 temps', async () => {
  assert.equal((await call('POST', '/api/team', { name: 'Karim', phone: '0611223344' })).status, 201);
  const team = (await call('GET', '/api/team')).body; field = team[0].link.split('/t/')[1];
  cookie = '';
  assert.equal((await call('GET', '/api/field/me', null, { 'X-Field-Token': 'faux' })).status, 401);
  const me = await call('GET', '/api/field/me', null, { 'X-Field-Token': field });
  assert.equal(me.status, 200); assert.equal(me.body.company.field_can_send, false);
  const r = await call('POST', '/api/field/avenants', { client_id: client.id, title: '6 spots', description: '6 spots en plus', lines: [{ label: 'Spot', qty: 6, unit_price: 0 }], send: true }, { 'X-Field-Token': field });
  assert.equal(r.status, 201); assert.equal(r.body.status, 'to_validate');
});
await t('Bureau : fixe le prix puis envoie', async () => {
  cookie = pro;
  const list = (await call('GET', '/api/dashboard')).body.avenants;
  const tv = list.find((a) => a.status === 'to_validate'); assert.ok(tv);
  const r = await call('PUT', `/api/avenants/${tv.id}`, { title: tv.title, lines: [{ label: 'Spot encastré', qty: 6, unit: 'u', unit_price: 9000 }], vat_rate: 20, send: true });
  assert.equal(r.status, 200); assert.equal(r.body.status, 'sent'); assert.equal(r.body.total_ttc, 64800);
  av = r.body;
});
await t('Sécurité : document falsifié après envoi → signature bloquée', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(path.join(dataDir, 'extraflow.db'));
  db.prepare('UPDATE avenants SET total_ttc = 1 WHERE id = ?').run(av.id); db.close();
  cookie = '';
  const o = await call('POST', `/api/sign/${av.token}/otp`);
  const r = await call('POST', `/api/sign/${av.token}/confirm`, { code: o.body.demo_code, signature: 'data:image/png;base64,' + 'iVBOR'.repeat(800), signer_name: 'Claire', accept: true, waiver: true });
  assert.equal(r.status, 409); assert.match(r.body.error, /modifié/);
});
await t('Acompte intelligent : seuil + plafond carte', async () => {
  const { depositPlan } = await import('../lib/services.js');
  const co = { deposit_threshold: 150000, deposit_pct: 30, card_cap: 180000 };
  assert.deepEqual(depositPlan(co, 100000), { mode: 'full', amount: 100000, pct: 100 });
  assert.equal(depositPlan(co, 400000).amount, 120000);
  const big = depositPlan(co, 1000000); assert.equal(big.amount, 180000); assert.ok(big.capped);
});
await t('Démo en 1 clic', async () => {
  cookie = '';
  assert.equal((await call('POST', '/api/auth/demo')).status, 201);
  const d = await call('GET', '/api/dashboard');
  assert.equal(d.body.avenants.length, 4); assert.ok(d.body.stats.secured_month > 0);
});

await t('Démo publique : parse + transcription sans clé', async () => {
  cookie = '';
  const p = await call('POST', '/api/demo/parse', { text: 'Ajout de 3 prises cuisine et 4 mètres de saignée, plus 1 jour de délai' });
  assert.equal(p.status, 200); assert.equal(p.body.delay_days, 1); assert.equal(p.body.total_ht, 33500);
  const p2 = await call('POST', '/api/demo/parse', { text: "2 pages web supplémentaires et traduction page d'accueil" });
  assert.equal(p2.body.total_ht, 118000); assert.equal(p2.body.total_ttc, 141600);
  const tr = await call('POST', '/api/demo/transcribe', { audio: Buffer.from('a'.repeat(500)).toString('base64'), mimeType: 'audio/webm' });
  assert.equal(tr.status, 501);
});

await t('Art. L221-10 : B2C hors établissement bloque le paiement 7 jours', async () => {
  cookie = '';
  await call('POST', '/api/auth/signup', { company: 'Plomb Test', name: 'Luc', email: 'luc@test.fr', password: 'motdepasse1', accept_terms: true });
  const cl = (await call('POST', '/api/clients', { name: 'Mme Rossi', phone: '0622334455', kind: 'b2c' })).body;
  const avL = (await call('POST', '/api/avenants', { client_id: cl.id, title: 'Robinet', lines: [{ label: 'Robinet', qty: 1, unit_price: 20000 }], contract_mode: 'off_premises', ai_assisted: true, send: true })).body;
  assert.equal(avL.contract_mode, 'off_premises'); assert.equal(avL.ai_assisted, true);
  cookie = '';
  const otp = (await call('POST', `/api/sign/${avL.token}/otp`)).body.demo_code;
  assert.equal((await call('POST', `/api/sign/${avL.token}/confirm`, { code: otp, signature: 'data:image/png;base64,' + 'iVBOR'.repeat(800), signer_name: 'Mme Rossi', accept: true, waiver: true })).status, 200);
  const view = (await call('GET', `/api/sign/${avL.token}`)).body;
  assert.equal(view.pay_locked, true); assert.ok(view.pay_unlock_at > Date.now() + 6 * 86400000);
  const pCard = await call('POST', `/api/sign/${avL.token}/pay`, { method: 'card' });
  assert.equal(pCard.status, 403); assert.match(pCard.body.error, /L221-10/);
  const pDemo = await call('POST', `/api/sign/${avL.token}/demo-pay`);
  assert.equal(pDemo.status, 403);
});

await t('RGPD : export JSON (art. 20) et suppression de compte (art. 17)', async () => {
  cookie = '';
  await call('POST', '/api/auth/login', { email: 'luc@test.fr', password: 'motdepasse1' });
  const exp = await call('GET', '/api/account/export');
  assert.equal(exp.status, 200); assert.equal(exp.body.company.name, 'Plomb Test'); assert.equal(exp.body.avenants.length, 1);
  assert.equal(exp.body.users[0].pass_hash, undefined);
  assert.equal((await call('DELETE', '/api/account', { confirm: 'NON', password: 'motdepasse1' })).status, 400);
  assert.equal((await call('DELETE', '/api/account', { confirm: 'SUPPRIMER', password: 'faux' })).status, 401);
  assert.equal((await call('DELETE', '/api/account', { confirm: 'SUPPRIMER', password: 'motdepasse1' })).status, 200);
  assert.equal((await call('GET', '/api/me')).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { email: 'luc@test.fr', password: 'motdepasse1' })).status, 401);
});

await t('Normalisation expéditeur SMS sans perte d’accents', async () => {
  cookie = '';
  const r = await call('POST', '/api/auth/signup', { company: 'Dupont Élec', name: 'Marc', email: 'marc@dupont.fr', password: 'motdepasse1', accept_terms: true });
  assert.equal(r.status, 201);
  const me = await call('GET', '/api/me');
  assert.equal(me.body.company.sms_sender, 'DupontElec');
  assert.equal(me.body.limits.label, 'Essai gratuit');
});

await t('Plans & limites : Solo bloque 3e utilisateur, webhook et 26e avenant ; Équipe débloque', async () => {
  cookie = '';
  await call('POST', '/api/auth/login', { email: 'marc@dupont.fr', password: 'motdepasse1' });
  const upSolo = await call('POST', '/api/billing/upgrade', { plan: 'solo', cycle: 'annual' });
  assert.equal(upSolo.status, 200); assert.equal(upSolo.body.plan, 'solo');
  const meSolo = await call('GET', '/api/me');
  assert.equal(meSolo.body.limits.maxUsers, 2); assert.equal(meSolo.body.limits.maxPerMonth, 25); assert.equal(meSolo.body.limits.twoStep, false); assert.equal(meSolo.body.limits.webhook, false);

  // Sauvegarde d'un champ autorisé OK, webhook refusé (402)
  assert.equal((await call('PUT', '/api/company', { name: 'Dupont Élec', siret: '12345678900011' })).status, 200);
  assert.equal((await call('PUT', '/api/company', { name: 'Dupont Élec', webhook_url: 'https://hooks.example.com/x' })).status, 402);

  // 1er membre terrain OK (2 utilisateurs total), 2e bloqué (402)
  assert.equal((await call('POST', '/api/team', { name: 'Alex', phone: '0633445566' })).status, 201);
  const blkTeam = await call('POST', '/api/team', { name: 'Nadia', phone: '0644556677' });
  assert.equal(blkTeam.status, 402);

  // Terrain en Solo : pas de mode 2 temps (brouillon sans envoi, 400 si envoi sans prix)
  const ft = (await call('GET', '/api/team')).body[0].link.split('/t/')[1];
  const cl = (await call('POST', '/api/clients', { name: 'M. Petit', phone: '0655667788', kind: 'b2b' })).body;
  const fDraft = await call('POST', '/api/field/avenants', { client_id: cl.id, title: 'Câble', lines: [{ label: 'Câble', qty: 1, unit_price: 0 }], send: false }, { 'X-Field-Token': ft });
  assert.equal(fDraft.status, 201); assert.equal(fDraft.body.status, 'draft');
  const fNoPrice = await call('POST', '/api/field/avenants', { client_id: cl.id, title: 'Câble', lines: [{ label: 'Câble', qty: 1, unit_price: 0 }], send: true }, { 'X-Field-Token': ft });
  assert.equal(fNoPrice.status, 400);

  // 25 envois ce mois OK, 26e bloqué (402)
  for (let i = 1; i <= 25; i++) {
    const s = await call('POST', '/api/avenants', { client_id: cl.id, title: `Extra ${i}`, lines: [{ label: 'Presta', qty: 1, unit_price: 1000 }], send: true });
    assert.equal(s.status, 201, `envoi #${i}`);
  }
  const blk26 = await call('POST', '/api/avenants', { client_id: cl.id, title: 'Extra 26', lines: [{ label: 'Presta', qty: 1, unit_price: 1000 }], send: true });
  assert.equal(blk26.status, 402);

  // Passage au plan Équipe débloque tout
  const upTeam = await call('POST', '/api/billing/upgrade', { plan: 'team', cycle: 'annual' });
  assert.equal(upTeam.status, 200); assert.equal(upTeam.body.plan, 'team');
  assert.equal((await call('POST', '/api/team', { name: 'Nadia', phone: '0644556677' })).status, 201);
  assert.equal((await call('PUT', '/api/company', { name: 'Dupont Élec', webhook_url: 'https://hooks.example.com/x' })).status, 200);
  assert.equal((await call('POST', '/api/avenants', { client_id: cl.id, title: 'Extra 26 OK', lines: [{ label: 'Presta', qty: 1, unit_price: 1000 }], send: true })).status, 201);
});

await t('TVA 10 % maçonnerie, prix fournisseur non inventé et rédaction de devis', async () => {
  const m = localParse('Montage mur en parpaings 6 m² et 3 ampoules LED', [], { sector: 'btp', clientKind: 'b2c', docType: 'devis' });
  assert.equal(m.vat_rate, 10);
  assert.equal(m.lines.length, 2);
  assert.equal(m.lines[1].unit_price, 0); assert.equal(m.lines[1].price_source, 'manual');
  assert.ok(m.description.includes('devis détaillé'));
  const d = localParse('3 ampoules à 14 euros', [], { sector: 'btp' });
  assert.equal(d.lines[0].qty, 3); assert.equal(d.lines[0].unit_price, 1400); assert.equal(d.lines[0].price_source, 'dictated');
  const en = localParse('Isolation combles 40 m²', [], { sector: 'btp', clientKind: 'b2c' });
  assert.equal(en.vat_rate, 5.5);
  const cl = (await call('GET', '/api/clients')).body[0];
  const dev = await call('POST', '/api/avenants', { client_id: cl.id, doc_type: 'devis', title: 'Mur parpaings', lines: [{ label: 'Maçonnerie', detail: 'Pose au mortier', qty: 6, unit: 'm²', unit_price: 8500 }], vat_rate: 10, send: false });
  assert.equal(dev.status, 201); assert.equal(dev.body.doc_type, 'devis'); assert.match(dev.body.number, /^DEV-\d{4}-\d{4}$/);
  assert.equal(dev.body.total_ht, 51000); assert.equal(dev.body.total_ttc, 56100);
});

await t('Inscription : SIRET 14 chiffres, statut, adresse et franchise TVA', async () => {
  cookie = '';
  const badSiret = await call('POST', '/api/auth/signup', { company: 'Micro Test', name: 'Tom', email: 'tom@test.fr', password: 'motdepasse1', siret: '12345', address: '1 rue Test', accept_terms: true });
  assert.equal(badSiret.status, 400); assert.match(badSiret.body.error, /SIRET/);
  const ok = await call('POST', '/api/auth/signup', { company: 'Micro Test', name: 'Tom', email: 'tom@test.fr', password: 'motdepasse1', siret: '91234567800019', legal_form: 'EI', address: '10 rue de la Paix, 75002 Paris', vat_exempt: true, accept_terms: true });
  assert.equal(ok.status, 201);
  const me = await call('GET', '/api/me');
  assert.equal(me.body.company.siret, '912 345 678 00019');
  assert.equal(me.body.company.legal_form, 'EI');
  assert.equal(me.body.company.vat_exempt, 1);
  const p = await call('POST', '/api/ai/parse', { text: '1 porte à 200 euros' });
  assert.equal(p.body.vat_rate, 0);
});

await t('Catalogue : import en masse et détection d’ambiguïté intelligente', async () => {
  const imp = await call('POST', '/api/catalog/import', {
    replace: true,
    items: [
      { ref: 'AMP-E27', label: 'Ampoule LED E27 9W blanc chaud (Philips)', unit: 'u', unit_price: 4.5, keywords: 'ampoule,led,e27,philips' },
      { ref: 'AMP-GU10', label: 'Ampoule LED GU10 5W blanc neutre (Osram)', unit: 'u', unit_price: '6,20', keywords: 'ampoule,led,gu10,osram' },
      { ref: 'AMP-E14', label: 'Ampoule LED E14 6W flamme (Legrand)', unit: 'u', unit_price: 5.8, keywords: 'ampoule,led,e14,legrand' },
      { ref: 'PR-1', label: 'Prise 2P+T encastrée', unit: 'u', unit_price: 65, keywords: 'prise,prises' },
      { label: 'Ligne invalide sans prix', unit_price: 0 },
    ],
  });
  assert.equal(imp.status, 201); assert.equal(imp.body.imported, 4); assert.equal(imp.body.skipped, 1);

  // Ambigu -> renvoie 3 candidats
  const amb = await call('POST', '/api/ai/parse', { text: '3 ampoules LED' });
  assert.equal(amb.body.lines[0].unit_price, 0);
  assert.equal(amb.body.lines[0].price_source, 'ambiguous');
  assert.equal(amb.body.lines[0].candidates.length, 3);

  // Précisé (GU10) -> aucune ambiguïté
  const spec = await call('POST', '/api/ai/parse', { text: '3 ampoules GU10' });
  assert.equal(spec.body.lines[0].candidates, undefined);
  assert.equal(spec.body.lines[0].unit_price, 620);

  // Précisé par référence -> aucune ambiguïté
  const byRef = await call('POST', '/api/ai/parse', { text: '2 AMP-E14' });
  assert.equal(byRef.body.lines[0].candidates, undefined);
  assert.equal(byRef.body.lines[0].unit_price, 580);

  // Produit unique -> aucune ambiguïté
  const uniq = await call('POST', '/api/ai/parse', { text: '3 prises' });
  assert.equal(uniq.body.lines[0].candidates, undefined);
  assert.equal(uniq.body.lines[0].unit_price, 6500);

  // Prix dicté -> aucune ambiguïté
  const dictP = await call('POST', '/api/ai/parse', { text: '3 ampoules à 14 euros' });
  assert.equal(dictP.body.lines[0].candidates, undefined);
  assert.equal(dictP.body.lines[0].unit_price, 1400);

  // Produit absent partageant juste un modificateur ("LED" ou "mur") -> pas de faux positif
  const miss = await call('POST', '/api/ai/parse', { text: '1 ruban LED' });
  assert.equal(miss.body.lines[0].candidates, undefined);
  assert.equal(miss.body.lines[0].unit_price, 0);
  const demoMiss = await call('POST', '/api/demo/parse', { text: 'Montage mur parpaing 6 m2 et 3 ampoules LED', sector: 'btp', doc_type: 'devis' });
  assert.equal(demoMiss.body.vat_rate, 10);
  assert.equal(demoMiss.body.lines[0].unit_price, 0);
  assert.equal(demoMiss.body.lines[1].unit_price, 0);
});

console.log(`\n${passed} tests réussis ✓\n`);
await new Promise((r) => { srv.once('exit', r); srv.kill(); });
try { fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows : la base unitaire reste ouverte jusqu'à la fin du processus */ }
process.exit(0);
