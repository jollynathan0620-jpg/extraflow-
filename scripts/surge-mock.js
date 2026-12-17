// ExtraFlow — simulateur API 100 % navigateur (uniquement injecté dans le build démo Surge.sh)
// Stocke les données dans localStorage (aucun serveur, aucune clé API exposée).
(() => {
  const DB_KEY = 'ef_surge_db_v1';
  const SESS_KEY = 'ef_surge_sess_v1';
  const TRIAL_FREE = 5;
  const PLANS = {
    trial: { label: 'Essai gratuit', maxSigned: TRIAL_FREE, maxPerMonth: null, maxUsers: null, twoStep: true, autoRemind: true, branding: true, webhook: true, multiEntity: false },
    solo: { label: 'Solo', maxSigned: null, maxPerMonth: 25, maxUsers: 2, twoStep: false, autoRemind: false, branding: false, webhook: false, multiEntity: false },
    team: { label: 'Équipe', maxSigned: null, maxPerMonth: null, maxUsers: null, twoStep: true, autoRemind: true, branding: true, webhook: true, multiEntity: false },
    enterprise: { label: 'Entreprise', maxSigned: null, maxPerMonth: null, maxUsers: null, twoStep: true, autoRemind: true, branding: true, webhook: true, multiEntity: true },
  };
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

  const baseUrl = () => location.origin.replace(/\/$/, '');
  const str = (v, max = 500) => String(v ?? '').trim().slice(0, max);
  const cleanSender = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 11);
  const planLimits = (c) => PLANS[c?.plan] || PLANS.trial;
  const euros = (c) => (Math.round(c) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
  const nowIso = () => new Date().toISOString();
  const tok = (n = 16) => {
    const a = new Uint8Array(n); crypto.getRandomValues(a);
    return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  async function sha256(s) {
    if (crypto?.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s)));
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(64, '0');
  }
  function normalizePhone(p) {
    let s = String(p || '').replace(/[^\d+]/g, '');
    if (s.startsWith('00')) s = '+' + s.slice(2);
    if (/^0[1-9]\d{8}$/.test(s)) s = '+33' + s.slice(1);
    if (/^[1-9]\d{8}$/.test(s)) s = '+33' + s;
    return /^\+\d{8,15}$/.test(s) ? s : '';
  }
  const maskPhone = (p) => (p ? p.slice(0, 4) + ' •• •• ' + p.slice(-4, -2) + ' ' + p.slice(-2) : '');
  const normalizeSiret = (v) => { const d = String(v || '').replace(/\D/g, ''); if (!d) return ''; if (d.length !== 14) return null; return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9, 14)}`; };
  function computeTotals(lines, vatRate) {
    const clean = (Array.isArray(lines) ? lines : []).slice(0, 30).map((l) => {
      const qty = Math.max(0, Math.min(100000, Number(l.qty) || 0));
      const unit_price = Math.max(0, Math.min(100000000, Math.round(Number(l.unit_price) || 0)));
      const out = { label: String(l.label || '').trim().slice(0, 200), qty, unit: String(l.unit || 'u').slice(0, 12), unit_price, total: Math.round(qty * unit_price) };
      if (l.detail) out.detail = String(l.detail).trim().slice(0, 300);
      if (l.price_source) out.price_source = String(l.price_source).slice(0, 16);
      return out;
    }).filter((l) => l.label);
    const total_ht = clean.reduce((s, l) => s + l.total, 0);
    const vat = [0, 5.5, 10, 20].includes(Number(vatRate)) ? Number(vatRate) : 20;
    return { lines: clean, total_ht, total_ttc: Math.round(total_ht * (1 + vat / 100)), vat_rate: vat };
  }
  function depositPlan(c, totalTtc) {
    if (totalTtc <= 0) return { mode: 'none', amount: 0, pct: 0 };
    if (totalTtc <= c.deposit_threshold) return { mode: 'full', amount: totalTtc, pct: 100 };
    let amount = Math.round(totalTtc * c.deposit_pct / 100); let capped = false;
    if (amount > c.card_cap) { amount = c.card_cap; capped = true; }
    return { mode: 'deposit', amount, pct: Math.round(amount * 100 / totalTtc), capped };
  }
  async function documentHash(av, c, cl) {
    return sha256(JSON.stringify({
      v: 1, number: av.number, company: { name: c.name, siret: c.siret },
      client: { name: cl.name, phone: cl.phone, kind: cl.kind, project: cl.project, base_quote_ref: cl.base_quote_ref },
      title: av.title, description: av.description, lines: JSON.parse(av.lines_json || '[]'),
      vat_rate: av.vat_rate, total_ht: av.total_ht, total_ttc: av.total_ttc, delay_days: av.delay_days,
      contract_mode: av.contract_mode || 'distance',
      photo: av.photo ? await sha256(av.photo) : null,
    }));
  }

  const NUM_WORDS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30, cinquante: 50, cent: 100 };
  const UNITS = { m2: 'm²', 'm²': 'm²', 'metre carre': 'm²', 'mètres carrés': 'm²', 'metres carres': 'm²', 'mètre carré': 'm²', ml: 'ml', 'mètres linéaires': 'ml', 'metres lineaires': 'ml', metres: 'm', mètres: 'm', heures: 'h', heure: 'h', h: 'h', jours: 'j', jour: 'j', pages: 'u', page: 'u', couverts: 'pers.', personnes: 'pers.' };
  const toNum = (s) => { if (s == null) return NaN; const w = String(s).toLowerCase(); return NUM_WORDS[w] != null ? NUM_WORDS[w] : Number(w.replace(/\s/g, '').replace(',', '.')); };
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
  function detectVatRate(text, { sector = '', clientKind = 'b2c' } = {}) {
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
  const stemFr = (w) => { if (w.length >= 5 && w.endsWith('eaux')) return w.slice(0, -1); if (w.length >= 5 && w.endsWith('aux')) return w.slice(0, -3) + 'al'; if (w.length >= 4 && w.endsWith('s') && !/(ss|us|is|os)$/.test(w)) return w.slice(0, -1); return w; };
  const tokensOf = (s) => [...new Set(normStr(s).split(' ').map(stemFr).filter((w) => w.length >= 2 && !/^\d+$/.test(w) && !STOP_WORDS.has(w)))];
  function matchCatalog(seg, catalog = []) {
    if (!catalog.length) return { item: null, candidates: [] };
    const segNorm = normStr(seg); const segToks = tokensOf(seg); if (!segToks.length) return { item: null, candidates: [] };
    const indexed = catalog.map((c) => ({ c, phrases: String(c.keywords || '').split(/[,;]/).map(normStr).filter((p) => p.includes(' ')), toks: new Set([...tokensOf(c.label), ...tokensOf(c.keywords || ''), ...tokensOf(c.ref || '')]), refNorm: normStr(c.ref || '') }));
    const df = new Map(); for (const it of indexed) for (const w of it.toks) df.set(w, (df.get(w) || 0) + 1);
    const scored = [];
    for (const it of indexed) {
      let score = 0; let coreHits = 0;
      if (it.refNorm && it.refNorm.length >= 3 && segNorm.includes(it.refNorm)) { score += 100; coreHits++; }
      for (const ph of it.phrases) if (segNorm.includes(ph)) { score += 22; coreHits++; }
      for (const w of segToks) { if (!it.toks.has(w)) continue; const f = df.get(w) || 1; const isMod = MOD_WORDS.has(w); if (!isMod) coreHits++; score += f === 1 ? (isMod ? 7 : 12) : (isMod ? 2 : 5); }
      if (coreHits >= 1 && score >= 4) scored.push({ c: it.c, score });
    }
    if (!scored.length) return { item: null, candidates: [] };
    scored.sort((a, b) => b.score - a.score || (a.c.unit_price || 0) - (b.c.unit_price || 0));
    const top = scored[0];
    if (scored.length === 1) return { item: top.c, candidates: [] };
    const close = scored.filter((s) => s.score >= Math.max(4, top.score * 0.85) || (top.score - s.score <= 2)).slice(0, 6);
    return close.length === 1 ? { item: top.c, candidates: [] } : { item: null, candidates: close.map((s) => s.c) };
  }
  function localParse(text, catalog = [], opts = {}) {
    const raw = String(text || '').trim();
    const t = raw.toLowerCase().replace(/’/g, "'");
    const isTTC = /\bttc\b/.test(t);
    const docType = opts.docType === 'devis' ? 'devis' : 'avenant';
    const suggestedVat = opts.vatRate != null && [0, 5.5, 10, 20].includes(Number(opts.vatRate)) ? Number(opts.vatRate) : detectVatRate(raw, opts);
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
      if (qm) { qty = toNum(qm[1]) || 1; const u = qm[2].split(' ')[0]; if (UNITS[u]) unit = UNITS[u]; }
      const matched = isNaN(price) ? matchCatalog(segNoPrice, catalog) : { item: null, candidates: [] };
      const cat = matched.item;
      const tpl = DRAFT_TEMPLATES.find((d) => d.keys.some((k) => seg.includes(k)));
      let unitPrice = 0; let priceSource = 'manual'; let candidates = null;
      if (!isNaN(price)) {
        if (isTTC && suggestedVat > 0) price /= (1 + suggestedVat / 100);
        const perUnit = /(chacun|chacune|pièce|piece|l'unité|l'unite|unitaire|par\s+\w+|\/\s*\w+|le m|du m|de l'heure|l'heure|(?:^|\s)[àa]\s+\d)/.test(seg);
        unitPrice = Math.round((perUnit || qty === 1 ? price : price / qty) * 100);
        priceSource = 'dictated';
      } else if (cat) { unitPrice = cat.unit_price; unit = cat.unit || unit; priceSource = 'catalog'; }
      else if (matched.candidates.length > 1) {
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
    const title = (lines[0]?.label || 'Travaux supplémentaires').slice(0, 76) + (lines.length > 1 ? ` (+${lines.length - 1})` : '');
    const description = docType === 'devis'
      ? `Suite à votre demande, veuillez trouver ci-dessous notre devis détaillé pour les prestations suivantes : ${lines.map((l) => l.label.toLowerCase()).join(', ')}. Les travaux sont réalisés dans le respect des règles de l’art, incluant la protection de la zone d’intervention et le nettoyage de fin de chantier.`
      : `En complément de notre intervention initiale, le présent avenant précise les prestations supplémentaires demandées : ${lines.map((l) => l.label.toLowerCase()).join(', ')}. Ce document précise les quantités, montants${delay ? ` et l’allongement de délai de ${delay} jour(s)` : ''} avant exécution.`;
    return { title, description, lines, delay_days: delay, vat_rate: suggestedVat, engine: 'local' };
  }

  function loadDb() {
    try { const raw = localStorage.getItem(DB_KEY); if (raw) return JSON.parse(raw); } catch {}
    return { seq: 1, companies: [], users: [], clients: [], catalog: [], avenants: [], events: [], sms_log: [] };
  }
  const saveDb = (db) => { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch {} };
  const nid = (db) => db.seq++;
  const addEv = (db, avId, type, detail = '', ip = '127.0.0.1 (démo locale)') => db.events.push({ id: nid(db), avenant_id: avId, type, detail, ip, at: nowIso() });
  const addSms = (db, cid, to, body, kind = 'info') => db.sms_log.unshift({ id: nid(db), company_id: cid, to_phone: to, body, kind, provider: 'demo', status: 'simulated', at: nowIso() });
  const nextNumber = (c, docType = 'avenant') => { c.seq = (c.seq || 0) + 1; return `${docType === 'devis' ? 'DEV' : 'AV'}-${new Date().getFullYear()}-${String(c.seq).padStart(4, '0')}`; };
  const monthStartMs = () => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); };

  function planUsage(db, c) {
    const avs = db.avenants.filter((a) => a.company_id === c.id);
    const ms = monthStartMs();
    return {
      signed: avs.filter((a) => ['signed', 'paid'].includes(a.status)).length,
      monthSent: avs.filter((a) => (a.sent_at || 0) >= ms && a.status !== 'cancelled').length,
      users: db.users.filter((u) => u.company_id === c.id && u.active).length,
    };
  }
  function trialInfo(db, c) {
    const signed = db.avenants.filter((a) => a.company_id === c.id && ['signed', 'paid'].includes(a.status)).length;
    const lim = planLimits(c);
    return { plan: c.plan, label: lim.label, signed, free: TRIAL_FREE, blocked: c.plan === 'trial' && !c.is_demo && signed >= lim.maxSigned };
  }
  function serializeAv(db, av, full = false) {
    const cl = db.clients.find((x) => x.id === av.client_id) || null;
    const au = av.created_by ? db.users.find((x) => x.id === av.created_by) : null;
    const out = {
      id: av.id, number: av.number, doc_type: av.doc_type || 'avenant', title: av.title, description: av.description, status: av.status,
      lines: JSON.parse(av.lines_json || '[]'), vat_rate: av.vat_rate, total_ht: av.total_ht, total_ttc: av.total_ttc,
      delay_days: av.delay_days, deposit_amount: av.deposit_amount || 0, paid_amount: av.paid_amount || 0,
      payment_status: av.payment_status || 'none', payment_method: av.payment_method || '', invoiced_at: av.invoiced_at || '',
      reminders_sent: av.reminders_sent || 0, signed_at: av.signed_at || '', created_at: av.created_at, sent_at: av.sent_at || 0,
      signer_name: av.signer_name || '', token: av.token, link: `${baseUrl()}/s/${av.token}`, cert: `${baseUrl()}/c/${av.token}`,
      contract_mode: av.contract_mode || 'distance', pay_unlock_at: av.pay_unlock_at || 0, ai_assisted: !!av.ai_assisted,
      client: cl && { id: cl.id, name: cl.name, phone: cl.phone, kind: cl.kind, project: cl.project },
      author: au && au.name, author_role: au && au.role, has_photo: !!av.photo,
    };
    if (full) {
      out.photo = av.photo || ''; out.transcript = av.transcript || ''; out.doc_hash = av.doc_hash || ''; out.proof_hash = av.proof_hash || '';
      out.refuse_reason = av.refuse_reason || '';
      out.events = db.events.filter((e) => e.avenant_id === av.id).map(({ type, detail, at }) => ({ type, detail, at }));
    }
    return out;
  }

  async function seedDemo(db) {
    const cid = nid(db);
    const c = {
      id: cid, seq: 0, name: "Rénov'Pro Lyon", siret: '912 345 678 00019', address: '12 rue Garibaldi, 69003 Lyon',
      phone: '+33600000000', email: 'contact@renovpro-demo.fr', iban: 'FR76 3000 4000 0312 3456 7890 143', bic: 'BNPAFRPPXXX',
      brand_color: '#0F766E', sector: 'btp', sms_sender: 'RenovPro', deposit_threshold: 150000, deposit_pct: 30, card_cap: 180000,
      field_can_send: 0, remind_after_min: 120, webhook_url: '', stripe_account_id: '', mediator: '', insurance: '',
      terms_accepted_at: nowIso(), terms_version: '2026-12', is_demo: 1, plan: 'team', created_at: nowIso(),
    };
    db.companies.push(c);
    const uid = nid(db);
    db.users.push({ id: uid, company_id: cid, name: 'Sophie Laurent', email: `demo-${tok(6)}@extraflow.demo`, phone: '+33600000000', role: 'owner', active: 1, pass_hash: '', field_token: '', created_at: nowIso() });
    const fid = nid(db);
    db.users.push({ id: fid, company_id: cid, name: 'Karim (chef de chantier)', email: '', phone: '+33611111111', role: 'field', active: 1, pass_hash: '', field_token: tok(14), created_at: nowIso() });
    const cl1 = { id: nid(db), company_id: cid, name: 'Mme Claire Martin', phone: '+33612345678', email: 'claire.martin@exemple.fr', kind: 'b2c', project: 'Rénovation appartement — 8 quai Saint-Vincent', base_quote_ref: 'DEV-2026-118' };
    const cl2 = { id: nid(db), company_id: cid, name: 'Atelier Durand Architectes', phone: '+33698765432', email: 'chantier@durand-archi.fr', kind: 'b2b', project: 'Bureaux Part-Dieu — lot électricité', base_quote_ref: 'DEV-2026-131' };
    db.clients.push(cl1, cl2);
    for (const [label, unit, unit_price, keywords, ref] of [
      ['Prise électrique encastrée', 'u', 6500, 'prise,prises', 'PR-2PT'],
      ['Saignée + rebouchage', 'ml', 3500, 'saignée,saignee,saignées', 'SAI-ML'],
      ['Point lumineux encastré', 'u', 9000, 'point lumineux,spot,spots,luminaire', 'PT-LUM'],
      ['Peinture murs (2 couches)', 'm²', 2800, 'peinture,peindre,plafond', 'PEI-2C'],
      ['Main d’œuvre', 'h', 5500, 'heure,heures,main d’œuvre', 'MO-H'],
      ['Ampoule LED E27 9W blanc chaud (Philips)', 'u', 450, 'ampoule,ampoules,led,e27,philips,chaud', 'AMP-E27'],
      ['Ampoule LED GU10 5W blanc neutre (Osram)', 'u', 620, 'ampoule,ampoules,led,gu10,osram,neutre', 'AMP-GU10'],
      ['Ampoule LED E14 6W flamme (Legrand)', 'u', 580, 'ampoule,ampoules,led,e14,legrand,flamme', 'AMP-E14'],
    ]) db.catalog.push({ id: nid(db), company_id: cid, label, unit, unit_price, keywords, ref });

    const mk = async (cl, by, title, lines, status, extra = {}) => {
      const vat = extra.vat != null ? extra.vat : (cl.kind === 'b2c' ? 10 : 20);
      const docType = extra.docType || 'avenant';
      const t = computeTotals(lines, vat);
      const av = {
        id: nid(db), company_id: cid, client_id: cl.id, created_by: by, number: nextNumber(c, docType), doc_type: docType,
        title, description: extra.description || title, transcript: '', lines_json: JSON.stringify(t.lines),
        vat_rate: vat, total_ht: t.total_ht, total_ttc: t.total_ttc, delay_days: extra.delay || 0,
        photo: '', status, token: tok(14), contract_mode: 'distance', pay_unlock_at: 0, ai_assisted: 0,
        deposit_amount: 0, paid_amount: 0, payment_status: 'none', payment_method: '', payment_ref: '',
        invoiced_at: '', reminders_sent: 0, sent_at: 0, signed_at: '', signer_name: '', signature_png: '',
        sign_ip: '', sign_ua: '', b2c_waiver: 0, otp_verified_at: '', doc_hash: '', proof_hash: '',
        refuse_reason: '', created_at: new Date(Date.now() - (extra.ago || 1) * 86400000).toISOString(),
      };
      if (status !== 'to_validate') {
        av.doc_hash = await documentHash(av, c, cl);
        av.sent_at = Date.now() - (extra.ago || 3) * 86400000;
        addEv(db, av.id, 'sent', 'Envoyé par SMS (données de démonstration)');
      }
      if (status === 'signed' || status === 'paid') {
        const dep = depositPlan(c, t.total_ttc);
        av.signed_at = new Date(Date.now() - (extra.ago || 3) * 86400000 + 3600000).toISOString();
        av.signer_name = cl.name; av.deposit_amount = dep.amount; av.otp_verified_at = av.signed_at; av.b2c_waiver = 1;
        av.proof_hash = await sha256(av.id + av.signed_at);
        addEv(db, av.id, 'signed', 'Signé après vérification OTP (démo)');
        if (status === 'paid') { av.paid_amount = dep.amount; av.payment_status = 'paid'; av.payment_method = 'card'; addEv(db, av.id, 'paid', `${euros(dep.amount)} encaissés par carte (démo)`); }
      }
      db.avenants.push(av);
      return av;
    };
    await mk(cl1, fid, 'Ajout de 3 prises cuisine + saignée', [{ label: 'Prise électrique encastrée (îlot cuisine)', qty: 3, unit: 'u', unit_price: 6500 }, { label: 'Saignée + rebouchage', qty: 4, unit: 'ml', unit_price: 3500 }], 'paid', { ago: 6, delay: 1 });
    await mk(cl2, uid, 'Déplacement tableau électrique salle de réunion', [{ label: 'Dépose / repose tableau divisionnaire', qty: 1, unit: 'u', unit_price: 98000 }, { label: 'Main d’œuvre', qty: 6, unit: 'h', unit_price: 5500 }], 'signed', { ago: 2, delay: 2 });
    const av3 = await mk(cl1, uid, 'Peinture plafond séjour', [{ label: 'Peinture plafond (2 couches)', qty: 24, unit: 'm²', unit_price: 2800 }], 'sent', { ago: 0.2 });
    const av4 = await mk(cl2, fid, 'Spots supplémentaires open space', [{ label: 'Point lumineux encastré', qty: 6, unit: 'u', unit_price: 0 }], 'to_validate', { description: 'Le client demande 6 spots en plus dans l’open space côté fenêtres. — dicté par Karim' });
    addSms(db, cid, '+33600000000', `Karim (chef de chantier) a déclaré un extra chez Atelier Durand Architectes : « Spots supplémentaires open space ». Validez le prix en 1 clic : ${baseUrl()}/app#/edit/${av4.id}`, 'notif');
    addSms(db, cid, '+33612345678', `RenovPro – Service facturation : demande de travaux supplémentaires « Peinture plafond séjour » (739,20 € TTC). Consultez et validez en 20 s : ${baseUrl()}/s/${av3.token}`, 'avenant');
    return uid;
  }

  class Err extends Error { constructor(status, msg) { super(msg); this.status = status; } }
  const fail = (s, m) => { throw new Err(s, m); };
  const jsonRes = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

  function buildCsv(db, cid) {
    const rows = db.avenants.filter((a) => a.company_id === cid && ['signed', 'paid'].includes(a.status));
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const num = (c) => (c / 100).toFixed(2).replace('.', ',');
    const lines = [['Numéro', 'Signé le', 'Client', 'Projet', 'Objet', 'Total HT', 'TVA %', 'Total TTC', 'Acompte', 'Encaissé', 'Statut', 'Facturé le', 'Empreinte SHA-256'].map(esc).join(';')];
    for (const r of rows) {
      const cl = db.clients.find((x) => x.id === r.client_id) || {};
      lines.push([r.number, r.signed_at, cl.name, cl.project, r.title, num(r.total_ht), r.vat_rate, num(r.total_ttc), num(r.deposit_amount), num(r.paid_amount), r.status, r.invoiced_at, r.proof_hash].map(esc).join(';'));
    }
    return '\uFEFF' + lines.join('\r\n');
  }

  function avenantFields(b) {
    const t = computeTotals(b.lines, b.vat_rate);
    const photo = typeof b.photo === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(b.photo) && b.photo.length < 3_000_000 ? b.photo : '';
    const contract_mode = ['distance', 'off_premises', 'urgent'].includes(b.contract_mode) ? b.contract_mode : 'distance';
    const doc_type = b.doc_type === 'devis' ? 'devis' : 'avenant';
    return { doc_type, title: str(b.title, 120) || (t.lines[0]?.label || 'Travaux supplémentaires').slice(0, 120), description: str(b.description, 2000), transcript: str(b.transcript, 3000), photo, contract_mode, ai_assisted: b.ai_assisted ? 1 : 0, delay_days: Math.max(0, Math.min(365, Math.round(Number(b.delay_days) || 0))), ...t };
  }
  async function sendAv(db, av) {
    const c = db.companies.find((x) => x.id === av.company_id);
    const cl = db.clients.find((x) => x.id === av.client_id);
    if (av.total_ht <= 0) fail(400, 'Fixez un prix avant l’envoi : un extra sans prix est un extra perdu.');
    if (!['draft', 'to_validate'].includes(av.status)) fail(409, 'Cet avenant a déjà été envoyé.');
    const lim = planLimits(c); const u = planUsage(db, c);
    if (c.plan === 'trial' && !c.is_demo && u.signed >= lim.maxSigned) fail(402, `Vos ${TRIAL_FREE} avenants offerts ont été signés. Activez votre abonnement pour continuer.`);
    if (lim.maxPerMonth && u.monthSent >= lim.maxPerMonth) fail(402, `Limite de ${lim.maxPerMonth} avenants envoyés ce mois atteinte sur le plan ${lim.label}. Passez au plan Équipe pour des envois illimités.`);
    av.doc_hash = await documentHash(av, c, cl);
    av.status = 'sent'; av.sent_at = Date.now();
    addEv(db, av.id, 'sent', `Envoyé par SMS à ${maskPhone(cl.phone)} — empreinte ${av.doc_hash.slice(0, 16)}…`);
    const sender = (lim.branding && c.sms_sender) ? c.sms_sender : c.name;
    const kindLabel = av.doc_type === 'devis' ? 'devis' : 'demande de travaux supplémentaires';
    addSms(db, c.id, cl.phone, `${sender} – Service facturation : ${kindLabel} « ${av.title.slice(0, 60)} » (${euros(av.total_ttc)} TTC). Consultez et validez en 20 s : ${baseUrl()}/s/${av.token}`, 'avenant');
  }
  function markPaid(db, av, amount, method, ref) {
    if (av.payment_status === 'paid') return;
    const c = db.companies.find((x) => x.id === av.company_id);
    av.paid_amount = amount; av.payment_status = 'paid'; av.payment_method = method; av.payment_ref = ref; av.status = 'paid';
    addEv(db, av.id, 'paid', `${euros(amount)} encaissés (${method === 'card' ? 'carte / Apple Pay / Google Pay' : 'virement'})${ref ? ' — réf. ' + ref : ''}`);
    if (c.phone) addSms(db, c.id, c.phone, `💰 ExtraFlow : ${euros(amount)} encaissés sur ${av.number} (${av.title.slice(0, 40)}).`, 'notif');
  }

  async function handle(method, pathname, body, headers) {
    const db = loadDb();
    const getOwner = () => {
      const uid = Number(localStorage.getItem(SESS_KEY) || 0);
      const u = db.users.find((x) => x.id === uid && x.role === 'owner' && x.active);
      if (!u) fail(401, 'Session expirée, reconnectez-vous');
      return u;
    };
    const getField = () => {
      const ft = headers['x-field-token'] || headers['X-Field-Token'] || '';
      const u = db.users.find((x) => x.field_token === ft && x.role === 'field' && x.active);
      if (!u) fail(401, 'Lien terrain invalide ou révoqué. Ouvrez d’abord la démo sur cet appareil puis cliquez sur le lien de Karim.');
      return u;
    };
    const m = (re) => pathname.match(re);
    let r;

    if (method === 'GET' && pathname === '/api/health') {
      return jsonRes(200, { ok: true, modes: { sms: 'demo', payments: 'demo', ai: 'local', stt: 'browser' } });
    }
    if (method === 'POST' && pathname === '/api/auth/demo') {
      const uid = await seedDemo(db);
      saveDb(db); localStorage.setItem(SESS_KEY, String(uid));
      return jsonRes(201, { ok: true });
    }
    if (method === 'POST' && pathname === '/api/auth/signup') {
      const email = str(body.email, 120).toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(400, 'Email invalide');
      if (str(body.password, 200).length < 8) fail(400, 'Mot de passe : 8 caractères minimum');
      if (!str(body.company)) fail(400, 'Nom de l’entreprise requis');
      if (!body.accept_terms) fail(400, 'Vous devez accepter les CGU, les CGV et l’accord RGPD (DPA) pour créer un compte.');
      if (db.users.some((u) => u.email === email)) fail(409, 'Un compte existe déjà avec cet email');
      const phone = normalizePhone(body.phone);
      const siret = normalizeSiret(body.siret);
      if (siret === null) fail(400, 'SIRET invalide : saisissez exactement 14 chiffres.');
      const cid = nid(db);
      db.companies.push({ id: cid, seq: 0, name: str(body.company, 120), siret, legal_form: str(body.legal_form, 40), vat_exempt: body.vat_exempt ? 1 : 0, address: str(body.address, 200), phone, email, iban: '', bic: '', brand_color: '#0e9f6e', sector: str(body.sector, 20) || 'btp', sms_sender: cleanSender(body.company), deposit_threshold: 150000, deposit_pct: 30, card_cap: 180000, field_can_send: 0, remind_after_min: 120, webhook_url: '', stripe_account_id: '', mediator: '', insurance: str(body.insurance, 240), terms_accepted_at: nowIso(), terms_version: '2026-12', is_demo: 0, plan: 'trial', created_at: nowIso() });
      const uid = nid(db);
      db.users.push({ id: uid, company_id: cid, name: str(body.name, 120) || 'Gérant', email, phone, role: 'owner', active: 1, pass_hash: await sha256(String(body.password)), field_token: '', created_at: nowIso() });
      saveDb(db); localStorage.setItem(SESS_KEY, String(uid));
      return jsonRes(201, { ok: true });
    }
    if (method === 'POST' && pathname === '/api/auth/login') {
      const email = str(body.email, 120).toLowerCase();
      const u = db.users.find((x) => x.email === email && x.role === 'owner' && x.active);
      if (!u || u.pass_hash !== await sha256(String(body.password || ''))) fail(401, 'Email ou mot de passe incorrect');
      localStorage.setItem(SESS_KEY, String(u.id));
      return jsonRes(200, { ok: true });
    }
    if (method === 'POST' && pathname === '/api/auth/logout') {
      localStorage.removeItem(SESS_KEY);
      return jsonRes(200, { ok: true });
    }
    if (method === 'GET' && pathname === '/api/me') {
      const u = getOwner(); const c = db.companies.find((x) => x.id === u.company_id);
      return jsonRes(200, { user: { id: u.id, name: u.name, email: u.email }, company: { ...c, seq: undefined }, trial: trialInfo(db, c), limits: planLimits(c), usage: planUsage(db, c), modes: { sms: 'demo', payments: 'demo', ai: 'local', stt: 'browser' } });
    }
    if (method === 'GET' && pathname === '/api/dashboard') {
      const u = getOwner(); const cid = u.company_id; const c = db.companies.find((x) => x.id === cid);
      const ms = new Date(monthStartMs()).toISOString();
      const allAv = db.avenants.filter((a) => a.company_id === cid);
      const sum = (arr, fn) => arr.reduce((s, x) => s + fn(x), 0);
      const signed = allAv.filter((a) => ['signed', 'paid'].includes(a.status));
      const lost = allAv.filter((a) => ['refused', 'expired'].includes(a.status));
      const pending = allAv.filter((a) => ['sent', 'viewed'].includes(a.status));
      const notInv = signed.filter((a) => !a.invoiced_at);
      const secured_month = sum(signed.filter((a) => (a.signed_at || '') >= ms), (a) => a.total_ttc);
      const planCost = { solo: 7900, team: 14900, enterprise: 29900 }[c.plan] || 14900;
      const decided = signed.length + lost.length;
      return jsonRes(200, {
        stats: {
          secured_month, secured_total: sum(signed, (a) => a.total_ttc),
          collected: sum(allAv.filter((a) => a.payment_status === 'paid'), (a) => a.paid_amount),
          pending_amount: sum(pending, (a) => a.total_ttc), pending_count: pending.length,
          to_validate: allAv.filter((a) => a.status === 'to_validate').length,
          signed_count: signed.length, lost_count: lost.length,
          not_invoiced: notInv.length, not_invoiced_ht: sum(notInv, (a) => a.total_ht),
          delay_days_protected: sum(signed, (a) => a.delay_days || 0),
          sign_rate: decided ? Math.round(signed.length * 100 / decided) : null,
          roi: Math.round(secured_month / planCost * 10) / 10,
        },
        onboarding: {
          catalog: db.catalog.filter((x) => x.company_id === cid).length,
          clients: db.clients.filter((x) => x.company_id === cid).length,
          avenants: allAv.length,
        },
        avenants: allAv.filter((a) => a.status !== 'cancelled').sort((a, b) => b.id - a.id).map((a) => serializeAv(db, a)),
        sms: db.sms_log.filter((s) => s.company_id === cid).slice(0, 15),
      });
    }
    if (method === 'GET' && pathname === '/api/clients') {
      const u = getOwner();
      return jsonRes(200, db.clients.filter((x) => x.company_id === u.company_id).sort((a, b) => a.name.localeCompare(b.name)));
    }
    if (method === 'POST' && pathname === '/api/clients') {
      const u = getOwner(); const phone = normalizePhone(body.phone);
      if (!str(body.name)) fail(400, 'Nom du client requis');
      if (!phone) fail(400, 'Numéro de mobile du client invalide (ex : 06 12 34 56 78)');
      const cl = { id: nid(db), company_id: u.company_id, name: str(body.name, 120), phone, email: str(body.email, 120), kind: body.kind === 'b2b' ? 'b2b' : 'b2c', project: str(body.project, 200), base_quote_ref: str(body.base_quote_ref, 60) };
      db.clients.push(cl); saveDb(db); return jsonRes(201, cl);
    }
    if (method === 'PUT' && (r = m(/^\/api\/clients\/(\d+)$/))) {
      const u = getOwner(); const cl = db.clients.find((x) => x.id === Number(r[1]) && x.company_id === u.company_id);
      if (!cl) fail(404, 'Client introuvable');
      Object.assign(cl, { name: str(body.name, 120) || cl.name, phone: normalizePhone(body.phone) || cl.phone, email: str(body.email, 120), kind: body.kind === 'b2b' ? 'b2b' : 'b2c', project: str(body.project, 200), base_quote_ref: str(body.base_quote_ref, 60) });
      saveDb(db); return jsonRes(200, cl);
    }
    if (method === 'GET' && pathname === '/api/catalog') {
      const u = getOwner(); return jsonRes(200, db.catalog.filter((x) => x.company_id === u.company_id).sort((a, b) => a.label.localeCompare(b.label)));
    }
    if (method === 'POST' && pathname === '/api/catalog') {
      const u = getOwner(); if (!str(body.label)) fail(400, 'Libellé requis');
      const price = Math.round(Number(String(body.unit_price).replace(',', '.')) * 100);
      if (!(price > 0)) fail(400, 'Prix HT invalide');
      const label = str(body.label, 120);
      db.catalog.push({ id: nid(db), company_id: u.company_id, label, unit: str(body.unit, 12) || 'u', unit_price: price, keywords: str(body.keywords, 200).toLowerCase() || label.toLowerCase(), ref: str(body.ref, 40) });
      saveDb(db); return jsonRes(201, { ok: true });
    }
    if (method === 'POST' && pathname === '/api/catalog/import') {
      const u = getOwner(); if (!Array.isArray(body.items)) fail(400, 'Liste d’articles invalide');
      if (body.replace) db.catalog = db.catalog.filter((x) => x.company_id !== u.company_id);
      let imported = 0; let skipped = 0;
      for (const raw of body.items.slice(0, 2000)) {
        const label = str(raw?.label, 140);
        const num = typeof raw?.unit_price === 'number' ? raw.unit_price : Number(String(raw?.unit_price ?? '').replace(/[^\d.,-]/g, '').replace(',', '.'));
        const price = raw?.in_cents ? Math.round(num) : Math.round(num * 100);
        if (!label || !(price > 0) || price > 100_000_000) { skipped++; continue; }
        const ref = str(raw?.ref, 40);
        db.catalog.push({ id: nid(db), company_id: u.company_id, label, unit: str(raw?.unit, 12) || 'u', unit_price: price, ref, keywords: str(raw?.keywords, 220).toLowerCase() || [label, ref].filter(Boolean).join(', ').toLowerCase() });
        imported++;
      }
      if (!imported) fail(400, 'Aucun article valide trouvé.');
      saveDb(db); return jsonRes(201, { ok: true, imported, skipped });
    }
    if (method === 'DELETE' && (r = m(/^\/api\/catalog\/(\d+)$/))) {
      const u = getOwner(); db.catalog = db.catalog.filter((x) => !(x.id === Number(r[1]) && x.company_id === u.company_id));
      saveDb(db); return jsonRes(200, { ok: true });
    }
    if (method === 'GET' && pathname === '/api/team') {
      const u = getOwner();
      return jsonRes(200, db.users.filter((x) => x.company_id === u.company_id && x.role === 'field' && x.active).map((x) => ({ id: x.id, name: x.name, phone: x.phone, link: `${baseUrl()}/t/${x.field_token}` })));
    }
    if (method === 'POST' && pathname === '/api/team') {
      const u = getOwner(); if (!str(body.name)) fail(400, 'Nom requis');
      const c = db.companies.find((x) => x.id === u.company_id); const lim = planLimits(c);
      const active = db.users.filter((x) => x.company_id === c.id && x.active).length;
      if (lim.maxUsers && active >= lim.maxUsers) fail(402, `Le plan ${lim.label} est limité à ${lim.maxUsers} utilisateurs (vous + ${lim.maxUsers - 1} accès terrain). Passez au plan Équipe pour une équipe illimitée.`);
      db.users.push({ id: nid(db), company_id: c.id, name: str(body.name, 80), email: '', phone: normalizePhone(body.phone), role: 'field', active: 1, pass_hash: '', field_token: tok(14), created_at: nowIso() });
      saveDb(db); return jsonRes(201, { ok: true });
    }
    if (method === 'POST' && (r = m(/^\/api\/team\/(\d+)\/send-link$/))) {
      const u = getOwner(); const m2 = db.users.find((x) => x.id === Number(r[1]) && x.company_id === u.company_id && x.role === 'field' && x.active);
      if (!m2) fail(404, 'Membre introuvable'); if (!m2.phone) fail(400, 'Ajoutez un numéro de mobile à ce membre');
      const c = db.companies.find((x) => x.id === u.company_id);
      addSms(db, c.id, m2.phone, `${c.name} : voici votre accès ExtraFlow terrain (à garder en favori, aucun mot de passe) : ${baseUrl()}/t/${m2.field_token}`, 'team');
      saveDb(db); return jsonRes(200, { ok: true });
    }
    if (method === 'DELETE' && (r = m(/^\/api\/team\/(\d+)$/))) {
      const u = getOwner(); const m2 = db.users.find((x) => x.id === Number(r[1]) && x.company_id === u.company_id && x.role === 'field');
      if (m2) { m2.active = 0; m2.field_token = 'revoked-' + tok(8); }
      saveDb(db); return jsonRes(200, { ok: true });
    }
    if (method === 'PUT' && pathname === '/api/company') {
      const u = getOwner(); const c = db.companies.find((x) => x.id === u.company_id); const lim = planLimits(c);
      const cents = (v, d) => { const n = Math.round(Number(String(v).replace(',', '.')) * 100); return n > 0 ? n : d; };
      const wp = body.webhook_url !== undefined;
      const wh = wp ? str(body.webhook_url, 300) : (c.webhook_url || '');
      if (wh && !/^https:\/\//.test(wh)) fail(400, 'Le webhook doit commencer par https://');
      if (wp && wh && wh !== (c.webhook_url || '') && !lim.webhook) fail(402, 'Le webhook de facturation nécessite le plan Équipe ou supérieur.');
      const siret = body.siret !== undefined ? normalizeSiret(body.siret) : c.siret;
      if (siret === null) fail(400, 'SIRET invalide : saisissez exactement 14 chiffres.');
      Object.assign(c, {
        name: str(body.name, 120) || c.name, siret, legal_form: body.legal_form !== undefined ? str(body.legal_form, 40) : (c.legal_form || ''), vat_exempt: body.vat_exempt !== undefined ? (body.vat_exempt ? 1 : 0) : (c.vat_exempt ? 1 : 0), address: str(body.address, 200), phone: normalizePhone(body.phone) || '',
        iban: str(body.iban, 40).toUpperCase(), bic: str(body.bic, 15).toUpperCase(),
        brand_color: (lim.branding && /^#[0-9a-fA-F]{6}$/.test(body.brand_color)) ? body.brand_color : c.brand_color,
        sms_sender: lim.branding ? (body.sms_sender !== undefined ? cleanSender(body.sms_sender) : c.sms_sender) : c.sms_sender,
        deposit_threshold: cents(body.deposit_threshold, c.deposit_threshold),
        deposit_pct: Math.min(100, Math.max(10, Number(body.deposit_pct) || c.deposit_pct)),
        card_cap: cents(body.card_cap, c.card_cap),
        field_can_send: lim.twoStep ? (body.field_can_send ? 1 : 0) : c.field_can_send,
        remind_after_min: lim.autoRemind ? Math.min(1440, Math.max(30, Number(body.remind_after_min) || c.remind_after_min)) : c.remind_after_min,
        webhook_url: lim.webhook ? wh : (wp && wh === '' ? '' : (c.webhook_url || '')),
        mediator: str(body.mediator, 240), insurance: str(body.insurance, 240),
      });
      saveDb(db); return jsonRes(200, { ok: true });
    }
    if (method === 'DELETE' && pathname === '/api/account') {
      const u = getOwner(); const c = db.companies.find((x) => x.id === u.company_id);
      if (str(body.confirm, 20).toUpperCase() !== 'SUPPRIMER') fail(400, 'Tapez exactement SUPPRIMER pour confirmer.');
      if (!c.is_demo && u.pass_hash !== await sha256(String(body.password || ''))) fail(401, 'Mot de passe incorrect.');
      const avIds = new Set(db.avenants.filter((a) => a.company_id === c.id).map((a) => a.id));
      db.events = db.events.filter((e) => !avIds.has(e.avenant_id));
      db.avenants = db.avenants.filter((a) => a.company_id !== c.id);
      db.clients = db.clients.filter((x) => x.company_id !== c.id);
      db.catalog = db.catalog.filter((x) => x.company_id !== c.id);
      db.users = db.users.filter((x) => x.company_id !== c.id);
      db.sms_log = db.sms_log.filter((x) => x.company_id !== c.id);
      db.companies = db.companies.filter((x) => x.id !== c.id);
      saveDb(db); localStorage.removeItem(SESS_KEY);
      return jsonRes(200, { ok: true });
    }
    if (method === 'POST' && pathname === '/api/demo/parse') {
      const text = str(body.text, 500); if (!text) fail(400, 'Dictez ou écrivez une demande');
      const sector = str(body.sector, 20);
      const vatOverride = (body.vat_rate != null && body.vat_rate !== '') ? Number(body.vat_rate) : undefined;
      const clientKind = body.client_kind || (['agence', 'garage', 'event'].includes(sector) ? 'b2b' : 'b2c');
      const out = localParse(text, DEMO_CATALOG, { sector, docType: body.doc_type, vatRate: vatOverride, clientKind });
      const t = computeTotals(out.lines, out.vat_rate ?? vatOverride ?? 20);
      return jsonRes(200, { title: str(out.title, 120), description: str(out.description, 2000), delay_days: out.delay_days, engine: 'local', ...t });
    }
    if (method === 'POST' && (pathname === '/api/ai/parse' || pathname === '/api/field/ai/parse')) {
      const u = pathname.includes('/field/') ? getField() : getOwner();
      if (!str(body.text, 3000)) fail(400, 'Dictez ou écrivez la demande du client');
      const cat = db.catalog.filter((x) => x.company_id === u.company_id);
      const co = db.companies.find((x) => x.id === u.company_id);
      const out = localParse(str(body.text, 3000), cat, { sector: co?.sector, docType: body.doc_type, vatRate: co?.vat_exempt ? 0 : body.vat_rate, clientKind: body.client_kind });
      const t = computeTotals(out.lines, co?.vat_exempt ? 0 : (out.vat_rate ?? body.vat_rate ?? 20));
      const rawLines = out.lines.filter((l) => String(l?.label || '').trim());
      const enriched = t.lines.map((l, i) => (rawLines[i]?.candidates?.length > 1 ? { ...l, candidates: rawLines[i].candidates } : l));
      return jsonRes(200, { title: str(out.title, 120), description: str(out.description, 2000), delay_days: Math.max(0, Math.min(365, Math.round(Number(out.delay_days) || 0))), vat_rate: t.vat_rate, lines: enriched, engine: 'local' });
    }
    if (method === 'POST' && pathname.endsWith('/transcribe')) {
      fail(501, 'Sur la démo statique Surge, la dictée utilise directement le micro de votre navigateur.');
    }
    if (method === 'POST' && pathname === '/api/avenants') {
      const u = getOwner(); const c = db.companies.find((x) => x.id === u.company_id);
      const cl = db.clients.find((x) => x.id === Number(body.client_id) && x.company_id === c.id);
      if (!cl) fail(400, 'Choisissez un client');
      const f = avenantFields(body);
      const av = { id: nid(db), company_id: c.id, client_id: cl.id, created_by: u.id, number: nextNumber(c, f.doc_type), ...f, lines_json: JSON.stringify(f.lines), status: 'draft', token: tok(14), pay_unlock_at: 0, deposit_amount: 0, paid_amount: 0, payment_status: 'none', payment_method: '', payment_ref: '', invoiced_at: '', reminders_sent: 0, sent_at: 0, signed_at: '', signer_name: '', signature_png: '', sign_ip: '', sign_ua: '', b2c_waiver: 0, otp_verified_at: '', doc_hash: '', proof_hash: '', refuse_reason: '', created_at: nowIso() };
      db.avenants.push(av); addEv(db, av.id, 'created', f.ai_assisted ? 'Créé (pré-remplissage assisté par IA, validé par le pro)' : 'Créé');
      if (body.send) await sendAv(db, av);
      saveDb(db); return jsonRes(201, serializeAv(db, av, true));
    }
    if ((r = m(/^\/api\/avenants\/(\d+)$/))) {
      const u = getOwner(); const av = db.avenants.find((x) => x.id === Number(r[1]) && x.company_id === u.company_id);
      if (!av) fail(404, 'Avenant introuvable');
      if (method === 'GET') return jsonRes(200, serializeAv(db, av, true));
      if (method === 'PUT') {
        if (!['draft', 'to_validate'].includes(av.status)) fail(409, 'Un avenant envoyé est verrouillé (preuve).');
        const f = avenantFields({ ...body, doc_type: body.doc_type || av.doc_type, photo: body.photo === undefined ? av.photo : body.photo, contract_mode: body.contract_mode || av.contract_mode, ai_assisted: body.ai_assisted ?? av.ai_assisted });
        Object.assign(av, { ...f, lines_json: JSON.stringify(f.lines) });
        addEv(db, av.id, 'edited', 'Prix / contenu validé par le bureau');
        if (body.send) await sendAv(db, av);
        saveDb(db); return jsonRes(200, serializeAv(db, av, true));
      }
    }
    if (method === 'POST' && (r = m(/^\/api\/avenants\/(\d+)\/(send|remind|invoiced|transfer-received|cancel)$/))) {
      const u = getOwner(); const av = db.avenants.find((x) => x.id === Number(r[1]) && x.company_id === u.company_id);
      if (!av) fail(404, 'Avenant introuvable');
      const act = r[2]; const c = db.companies.find((x) => x.id === u.company_id); const cl = db.clients.find((x) => x.id === av.client_id);
      if (act === 'send') { await sendAv(db, av); saveDb(db); return jsonRes(200, serializeAv(db, av, true)); }
      if (act === 'remind') {
        if (!['sent', 'viewed'].includes(av.status)) fail(409, 'Relance impossible pour ce statut');
        const sender = (planLimits(c).branding && c.sms_sender) ? c.sms_sender : c.name;
        addSms(db, c.id, cl.phone, `${sender} : rappel — votre validation est attendue pour « ${av.title.slice(0, 50)} » (${euros(av.total_ttc)} TTC) : ${baseUrl()}/s/${av.token}`, 'reminder');
        av.reminders_sent = (av.reminders_sent || 0) + 1; addEv(db, av.id, 'reminder', 'Relance SMS manuelle');
      } else if (act === 'invoiced') { av.invoiced_at = nowIso(); addEv(db, av.id, 'invoiced', 'Reporté sur la facture'); }
      else if (act === 'transfer-received') { markPaid(db, av, av.deposit_amount || av.total_ttc, 'transfer', av.number); }
      else if (act === 'cancel') { av.status = 'cancelled'; addEv(db, av.id, 'cancelled', 'Annulé par le bureau'); }
      saveDb(db); return jsonRes(200, { ok: true });
    }
    if (method === 'POST' && pathname === '/api/billing/upgrade') {
      const u = getOwner(); const c = db.companies.find((x) => x.id === u.company_id);
      const plan = ['solo', 'team', 'enterprise'].includes(body.plan) ? body.plan : 'team';
      c.plan = plan; saveDb(db);
      return jsonRes(200, { ok: true, simulated: true, plan, label: PLANS[plan].label });
    }
    if (method === 'POST' && pathname === '/api/stripe/connect') fail(400, 'Mode démo Surge : paiements simulés.');
    if (method === 'GET' && pathname === '/api/field/me') {
      const u = getField(); const c = db.companies.find((x) => x.id === u.company_id); const lim = planLimits(c);
      return jsonRes(200, {
        user: { name: u.name }, company: { name: c.name, brand_color: lim.branding ? c.brand_color : '#0e9f6e', field_can_send: !lim.twoStep || !!c.field_can_send, is_demo: !!c.is_demo, plan: c.plan },
        limits: lim, usage: planUsage(db, c), stt: 'browser',
        clients: db.clients.filter((x) => x.company_id === c.id).sort((a, b) => b.id - a.id),
        recent: db.avenants.filter((a) => a.created_by === u.id).sort((a, b) => b.id - a.id).slice(0, 8),
      });
    }
    if (method === 'POST' && pathname === '/api/field/clients') {
      const u = getField(); const phone = normalizePhone(body.phone);
      if (!str(body.name)) fail(400, 'Nom du client requis'); if (!phone) fail(400, 'Numéro de mobile invalide');
      const cl = { id: nid(db), company_id: u.company_id, name: str(body.name, 120), phone, email: '', kind: body.kind === 'b2b' ? 'b2b' : 'b2c', project: '', base_quote_ref: '' };
      db.clients.push(cl); saveDb(db); return jsonRes(201, cl);
    }
    if (method === 'POST' && pathname === '/api/field/avenants') {
      const u = getField(); const c = db.companies.find((x) => x.id === u.company_id); const lim = planLimits(c);
      const cl = db.clients.find((x) => x.id === Number(body.client_id) && x.company_id === c.id); if (!cl) fail(400, 'Choisissez un client');
      const f = avenantFields(body);
      const make = (status) => { const av = { id: nid(db), company_id: c.id, client_id: cl.id, created_by: u.id, number: nextNumber(c), ...f, lines_json: JSON.stringify(f.lines), status, token: tok(14), pay_unlock_at: 0, deposit_amount: 0, paid_amount: 0, payment_status: 'none', payment_method: '', payment_ref: '', invoiced_at: '', reminders_sent: 0, sent_at: 0, signed_at: '', signer_name: '', signature_png: '', sign_ip: '', sign_ua: '', b2c_waiver: 0, otp_verified_at: '', doc_hash: '', proof_hash: '', refuse_reason: '', created_at: nowIso() }; db.avenants.push(av); addEv(db, av.id, 'created', status === 'to_validate' ? 'Déclaré depuis le terrain — en attente de validation du prix' : 'Créé'); return av; };
      if (!lim.twoStep) {
        if (body.send && f.total_ht <= 0) fail(400, 'Fixez un prix pour envoyer directement, ou passez au plan Équipe pour la validation par le bureau (mode 2 temps).');
        const av = make('draft'); if (body.send) await sendAv(db, av); saveDb(db);
        return jsonRes(201, { ok: true, status: av.status, number: av.number });
      }
      const direct = c.field_can_send && body.send && f.total_ht > 0;
      const av = make(direct ? 'draft' : 'to_validate');
      if (direct) await sendAv(db, av);
      else if (c.phone) addSms(db, c.id, c.phone, `🔔 ${u.name} a déclaré un extra chez ${cl.name} : « ${av.title.slice(0, 50)} ». Validez le prix : ${baseUrl()}/app#/edit/${av.id}`, 'notif');
      saveDb(db); return jsonRes(201, { ok: true, status: av.status, number: av.number });
    }
    if ((r = m(/^\/api\/sign\/([^/]+)(?:\/(otp|confirm|refuse|pay|demo-pay))?$/))) {
      const av = db.avenants.find((x) => x.token === r[1]);
      if (!av || ['draft', 'to_validate'].includes(av.status)) fail(404, 'Lien introuvable dans ce navigateur. En mode démo Surge, ouvrez le lien depuis le même appareil que l’espace pro.');
      if (av.status === 'cancelled') fail(410, 'Cette demande a été annulée par le professionnel.');
      const c = db.companies.find((x) => x.id === av.company_id); const cl = db.clients.find((x) => x.id === av.client_id);
      const sub = r[2];
      if (method === 'GET' && !sub) {
        if (av.status === 'sent') { av.status = 'viewed'; addEv(db, av.id, 'viewed', 'Ouvert par le client'); saveDb(db); }
        const plan = av.deposit_amount ? { amount: av.deposit_amount, pct: Math.round(av.deposit_amount * 100 / av.total_ttc), mode: av.deposit_amount >= av.total_ttc ? 'full' : 'deposit' } : depositPlan(c, av.total_ttc);
        return jsonRes(200, {
          number: av.number, doc_type: av.doc_type || 'avenant', title: av.title, description: av.description, lines: JSON.parse(av.lines_json), vat_rate: av.vat_rate,
          total_ht: av.total_ht, total_ttc: av.total_ttc, delay_days: av.delay_days, photo: av.photo, status: av.status,
          contract_mode: av.contract_mode || 'distance', pay_unlock_at: av.pay_unlock_at || 0,
          pay_locked: cl.kind === 'b2c' && av.contract_mode === 'off_premises' && (av.pay_unlock_at || 0) > Date.now(),
          signed_at: av.signed_at, signer_name: av.signer_name, payment_status: av.payment_status, paid_amount: av.paid_amount,
          created_at: av.created_at, doc_hash: av.doc_hash, plan,
          company: { name: c.name, siret: c.siret, legal_form: c.legal_form || '', address: c.address, email: c.email, brand_color: planLimits(c).branding ? c.brand_color : '#0e9f6e', iban: c.iban, bic: c.bic, mediator: c.mediator, insurance: c.insurance },
          client: { name: cl.name, kind: cl.kind, project: cl.project, base_quote_ref: cl.base_quote_ref, phone_masked: maskPhone(cl.phone) },
          payments: 'demo', card_enabled: true, sms_demo: true,
        });
      }
      if (method === 'POST' && sub === 'otp') {
        const code = String(Math.floor(100000 + Math.random() * 900000));
        av.otp_hash = await sha256(code + av.token); av.otp_expires = Date.now() + 600000;
        addSms(db, c.id, cl.phone, `${code} est votre code de signature pour ${av.number} (${c.name}).`, 'otp');
        addEv(db, av.id, 'otp_sent', `Code envoyé au ${maskPhone(cl.phone)}`); saveDb(db);
        return jsonRes(200, { ok: true, phone: maskPhone(cl.phone), demo_code: code });
      }
      if (method === 'POST' && sub === 'confirm') {
        if (!['sent', 'viewed'].includes(av.status)) fail(409, 'Cette demande n’est plus en attente de signature');
        if (await sha256(str(body.code, 10) + av.token) !== av.otp_hash) fail(400, 'Code incorrect');
        const sig = String(body.signature || ''); if (!/^data:image\/png;base64,/.test(sig) || sig.length < 1000) fail(400, 'Merci de signer dans le cadre');
        const name = str(body.signer_name, 120); if (name.length < 2) fail(400, 'Indiquez votre nom');
        if (!body.accept) fail(400, 'Vous devez accepter les travaux et leur prix');
        if (cl.kind === 'b2c' && !body.waiver) fail(400, 'Cochez la demande d’exécution immédiate.');
        const signedAt = nowIso(); const ua = navigator.userAgent.slice(0, 200); const ip = 'démo-navigateur';
        const proof = await sha256([av.doc_hash, await sha256(sig), signedAt, ip, cl.phone, ua, name].join('|'));
        const plan = depositPlan(c, av.total_ttc);
        const payUnlockAt = (cl.kind === 'b2c' && av.contract_mode === 'off_premises') ? (Date.now() + 7 * 86400000) : 0;
        Object.assign(av, { status: 'signed', signed_at: signedAt, signer_name: name, signature_png: sig, sign_ip: ip, sign_ua: ua, b2c_waiver: body.waiver ? 1 : 0, proof_hash: proof, otp_verified_at: signedAt, otp_hash: '', deposit_amount: plan.amount, pay_unlock_at: payUnlockAt });
        addEv(db, av.id, 'otp_verified', `Identité confirmée par code SMS (${maskPhone(cl.phone)})`);
        if (cl.kind === 'b2c') addEv(db, av.id, 'waiver', av.contract_mode === 'urgent' ? 'Réparation urgente (art. L221-28 8°)' : 'Demande expresse d’exécution immédiate (art. L221-25)');
        if (payUnlockAt) addEv(db, av.id, 'pay_locked', `Acompte programmé à J+7 (art. L221-10)`);
        addEv(db, av.id, 'signed', `Signé par ${name} — preuve ${proof.slice(0, 16)}…`);
        saveDb(db); return jsonRes(200, { ok: true });
      }
      if (method === 'POST' && sub === 'refuse') {
        av.status = 'refused'; av.refuse_reason = str(body.reason, 500); addEv(db, av.id, 'refused', av.refuse_reason || 'Refusé sans motif');
        saveDb(db); return jsonRes(200, { ok: true });
      }
      if (method === 'POST' && sub === 'pay') {
        if (cl.kind === 'b2c' && av.contract_mode === 'off_premises' && av.pay_unlock_at > Date.now()) fail(403, 'Paiement bloqué 7 jours (art. L221-10).');
        if (body.method === 'transfer') {
          if (!c.iban) fail(400, 'Aucun IBAN renseigné.');
          av.payment_status = 'transfer_pending'; av.payment_method = 'transfer'; av.payment_ref = av.number; saveDb(db);
          return jsonRes(200, { iban: c.iban, bic: c.bic, holder: c.name, reference: av.number, amount: av.deposit_amount });
        }
        return jsonRes(200, { demo: true });
      }
      if (method === 'POST' && sub === 'demo-pay') {
        if (cl.kind === 'b2c' && av.contract_mode === 'off_premises' && av.pay_unlock_at > Date.now()) fail(403, 'Paiement bloqué 7 jours (art. L221-10).');
        markPaid(db, av, av.deposit_amount, 'card', 'DEMO-' + tok(4).toUpperCase()); saveDb(db);
        return jsonRes(200, { ok: true });
      }
    }
    if (method === 'GET' && (r = m(/^\/api\/cert\/([^/]+)$/))) {
      const av = db.avenants.find((x) => x.token === r[1]);
      if (!av || !['signed', 'paid'].includes(av.status)) fail(404, 'Certificat introuvable dans ce navigateur.');
      const c = db.companies.find((x) => x.id === av.company_id); const cl = db.clients.find((x) => x.id === av.client_id);
      const recomputed = await documentHash(av, c, cl);
      const proofCheck = av.signature_png ? await sha256([av.doc_hash, await sha256(av.signature_png), av.signed_at, av.sign_ip, cl.phone, av.sign_ua, av.signer_name].join('|')) : av.proof_hash;
      return jsonRes(200, {
        number: av.number, title: av.title, description: av.description, lines: JSON.parse(av.lines_json), vat_rate: av.vat_rate,
        total_ht: av.total_ht, total_ttc: av.total_ttc, delay_days: av.delay_days, photo: av.photo,
        company: { name: c.name, siret: c.siret, legal_form: c.legal_form || '', address: c.address, brand_color: planLimits(c).branding ? c.brand_color : '#0e9f6e' },
        client: { name: cl.name, kind: cl.kind, project: cl.project, base_quote_ref: cl.base_quote_ref, phone_masked: maskPhone(cl.phone) },
        signer_name: av.signer_name, signed_at: av.signed_at, signature: av.signature_png, ip: av.sign_ip, ua: av.sign_ua,
        contract_mode: av.contract_mode || 'distance', pay_unlock_at: av.pay_unlock_at || 0, ai_assisted: !!av.ai_assisted,
        otp_verified_at: av.otp_verified_at, waiver: !!av.b2c_waiver, doc_hash: av.doc_hash, proof_hash: av.proof_hash,
        integrity: { document: recomputed === av.doc_hash, proof: proofCheck === av.proof_hash },
        deposit_amount: av.deposit_amount, paid_amount: av.paid_amount, payment_status: av.payment_status,
        events: db.events.filter((e) => e.avenant_id === av.id),
      });
    }
    fail(404, 'Route inconnue');
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const rawUrl = typeof input === 'string' ? input : input?.url || '';
    const u = new URL(rawUrl, location.href);
    if (u.origin !== location.origin || !u.pathname.startsWith('/api/')) return origFetch(input, init);
    const method = (init.method || (typeof input !== 'string' && input?.method) || 'GET').toUpperCase();
    let body = {};
    if (typeof init.body === 'string' && init.body) { try { body = JSON.parse(init.body); } catch {} }
    const headers = init.headers instanceof Headers ? Object.fromEntries(init.headers.entries()) : (init.headers || {});
    try { return await handle(method, u.pathname, body, headers); }
    catch (e) { return jsonRes(e.status || 500, { error: e.message || 'Erreur démo' }); }
  };

  // Intercepte les liens de téléchargement CSV / export RGPD JSON
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href="/api/export.csv"], a[href="/api/account/export"]');
    if (!a) return;
    e.preventDefault();
    const db = loadDb();
    const uid = Number(localStorage.getItem(SESS_KEY) || 0);
    const u = db.users.find((x) => x.id === uid);
    if (!u) return;
    const isCsv = a.getAttribute('href').endsWith('.csv');
    const content = isCsv ? buildCsv(db, u.company_id) : JSON.stringify({
      exported_at: nowIso(), company: db.companies.find((c) => c.id === u.company_id),
      clients: db.clients.filter((x) => x.company_id === u.company_id),
      avenants: db.avenants.filter((x) => x.company_id === u.company_id),
    }, null, 2);
    const blob = new Blob([content], { type: isCsv ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const dl = document.createElement('a'); dl.href = url; dl.download = isCsv ? 'extraflow-avenants-signes.csv' : 'extraflow-mes-donnees.json';
    document.body.appendChild(dl); dl.click(); dl.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
})();
