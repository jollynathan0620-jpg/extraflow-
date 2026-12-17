// ExtraFlow — serveur HTTP sans dépendance (Node >= 22.13)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { one, all, run, tx } from './lib/db.js';
import {
  config, token, sha256, hashPassword, verifyPassword, rateLimit, normalizePhone, maskPhone, normalizeSiret, euros,
  computeTotals, depositPlan, documentHash, sendSms, aiParse, aiTranscribe, localParse, stripe, verifyStripeSignature, pushWebhook, safeEqual,
} from './lib/services.js';

try { process.loadEnvFile(path.join(import.meta.dirname, '.env')); } catch { /* pas de .env : mode démo */ }

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(import.meta.dirname, 'public');
const TRIAL_FREE_SIGNED = 5;
const SESSION_DAYS = 30;
const PLANS = {
  trial: { label: 'Essai gratuit', maxSigned: TRIAL_FREE_SIGNED, maxPerMonth: null, maxUsers: null, twoStep: true, autoRemind: true, branding: true, webhook: true, multiEntity: false },
  solo: { label: 'Solo', maxSigned: null, maxPerMonth: 25, maxUsers: 2, twoStep: false, autoRemind: false, branding: false, webhook: false, multiEntity: false },
  team: { label: 'Équipe', maxSigned: null, maxPerMonth: null, maxUsers: null, twoStep: true, autoRemind: true, branding: true, webhook: true, multiEntity: false },
  enterprise: { label: 'Entreprise', maxSigned: null, maxPerMonth: null, maxUsers: null, twoStep: true, autoRemind: true, branding: true, webhook: true, multiEntity: true },
};
const planLimits = (c) => PLANS[c?.plan] || PLANS.trial;
const cleanSender = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 11);
const PRICE_ENV = {
  solo: { monthly: ['STRIPE_PRICE_SOLO_MONTHLY'], annual: ['STRIPE_PRICE_SOLO_ANNUAL'] },
  team: { monthly: ['STRIPE_PRICE_TEAM_MONTHLY', 'STRIPE_PRICE_ID'], annual: ['STRIPE_PRICE_TEAM_ANNUAL', 'STRIPE_PRICE_ID_ANNUAL'] },
  enterprise: { monthly: ['STRIPE_PRICE_ENTERPRISE_MONTHLY'], annual: ['STRIPE_PRICE_ENTERPRISE_ANNUAL'] },
};

// ===================== Utilitaires HTTP =====================
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

function send(res, status, data, headers = {}) {
  const body = typeof data === 'string' ? data : JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': typeof data === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

function readRaw(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, 'Fichier trop volumineux')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
async function readJson(req) {
  const raw = await readRaw(req);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { fail(400, 'JSON invalide'); }
}
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const clientIp = (req) => (process.env.TRUST_PROXY ? (req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '') || req.socket.remoteAddress || '';
const str = (v, max = 500) => String(v ?? '').trim().slice(0, max);

// ===================== Domaine =====================
const company = (id) => one('SELECT * FROM companies WHERE id = ?', id);
const event = (avId, type, detail = '', ip = '') => run('INSERT INTO events (avenant_id,type,detail,ip) VALUES (?,?,?,?)', avId, type, detail, ip);
const owner = (companyId) => one("SELECT * FROM users WHERE company_id = ? AND role = 'owner' ORDER BY id LIMIT 1", companyId);

function nextNumber(companyId, docType = 'avenant') {
  run('UPDATE companies SET seq = seq + 1 WHERE id = ?', companyId);
  const { seq } = one('SELECT seq FROM companies WHERE id = ?', companyId);
  const prefix = docType === 'devis' ? 'DEV' : 'AV';
  return `${prefix}-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;
}

function serializeAvenant(av, { full = false } = {}) {
  const client = one('SELECT * FROM clients WHERE id = ?', av.client_id);
  const author = av.created_by ? one('SELECT name, role FROM users WHERE id = ?', av.created_by) : null;
  const out = {
    id: av.id, number: av.number, doc_type: av.doc_type || 'avenant', title: av.title, description: av.description, status: av.status,
    lines: JSON.parse(av.lines_json || '[]'), vat_rate: av.vat_rate, total_ht: av.total_ht, total_ttc: av.total_ttc,
    delay_days: av.delay_days, deposit_amount: av.deposit_amount, paid_amount: av.paid_amount,
    payment_status: av.payment_status, payment_method: av.payment_method, invoiced_at: av.invoiced_at,
    reminders_sent: av.reminders_sent, signed_at: av.signed_at, created_at: av.created_at, sent_at: av.sent_at,
    signer_name: av.signer_name, token: av.token, link: `${config.baseUrl}/s/${av.token}`, cert: `${config.baseUrl}/c/${av.token}`,
    contract_mode: av.contract_mode || 'distance', pay_unlock_at: av.pay_unlock_at || 0, ai_assisted: !!av.ai_assisted,
    client: client && { id: client.id, name: client.name, phone: client.phone, kind: client.kind, project: client.project },
    author: author && author.name, author_role: author && author.role, has_photo: !!av.photo,
  };
  if (full) {
    out.photo = av.photo; out.transcript = av.transcript; out.doc_hash = av.doc_hash; out.proof_hash = av.proof_hash;
    out.refuse_reason = av.refuse_reason;
    out.events = all('SELECT type, detail, at FROM events WHERE avenant_id = ? ORDER BY id', av.id);
  }
  return out;
}

function getAvenantFor(user, id) {
  const av = one('SELECT * FROM avenants WHERE id = ? AND company_id = ?', Number(id), user.company_id);
  if (!av) fail(404, 'Avenant introuvable');
  return av;
}

function monthStartMs() {
  const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime();
}
function planUsage(c) {
  const signed = one("SELECT COUNT(*) n FROM avenants WHERE company_id = ? AND status IN ('signed','paid')", c.id).n;
  const monthSent = one("SELECT COUNT(*) n FROM avenants WHERE company_id = ? AND sent_at >= ? AND status != 'cancelled'", c.id, monthStartMs()).n;
  const users = one('SELECT COUNT(*) n FROM users WHERE company_id = ? AND active = 1', c.id).n;
  return { signed, monthSent, users };
}
function trialInfo(c) {
  const signed = one("SELECT COUNT(*) n FROM avenants WHERE company_id = ? AND status IN ('signed','paid')", c.id).n;
  const limits = planLimits(c);
  return { plan: c.plan, label: limits.label, signed, free: TRIAL_FREE_SIGNED, blocked: c.plan === 'trial' && !c.is_demo && signed >= limits.maxSigned };
}

async function sendAvenant(av, ip = '') {
  const c = company(av.company_id);
  const client = one('SELECT * FROM clients WHERE id = ?', av.client_id);
  if (av.total_ht <= 0) fail(400, 'Fixez un prix avant l’envoi : un extra sans prix est un extra perdu.');
  if (!['draft', 'to_validate'].includes(av.status)) fail(409, 'Cet avenant a déjà été envoyé.');
  const limits = planLimits(c);
  const usage = planUsage(c);
  if (c.plan === 'trial' && !c.is_demo && usage.signed >= limits.maxSigned) fail(402, `Vos ${TRIAL_FREE_SIGNED} avenants offerts ont été signés. Activez votre abonnement pour continuer.`);
  if (limits.maxPerMonth && usage.monthSent >= limits.maxPerMonth) fail(402, `Limite de ${limits.maxPerMonth} avenants envoyés ce mois atteinte sur le plan ${limits.label}. Passez au plan Équipe pour des envois illimités.`);
  const docHash = documentHash(av, c, client);
  run("UPDATE avenants SET status = 'sent', doc_hash = ?, sent_at = ?, last_reminder_at = ? WHERE id = ?", docHash, Date.now(), Date.now(), av.id);
  event(av.id, 'sent', `Envoyé par SMS à ${maskPhone(client.phone)} — empreinte ${docHash.slice(0, 16)}…`, ip);
  const sender = (limits.branding && c.sms_sender) ? c.sms_sender : c.name;
  const kindLabel = (av.doc_type === 'devis') ? 'devis' : 'demande de travaux supplémentaires';
  await sendSms(c.id, client.phone, `${sender} – Service facturation : ${kindLabel} « ${av.title.slice(0, 60)} » (${euros(av.total_ttc)} TTC). Consultez et validez en 20 s : ${config.baseUrl}/s/${av.token}`, 'avenant');
  return one('SELECT * FROM avenants WHERE id = ?', av.id);
}

async function markPaid(av, amount, method, ref, ip = '') {
  if (av.payment_status === 'paid') return;
  const c = company(av.company_id);
  const fee = method === 'card' ? Math.round(amount * config.platformFeePct / 100) : 0;
  run("UPDATE avenants SET paid_amount = ?, payment_status = 'paid', payment_method = ?, payment_ref = ?, platform_fee = ?, status = 'paid' WHERE id = ?", amount, method, ref, fee, av.id);
  event(av.id, 'paid', `${euros(amount)} encaissés (${method === 'card' ? 'carte / Apple Pay / Google Pay' : 'virement'})${ref ? ' — réf. ' + ref : ''}`, ip);
  if (c.phone) await sendSms(c.id, c.phone, `💰 ExtraFlow : ${euros(amount)} encaissés sur ${av.number} (${av.title.slice(0, 40)}).`, 'notif');
  if (planLimits(c).webhook) pushWebhook(c.webhook_url, { event: 'avenant.paid', number: av.number, amount_cents: amount, method, reference: ref });
}

function seedDemo() {
  return tx(() => {
    const c = run(`INSERT INTO companies (name, siret, address, phone, email, iban, bic, brand_color, sector, sms_sender, is_demo, plan)
      VALUES ('Rénov''Pro Lyon', '912 345 678 00019', '12 rue Garibaldi, 69003 Lyon', '+33600000000', 'contact@renovpro-demo.fr', 'FR76 3000 4000 0312 3456 7890 143', 'BNPAFRPPXXX', '#0F766E', 'btp', 'RenovPro', 1, 'team')`);
    const cid = Number(c.lastInsertRowid);
    const u = run("INSERT INTO users (company_id, name, email, role) VALUES (?, 'Sophie Laurent', ?, 'owner')", cid, `demo-${token(6)}@extraflow.demo`);
    const field = run("INSERT INTO users (company_id, name, phone, role, field_token) VALUES (?, 'Karim (chef de chantier)', '+33611111111', 'field', ?)", cid, token(18));
    const cl1 = Number(run("INSERT INTO clients (company_id, name, phone, email, kind, project, base_quote_ref) VALUES (?, 'Mme Claire Martin', '+33612345678', 'claire.martin@exemple.fr', 'b2c', 'Rénovation appartement — 8 quai Saint-Vincent', 'DEV-2026-118')", cid).lastInsertRowid);
    const cl2 = Number(run("INSERT INTO clients (company_id, name, phone, email, kind, project, base_quote_ref) VALUES (?, 'Atelier Durand Architectes', '+33698765432', 'chantier@durand-archi.fr', 'b2b', 'Bureaux Part-Dieu — lot électricité', 'DEV-2026-131')", cid).lastInsertRowid);
    const cat = [
      ['Prise électrique encastrée', 'u', 6500, 'prise,prises', 'PR-2PT'],
      ['Saignée + rebouchage', 'ml', 3500, 'saignée,saignee,saignées', 'SAI-ML'],
      ['Point lumineux encastré', 'u', 9000, 'point lumineux,spot,spots,luminaire', 'PT-LUM'],
      ['Peinture murs (2 couches)', 'm²', 2800, 'peinture,peindre,plafond', 'PEI-2C'],
      ['Main d’œuvre', 'h', 5500, 'heure,heures,main d’œuvre', 'MO-H'],
      ['Ampoule LED E27 9W blanc chaud (Philips)', 'u', 450, 'ampoule,ampoules,led,e27,philips,chaud', 'AMP-E27'],
      ['Ampoule LED GU10 5W blanc neutre (Osram)', 'u', 620, 'ampoule,ampoules,led,gu10,osram,neutre', 'AMP-GU10'],
      ['Ampoule LED E14 6W flamme (Legrand)', 'u', 580, 'ampoule,ampoules,led,e14,legrand,flamme', 'AMP-E14'],
    ];
    for (const [l, un, p, k, ref] of cat) run('INSERT INTO catalog (company_id,label,unit,unit_price,keywords,ref) VALUES (?,?,?,?,?,?)', cid, l, un, p, k, ref);
    const co = company(cid);
    const mk = (client, by, title, lines, status, extra = {}) => {
      const cl = one('SELECT * FROM clients WHERE id = ?', client);
      const vat = extra.vat != null ? extra.vat : (cl.kind === 'b2c' ? 10 : 20);
      const docType = extra.docType || 'avenant';
      const t = computeTotals(lines, vat);
      const r = run(`INSERT INTO avenants (company_id, client_id, created_by, number, doc_type, title, description, lines_json, vat_rate, total_ht, total_ttc, delay_days, status, token)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, cid, client, by, nextNumber(cid, docType), docType, title, extra.description || title, JSON.stringify(t.lines), vat, t.total_ht, t.total_ttc, extra.delay || 0, status, token(18));
      const id = Number(r.lastInsertRowid);
      const av = one('SELECT * FROM avenants WHERE id = ?', id);
      if (status !== 'to_validate') {
        const h = documentHash(av, co, cl);
        const sentAt = Date.now() - (extra.ago || 3) * 86400000;
        run('UPDATE avenants SET doc_hash = ?, sent_at = ?, last_reminder_at = ? WHERE id = ?', h, sentAt, sentAt, id);
        event(id, 'sent', 'Envoyé par SMS (données de démonstration)');
      }
      if (status === 'signed' || status === 'paid') {
        const dep = depositPlan(co, t.total_ttc);
        const signedAt = new Date(Date.now() - (extra.ago || 3) * 86400000 + 3600000).toISOString();
        run("UPDATE avenants SET signed_at = ?, signer_name = ?, deposit_amount = ?, proof_hash = ?, otp_verified_at = ?, b2c_waiver = 1 WHERE id = ?", signedAt, cl.name, dep.amount, sha256(id + signedAt), signedAt, id);
        event(id, 'signed', 'Signé après vérification OTP (démo)');
        if (status === 'paid') { run("UPDATE avenants SET paid_amount = ?, payment_status = 'paid', payment_method = 'card', platform_fee = ? WHERE id = ?", dep.amount, Math.round(dep.amount * 0.012), id); event(id, 'paid', `${euros(dep.amount)} encaissés par carte (démo)`); }
      }
      return id;
    };
    const uid = Number(u.lastInsertRowid); const fid = Number(field.lastInsertRowid);
    mk(cl1, fid, 'Ajout de 3 prises cuisine + saignée', [{ label: 'Prise électrique encastrée (îlot cuisine)', qty: 3, unit: 'u', unit_price: 6500 }, { label: 'Saignée + rebouchage', qty: 4, unit: 'ml', unit_price: 3500 }], 'paid', { ago: 6, delay: 1 });
    mk(cl2, uid, 'Déplacement tableau électrique salle de réunion', [{ label: 'Dépose / repose tableau divisionnaire', qty: 1, unit: 'u', unit_price: 98000 }, { label: 'Main d’œuvre', qty: 6, unit: 'h', unit_price: 5500 }], 'signed', { ago: 2, delay: 2 });
    const id3 = mk(cl1, uid, 'Peinture plafond séjour', [{ label: 'Peinture plafond (2 couches)', qty: 24, unit: 'm²', unit_price: 2800 }], 'sent', { ago: 0.2 });
    const id4 = mk(cl2, fid, 'Spots supplémentaires open space', [{ label: 'Point lumineux encastré', qty: 6, unit: 'u', unit_price: 0 }], 'to_validate', { description: 'Le client demande 6 spots en plus dans l’open space côté fenêtres. — dicté par Karim' });
    const av3 = one('SELECT token FROM avenants WHERE id = ?', id3);
    run('INSERT INTO sms_log (company_id,to_phone,body,kind,provider,status) VALUES (?,?,?,?,?,?)', cid, '+33612345678', `RenovPro – Service facturation : demande de travaux supplémentaires « Peinture plafond séjour » (739,20 € TTC). Consultez et validez en 20 s : ${config.baseUrl}/s/${av3.token}`, 'avenant', 'demo', 'simulated');
    run('INSERT INTO sms_log (company_id,to_phone,body,kind,provider,status) VALUES (?,?,?,?,?,?)', cid, '+33600000000', `Karim (chef de chantier) a déclaré un extra chez Atelier Durand Architectes : « Spots supplémentaires open space ». Validez le prix en 1 clic : ${config.baseUrl}/app#/edit/${id4}`, 'notif', 'demo', 'simulated');
    return uid;
  });
}

function createSession(res, userId) {
  const t = token(32);
  run('INSERT INTO sessions (token, user_id, expires_at) VALUES (?,?,?)', t, userId, Date.now() + SESSION_DAYS * 86400000);
  res.setHeader('Set-Cookie', `ef_sess=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${config.baseUrl.startsWith('https') ? '; Secure' : ''}`);
}

// ===================== Routes =====================
const routes = [];
const route = (method, pattern, auth, handler) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), auth, handler });

// ---------- Auth ----------
route('POST', '/api/auth/signup', null, async (req, res) => {
  const b = await readJson(req);
  if (!rateLimit('signup:' + clientIp(req), 10, 3600000)) fail(429, 'Trop de tentatives, réessayez plus tard.');
  const email = str(b.email, 120).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(400, 'Email invalide');
  if (str(b.password, 200).length < 8) fail(400, 'Mot de passe : 8 caractères minimum');
  if (!str(b.company)) fail(400, 'Nom de l’entreprise requis');
  if (!b.accept_terms) fail(400, 'Vous devez accepter les CGU, les CGV et l’accord RGPD (DPA) pour créer un compte.');
  if (one('SELECT id FROM users WHERE email = ?', email)) fail(409, 'Un compte existe déjà avec cet email');
  const phone = normalizePhone(b.phone);
  const siret = normalizeSiret(b.siret);
  if (siret === null) fail(400, 'SIRET invalide : saisissez exactement 14 chiffres (ex : 912 345 678 00019).');
  const address = str(b.address, 200);
  const legalForm = str(b.legal_form, 40);
  const insurance = str(b.insurance, 240);
  const vatExempt = b.vat_exempt ? 1 : 0;
  const uid = tx(() => {
    const c = run('INSERT INTO companies (name, siret, address, legal_form, insurance, vat_exempt, phone, email, sector, sms_sender, terms_accepted_at, terms_version) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      str(b.company, 120), siret, address, legalForm, insurance, vatExempt, phone, email, str(b.sector, 20) || 'btp', cleanSender(b.company), new Date().toISOString(), '2026-12');
    return Number(run("INSERT INTO users (company_id, name, email, phone, pass_hash, role) VALUES (?,?,?,?,?, 'owner')", Number(c.lastInsertRowid), str(b.name, 120) || 'Gérant', email, phone, hashPassword(b.password)).lastInsertRowid);
  });
  createSession(res, uid);
  send(res, 201, { ok: true });
});

route('POST', '/api/auth/login', null, async (req, res) => {
  const b = await readJson(req);
  if (!rateLimit('login:' + clientIp(req), 20, 900000)) fail(429, 'Trop de tentatives, réessayez dans 15 minutes.');
  const u = one("SELECT * FROM users WHERE email = ? AND role = 'owner' AND active = 1", str(b.email, 120).toLowerCase());
  if (!u || !verifyPassword(String(b.password || ''), u.pass_hash)) fail(401, 'Email ou mot de passe incorrect');
  createSession(res, u.id);
  send(res, 200, { ok: true });
});

route('POST', '/api/auth/demo', null, async (req, res) => {
  if (!rateLimit('demo:' + clientIp(req), 30, 3600000)) fail(429, 'Trop de démos créées, réessayez plus tard.');
  createSession(res, seedDemo());
  send(res, 201, { ok: true });
});

route('POST', '/api/auth/logout', null, async (req, res) => {
  const t = cookies(req).ef_sess; if (t) run('DELETE FROM sessions WHERE token = ?', t);
  res.setHeader('Set-Cookie', 'ef_sess=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  send(res, 200, { ok: true });
});

route('GET', '/api/me', 'owner', async (req, res, { user }) => {
  const c = company(user.company_id);
  send(res, 200, {
    user: { id: user.id, name: user.name, email: user.email },
    company: { ...c, seq: undefined },
    trial: trialInfo(c),
    limits: planLimits(c),
    usage: planUsage(c),
    modes: { sms: config.smsProvider, payments: config.payLive ? 'stripe' : 'demo', ai: config.aiProvider, stt: config.sttProvider },
  });
});

// ---------- Tableau de bord ----------
route('GET', '/api/dashboard', 'owner', async (req, res, { user }) => {
  const cid = user.company_id;
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const ms = monthStart.toISOString();
  const s = one(`SELECT
      COALESCE(SUM(CASE WHEN status IN ('signed','paid') AND signed_at >= ? THEN total_ttc END),0) secured_month,
      COALESCE(SUM(CASE WHEN status IN ('signed','paid') THEN total_ttc END),0) secured_total,
      COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN paid_amount END),0) collected,
      COALESCE(SUM(CASE WHEN status IN ('sent','viewed') THEN total_ttc END),0) pending_amount,
      COUNT(CASE WHEN status IN ('sent','viewed') THEN 1 END) pending_count,
      COUNT(CASE WHEN status = 'to_validate' THEN 1 END) to_validate,
      COUNT(CASE WHEN status IN ('signed','paid') THEN 1 END) signed_count,
      COUNT(CASE WHEN status IN ('refused','expired') THEN 1 END) lost_count,
      COUNT(CASE WHEN status IN ('signed','paid') AND invoiced_at = '' THEN 1 END) not_invoiced,
      COALESCE(SUM(CASE WHEN status IN ('signed','paid') AND invoiced_at = '' THEN total_ht END),0) not_invoiced_ht,
      COALESCE(SUM(CASE WHEN status IN ('signed','paid') THEN delay_days END),0) delay_days_protected
    FROM avenants WHERE company_id = ?`, ms, cid);
  const decided = s.signed_count + s.lost_count;
  const avs = all("SELECT * FROM avenants WHERE company_id = ? AND status != 'cancelled' ORDER BY id DESC LIMIT 200", cid).map((a) => serializeAvenant(a));
  const sms = config.smsProvider === 'demo' ? all('SELECT to_phone, body, kind, at FROM sms_log WHERE company_id = ? ORDER BY id DESC LIMIT 15', cid) : [];
  const onboarding = {
    catalog: one('SELECT COUNT(*) n FROM catalog WHERE company_id = ?', cid).n,
    clients: one('SELECT COUNT(*) n FROM clients WHERE company_id = ?', cid).n,
    avenants: one('SELECT COUNT(*) n FROM avenants WHERE company_id = ?', cid).n,
  };
  const planCost = { solo: 7900, team: 14900, enterprise: 29900 }[company(cid).plan] || 14900;
  send(res, 200, { stats: { ...s, sign_rate: decided ? Math.round(s.signed_count * 100 / decided) : null, roi: Math.round(s.secured_month / planCost * 10) / 10 }, onboarding, avenants: avs, sms });
});

// ---------- Clients ----------
route('GET', '/api/clients', 'owner', async (req, res, { user }) => send(res, 200, all('SELECT * FROM clients WHERE company_id = ? ORDER BY name', user.company_id)));

function createClient(companyId, b) {
  const phone = normalizePhone(b.phone);
  if (!str(b.name)) fail(400, 'Nom du client requis');
  if (!phone) fail(400, 'Numéro de mobile du client invalide (ex : 06 12 34 56 78)');
  const r = run('INSERT INTO clients (company_id, name, phone, email, kind, project, base_quote_ref) VALUES (?,?,?,?,?,?,?)',
    companyId, str(b.name, 120), phone, str(b.email, 120), b.kind === 'b2b' ? 'b2b' : 'b2c', str(b.project, 200), str(b.base_quote_ref, 60));
  return one('SELECT * FROM clients WHERE id = ?', Number(r.lastInsertRowid));
}
route('POST', '/api/clients', 'owner', async (req, res, { user }) => send(res, 201, createClient(user.company_id, await readJson(req))));
route('PUT', '/api/clients/:id', 'owner', async (req, res, { user, params }) => {
  const b = await readJson(req);
  const c = one('SELECT * FROM clients WHERE id = ? AND company_id = ?', Number(params.id), user.company_id);
  if (!c) fail(404, 'Client introuvable');
  const phone = normalizePhone(b.phone) || c.phone;
  run('UPDATE clients SET name=?, phone=?, email=?, kind=?, project=?, base_quote_ref=? WHERE id=?', str(b.name, 120) || c.name, phone, str(b.email, 120), b.kind === 'b2b' ? 'b2b' : 'b2c', str(b.project, 200), str(b.base_quote_ref, 60), c.id);
  send(res, 200, one('SELECT * FROM clients WHERE id = ?', c.id));
});

// ---------- Catalogue ----------
route('GET', '/api/catalog', 'owner', async (req, res, { user }) => send(res, 200, all('SELECT * FROM catalog WHERE company_id = ? ORDER BY label', user.company_id)));
route('POST', '/api/catalog', 'owner', async (req, res, { user }) => {
  const b = await readJson(req);
  if (!str(b.label)) fail(400, 'Libellé requis');
  const price = Math.round(Number(String(b.unit_price).replace(',', '.')) * 100);
  if (!(price > 0)) fail(400, 'Prix HT invalide');
  const label = str(b.label, 120);
  const kw = str(b.keywords, 200).toLowerCase() || label.toLowerCase();
  run('INSERT INTO catalog (company_id,label,unit,unit_price,keywords,ref) VALUES (?,?,?,?,?,?)', user.company_id, label, str(b.unit, 12) || 'u', price, kw, str(b.ref, 40));
  send(res, 201, { ok: true });
});
route('POST', '/api/catalog/import', 'owner', async (req, res, { user }) => {
  const b = await readJson(req);
  if (!Array.isArray(b.items)) fail(400, 'Liste d’articles invalide');
  if (b.items.length > 2000) fail(400, 'Maximum 2 000 articles par import.');
  let imported = 0; let skipped = 0;
  tx(() => {
    if (b.replace) run('DELETE FROM catalog WHERE company_id = ?', user.company_id);
    for (const raw of b.items) {
      const label = str(raw?.label, 140);
      const num = typeof raw?.unit_price === 'number' ? raw.unit_price : Number(String(raw?.unit_price ?? '').replace(/[^\d.,-]/g, '').replace(',', '.'));
      const price = raw?.in_cents ? Math.round(num) : Math.round(num * 100);
      if (!label || !(price > 0) || price > 100_000_000) { skipped++; continue; }
      const unit = str(raw?.unit, 12) || 'u';
      const ref = str(raw?.ref, 40);
      const kw = str(raw?.keywords, 220).toLowerCase() || [label, ref].filter(Boolean).join(', ').toLowerCase();
      run('INSERT INTO catalog (company_id,label,unit,unit_price,keywords,ref) VALUES (?,?,?,?,?,?)', user.company_id, label, unit, price, kw, ref);
      imported++;
    }
  });
  if (!imported) fail(400, 'Aucun article valide trouvé (vérifiez qu’il y a une désignation et un prix HT > 0).');
  send(res, 201, { ok: true, imported, skipped });
});
route('DELETE', '/api/catalog/:id', 'owner', async (req, res, { user, params }) => { run('DELETE FROM catalog WHERE id = ? AND company_id = ?', Number(params.id), user.company_id); send(res, 200, { ok: true }); });

// ---------- Équipe terrain ----------
route('GET', '/api/team', 'owner', async (req, res, { user }) => send(res, 200, all("SELECT id, name, phone, field_token FROM users WHERE company_id = ? AND role = 'field' AND active = 1 ORDER BY name", user.company_id).map((u) => ({ ...u, link: `${config.baseUrl}/t/${u.field_token}`, field_token: undefined }))));
route('POST', '/api/team', 'owner', async (req, res, { user }) => {
  const b = await readJson(req);
  if (!str(b.name)) fail(400, 'Nom requis');
  const c = company(user.company_id);
  const limits = planLimits(c);
  if (limits.maxUsers) {
    const active = one('SELECT COUNT(*) n FROM users WHERE company_id = ? AND active = 1', c.id).n;
    if (active >= limits.maxUsers) fail(402, `Le plan ${limits.label} est limité à ${limits.maxUsers} utilisateurs (vous + ${limits.maxUsers - 1} accès terrain). Passez au plan Équipe pour une équipe illimitée.`);
  }
  run("INSERT INTO users (company_id, name, phone, role, field_token) VALUES (?,?,?, 'field', ?)", user.company_id, str(b.name, 80), normalizePhone(b.phone), token(18));
  send(res, 201, { ok: true });
});
route('POST', '/api/team/:id/send-link', 'owner', async (req, res, { user, params }) => {
  const u = one("SELECT * FROM users WHERE id = ? AND company_id = ? AND role = 'field' AND active = 1", Number(params.id), user.company_id);
  if (!u) fail(404, 'Membre introuvable');
  if (!u.phone) fail(400, 'Ajoutez un numéro de mobile à ce membre');
  const c = company(user.company_id);
  await sendSms(c.id, u.phone, `${c.name} : voici votre accès ExtraFlow terrain (à garder en favori, aucun mot de passe) : ${config.baseUrl}/t/${u.field_token}`, 'team');
  send(res, 200, { ok: true });
});
route('DELETE', '/api/team/:id', 'owner', async (req, res, { user, params }) => {
  run("UPDATE users SET active = 0, field_token = ? WHERE id = ? AND company_id = ? AND role = 'field'", 'revoked-' + token(12), Number(params.id), user.company_id);
  send(res, 200, { ok: true });
});

// ---------- Réglages ----------
route('PUT', '/api/company', 'owner', async (req, res, { user }) => {
  const b = await readJson(req);
  const c = company(user.company_id);
  const limits = planLimits(c);
  const cents = (v, d) => { const n = Math.round(Number(String(v).replace(',', '.')) * 100); return n > 0 ? n : d; };
  const webhookProvided = b.webhook_url !== undefined;
  const webhook = webhookProvided ? str(b.webhook_url, 300) : (c.webhook_url || '');
  if (webhook && !/^https:\/\//.test(webhook)) fail(400, 'Le webhook doit commencer par https://');
  if (webhookProvided && webhook && webhook !== (c.webhook_url || '') && !limits.webhook) {
    fail(402, 'Le webhook de facturation nécessite le plan Équipe ou supérieur.');
  }
  const webhookVal = limits.webhook ? webhook : (webhookProvided && webhook === '' ? '' : (c.webhook_url || ''));
  const color = (limits.branding && /^#[0-9a-fA-F]{6}$/.test(b.brand_color)) ? b.brand_color : c.brand_color;
  const sender = limits.branding ? (b.sms_sender !== undefined ? cleanSender(b.sms_sender) : c.sms_sender) : c.sms_sender;
  const fieldCanSend = limits.twoStep ? (b.field_can_send ? 1 : 0) : c.field_can_send;
  const remindAfter = limits.autoRemind ? Math.min(1440, Math.max(30, Number(b.remind_after_min) || c.remind_after_min)) : c.remind_after_min;
  const siret = b.siret !== undefined ? normalizeSiret(b.siret) : c.siret;
  if (siret === null) fail(400, 'SIRET invalide : saisissez exactement 14 chiffres.');
  const legalForm = b.legal_form !== undefined ? str(b.legal_form, 40) : (c.legal_form || '');
  const vatExempt = b.vat_exempt !== undefined ? (b.vat_exempt ? 1 : 0) : (c.vat_exempt ? 1 : 0);
  run(`UPDATE companies SET name=?, siret=?, legal_form=?, vat_exempt=?, address=?, phone=?, iban=?, bic=?, brand_color=?, sms_sender=?, deposit_threshold=?, deposit_pct=?, card_cap=?, field_can_send=?, remind_after_min=?, webhook_url=?, mediator=?, insurance=? WHERE id=?`,
    str(b.name, 120) || c.name, siret, legalForm, vatExempt, str(b.address, 200), normalizePhone(b.phone) || '', str(b.iban, 40).toUpperCase(), str(b.bic, 15).toUpperCase(), color,
    sender, cents(b.deposit_threshold, c.deposit_threshold), Math.min(100, Math.max(10, Number(b.deposit_pct) || c.deposit_pct)),
    cents(b.card_cap, c.card_cap), fieldCanSend, remindAfter, webhookVal, str(b.mediator, 240), str(b.insurance, 240), c.id);
  send(res, 200, { ok: true });
});

// ---------- RGPD : portabilité (art. 20) & effacement (art. 17) ----------
route('GET', '/api/account/export', 'owner', async (req, res, { user }) => {
  const cid = user.company_id;
  const payload = {
    exported_at: new Date().toISOString(),
    company: company(cid),
    users: all('SELECT id, name, email, phone, role, active, created_at FROM users WHERE company_id = ?', cid),
    clients: all('SELECT * FROM clients WHERE company_id = ?', cid),
    catalog: all('SELECT * FROM catalog WHERE company_id = ?', cid),
    avenants: all('SELECT * FROM avenants WHERE company_id = ?', cid).map((a) => ({ ...a, otp_hash: undefined, lines: JSON.parse(a.lines_json || '[]') })),
    events: all('SELECT e.* FROM events e JOIN avenants a ON a.id = e.avenant_id WHERE a.company_id = ? ORDER BY e.id', cid),
  };
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="extraflow-mes-donnees.json"', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload, null, 2));
});
route('DELETE', '/api/account', 'owner', async (req, res, { user }) => {
  const b = await readJson(req);
  const c = company(user.company_id);
  if (str(b.confirm, 20).toUpperCase() !== 'SUPPRIMER') fail(400, 'Tapez exactement SUPPRIMER pour confirmer.');
  if (!c.is_demo && !verifyPassword(String(b.password || ''), user.pass_hash)) fail(401, 'Mot de passe incorrect.');
  tx(() => {
    run('DELETE FROM sms_log WHERE company_id = ?', c.id);
    run('DELETE FROM companies WHERE id = ?', c.id);
  });
  res.setHeader('Set-Cookie', 'ef_sess=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  send(res, 200, { ok: true });
});

// ---------- IA ----------
async function parseHandler(req, res, companyId) {
  const b = await readJson(req);
  if (!rateLimit('ai:' + companyId, 60, 3600000)) fail(429, 'Limite d’analyses atteinte pour cette heure.');
  if (!str(b.text, 3000)) fail(400, 'Dictez ou écrivez la demande du client');
  const cat = all('SELECT id, label, ref, unit, unit_price, keywords FROM catalog WHERE company_id = ?', companyId);
  const co = company(companyId);
  const defaultVat = co.vat_exempt ? 0 : b.vat_rate;
  const out = await aiParse(str(b.text, 3000), cat, co.sector, { docType: b.doc_type, vatRate: defaultVat, clientKind: b.client_kind });
  const t = computeTotals(out.lines, co.vat_exempt ? 0 : (out.vat_rate ?? b.vat_rate ?? 20));
  const rawLines = Array.isArray(out.lines) ? out.lines.filter((l) => String(l?.label || '').trim()) : [];
  const enriched = t.lines.map((l, i) => (rawLines[i]?.candidates?.length > 1 ? { ...l, candidates: rawLines[i].candidates } : l));
  send(res, 200, { title: str(out.title, 120), description: str(out.description, 2000), delay_days: Math.max(0, Math.min(365, Math.round(Number(out.delay_days) || 0))), vat_rate: t.vat_rate, lines: enriched, engine: out.engine });
}
route('POST', '/api/ai/parse', 'owner', async (req, res, { user }) => parseHandler(req, res, user.company_id));
route('POST', '/api/field/ai/parse', 'field', async (req, res, { user }) => parseHandler(req, res, user.company_id));

async function transcribeHandler(req, res, bucketKey, limitPerHour) {
  if (!rateLimit(bucketKey, limitPerHour, 3600000)) fail(429, 'Limite de dictées atteinte pour cette heure.');
  const b = await readJson(req);
  if (!b.audio) fail(400, 'Aucun audio reçu.');
  try {
    const out = await aiTranscribe(b.audio, b.mimeType);
    if (out.unavailable) fail(501, 'Transcription serveur non configurée (utilisez le micro du navigateur ou ajoutez GROQ_API_KEY / GEMINI_API_KEY).');
    if (out.empty || !out.text) fail(400, 'Aucune parole détectée. Parlez un peu plus près du micro et réessayez.');
    send(res, 200, { text: out.text, provider: out.provider });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    console.warn('Transcription échec:', e.message);
    fail(502, 'Erreur de transcription vocale : ' + e.message.slice(0, 120));
  }
}
route('POST', '/api/ai/transcribe', 'owner', async (req, res, { user }) => transcribeHandler(req, res, 'stt:' + user.company_id, 60));
route('POST', '/api/field/ai/transcribe', 'field', async (req, res, { user }) => transcribeHandler(req, res, 'stt:' + user.company_id, 60));

const DEMO_CATALOG = [
  { label: 'Prise électrique encastrée', unit: 'u', unit_price: 6500, keywords: 'prise,prises,rj45' },
  { label: 'Saignée + rebouchage', unit: 'ml', unit_price: 3500, keywords: 'saignée,saignee,saignées' },
  { label: 'Spot LED encastré', unit: 'u', unit_price: 9000, keywords: 'spot,spots,point lumineux,luminaire' },
  { label: 'Peinture murs (2 couches)', unit: 'm²', unit_price: 2800, keywords: 'peinture,peindre,plafond' },
  { label: 'Carrelage grand format (plus-value)', unit: 'm²', unit_price: 2200, keywords: 'carrelage,faïence' },
  { label: 'Traduction page', unit: 'u', unit_price: 28000, keywords: 'traduction,anglaise,anglais' },
  { label: 'Page web supplémentaire', unit: 'u', unit_price: 45000, keywords: 'page,pages,landing' },
  { label: 'Disque + plaquettes arrière', unit: 'u', unit_price: 18000, keywords: 'disque,disques,plaquette,plaquettes,frein' },
  { label: 'Couverts supplémentaires', unit: 'pers.', unit_price: 6800, keywords: 'couvert,couverts,invité,invités,personne,personnes' },
  { label: 'Heure DJ supplémentaire', unit: 'h', unit_price: 25000, keywords: 'dj,sonorisation' },
  { label: 'Main d’œuvre', unit: 'h', unit_price: 6000, keywords: 'heure,heures,main d' },
];
route('POST', '/api/demo/parse', null, async (req, res) => {
  if (!rateLimit('demoparse:' + clientIp(req), 90, 3600000)) fail(429, 'Trop de requêtes, réessayez dans un instant.');
  const b = await readJson(req);
  const text = str(b.text, 500);
  if (!text) fail(400, 'Dictez ou écrivez une demande');
  const sector = str(b.sector, 20);
  const docType = b.doc_type === 'devis' ? 'devis' : 'avenant';
  const vatOverride = (b.vat_rate != null && b.vat_rate !== '') ? Number(b.vat_rate) : undefined;
  const clientKind = b.client_kind || (['agence', 'garage', 'event'].includes(sector) ? 'b2b' : 'b2c');
  const out = await aiParse(text, DEMO_CATALOG, sector, { docType, vatRate: vatOverride, clientKind, checkAmbiguity: false });
  const t = computeTotals(out.lines, out.vat_rate ?? vatOverride ?? 20);
  send(res, 200, { title: str(out.title, 120), description: str(out.description, 2000), delay_days: out.delay_days || 0, engine: out.engine, ...t });
});
route('POST', '/api/demo/transcribe', null, async (req, res) => transcribeHandler(req, res, 'demostt:' + clientIp(req), 20));

// ---------- Avenants (pro) ----------
function avenantFields(b) {
  const t = computeTotals(b.lines, b.vat_rate);
  const photo = typeof b.photo === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(b.photo) && b.photo.length < 3_000_000 ? b.photo : '';
  const contract_mode = ['distance', 'off_premises', 'urgent'].includes(b.contract_mode) ? b.contract_mode : 'distance';
  const doc_type = b.doc_type === 'devis' ? 'devis' : 'avenant';
  return {
    doc_type,
    title: str(b.title, 120) || (t.lines[0]?.label || 'Travaux supplémentaires').slice(0, 120),
    description: str(b.description, 2000), transcript: str(b.transcript, 3000), photo, contract_mode,
    ai_assisted: b.ai_assisted ? 1 : 0,
    delay_days: Math.max(0, Math.min(365, Math.round(Number(b.delay_days) || 0))), ...t,
  };
}
function insertAvenant(companyId, userId, clientId, f, status) {
  const client = one('SELECT id FROM clients WHERE id = ? AND company_id = ?', Number(clientId), companyId);
  if (!client) fail(400, 'Choisissez un client');
  const r = run(`INSERT INTO avenants (company_id, client_id, created_by, number, doc_type, title, description, transcript, lines_json, vat_rate, total_ht, total_ttc, delay_days, photo, contract_mode, ai_assisted, status, token)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, companyId, client.id, userId, nextNumber(companyId, f.doc_type), f.doc_type, f.title, f.description, f.transcript, JSON.stringify(f.lines), f.vat_rate, f.total_ht, f.total_ttc, f.delay_days, f.photo, f.contract_mode, f.ai_assisted, status, token(18));
  const id = Number(r.lastInsertRowid);
  event(id, 'created', status === 'to_validate' ? 'Déclaré depuis le terrain — en attente de validation du prix' : (f.ai_assisted ? 'Créé (pré-remplissage assisté par IA, validé par le pro)' : 'Créé'));
  return one('SELECT * FROM avenants WHERE id = ?', id);
}

route('POST', '/api/avenants', 'owner', async (req, res, { user }) => {
  const b = await readJson(req);
  let av = insertAvenant(user.company_id, user.id, b.client_id, avenantFields(b), 'draft');
  if (b.send) av = await sendAvenant(av, clientIp(req));
  send(res, 201, serializeAvenant(av, { full: true }));
});
route('GET', '/api/avenants/:id', 'owner', async (req, res, { user, params }) => send(res, 200, serializeAvenant(getAvenantFor(user, params.id), { full: true })));
route('PUT', '/api/avenants/:id', 'owner', async (req, res, { user, params }) => {
  const av = getAvenantFor(user, params.id);
  if (!['draft', 'to_validate'].includes(av.status)) fail(409, 'Un avenant envoyé est verrouillé (preuve). Annulez-le et créez-en un nouveau.');
  const b = await readJson(req);
  const f = avenantFields({ ...b, doc_type: b.doc_type || av.doc_type, photo: b.photo === undefined ? av.photo : b.photo, contract_mode: b.contract_mode || av.contract_mode, ai_assisted: b.ai_assisted ?? av.ai_assisted });
  run('UPDATE avenants SET doc_type=?, title=?, description=?, lines_json=?, vat_rate=?, total_ht=?, total_ttc=?, delay_days=?, photo=?, contract_mode=?, ai_assisted=? WHERE id=?', f.doc_type, f.title, f.description, JSON.stringify(f.lines), f.vat_rate, f.total_ht, f.total_ttc, f.delay_days, f.photo, f.contract_mode, f.ai_assisted, av.id);
  event(av.id, 'edited', 'Prix / contenu validé par le bureau');
  let updated = one('SELECT * FROM avenants WHERE id = ?', av.id);
  if (b.send) updated = await sendAvenant(updated, clientIp(req));
  send(res, 200, serializeAvenant(updated, { full: true }));
});
route('POST', '/api/avenants/:id/send', 'owner', async (req, res, { user, params }) => send(res, 200, serializeAvenant(await sendAvenant(getAvenantFor(user, params.id), clientIp(req)), { full: true })));
route('POST', '/api/avenants/:id/remind', 'owner', async (req, res, { user, params }) => {
  const av = getAvenantFor(user, params.id);
  if (!['sent', 'viewed'].includes(av.status)) fail(409, 'Relance impossible pour ce statut');
  if (!rateLimit('remind:' + av.id, 3, 3600000)) fail(429, 'Pas plus de 3 relances par heure');
  const c = company(av.company_id); const cl = one('SELECT * FROM clients WHERE id = ?', av.client_id);
  await sendSms(c.id, cl.phone, `${c.sms_sender || c.name} : rappel — votre validation est attendue pour « ${av.title.slice(0, 50)} » (${euros(av.total_ttc)} TTC) : ${config.baseUrl}/s/${av.token}`, 'reminder');
  run('UPDATE avenants SET reminders_sent = reminders_sent + 1, last_reminder_at = ? WHERE id = ?', Date.now(), av.id);
  event(av.id, 'reminder', 'Relance SMS manuelle');
  send(res, 200, { ok: true });
});
route('POST', '/api/avenants/:id/invoiced', 'owner', async (req, res, { user, params }) => {
  const av = getAvenantFor(user, params.id);
  if (!['signed', 'paid'].includes(av.status)) fail(409, 'Seul un avenant signé peut être facturé');
  run("UPDATE avenants SET invoiced_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?", av.id);
  event(av.id, 'invoiced', 'Reporté sur la facture');
  send(res, 200, { ok: true });
});
route('POST', '/api/avenants/:id/transfer-received', 'owner', async (req, res, { user, params }) => {
  const av = getAvenantFor(user, params.id);
  if (!['signed', 'paid'].includes(av.status)) fail(409, 'Avenant non signé');
  await markPaid(av, av.deposit_amount || av.total_ttc, 'transfer', av.number, clientIp(req));
  send(res, 200, { ok: true });
});
route('POST', '/api/avenants/:id/cancel', 'owner', async (req, res, { user, params }) => {
  const av = getAvenantFor(user, params.id);
  if (['signed', 'paid'].includes(av.status)) fail(409, 'Un avenant signé ne peut pas être annulé');
  run("UPDATE avenants SET status = 'cancelled' WHERE id = ?", av.id);
  event(av.id, 'cancelled', 'Annulé par le bureau');
  send(res, 200, { ok: true });
});

route('GET', '/api/export.csv', 'owner', async (req, res, { user }) => {
  const rows = all(`SELECT a.*, c.name client_name, c.project FROM avenants a JOIN clients c ON c.id = a.client_id WHERE a.company_id = ? AND a.status IN ('signed','paid') ORDER BY a.id`, user.company_id);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const num = (c) => (c / 100).toFixed(2).replace('.', ',');
  const lines = [['Numéro', 'Signé le', 'Client', 'Projet', 'Objet', 'Total HT', 'TVA %', 'Total TTC', 'Acompte', 'Encaissé', 'Statut', 'Facturé le', 'Empreinte SHA-256'].map(esc).join(';')];
  for (const r of rows) lines.push([r.number, r.signed_at, r.client_name, r.project, r.title, num(r.total_ht), r.vat_rate, num(r.total_ttc), num(r.deposit_amount), num(r.paid_amount), r.status, r.invoiced_at, r.proof_hash].map(esc).join(';'));
  res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="extraflow-avenants-signes.csv"' });
  res.end('\uFEFF' + lines.join('\r\n'));
});

// ---------- Abonnement & Stripe Connect ----------
route('POST', '/api/billing/upgrade', 'owner', async (req, res, { user }) => {
  const b = await readJson(req).catch(() => ({}));
  const c = company(user.company_id);
  const plan = ['solo', 'team', 'enterprise'].includes(b.plan) ? b.plan : 'team';
  const cycle = b.cycle === 'annual' ? 'annual' : 'monthly';
  if (!config.payLive) {
    run('UPDATE companies SET plan = ? WHERE id = ?', plan, c.id);
    return send(res, 200, { ok: true, simulated: true, plan, label: PLANS[plan].label });
  }
  const keys = PRICE_ENV[plan][cycle];
  const priceId = keys.map((k) => process.env[k]).find(Boolean);
  if (!priceId) fail(500, `${keys[0]} manquant dans la configuration`);
  const s = await stripe('POST', '/checkout/sessions', {
    mode: 'subscription', 'line_items[0][price]': priceId, 'line_items[0][quantity]': 1,
    customer_email: user.email, client_reference_id: String(c.id),
    'metadata[plan]': plan, 'metadata[cycle]': cycle,
    success_url: `${config.baseUrl}/app#/settings?upgraded=1`, cancel_url: `${config.baseUrl}/app#/settings#billing`,
  });
  send(res, 200, { url: s.url });
});
route('POST', '/api/stripe/connect', 'owner', async (req, res, { user }) => {
  if (!config.payLive) fail(400, 'Paiements en mode démo : ajoutez STRIPE_SECRET_KEY dans .env pour activer l’encaissement réel.');
  const c = company(user.company_id);
  let acct = c.stripe_account_id;
  if (!acct) {
    acct = (await stripe('POST', '/accounts', { type: 'express', country: 'FR', email: c.email, 'capabilities[card_payments][requested]': true, 'capabilities[transfers][requested]': true, business_profile: { name: c.name } })).id;
    run('UPDATE companies SET stripe_account_id = ? WHERE id = ?', acct, c.id);
  }
  const link = await stripe('POST', '/account_links', { account: acct, type: 'account_onboarding', refresh_url: `${config.baseUrl}/app#/settings`, return_url: `${config.baseUrl}/app#/settings` });
  send(res, 200, { url: link.url });
});

// ---------- Terrain (lien magique, sans mot de passe) ----------
route('GET', '/api/field/me', 'field', async (req, res, { user }) => {
  const c = company(user.company_id);
  const limits = planLimits(c);
  send(res, 200, {
    user: { name: user.name },
    company: { name: c.name, brand_color: limits.branding ? c.brand_color : '#0e9f6e', field_can_send: !limits.twoStep || !!c.field_can_send, is_demo: !!c.is_demo, plan: c.plan },
    limits,
    usage: planUsage(c),
    stt: config.sttProvider,
    clients: all('SELECT id, name, kind, project FROM clients WHERE company_id = ? ORDER BY id DESC', c.id),
    recent: all("SELECT number, title, status, total_ttc, created_at FROM avenants WHERE created_by = ? ORDER BY id DESC LIMIT 8", user.id),
  });
});
route('POST', '/api/field/clients', 'field', async (req, res, { user }) => send(res, 201, createClient(user.company_id, await readJson(req))));
route('POST', '/api/field/avenants', 'field', async (req, res, { user }) => {
  const b = await readJson(req);
  const c = company(user.company_id);
  const limits = planLimits(c);
  const f = avenantFields(b);
  if (!limits.twoStep) {
    if (b.send && f.total_ht <= 0) fail(400, 'Fixez un prix pour envoyer directement, ou passez au plan Équipe pour la validation par le bureau (mode 2 temps).');
    let av = insertAvenant(c.id, user.id, b.client_id, f, 'draft');
    if (b.send) av = await sendAvenant(av, clientIp(req));
    return send(res, 201, { ok: true, status: av.status, number: av.number });
  }
  const direct = c.field_can_send && b.send && f.total_ht > 0;
  let av = insertAvenant(c.id, user.id, b.client_id, f, direct ? 'draft' : 'to_validate');
  if (direct) av = await sendAvenant(av, clientIp(req));
  else {
    const cl = one('SELECT name FROM clients WHERE id = ?', av.client_id);
    const notify = c.phone || owner(c.id)?.phone;
    if (notify) await sendSms(c.id, notify, `🔔 ${user.name} a déclaré un extra chez ${cl.name} : « ${av.title.slice(0, 50)} ». Validez le prix et envoyez en 1 clic : ${config.baseUrl}/app#/avenant/${av.id}`, 'notif');
  }
  send(res, 201, { ok: true, status: av.status, number: av.number });
});

// ---------- Client final (lien SMS magique) ----------
function signContext(params) {
  const av = one('SELECT * FROM avenants WHERE token = ?', params.token);
  if (!av || ['draft', 'to_validate'].includes(av.status)) fail(404, 'Lien invalide ou expiré');
  if (av.status === 'cancelled') fail(410, 'Cette demande a été annulée par le professionnel.');
  return { av, c: company(av.company_id), cl: one('SELECT * FROM clients WHERE id = ?', av.client_id) };
}
route('GET', '/api/sign/:token', null, async (req, res, { params }) => {
  const { av, c, cl } = signContext(params);
  if (av.status === 'sent') { run("UPDATE avenants SET status = 'viewed', viewed_at = ? WHERE id = ?", Date.now(), av.id); event(av.id, 'viewed', 'Ouvert par le client', clientIp(req)); av.status = 'viewed'; }
  const plan = av.deposit_amount ? { amount: av.deposit_amount, pct: Math.round(av.deposit_amount * 100 / av.total_ttc), mode: av.deposit_amount >= av.total_ttc ? 'full' : 'deposit' } : depositPlan(c, av.total_ttc);
  const payLocked = cl.kind === 'b2c' && av.contract_mode === 'off_premises' && av.pay_unlock_at > Date.now();
  send(res, 200, {
    number: av.number, doc_type: av.doc_type || 'avenant', title: av.title, description: av.description, lines: JSON.parse(av.lines_json), vat_rate: av.vat_rate,
    total_ht: av.total_ht, total_ttc: av.total_ttc, delay_days: av.delay_days, photo: av.photo, status: av.status,
    contract_mode: av.contract_mode || 'distance', pay_unlock_at: av.pay_unlock_at || 0, pay_locked: payLocked,
    signed_at: av.signed_at, signer_name: av.signer_name, payment_status: av.payment_status, paid_amount: av.paid_amount,
    created_at: av.created_at, doc_hash: av.doc_hash, plan,
    company: { name: c.name, siret: c.siret, legal_form: c.legal_form || '', address: c.address, email: c.email, brand_color: planLimits(c).branding ? c.brand_color : '#0e9f6e', iban: c.iban, bic: c.bic, mediator: c.mediator, insurance: c.insurance },
    client: { name: cl.name, kind: cl.kind, project: cl.project, base_quote_ref: cl.base_quote_ref, phone_masked: maskPhone(cl.phone) },
    payments: config.payLive ? 'stripe' : 'demo', card_enabled: !config.payLive || !!c.stripe_account_id, sms_demo: config.smsProvider === 'demo',
  });
});
route('POST', '/api/sign/:token/otp', null, async (req, res, { params }) => {
  const { av, c, cl } = signContext(params);
  if (!['sent', 'viewed'].includes(av.status)) fail(409, 'Cette demande n’est plus en attente de signature');
  if (!rateLimit('otp:' + av.id, 4, 600000)) fail(429, 'Trop de codes demandés. Patientez 10 minutes.');
  const code = String(Math.floor(100000 + Math.random() * 900000));
  run('UPDATE avenants SET otp_hash = ?, otp_expires = ?, otp_attempts = 0 WHERE id = ?', sha256(code + av.token), Date.now() + 600000, av.id);
  await sendSms(c.id, cl.phone, `${code} est votre code de signature pour ${av.number} (${c.name}). Valable 10 min. Ne le communiquez à personne.`, 'otp');
  event(av.id, 'otp_sent', `Code envoyé au ${maskPhone(cl.phone)}`, clientIp(req));
  send(res, 200, { ok: true, phone: maskPhone(cl.phone), demo_code: config.smsProvider === 'demo' ? code : undefined });
});
route('POST', '/api/sign/:token/confirm', null, async (req, res, { params }) => {
  const { av, c, cl } = signContext(params);
  const b = await readJson(req);
  const ip = clientIp(req);
  if (!['sent', 'viewed'].includes(av.status)) fail(409, 'Cette demande n’est plus en attente de signature');
  if (!av.otp_hash || Date.now() > av.otp_expires) fail(400, 'Code expiré : demandez un nouveau code.');
  if (av.otp_attempts >= 5) fail(429, 'Trop d’essais : demandez un nouveau code.');
  if (!safeEqual(sha256(str(b.code, 10) + av.token), av.otp_hash)) {
    run('UPDATE avenants SET otp_attempts = otp_attempts + 1 WHERE id = ?', av.id);
    event(av.id, 'otp_failed', 'Code incorrect', ip);
    fail(400, 'Code incorrect');
  }
  const signature = String(b.signature || '');
  if (!/^data:image\/png;base64,/.test(signature) || signature.length < 1500 || signature.length > 500000) fail(400, 'Merci de signer dans le cadre');
  const name = str(b.signer_name, 120);
  if (name.length < 2) fail(400, 'Indiquez votre nom');
  if (!b.accept) fail(400, 'Vous devez accepter les travaux et leur prix');
  if (cl.kind === 'b2c' && !b.waiver) fail(400, 'Cochez la demande d’exécution immédiate pour que les travaux démarrent sans attendre 14 jours.');
  if (documentHash(av, c, cl) !== av.doc_hash) fail(409, 'Le document a été modifié depuis l’envoi. Signature bloquée par sécurité.');
  const signedAt = new Date().toISOString();
  const ua = str(req.headers['user-agent'], 300);
  const proof = sha256([av.doc_hash, sha256(signature), signedAt, ip, cl.phone, ua, name].join('|'));
  const plan = depositPlan(c, av.total_ttc);
  // Art. L221-10 Code de la consommation : aucun paiement pendant 7 jours en B2C hors établissement (sauf urgence)
  const payUnlockAt = (cl.kind === 'b2c' && av.contract_mode === 'off_premises') ? (Date.now() + 7 * 86400000) : 0;
  run(`UPDATE avenants SET status = 'signed', signed_at = ?, signer_name = ?, signature_png = ?, sign_ip = ?, sign_ua = ?, b2c_waiver = ?, proof_hash = ?, otp_verified_at = ?, otp_hash = '', deposit_amount = ?, pay_unlock_at = ? WHERE id = ?`,
    signedAt, name, signature, ip, ua, b.waiver ? 1 : 0, proof, signedAt, plan.amount, payUnlockAt, av.id);
  event(av.id, 'otp_verified', `Identité confirmée par code SMS (${maskPhone(cl.phone)})`, ip);
  if (cl.kind === 'b2c') event(av.id, 'waiver', av.contract_mode === 'urgent' ? 'Réparation urgente expressément demandée (art. L221-28 8° C. conso)' : 'Demande expresse d’exécution immédiate (art. L221-25 C. conso)', ip);
  if (payUnlockAt) event(av.id, 'pay_locked', `Acompte programmé à J+7 (art. L221-10 C. conso) — déblocage le ${new Date(payUnlockAt).toLocaleDateString('fr-FR')}`, ip);
  event(av.id, 'signed', `Signé par ${name} — preuve ${proof.slice(0, 16)}…`, ip);
  if (c.phone) await sendSms(c.id, c.phone, `✅ ExtraFlow : ${cl.name} a signé ${av.number} (${euros(av.total_ttc)} TTC). Vous pouvez réaliser les travaux.`, 'notif');
  if (planLimits(c).webhook) pushWebhook(c.webhook_url, { event: 'avenant.signed', number: av.number, client: cl.name, project: cl.project, title: av.title, lines: JSON.parse(av.lines_json), total_ht_cents: av.total_ht, vat_rate: av.vat_rate, total_ttc_cents: av.total_ttc, signed_at: signedAt, proof_hash: proof, certificate: `${config.baseUrl}/c/${av.token}` });
  send(res, 200, { ok: true });
});
route('POST', '/api/sign/:token/refuse', null, async (req, res, { params }) => {
  const { av, c, cl } = signContext(params);
  if (!['sent', 'viewed'].includes(av.status)) fail(409, 'Action impossible');
  const b = await readJson(req);
  run("UPDATE avenants SET status = 'refused', refuse_reason = ? WHERE id = ?", str(b.reason, 500), av.id);
  event(av.id, 'refused', str(b.reason, 500) || 'Refusé sans motif', clientIp(req));
  if (c.phone) await sendSms(c.id, c.phone, `❌ ExtraFlow : ${cl.name} a refusé ${av.number}. Motif : ${str(b.reason, 120) || 'non précisé'}. Ne réalisez pas ces travaux.`, 'notif');
  send(res, 200, { ok: true });
});
route('POST', '/api/sign/:token/pay', null, async (req, res, { params }) => {
  const { av, c, cl } = signContext(params);
  if (av.status !== 'signed' || av.payment_status === 'paid') fail(409, 'Rien à payer pour le moment');
  if (cl.kind === 'b2c' && av.contract_mode === 'off_premises' && av.pay_unlock_at && Date.now() < av.pay_unlock_at) {
    fail(403, `Paiement protégé par l’article L221-10 (contrat au domicile hors urgence) : aucun acompte ne peut être perçu avant le ${new Date(av.pay_unlock_at).toLocaleDateString('fr-FR')}.`);
  }
  const b = await readJson(req);
  if (b.method === 'transfer') {
    if (!c.iban) fail(400, 'Le professionnel n’a pas renseigné d’IBAN. Contactez-le directement.');
    run("UPDATE avenants SET payment_status = 'transfer_pending', payment_method = 'transfer', payment_ref = ? WHERE id = ?", av.number, av.id);
    event(av.id, 'transfer_pending', 'Le client a choisi le virement', clientIp(req));
    return send(res, 200, { iban: c.iban, bic: c.bic, holder: c.name, reference: av.number, amount: av.deposit_amount });
  }
  if (!config.payLive) return send(res, 200, { demo: true });
  // DSP2 / ACPR : en production, ne jamais encaisser sur le compte d'ExtraFlow sans Stripe Connect
  if (!c.stripe_account_id) fail(400, 'Le professionnel n’a pas encore activé l’encaissement par carte (Stripe Connect). Réglez par virement bancaire.');
  const params2 = {
    mode: 'payment', locale: 'fr',
    'line_items[0][quantity]': 1,
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': av.deposit_amount,
    'line_items[0][price_data][product_data][name]': `${av.deposit_amount >= av.total_ttc ? 'Règlement' : 'Acompte'} ${av.number} — ${av.title.slice(0, 60)}`,
    'metadata[avenant_token]': av.token,
    'payment_intent_data[application_fee_amount]': Math.round(av.deposit_amount * config.platformFeePct / 100),
    'payment_intent_data[transfer_data][destination]': c.stripe_account_id,
    success_url: `${config.baseUrl}/s/${av.token}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${config.baseUrl}/s/${av.token}`,
  };
  const s = await stripe('POST', '/checkout/sessions', params2);
  event(av.id, 'checkout', 'Paiement carte initié', clientIp(req));
  send(res, 200, { url: s.url });
});
route('POST', '/api/sign/:token/verify-payment', null, async (req, res, { params }) => {
  const { av } = signContext(params);
  const b = await readJson(req);
  if (!config.payLive || !/^cs_/.test(String(b.session_id))) fail(400, 'Session invalide');
  const s = await stripe('GET', `/checkout/sessions/${encodeURIComponent(b.session_id)}`);
  if (s.payment_status === 'paid' && s.metadata?.avenant_token === av.token) await markPaid(av, s.amount_total, 'card', s.payment_intent || s.id, clientIp(req));
  send(res, 200, { paid: s.payment_status === 'paid' });
});
route('POST', '/api/sign/:token/demo-pay', null, async (req, res, { params }) => {
  if (config.payLive) fail(403, 'Indisponible en production');
  const { av, cl } = signContext(params);
  if (av.status !== 'signed') fail(409, 'Rien à payer');
  if (cl.kind === 'b2c' && av.contract_mode === 'off_premises' && av.pay_unlock_at && Date.now() < av.pay_unlock_at) {
    fail(403, `Paiement bloqué 7 jours (art. L221-10) jusqu’au ${new Date(av.pay_unlock_at).toLocaleDateString('fr-FR')}.`);
  }
  await markPaid(av, av.deposit_amount, 'card', 'DEMO-' + token(5).toUpperCase(), clientIp(req));
  send(res, 200, { ok: true });
});
route('POST', '/api/stripe/webhook', null, async (req, res) => {
  const raw = await readRaw(req, 1024 * 1024);
  if (!verifyStripeSignature(raw, req.headers['stripe-signature'])) fail(400, 'Signature invalide');
  const ev = JSON.parse(raw);
  if (ev.type === 'checkout.session.completed' && ev.data.object.metadata?.avenant_token) {
    const av = one('SELECT * FROM avenants WHERE token = ?', ev.data.object.metadata.avenant_token);
    if (av && ev.data.object.payment_status === 'paid') await markPaid(av, ev.data.object.amount_total, 'card', ev.data.object.payment_intent || ev.data.object.id);
  }
  if (ev.type === 'checkout.session.completed' && ev.data.object.mode === 'subscription' && ev.data.object.client_reference_id) {
    const nextPlan = ['solo', 'team', 'enterprise'].includes(ev.data.object.metadata?.plan) ? ev.data.object.metadata.plan : 'team';
    run('UPDATE companies SET plan = ? WHERE id = ?', nextPlan, Number(ev.data.object.client_reference_id));
  }
  send(res, 200, { received: true });
});

// ---------- Certificat de preuve ----------
route('GET', '/api/cert/:token', null, async (req, res, { params }) => {
  const { av, c, cl } = signContext(params);
  if (!['signed', 'paid'].includes(av.status)) fail(404, 'Certificat disponible après signature');
  const recomputed = documentHash(av, c, cl);
  const proofCheck = av.signature_png ? sha256([av.doc_hash, sha256(av.signature_png), av.signed_at, av.sign_ip, cl.phone, av.sign_ua, av.signer_name].join('|')) : av.proof_hash;
  send(res, 200, {
    number: av.number, doc_type: av.doc_type || 'avenant', title: av.title, description: av.description, lines: JSON.parse(av.lines_json), vat_rate: av.vat_rate,
    total_ht: av.total_ht, total_ttc: av.total_ttc, delay_days: av.delay_days, photo: av.photo,
    company: { name: c.name, siret: c.siret, legal_form: c.legal_form || '', address: c.address, brand_color: planLimits(c).branding ? c.brand_color : '#0e9f6e' },
    client: { name: cl.name, kind: cl.kind, project: cl.project, base_quote_ref: cl.base_quote_ref, phone_masked: maskPhone(cl.phone) },
    signer_name: av.signer_name, signed_at: av.signed_at, signature: av.signature_png, ip: av.sign_ip, ua: av.sign_ua,
    contract_mode: av.contract_mode || 'distance', pay_unlock_at: av.pay_unlock_at || 0, ai_assisted: !!av.ai_assisted,
    otp_verified_at: av.otp_verified_at, waiver: !!av.b2c_waiver, doc_hash: av.doc_hash, proof_hash: av.proof_hash,
    integrity: { document: recomputed === av.doc_hash, proof: proofCheck === av.proof_hash },
    deposit_amount: av.deposit_amount, paid_amount: av.paid_amount, payment_status: av.payment_status,
    events: all('SELECT type, detail, ip, at FROM events WHERE avenant_id = ? ORDER BY id', av.id),
  });
});

route('GET', '/api/health', null, async (req, res) => send(res, 200, { ok: true, modes: { sms: config.smsProvider, payments: config.payLive ? 'stripe' : 'demo', ai: config.aiProvider, stt: config.sttProvider } }));

// ===================== Fichiers statiques =====================
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const PAGES = [
  [/^\/$/, 'index.html'],
  [/^\/(btp|electricien|agence|architecte|garage|event)\/?$/, 'index.html'],
  [/^\/app\/?$/, 'app.html'],
  [/^\/t\/[\w-]+$/, 'terrain.html'],
  [/^\/s\/[\w-]+$/, 'sign.html'],
  [/^\/c\/[\w-]+$/, 'cert.html'],
  [/^\/mentions\/?$/, 'mentions.html'],
];

function serveStatic(req, res, pathname) {
  let file = PAGES.find(([re]) => re.test(pathname))?.[1] || pathname.slice(1);
  const full = path.normalize(path.join(PUBLIC, file));
  if (!full.startsWith(PUBLIC) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end('<!doctype html><meta charset="utf-8"><title>Introuvable</title><body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h1>404</h1><p>Page introuvable.</p><a href="/">Retour à l’accueil</a></div>');
  }
  const ext = path.extname(full);
  const headers = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': (ext === '.html' || process.env.NODE_ENV !== 'production') ? 'no-store, must-revalidate' : 'public, max-age=3600' };
  if (/^\/[sct]\//.test(pathname)) headers['Referrer-Policy'] = 'no-referrer';
  res.writeHead(200, headers);
  fs.createReadStream(full).pipe(res);
}

// ===================== Serveur =====================
const SECURITY = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://checkout.stripe.com",
};

const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
  const url = new URL(req.url, 'http://x');
  const pathname = decodeURIComponent(url.pathname);
  try {
    if (!pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') fail(405, 'Méthode non autorisée');
      return serveStatic(req, res, pathname);
    }
    // Protection CSRF : les requêtes d’écriture doivent venir du même site
    if (req.method !== 'GET' && pathname !== '/api/stripe/webhook') {
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host) fail(403, 'Origine refusée');
    }
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = pathname.match(r.re); if (!m) continue;
      const ctx = { params: m.groups || {}, query: url.searchParams };
      if (r.auth === 'owner') {
        const s = one('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ? AND u.active = 1', cookies(req).ef_sess || '', Date.now());
        if (!s) fail(401, 'Session expirée, reconnectez-vous');
        ctx.user = s;
      } else if (r.auth === 'field') {
        const u = one("SELECT * FROM users WHERE field_token = ? AND role = 'field' AND active = 1", String(req.headers['x-field-token'] || ''));
        if (!u) fail(401, 'Lien terrain invalide ou révoqué. Demandez un nouveau lien au bureau.');
        ctx.user = u;
      }
      return await r.handler(req, res, ctx);
    }
    fail(404, 'Route inconnue');
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Erreur serveur, réessayez.' });
  }
});

// ===================== Tâches de fond =====================
// Relances automatiques (piège n°2 : rien ne reste sans réponse) + expiration + nettoyage des démos
async function backgroundJobs() {
  try {
    const now = Date.now();
    const due = all(`SELECT a.*, c.remind_after_min, c.name cname, c.sms_sender, c.plan, cl.phone FROM avenants a JOIN companies c ON c.id = a.company_id JOIN clients cl ON cl.id = a.client_id
      WHERE a.status IN ('sent','viewed')`);
    for (const a of due) {
      if (now - a.sent_at > 15 * 86400000) { run("UPDATE avenants SET status = 'expired' WHERE id = ?", a.id); event(a.id, 'expired', 'Expiré sans réponse après 15 jours'); continue; }
      const lim = planLimits(a);
      if (!lim.autoRemind || a.reminders_sent >= 3) continue;
      const wait = a.remind_after_min * 60000 * Math.pow(3, a.reminders_sent); // 2h, 6h, 18h
      if (now - a.last_reminder_at >= wait) {
        const sender = (lim.branding && a.sms_sender) ? a.sms_sender : a.cname;
        await sendSms(a.company_id, a.phone, `${sender} : votre validation est toujours attendue pour « ${a.title.slice(0, 50)} » (${euros(a.total_ttc)} TTC). 20 secondes suffisent : ${config.baseUrl}/s/${a.token}`, 'reminder');
        run('UPDATE avenants SET reminders_sent = reminders_sent + 1, last_reminder_at = ? WHERE id = ?', now, a.id);
        event(a.id, 'reminder', `Relance automatique n°${a.reminders_sent + 1}`);
      }
    }
    // Déblocage automatique J+7 (art. L221-10 C. conso)
    const unlock = all(`SELECT a.*, c.name cname, c.sms_sender, cl.phone FROM avenants a JOIN companies c ON c.id = a.company_id JOIN clients cl ON cl.id = a.client_id
      WHERE a.status = 'signed' AND a.payment_status = 'none' AND a.pay_unlock_at > 0 AND a.pay_unlock_at <= ? AND a.pay_link_sent = 0`, now);
    for (const a of unlock) {
      await sendSms(a.company_id, a.phone, `${a.sms_sender || a.cname} : suite à votre avenant signé ${a.number}, le délai légal de 7 jours est écoulé. Réglez votre acompte (${euros(a.deposit_amount)}) ici : ${config.baseUrl}/s/${a.token}`, 'reminder');
      run('UPDATE avenants SET pay_link_sent = 1 WHERE id = ?', a.id);
      event(a.id, 'pay_unlocked', 'Lien de paiement envoyé à J+7 (art. L221-10)');
    }
    run("DELETE FROM companies WHERE is_demo = 1 AND created_at < datetime('now', '-1 day')");
    run('DELETE FROM sessions WHERE expires_at < ?', now);
  } catch (e) { console.error('Tâche de fond :', e.message); }
}
setInterval(backgroundJobs, 60000).unref();

server.listen(PORT, () => {
  console.log(`\n  ExtraFlow en ligne → ${config.baseUrl}`);
  console.log(`  SMS: ${config.smsProvider} | Paiements: ${config.payLive ? 'Stripe' : 'démo'} | IA: ${config.aiProvider} | Micro: ${config.sttProvider}\n`);
});

export { server, backgroundJobs };
