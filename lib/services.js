// Services : sécurité, SMS, IA, paiements, preuves
import crypto from 'node:crypto';
import { run } from './db.js';

const env = (k, d = '') => process.env[k] || d;

export const config = {
  get baseUrl() { return env('BASE_URL', `http://localhost:${env('PORT', '3000')}`).replace(/\/$/, ''); },
  get smsProvider() {
    if (env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN') && env('TWILIO_FROM')) return 'twilio';
    if (env('BREVO_API_KEY')) return 'brevo';
    return 'demo';
  },
  get payLive() { return !!env('STRIPE_SECRET_KEY'); },
  get aiProvider() {
    if (env('GEMINI_API_KEY')) return 'gemini';
    if (env('GROQ_API_KEY')) return 'groq';
    return 'local';
  },
  get aiLive() { return !!(env('GEMINI_API_KEY') || env('GROQ_API_KEY')); },
  get sttProvider() {
    if (env('GROQ_API_KEY')) return 'groq';
    if (env('GEMINI_API_KEY')) return 'gemini';
    return 'browser';
  },
  get platformFeePct() { return Number(env('PLATFORM_FEE_PCT', '1.2')); },
};

// ---------- Sécurité ----------
export const token = (n = 24) => crypto.randomBytes(n).toString('base64url');
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${h}`;
}
export function verifyPassword(pw, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, h] = stored.split(':');
  const test = crypto.scryptSync(pw, salt, 64);
  const ref = Buffer.from(h, 'hex');
  return ref.length === test.length && crypto.timingSafeEqual(ref, test);
}
export function safeEqual(a, b) {
  const A = Buffer.from(String(a)); const B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

// Limiteur de débit en mémoire
const buckets = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const b = buckets.get(key) || { n: 0, reset: now + windowMs };
  if (now > b.reset) { b.n = 0; b.reset = now + windowMs; }
  b.n++; buckets.set(key, b);
  return b.n <= max;
}

// ---------- Formatage ----------
export function normalizePhone(p) {
  let s = String(p || '').replace(/[^\d+]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (/^0[1-9]\d{8}$/.test(s)) s = '+33' + s.slice(1);
  if (/^[1-9]\d{8}$/.test(s)) s = '+33' + s;
  return /^\+\d{8,15}$/.test(s) ? s : '';
}
export const maskPhone = (p) => p ? p.slice(0, 4) + ' •• •• ' + p.slice(-4, -2) + ' ' + p.slice(-2) : '';
export const euros = (c) => (Math.round(c) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
export function normalizeSiret(v) {
  const d = String(v || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length !== 14) return null;
  return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9, 14)}`;
}

// ---------- Calculs ----------
export function computeTotals(lines, vatRate) {
  const clean = (Array.isArray(lines) ? lines : []).slice(0, 30).map((l) => {
    const qty = Math.max(0, Math.min(100000, Number(l.qty) || 0));
    const unit_price = Math.max(0, Math.min(100000000, Math.round(Number(l.unit_price) || 0)));
    const out = {
      label: String(l.label || '').trim().slice(0, 200),
      detail: String(l.detail || '').trim().slice(0, 300),
      qty, unit: String(l.unit || 'u').slice(0, 12), unit_price,
      total: Math.round(qty * unit_price),
    };
    if (l.price_source) out.price_source = String(l.price_source).slice(0, 16);
    if (!out.detail) delete out.detail;
    return out;
  }).filter((l) => l.label);
  const total_ht = clean.reduce((s, l) => s + l.total, 0);
  const vat = [0, 5.5, 10, 20].includes(Number(vatRate)) ? Number(vatRate) : 20;
  const total_ttc = Math.round(total_ht * (1 + vat / 100));
  return { lines: clean, total_ht, total_ttc, vat_rate: vat };
}

// Piège n°3 : acompte intelligent anti-plafond CB
export function depositPlan(company, totalTtc) {
  if (totalTtc <= 0) return { mode: 'none', amount: 0, pct: 0 };
  if (totalTtc <= company.deposit_threshold) return { mode: 'full', amount: totalTtc, pct: 100 };
  let amount = Math.round(totalTtc * company.deposit_pct / 100);
  let capped = false;
  if (amount > company.card_cap) { amount = company.card_cap; capped = true; }
  return { mode: 'deposit', amount, pct: Math.round(amount * 100 / totalTtc), capped };
}

// Piège n°4 : empreinte canonique du document (immuable après envoi)
export function documentHash(av, company, client) {
  const canonical = JSON.stringify({
    v: 1, number: av.number, company: { name: company.name, siret: company.siret },
    client: { name: client.name, phone: client.phone, kind: client.kind, project: client.project, base_quote_ref: client.base_quote_ref },
    title: av.title, description: av.description, lines: JSON.parse(av.lines_json || '[]'),
    vat_rate: av.vat_rate, total_ht: av.total_ht, total_ttc: av.total_ttc, delay_days: av.delay_days,
    contract_mode: av.contract_mode || 'distance',
    photo: av.photo ? sha256(av.photo) : null,
  });
  return sha256(canonical);
}

// ---------- SMS ----------
export async function sendSms(companyId, to, body, kind = 'info') {
  const provider = config.smsProvider;
  let status = 'simulated';
  try {
    if (provider === 'twilio') {
      const sid = env('TWILIO_ACCOUNT_SID');
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: 'Basic ' + Buffer.from(`${sid}:${env('TWILIO_AUTH_TOKEN')}`).toString('base64'),
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ From: env('TWILIO_FROM'), To: to, Body: body }),
      });
      status = r.ok ? 'sent' : 'error:' + r.status;
    } else if (provider === 'brevo') {
      const r = await fetch('https://api.brevo.com/v3/transactionalSMS/sms', {
        method: 'POST',
        headers: { 'api-key': env('BREVO_API_KEY'), 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: env('BREVO_SENDER', 'ExtraFlow').slice(0, 11), recipient: to.replace('+', ''), content: body, type: 'transactional' }),
      });
      status = r.ok ? 'sent' : 'error:' + r.status;
    }
  } catch (e) { status = 'error:' + e.message; }
  run('INSERT INTO sms_log (company_id,to_phone,body,kind,provider,status) VALUES (?,?,?,?,?,?)', companyId, to, body, kind, provider, status);
  if (provider === 'demo') console.log(`[SMS démo → ${to}] ${body}`);
  return { provider, status };
}

// ---------- IA : texte dicté -> devis / avenant rédigé et structuré ----------
const NUM_WORDS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30, cinquante: 50, cent: 100 };
const UNITS = { 'm2': 'm²', 'm²': 'm²', 'metre carre': 'm²', 'mètres carrés': 'm²', 'metres carres': 'm²', 'mètre carré': 'm²', ml: 'ml', 'mètres linéaires': 'ml', 'metres lineaires': 'ml', metres: 'm', mètres: 'm', heures: 'h', heure: 'h', h: 'h', jours: 'j', jour: 'j', pages: 'u', page: 'u', couverts: 'pers.', personnes: 'pers.' };
const DRAFT_TEMPLATES = [
  { keys: ['ampoule', 'ampoules'], label: 'Fourniture d’ampoules LED', detail: 'Fourniture selon référence fournisseur choisie (pose en sus si non précisée).', unit: 'u' },
  { keys: ['prise', 'prises', 'rj45'], label: 'Fourniture et pose de prise électrique encastrée', detail: 'Encastrement, raccordement au circuit existant, fixation de l’appareillage et essais.', unit: 'u' },
  { keys: ['interrupteur', 'interrupteurs', 'va-et-vient'], label: 'Fourniture et pose d’interrupteur encastré', detail: 'Raccordement, fixation dans boîte d’encastrement et test de fonctionnement.', unit: 'u' },
  { keys: ['saignée', 'saignee', 'saignées'], label: 'Réalisation de saignée et rebouchage', detail: 'Traçage, rainurage, passage de gaine ICTA et rebouchage au plâtre / enduit prêt à peindre.', unit: 'ml' },
  { keys: ['spot', 'spots', 'point lumineux', 'luminaire'], label: 'Fourniture et pose de spot LED encastré', detail: 'Découpe, raccordement électrique, mise en place de l’appareillage et vérification.', unit: 'u' },
  { keys: ['tableau électrique', 'tableau electrique', 'tableau', 'disjoncteur'], label: 'Intervention / mise à jour tableau électrique', detail: 'Pose et câblage conforme à la norme NF C 15-100, repérage des circuits et essais.', unit: 'u' },
  { keys: ['parpaing', 'parpaings', 'agglo', 'maçonnerie', 'maconnerie', 'muret', 'mur'], label: 'Travaux de maçonnerie — montage / reprise de mur', detail: 'Préparation du support, pose au mortier, réglage d’aplomb et nettoyage de la zone.', unit: 'm²' },
  { keys: ['enduit', 'crépi', 'crepi', 'ravalement', 'façade', 'facade'], label: 'Application d’enduit / reprise de façade', detail: 'Nettoyage, préparation du support, application soignée et finition talochée.', unit: 'm²' },
  { keys: ['chape', 'dalle', 'béton', 'beton', 'ragréage', 'ragreage'], label: 'Réalisation de chape / reprise béton', detail: 'Préparation et protection des abords, coulage, tirage à la règle et nivellement.', unit: 'm²' },
  { keys: ['placo', 'cloison', 'ba13', 'doublage'], label: 'Fourniture et pose de cloison / doublage plaques de plâtre', detail: 'Ossature métallique, pose BA13, traitement des joints à bande (prêt à peindre).', unit: 'm²' },
  { keys: ['isolation', 'laine de verre', 'laine de roche', 'isolant'], label: 'Fourniture et pose d’isolation thermique', detail: 'Mise en œuvre continue avec traitement des jonctions et contrôle d’étanchéité.', unit: 'm²' },
  { keys: ['carrelage', 'faïence', 'faience'], label: 'Pose de carrelage / faïence', detail: 'Encollage, pose réglée, coupes soignées et réalisation des joints.', unit: 'm²' },
  { keys: ['peinture', 'peindre', 'plafond'], label: 'Travaux de peinture (2 couches de finition)', detail: 'Protection des sols et mobiliers, préparation légère, application de deux couches acryliques.', unit: 'm²' },
  { keys: ['robinet', 'mitigeur', 'lavabo', 'évier', 'wc', 'fuite', 'plomberie'], label: 'Intervention de plomberie — fourniture et/ou pose', detail: 'Coupure, dépose de l’existant, raccordement étanche et mise en eau de contrôle.', unit: 'u' },
  { keys: ['disque', 'disques', 'plaquette', 'plaquettes', 'frein'], label: 'Remplacement kit disques et plaquettes de frein', detail: 'Dépose, nettoyage des étriers, pose de pièces neuves et contrôle du freinage.', unit: 'u' },
  { keys: ['vidange', 'filtre', 'révision', 'revision'], label: 'Entretien / révision véhicule', detail: 'Remplacement huile et filtre selon préconisations constructeur et points de contrôle.', unit: 'u' },
  { keys: ['traduction', 'anglaise', 'anglais'], label: 'Traduction et adaptation de page web', detail: 'Traduction professionnelle, relecture et intégration dans le gabarit existant.', unit: 'u' },
  { keys: ['page web', 'page', 'pages', 'landing'], label: 'Conception et intégration de page web', detail: 'Maquettage responsive, intégration HTML/CSS, optimisation mobile et mise en ligne.', unit: 'u' },
  { keys: ['couvert', 'couverts', 'invité', 'invités', 'personne', 'personnes'], label: 'Prestation traiteur — couverts supplémentaires', detail: 'Menu identique à la commande initiale, dressage et service inclus.', unit: 'pers.' },
  { keys: ['dj', 'sonorisation'], label: 'Prolongation animation DJ & sonorisation', detail: 'Présence DJ, régie son et éclairage piste sur le créneau supplémentaire.', unit: 'h' },
  { keys: ['main d', 'heure', 'heures'], label: 'Main-d’œuvre', detail: 'Intervention qualifiée, déplacement outillage et nettoyage de fin de chantier.', unit: 'h' },
];
const RENO_RE = /\b(rénov|renov|maçon|macon|parpaing|enduit|crépi|crepi|placo|cloison|carrelage|faïence|faience|peinture|plafond|saignée|saignee|prise|spot|ampoule|plomberie|robinet|chape|ragréage|ragreage|ancien)\b/;
const ENERGY_RE = /\b(isolation|laine de verre|laine de roche|pompe à chaleur|double vitrage|triple vitrage|rénovation énergétique|renov energetique)\b/;

export function detectVatRate(text, { sector = 'btp', clientKind = 'b2c' } = {}) {
  const t = String(text || '').toLowerCase();
  if (/\b(0\s*%|sans tva|franchise de tva|293\s*b|auto[- ]?entrepreneur)\b/.test(t)) return 0;
  if (/\b(5[.,]5\s*%|tva\s*5[.,]5)\b/.test(t)) return 5.5;
  if (/\b(10\s*%|tva\s*(?:à\s*)?10)\b/.test(t)) return 10;
  if (/\b(20\s*%|tva\s*(?:à\s*)?20|construction neuve|logement neuf|en neuf|local pro)\b/.test(t)) return 20;
  if (clientKind === 'b2b' || ['agence', 'garage', 'event'].includes(sector)) return 20;
  if (ENERGY_RE.test(t)) return 5.5;
  if (['btp', 'archi', 'electricien'].includes(sector) || RENO_RE.test(t)) return 10;
  return 20;
}

const STOP_WORDS = new Set(['de', 'du', 'des', 'le', 'la', 'les', 'un', 'une', 'en', 'et', 'ou', 'au', 'aux', 'pour', 'avec', 'sans', 'dans', 'sur', 'par', 'plus', 'ajout', 'ajouter', 'rajout', 'rajouter', 'pose', 'poser', 'faire', 'refaire', 'mettre', 'installer', 'fourniture', 'fournitures', 'remplacement', 'remplacer', 'client', 'veut', 'demande', 'piece', 'metre', 'heure', 'jour', 'semaine', 'euro', 'eur', 'balle', 'ht', 'ttc', 'ml', 'm2', 'cm', 'mm', 'kg', 'travail', 'traval', 'modele', 'ref', 'reference', 'supplementaire', 'encastre', 'encastree', 'standard', 'accueil', 'selon', 'entre', 'chez']);
const MOD_WORDS = new Set(['led', 'blanc', 'blanche', 'noir', 'noire', 'gris', 'grise', 'chaud', 'chaude', 'froid', 'froide', 'neutre', 'grand', 'petit', 'simple', 'double', 'triple', 'neuf', 'ancien', 'interieur', 'exterieur', 'value', 'mur', 'sol', 'plafond', 'cuisine', 'salon', 'chambre', 'entree', 'arriere', 'avant', 'web', 'electrique', 'manuel', 'auto', 'eco', 'pro', 'alu', 'pvc', 'bois', 'inox']);
const normStr = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/²/g, '2').replace(/[^a-z0-9]+/g, ' ').trim();
const stemFr = (w) => {
  if (w.length >= 5 && w.endsWith('eaux')) return w.slice(0, -1);
  if (w.length >= 5 && w.endsWith('aux')) return w.slice(0, -3) + 'al';
  if (w.length >= 4 && w.endsWith('s') && !/(ss|us|is|os)$/.test(w)) return w.slice(0, -1);
  return w;
};
const tokensOf = (s) => [...new Set(normStr(s).split(' ').map(stemFr).filter((w) => w.length >= 2 && !/^\d+$/.test(w) && !STOP_WORDS.has(w)))];

export function matchCatalog(seg, catalog = []) {
  if (!catalog.length) return { item: null, candidates: [] };
  const segNorm = normStr(seg);
  const segToks = tokensOf(seg);
  if (!segToks.length) return { item: null, candidates: [] };
  const indexed = catalog.map((c) => {
    const phrases = String(c.keywords || '').split(/[,;]/).map(normStr).filter((p) => p.includes(' '));
    const toks = new Set([...tokensOf(c.label), ...tokensOf(c.keywords || ''), ...tokensOf(c.ref || '')]);
    const refNorm = normStr(c.ref || '');
    return { c, phrases, toks, refNorm };
  });
  const df = new Map();
  for (const it of indexed) for (const w of it.toks) df.set(w, (df.get(w) || 0) + 1);
  const scored = [];
  for (const it of indexed) {
    let score = 0; let specificHits = 0; let coreHits = 0;
    if (it.refNorm && it.refNorm.length >= 3 && segNorm.includes(it.refNorm)) { score += 100; specificHits++; coreHits++; }
    for (const ph of it.phrases) { if (segNorm.includes(ph)) { score += 22; specificHits++; coreHits++; } }
    for (const w of segToks) {
      if (!it.toks.has(w)) continue;
      const freq = df.get(w) || 1;
      const isMod = MOD_WORDS.has(w);
      if (!isMod) coreHits++;
      if (freq === 1 && !isMod) { score += 12; specificHits++; }
      else if (freq === 1) { score += 7; specificHits++; }
      else if (!isMod) { score += 5; }
      else { score += 2; }
    }
    if (coreHits >= 1 && score >= 4) scored.push({ c: it.c, score, specificHits });
  }
  if (!scored.length) return { item: null, candidates: [] };
  scored.sort((a, b) => b.score - a.score || (a.c.unit_price || 0) - (b.c.unit_price || 0));
  const top = scored[0];
  if (scored.length === 1) return { item: top.c, candidates: [] };
  const close = scored.filter((s) => s.score >= Math.max(4, top.score * 0.85) || (top.score - s.score <= 2)).slice(0, 6);
  if (close.length === 1) return { item: top.c, candidates: [] };
  return { item: null, candidates: close.map((s) => s.c) };
}

export function resolveCatalogAmbiguity(lines, catalog = [], rawText = '') {
  if (!catalog.length || !Array.isArray(lines)) return lines || [];
  return lines.map((l) => {
    if (l.price_source === 'dictated') return l;
    const query = `${l.label || ''} ${lines.length === 1 ? rawText : ''}`;
    const m = matchCatalog(query, catalog);
    if (m.candidates.length > 1) {
      // Vérifie que l'utilisateur n'a pas déjà précisé un modèle unique dans le vocal brut
      const mRaw = matchCatalog(`${l.label || ''} ${rawText}`, catalog);
      if (mRaw.item) return { ...l, label: mRaw.item.label, unit: mRaw.item.unit || l.unit, unit_price: mRaw.item.unit_price, price_source: 'catalog' };
      const cands = m.candidates.map(({ id, label, ref, unit, unit_price, keywords }) => ({ id, label, ref: ref || '', unit: unit || 'u', unit_price, keywords: keywords || '' }));
      return { ...l, unit_price: 0, price_source: 'ambiguous', candidates: cands };
    }
    if (m.item && (!l.unit_price || l.price_source === 'catalog')) {
      return { ...l, unit_price: m.item.unit_price, unit: m.item.unit || l.unit, price_source: 'catalog' };
    }
    return l;
  });
}

function toNum(s) {
  if (s == null) return NaN;
  const w = String(s).toLowerCase();
  if (NUM_WORDS[w] != null) return NUM_WORDS[w];
  return Number(w.replace(/\s/g, '').replace(',', '.'));
}

export function localParse(text, catalog = [], opts = {}) {
  const raw = String(text || '').trim();
  const t = raw.toLowerCase().replace(/’/g, "'");
  const isTTC = /\bttc\b/.test(t);
  const docType = opts.docType === 'devis' ? 'devis' : 'avenant';
  const suggestedVat = opts.vatRate != null && [0, 5.5, 10, 20].includes(Number(opts.vatRate))
    ? Number(opts.vatRate)
    : detectVatRate(raw, opts);
  let delay = 0;
  const dm = t.match(/(?:\+|plus|délai|delai|rallonge)[^\d\w]*(\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|dix)\s*(jours?|j\b|semaines?)/);
  if (dm) delay = toNum(dm[1]) * (dm[2].startsWith('sem') ? 7 : 1);

  const cleaned = t
    .replace(/(?:\+|plus|délai|delai|rallonge)[^\d\w]*(\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|dix)\s*(jours?|j\b|semaines?)( de délai| de delai)?/g, ' ')
    .replace(/\b(?:avec\s+)?tva\s*(?:à\s*)?(?:5[.,]5|10|20|0)\s*%?/g, ' ');
  const segments = cleaned.split(/\s*(?:,|;|\+|\bet\b|\bpuis\b|\bainsi que\b)\s*/).map((s) => s.trim()).filter((s) => s.length > 2);
  const priceRe = /(\d[\d\s]*(?:[.,]\d{1,2})?)\s*(?:€|euros?|eur\b|balles)/;
  const qtyRe = new RegExp(`(?:^|\\s)(\\d+(?:[.,]\\d+)?|${Object.keys(NUM_WORDS).join('|')})\\s+(?!€|euros?|eur\\b|balles|jours?|ans?)([a-zàâçéèêëîïôûùüÿœ'²]+(?:\\s[a-zàâçéèêëîïôûùüÿœ'²]+)?)`);

  const lines = [];
  for (const seg of segments) {
    if (/^(ht|ttc|hors taxes?)$/.test(seg)) continue;
    const pm = seg.match(priceRe);
    let price = pm ? toNum(pm[1]) : NaN;
    let qty = 1; let unit = 'u';
    const segNoPrice = pm ? seg.replace(pm[0], ' ') : seg;
    const qm = segNoPrice.match(qtyRe);
    if (qm) {
      qty = toNum(qm[1]) || 1;
      const u = qm[2].split(' ')[0];
      if (UNITS[u]) unit = UNITS[u];
    }
    const matched = isNaN(price) ? matchCatalog(segNoPrice, catalog) : { item: null, candidates: [] };
    const cat = matched.item;
    const tpl = DRAFT_TEMPLATES.find((d) => d.keys.some((k) => seg.includes(k)));
    let unitPrice = 0;
    let priceSource = 'manual';
    let candidates = null;
    if (!isNaN(price)) {
      if (isTTC && suggestedVat > 0) price = price / (1 + suggestedVat / 100);
      const perUnit = /(chacun|chacune|pièce|piece|l'unité|l'unite|unitaire|par\s+\w+|\/\s*\w+|le m|du m|de l'heure|l'heure|(?:^|\s)[àa]\s+\d)/.test(seg);
      unitPrice = Math.round((perUnit || qty === 1 ? price : price / qty) * 100);
      priceSource = 'dictated';
    } else if (cat) {
      unitPrice = cat.unit_price;
      unit = cat.unit || unit;
      priceSource = 'catalog';
    } else if (matched.candidates.length > 1) {
      priceSource = 'ambiguous';
      candidates = matched.candidates.map(({ id, label, ref, unit: u, unit_price, keywords }) => ({ id, label, ref: ref || '', unit: u || 'u', unit_price, keywords: keywords || '' }));
    }
    if (tpl && unit === 'u' && tpl.unit) unit = tpl.unit;
    let rawLabel = segNoPrice
      .replace(/^(?:ajout|ajouter|rajout|rajouter|pose|poser|faire|refaire|remplacement|remplacer|fourniture|mettre|installer)\s+(?:de|d'|du|des|un|une|le|la|les)?\s*/i, '')
      .replace(/\b(ht|ttc|hors taxes?|chacun|chacune|l'unité|unitaire|pour|à|a|de|du|en plus)\s*$/g, '')
      .replace(/\s+/g, ' ').trim();
    rawLabel = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
    const label = (cat ? cat.label : tpl ? tpl.label : rawLabel).slice(0, 160);
    if (label.length < 2) continue;
    const detail = tpl ? tpl.detail : (rawLabel && rawLabel.toLowerCase() !== label.toLowerCase() ? `Selon demande : ${rawLabel}.` : '');
    lines.push({ label, ...(detail ? { detail } : {}), qty, unit, unit_price: unitPrice, price_source: priceSource, ...(candidates ? { candidates } : {}) });
  }
  if (!lines.length && raw) lines.push({ label: raw.slice(0, 160), qty: 1, unit: 'u', unit_price: 0, price_source: 'manual' });
  const baseTitle = (lines[0]?.label || 'Travaux supplémentaires').slice(0, 76);
  const title = baseTitle + (lines.length > 1 ? ` (+${lines.length - 1})` : '');
  const description = docType === 'devis'
    ? `Suite à votre demande, veuillez trouver ci-dessous notre devis détaillé pour les prestations suivantes : ${lines.map((l) => l.label.toLowerCase()).join(', ')}. Les travaux sont réalisés dans le respect des règles de l’art, incluant la protection de la zone d’intervention et le nettoyage de fin de chantier.`
    : `En complément de notre intervention initiale, le présent avenant précise les prestations supplémentaires demandées : ${lines.map((l) => l.label.toLowerCase()).join(', ')}. Ce document précise les quantités, montants${delay ? ` et l’allongement de délai de ${delay} jour(s)` : ''} avant exécution.`;
  return { title, description, lines, delay_days: delay, vat_rate: suggestedVat, engine: 'local' };
}

export async function aiParse(text, catalog = [], sector = 'btp', opts = {}) {
  const provider = config.aiProvider;
  if (provider === 'local') return localParse(text, catalog, { sector, ...opts });
  const docType = opts.docType === 'devis' ? 'devis' : 'avenant';
  const clientKind = opts.clientKind === 'b2b' ? 'professionnel (B2B)' : 'particulier (B2C)';
  const fallbackVat = opts.vatRate != null ? Number(opts.vatRate) : detectVatRate(text, { sector, clientKind: opts.clientKind });
  const qCore = new Set(tokensOf(text).filter((w) => !MOD_WORDS.has(w)));
  const promptCat = catalog.filter((c) => tokensOf(`${c.label} ${c.keywords || ''} ${c.ref || ''}`).some((w) => !MOD_WORDS.has(w) && qCore.has(w))).slice(0, 40);
  const prompt = `Tu es un assistant métier expert en rédaction de ${docType === 'devis' ? 'devis' : 'avenants'} professionnels en français (secteur: ${sector}, client: ${clientKind}).
Catalogue de prix du professionnel correspondant (prix HT en centimes) : ${JSON.stringify(promptCat.map((c) => ({ label: c.label, ref: c.ref || undefined, unit: c.unit, unit_price: c.unit_price })))}

RÈGLES STRICTES :
1. Rédige un document irréprochable, clair et rassurant pour le client final (pas une simple copie du vocal brut) :
   - "title" : objet court et professionnel (max 80 caractères).
   - "description" : paragraphe d'introduction rédigé de 2 phrases (poli, précis, mentionne les règles de l'art / protection / nettoyage si pertinent).
   - Pour chaque ligne : "label" propre (ex. "Fourniture et pose de…"), "detail" court (1 phrase technique de ce qui est compris), "qty" (nombre), "unit" (u, m², ml, h, j, pers., forfait), "unit_price" (entier en centimes HT), "price_source" ("dictated" | "catalog" | "manual").
2. N'INVENTE JAMAIS UN PRIX DE FOURNITURE OU DE PRESTATION. Ne remplace JAMAIS un produit par un autre différent (ex. une ampoule n'est PAS un spot encastré, un mur en parpaings n'est PAS de la peinture murale). Si le prix est dicté, convertis-le en centimes HT (si "TTC" est dit, divise par 1 + TVA). S'il correspond exactement au même produit dans le catalogue ci-dessus, reprends-le ("catalog"). Sinon mets OBLIGATOIREMENT unit_price = 0 et price_source = "manual" (car le prix dépend du fournisseur).
3. TVA française ("vat_rate" parmi 0, 5.5, 10, 20) : si explicitement dictée, utilise-la. Sinon : 10 pour travaux de rénovation/entretien (maçonnerie, électricité, plomberie, peinture…) chez un particulier (logement > 2 ans), 5.5 pour rénovation énergétique (isolation, PAC), 20 pour pro/B2B, neuf, garage, agence ou événementiel. Par défaut ici : ${fallbackVat}.
4. "delay_days" : impact délai en jours (0 si non mentionné).
5. Réponds UNIQUEMENT en JSON valide : {"title":string,"description":string,"vat_rate":number,"delay_days":integer,"lines":[{"label":string,"detail":string,"qty":number,"unit":string,"unit_price":integer,"price_source":string}]}

Demande dictée : """${String(text).slice(0, 2000)}"""`;
  try {
    let rawJson;
    if (provider === 'gemini') {
      const model = env('GEMINI_MODEL', 'gemini-2.5-flash');
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env('GEMINI_API_KEY')}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.15 } }),
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) throw new Error('Gemini ' + r.status);
      const j = await r.json();
      rawJson = j.candidates?.[0]?.content?.parts?.[0]?.text;
    } else {
      const candidates = [...new Set([env('GROQ_LLM_MODEL', 'openai/gpt-oss-120b'), 'openai/gpt-oss-20b'])];
      let lastErr = '';
      for (const model of candidates) {
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${env('GROQ_API_KEY')}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, temperature: 0.15, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }),
          signal: AbortSignal.timeout(15000),
        });
        if (r.ok) {
          const j = await r.json();
          rawJson = j.choices?.[0]?.message?.content;
          if (rawJson) break;
        } else {
          lastErr = `Groq LLM ${model} ${r.status}`;
        }
      }
      if (!rawJson) throw new Error(lastErr || 'Groq LLM vide');
    }
    const out = JSON.parse(rawJson);
    if (!Array.isArray(out.lines) || !out.lines.length) throw new Error('format');
    const vat = [0, 5.5, 10, 20].includes(Number(out.vat_rate)) ? Number(out.vat_rate) : fallbackVat;
    const resolved = opts.checkAmbiguity !== false ? resolveCatalogAmbiguity(out.lines, catalog, text) : out.lines;
    return { ...out, lines: resolved, vat_rate: vat, engine: provider };
  } catch (e) {
    console.warn(`IA (${provider}) indisponible, repli local :`, e.message);
    return localParse(text, catalog, { sector, ...opts });
  }
}

// ---------- Transcription vocale (Groq Whisper ou Gemini) ----------
const AUDIO_EXT = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-m4a': 'm4a' };
export async function aiTranscribe(audioBase64, rawMime = 'audio/webm') {
  const provider = config.sttProvider;
  if (provider === 'browser') return { text: '', provider: 'browser', unavailable: true };
  const cleanMime = String(rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  const mime = AUDIO_EXT[cleanMime] ? cleanMime : 'audio/webm';
  const b64 = String(audioBase64 || '').replace(/^data:audio\/[^;]+;base64,/, '');
  const buf = Buffer.from(b64, 'base64');
  if (buf.length < 300) return { text: '', provider, empty: true };
  if (buf.length > 5 * 1024 * 1024) throw new Error('Enregistrement trop long (5 Mo maximum).');

  if (provider === 'groq') {
    const fd = new FormData();
    fd.append('file', new Blob([buf], { type: mime }), `dictee.${AUDIO_EXT[mime]}`);
    fd.append('model', env('GROQ_WHISPER_MODEL', 'whisper-large-v3-turbo'));
    fd.append('language', 'fr');
    fd.append('response_format', 'json');
    fd.append('prompt', 'Avenant, travaux supplémentaires, prises électriques, saignée, spots, mètre carré, euros HT, délai, jours.');
    const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: `Bearer ${env('GROQ_API_KEY')}` }, body: fd, signal: AbortSignal.timeout(20000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.message || `Groq Whisper ${r.status}`);
    return { text: String(j.text || '').trim(), provider: 'groq' };
  }

  const model = env('GEMINI_MODEL', 'gemini-2.5-flash');
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env('GEMINI_API_KEY')}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: 'Transcris fidèlement cet enregistrement vocal en français (demande de travaux ou prestations supplémentaires). Réponds uniquement par le texte transcrit, sans commentaire ni guillemets.' }, { inline_data: { mime_type: mime, data: b64 } }] }],
      generationConfig: { temperature: 0 },
    }),
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `Gemini ${r.status}`);
  return { text: String(j.candidates?.[0]?.content?.parts?.[0]?.text || '').trim(), provider: 'gemini' };
}

// ---------- Stripe (API REST, sans SDK) ----------
function stripeForm(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}[${k}]` : k;
    if (v && typeof v === 'object') stripeForm(v, key, out);
    else if (v !== undefined && v !== null) out.append(key, String(v));
  }
  return out;
}
export async function stripe(method, pathname, params) {
  const r = await fetch('https://api.stripe.com/v1' + pathname, {
    method,
    headers: { Authorization: `Bearer ${env('STRIPE_SECRET_KEY')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params ? stripeForm(params) : undefined,
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'Stripe error');
  return j;
}
export function verifyStripeSignature(rawBody, header) {
  const secret = env('STRIPE_WEBHOOK_SECRET');
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${parts.t}.${rawBody}`).digest('hex');
  return safeEqual(expected, parts.v1);
}

// ---------- Webhook comptable (Pennylane / Obat / Zapier / Make...) ----------
export async function pushWebhook(url, payload) {
  if (!url || !/^https:\/\//.test(url)) return;
  try {
    await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'ExtraFlow-Webhook/1.0' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(8000) });
  } catch (e) { console.warn('Webhook échec:', e.message); }
}
