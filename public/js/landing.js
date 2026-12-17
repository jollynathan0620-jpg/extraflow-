import { $, $$, esc, euros, api, toast, busy, ico, createDictation, waveHtml, fmtSec, updateWave, signaturePad, totalsOf, openQuotePreview } from './common.js?v=8';

// Ouvrir le vrai espace pro démo (1 clic)
$$('[data-demo]').forEach((b) => b.addEventListener('click', () => busy(b, async () => {
  try { await api('/api/auth/demo', { method: 'POST' }); location.href = '/app'; }
  catch (e) { toast(e.message, 'err'); }
})));

// Nav au scroll + barre mobile discrète
const mobBar = $('#mobBar');
addEventListener('scroll', () => {
  $('#nav').classList.toggle('scrolled', scrollY > 10);
  if (mobBar) {
    const demoRect = $('#demo-live')?.getBoundingClientRect();
    const onDemo = demoRect && demoRect.top < 260 && demoRect.bottom > 180;
    mobBar.classList.toggle('hidden', scrollY < 420 || !!onDemo);
  }
}, { passive: true });

// ---------- Démo interactive immédiate ----------
let sttLive = false;
let sender = "Élec'Pro Lyon";
let clientName = 'Mme Claire Martin';
let activeSector = 'electricien';
let docType = 'devis';
let vatRate = 10;
let isPreset = true;
let showPrices = false;
let current = {
  title: 'Fourniture et pose de prise électrique encastrée (+1)',
  description: 'Suite à votre demande, veuillez trouver ci-dessous notre devis détaillé pour les prestations suivantes : fourniture et pose de prise électrique encastrée, réalisation de saignée et rebouchage. Les travaux sont réalisés dans le respect des règles de l’art, incluant la protection de la zone d’intervention et le nettoyage de fin de chantier.',
  lines: [
    { label: 'Fourniture et pose de prise électrique encastrée', detail: 'Encastrement, raccordement au circuit existant, fixation de l’appareillage et essais.', qty: 3, unit: 'u', unit_price: 6500, total: 19500, price_source: 'catalog' },
    { label: 'Réalisation de saignée et rebouchage', detail: 'Traçage, rainurage, passage de gaine ICTA et rebouchage prêt à peindre.', qty: 4, unit: 'ml', unit_price: 3500, total: 14000, price_source: 'catalog' },
  ],
  vat_rate: 10, total_ht: 33500, total_ttc: 36850, delay_days: 1,
};

api('/api/health').then((h) => {
  sttLive = h?.modes?.stt && h.modes.stt !== 'browser';
  $('#dEngine').textContent = sttLive ? `Dictée vocale ${h.modes.stt === 'groq' ? 'Whisper IA' : 'Gemini'} prête · aucun vrai SMS envoyé` : 'Dictée navigateur prête · aucun vrai SMS envoyé';
}).catch(() => {});

const pad = signaturePad($('#dpPad'));

function goView(v) {
  $$('#dPhone .dp-view').forEach((el) => el.classList.toggle('on', el.dataset.v === v));
  $$('#dpDots button').forEach((b) => b.classList.toggle('on', b.dataset.go === v));
  if (v === 'sign') requestAnimationFrame(() => pad.ensureSized());
}

function syncVatButtons() {
  $$('#dVat [data-v]').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === Number(vatRate)));
}
function recalcCurrent() {
  const t = totalsOf(current.lines || [], vatRate);
  current.vat_rate = vatRate;
  current.total_ht = t.ht;
  current.total_ttc = t.ttc;
  (current.lines || []).forEach((l) => { l.total = Math.round((Number(l.qty) || 0) * (l.unit_price || 0)); });
}
function renderPricesEditor() {
  const box = $('#dPrices');
  if (!box) return;
  const lines = current.lines || [];
  const hasMissing = lines.some((l) => !l.unit_price);
  const open = showPrices || hasMissing;
  box.classList.toggle('hidden', !open || !lines.length);
  $('#dTogglePrices').textContent = open ? 'Masquer les prix ▴' : 'Ajuster les prix ▾';
  if (!open || !lines.length) return;
  const srcLabel = (l) => !l.unit_price ? ['Prix fournisseur à saisir (€ HT / ' + esc(l.unit || 'u') + ')', '']
    : l.price_source === 'dictated' ? ['Prix dicté', 'ok'] : ['Grille d’exemple (modifiable)', 'ok'];
  box.innerHTML = lines.map((l, i) => {
    const [txt, cls] = srcLabel(l);
    return `<div class="dp-row">
      <div><span><b>${esc(l.qty)} ${esc(l.unit || 'u')}</b> · ${esc(l.label)}</span><small class="${cls}">${txt}</small></div>
      <div class="dp-in-wrap"><input type="number" min="0" step="0.5" data-pi="${i}" value="${l.unit_price ? (l.unit_price / 100) : ''}" placeholder="0 €" class="${!l.unit_price ? 'miss' : ''}"><span class="tiny">€ HT</span></div>
    </div>`;
  }).join('');
}
function renderPhone() {
  recalcCurrent();
  const customCo = $('#dCompany')?.value.trim();
  const brand = customCo || sender;
  const twoStep = $('#dTwoStep').checked;
  const from = twoStep ? `${brand} – Service facturation` : brand;
  const kindWord = docType === 'devis' ? 'devis' : 'demande de travaux supplémentaires';
  const hasMissing = (current.lines || []).some((l) => !l.unit_price);
  const vatLbl = String(vatRate).replace('.', ',') + ' %';
  $('#dpHead').textContent = `Messages · ${brand}`;
  $('#dpSmsBody').innerHTML = `<b>${esc(from)} :</b> ${kindWord} « ${esc(current.title)} » (<b>${current.total_ttc ? euros(current.total_ttc) + ' TTC' : 'à chiffrer'}${hasMissing && current.total_ttc ? ' + lignes à chiffrer' : ''}</b>).<br><br>Consultez et validez en 20 s :<br><span class="ph-link">extraflow.fr/s/demo →</span>`;
  $('#dpBrand').textContent = `${brand} · ${docType === 'devis' ? 'DEVIS' : 'AVENANT'}`;
  $('#dpTitle').textContent = current.title;
  $('#dpLines').innerHTML = current.lines.map((l) => `<div class="ph-line"><span>${esc(l.qty)} ${esc(l.unit)} × ${esc(l.label)}</span><b>${l.total ? euros(l.total) : 'à chiffrer'}</b></div>`).join('');
  const vatEl = $('#dpVat');
  if (current.total_ht) { vatEl.innerHTML = `<span>HT + TVA ${vatLbl}</span><span>${euros(current.total_ht)} + ${euros(current.total_ttc - current.total_ht)}</span>`; vatEl.classList.remove('hidden'); }
  else vatEl.classList.add('hidden');
  $('#dpTotal').textContent = current.total_ttc ? `${euros(current.total_ttc)}` : 'À chiffrer';
  const d = $('#dpDelay');
  if (current.delay_days) { d.innerHTML = `⏱ Impact délai : <b>+${current.delay_days} jour${current.delay_days > 1 ? 's' : ''} validé${current.delay_days > 1 ? 's' : ''}</b>`; d.classList.remove('hidden'); }
  else d.classList.add('hidden');
  $('#dpDoneMeta').innerHTML = `${esc(clientName)} · <b>${euros(current.total_ttc)} TTC</b>${current.delay_days ? `<br>+${current.delay_days} jour(s) de délai protégé(s)` : ''}<br>Certificat SHA-256 généré`;
  $('#dpPay').textContent = `Apple Pay / CB · ${euros(current.total_ttc)}`;
}
function openDemoPdf() {
  const customCo = $('#dCompany')?.value.trim();
  const isB2b = ['agence', 'garage', 'event'].includes(activeSector);
  openQuotePreview({
    doc_type: docType,
    number: docType === 'devis' ? 'DEV-2026-0042' : 'AV-2026-0042',
    title: current.title,
    description: current.description,
    lines: current.lines,
    vat_rate: vatRate,
    total_ht: current.total_ht,
    total_ttc: current.total_ttc,
    delay_days: current.delay_days,
    is_demo: true,
    company: { name: customCo || sender, siret: '912 345 678 00019 (exemple)', address: '12 rue Garibaldi, 69003 Lyon', brand_color: '#0e9f6e' },
    client: { name: clientName, kind: isB2b ? 'b2b' : 'b2c', project: 'Intervention selon demande client', base_quote_ref: 'DEV-2026-0018' },
  });
}

async function sendDemo({ quiet = false } = {}) {
  const text = $('#dText').value.trim();
  if (!text) return quiet ? null : toast('Dictez ou écrivez une demande à tester', 'err');
  try {
    const isB2b = ['agence', 'garage', 'event'].includes(activeSector);
    const r = await api('/api/demo/parse', { method: 'POST', body: { text, sector: activeSector === 'reno' ? 'btp' : activeSector, doc_type: docType, vat_rate: vatRate, client_kind: isB2b ? 'b2b' : 'b2c' } });
    current = r;
    if (r.vat_rate != null) { vatRate = Number(r.vat_rate); syncVatButtons(); }
    renderPhone();
    renderPricesEditor();
    pad.clear();
    goView('doc');
    if (!quiet) toast((r.lines || []).some((l) => !l.unit_price) ? 'Devis rédigé ! Complétez le prix fournisseur à gauche.' : 'Devis rédigé et envoyé sur le téléphone ✓', 'ok');
  } catch (e) { toast(e.message, 'err'); }
}

$('#demoScenarios').addEventListener('click', (e) => {
  const b = e.target.closest('.sc'); if (!b) return;
  dict.cancel();
  $$('#demoScenarios .sc').forEach((x) => x.classList.toggle('on', x === b));
  $('#dText').value = b.dataset.text;
  isPreset = true; showPrices = false;
  activeSector = b.dataset.k;
  if (b.dataset.vat != null) { vatRate = Number(b.dataset.vat); syncVatButtons(); }
  sender = b.dataset.sender;
  clientName = b.dataset.client;
  sendDemo({ quiet: true });
});
$('#dDocType').addEventListener('click', (e) => {
  const b = e.target.closest('[data-dt]'); if (!b) return;
  docType = b.dataset.dt;
  $$('#dDocType [data-dt]').forEach((x) => x.classList.toggle('on', x === b));
  renderPhone();
  if ($('#dText').value.trim()) sendDemo({ quiet: true });
});
$('#dVat').addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]'); if (!b) return;
  vatRate = Number(b.dataset.v); syncVatButtons(); renderPhone();
});
$('#dPrices').addEventListener('input', (e) => {
  const inp = e.target.closest('[data-pi]'); if (!inp) return;
  const l = current.lines[Number(inp.dataset.pi)]; if (!l) return;
  l.unit_price = Math.max(0, Math.round((parseFloat(String(inp.value).replace(',', '.')) || 0) * 100));
  l.price_source = l.unit_price ? 'dictated' : 'manual';
  inp.classList.toggle('miss', !l.unit_price);
  renderPhone();
});
$('#dTogglePrices').addEventListener('click', () => { showPrices = !showPrices; renderPricesEditor(); });
$('#dSend').addEventListener('click', (e) => busy(e.currentTarget, () => sendDemo()));
$('#dPreview').addEventListener('click', openDemoPdf);
$('#dpPdf').addEventListener('click', openDemoPdf);
$('#dCompany').addEventListener('input', renderPhone);
$('#dTwoStep').addEventListener('change', renderPhone);
$('#dpOpenSms').addEventListener('click', () => goView('doc'));
$('#dpToSign').addEventListener('click', () => goView('sign'));
$('#dpClear').addEventListener('click', () => pad.clear());
$('#dpConfirm').addEventListener('click', () => {
  if (!pad.hasInk()) return toast('Tracez une petite signature dans le cadre blanc', 'err');
  goView('done');
  toast('Signé ! Votre client et vous avez chacun la preuve.', 'ok');
});
$('#dpReplay').addEventListener('click', () => { pad.clear(); goView('sms'); $('#dText').focus(); });
$('#dpDots').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) goView(b.dataset.go); });

// Micro réel sur la démo landing
let waveEl = null;
const dict = createDictation({
  transcribeUrl: '/api/demo/transcribe',
  preferServer: () => sttLive,
  onText: (t, meta) => {
    $('#dText').value = t;
    isPreset = false;
    if (meta?.final && t.trim()) sendDemo();
  },
  onLevel: (lvl) => updateWave(waveEl, lvl),
  onError: (msg) => {
    const box = $('#dMicErr');
    if (!msg) { box.classList.add('hidden'); box.textContent = ''; return; }
    box.textContent = msg; box.classList.remove('hidden');
  },
  onState: ({ active, transcribing, seconds, mode }) => {
    const btn = $('#dMic');
    btn.classList.toggle('rec', active);
    btn.classList.toggle('busy', transcribing);
    btn.disabled = transcribing;
    if (transcribing) {
      btn.innerHTML = '<span class="spinner" style="width:24px;height:24px"></span>';
      $('#dMicHint').innerHTML = '<b>Transcription en cours…</b>';
    } else if (active) {
      btn.innerHTML = ico('stop', 'lg');
      btn.setAttribute('aria-label', 'Arrêter la dictée');
      $('#dMicHint').innerHTML = `${waveHtml}<b>Enregistrement ${fmtSec(seconds)}</b> — parlez puis réappuyez.`;
      waveEl = $('#dMicHint .wave');
      if (mode === 'browser') waveEl.classList.add('idle');
    } else {
      btn.innerHTML = ico('mic', 'lg');
      btn.setAttribute('aria-label', 'Dicter au micro');
      waveEl = null;
      if (!$('#dMicErr').textContent) $('#dMicHint').textContent = 'Appuyez sur le micro et parlez, ou modifiez le texte librement.';
    }
  },
});
$('#dMic').addEventListener('click', () => {
  if (!dict.active && isPreset) { $('#dText').value = ''; isPreset = false; }
  dict.toggle($('#dText').value);
});
$('#dText').addEventListener('input', () => { isPreset = false; dict.syncText($('#dText').value); });
$('#dRestart').addEventListener('click', () => {
  isPreset = false; showPrices = false;
  const wasActive = dict.active;
  dict.restart('');
  $('#dPrices').classList.add('hidden');
  $('#dMicErr').classList.add('hidden');
  if (!wasActive) { $('#dMicHint').textContent = 'Texte effacé — appuyez sur le micro ou tapez votre demande.'; $('#dText').focus(); }
});

syncVatButtons();
renderPhone();

// ---------- Toggle Mensuel / Annuel (-20 %) ----------
$('#billToggle')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cycle]'); if (!b) return;
  const c = b.dataset.cycle;
  $$('#billToggle button').forEach((x) => x.classList.toggle('on', x === b));
  $$('[data-price]').forEach((el) => { el.textContent = c === 'annual' ? el.dataset.a : el.dataset.m; });
  $$('[data-note]').forEach((el) => { el.textContent = c === 'annual' ? el.dataset.a : el.dataset.m; });
  $$('[data-plan-link]').forEach((a) => { a.href = c === 'annual' ? '/app?cycle=annual#signup' : '/app?cycle=monthly#signup'; });
});

// ---------- Pages dédiées par métier (/btp, /electricien, /agence, /architecte, /garage, /event) ----------
const VERTICALS = {
  electricien: { sc: 'electricien', pill: 'Pour électriciens et entreprises d’électricité générale', h1: 'Fini les prises offertes.<br><span class="hl">Fini les soirées devis.</span>', lead: '« Vous pouvez rajouter 3 prises et une saignée ? » Dictez-le en <b>8&nbsp;secondes</b> sur le chantier. Votre client valide le prix et le délai par SMS en 20 secondes.', title: 'ExtraFlow Électriciens — Fini les prises offertes' },
  btp: { sc: 'btp', pill: 'Pour artisans et PME du BTP & de la rénovation', h1: 'Fini les travaux en plus offerts.<br><span class="hl">Fini les litiges de chantier.</span>', lead: 'Chaque avenant demandé à l’oral est dicté en <b>8&nbsp;secondes</b>, validé par SMS (art. 1793, L221-10 &amp; L221-25) et envoyé directement à votre facturation.', title: 'ExtraFlow BTP — Avenants de chantier en 20 secondes' },
  agence: { sc: 'agence', pill: 'Pour agences web, studios créa, ESN et cabinets de conseil', h1: 'Fini le hors-forfait offert.<br><span class="hl">Protégez chaque projet.</span>', lead: '« Vous pouvez juste rajouter cette page ? » Envoyez l’avenant par SMS en <b>20&nbsp;secondes</b> avant de lancer la prod — vos chefs de projet restent sereins, vos délais sont signés.', title: 'ExtraFlow Agences — Stoppez le hors-forfait non facturé' },
  architecte: { sc: 'btp', pill: 'Pour architectes d’intérieur et maîtres d’œuvre', h1: 'Chaque choix en visite.<br><span class="hl">Validé et signé sur place.</span>', lead: 'Changement de carrelage, finition sur-mesure, aléa chantier : dictez-le pendant la visite, votre client signe la plus-value et le délai depuis son mobile.', title: 'ExtraFlow Architectes — Plus-values validées en visite' },
  garage: { sc: 'garage', pill: 'Pour garages, carrosseries, maintenance et nautisme', h1: 'Fini les réparations contestées<br><span class="hl">à la remise des clés.</span>', lead: 'Pièce usée découverte après démontage ? Envoyez l’ordre de réparation complémentaire par SMS avec photo. Votre client signe avant que vous ne montiez la pièce.', title: 'ExtraFlow Garages — Ordres de réparation signés par SMS' },
  event: { sc: 'event', pill: 'Pour traiteurs, wedding planners, régies et événementiel', h1: 'Couverts &amp; options du jour J.<br><span class="hl">Signés avant la soirée.</span>', lead: '15 invités en plus ou 1 heure de DJ supplémentaire : plus aucune contestation à J+15. Le client valide sur son téléphone en 20 secondes.', title: 'ExtraFlow Événementiel — Extras signés le jour J' },
};
const slug = location.pathname.replace(/^\/|\/$/g, '').toLowerCase();
if (VERTICALS[slug]) {
  const v = VERTICALS[slug];
  $('#heroPill').innerHTML = `<span class="dot-live"></span> ${v.pill}`;
  $('#heroTitle').innerHTML = v.h1;
  $('#heroLead').innerHTML = v.lead;
  document.title = v.title;
  const tag = $(`a.strip-tag[href="/${slug}"]`);
  if (tag) tag.classList.add('on');
  const btn = $(`#demoScenarios .sc[data-k="${v.sc}"]`);
  if (btn && !btn.classList.contains('on')) {
    $$('#demoScenarios .sc').forEach((x) => x.classList.toggle('on', x === btn));
    $('#dText').value = btn.dataset.text;
    sender = btn.dataset.sender;
    clientName = btn.dataset.client;
    activeSector = btn.dataset.k;
    if (btn.dataset.vat != null) { vatRate = Number(btn.dataset.vat); syncVatButtons(); }
    sendDemo({ quiet: true });
  }
}

// ---------- Calculateur ----------
const fmt = (n) => Math.round(n).toLocaleString('fr-FR', { useGrouping: 'always' }) + ' €';
function calc() {
  const ca = +$('#ca').value; const pct = +$('#pct').value;
  const lost = ca * pct / 100; const won = lost * 0.6; const cost = 149 * 12;
  $('#caOut').textContent = fmt(ca); $('#pctOut').textContent = String(pct).replace('.', ',') + ' %';
  $('#lost').textContent = fmt(lost); $('#won').textContent = fmt(won); $('#cost').textContent = fmt(cost);
  $('#roi').textContent = '× ' + (won / cost).toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
}
$('#ca').addEventListener('input', calc); $('#pct').addEventListener('input', calc); calc();
