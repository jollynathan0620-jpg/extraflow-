import { $, $$, esc, euros, eurosRound, fmtDate, api, toast, badge, busy, compressImage, createDictation, waveHtml, fmtSec, updateWave, linesEditor, totalsOf, ico, openQuotePreview, vatLegalNote, formatSiretInput, parseCatalogText, downloadCatalogTemplate, openChoiceModal, canPickContact, pickPhoneContact, extractDictatedClient } from './common.js?v=8';

const root = $('#root');
let ME = null;

// ---------- Démarrage ----------
async function boot() {
  try { ME = await api('/api/me'); }
  catch (e) { if (e.status === 401) return renderAuth(location.hash === '#signup' ? 'signup' : 'login'); throw e; }
  renderShell();
  addEventListener('hashchange', router);
  router();
}

// ---------- Authentification ----------
function renderAuth(mode) {
  root.innerHTML = `
  <div class="auth">
    <div class="auth-side">
      <a href="/" class="logo"><span class="logo-mark">✓</span>ExtraFlow</a>
      <div>
        <h2>Chaque extra demandé devient un extra signé et payé.</h2>
        <ul class="muted" style="color:#cbd5e1;padding-left:18px">
          <li>Dictée vocale → avenant chiffré en 8 secondes</li>
          <li>Signature par SMS avec code de sécurité</li>
          <li>Acompte encaissé à la signature</li>
          <li>5 avenants signés offerts, sans carte bancaire</li>
        </ul>
      </div>
      <span class="tiny" style="color:#64748b">© 2026 ExtraFlow</span>
    </div>
    <div class="auth-main"><div class="auth-box">
      <div class="seg" style="margin-bottom:22px"><button data-m="login" class="${mode === 'login' ? 'on' : ''}">Connexion</button><button data-m="signup" class="${mode === 'signup' ? 'on' : ''}">Créer un compte</button></div>
      <form id="authForm" class="stack" ${mode === 'signup' ? 'novalidate' : ''}>
        <h2 style="margin:0">${mode === 'login' ? 'Bon retour 👋' : 'Démarrez en 1 minute'}</h2>
        <p class="muted" style="margin:0">${mode === 'login' ? 'Accédez à votre tableau de bord.' : 'Vos 5 premiers avenants signés sont offerts.'}</p>
        ${mode === 'signup' ? `
          <div class="signup-ind"><span id="si1" class="on">1. Votre compte</span><span id="si2">2. Infos légales (devis)</span></div>
          <div id="suStep1" class="stack">
            <label class="field"><span>Nom de l’entreprise / raison sociale</span><input class="input" name="company" required placeholder="Ex : Rénov’Pro Lyon"></label>
            <div class="grid g2">
              <label class="field"><span>Votre nom</span><input class="input" name="name" required placeholder="Sophie Laurent"></label>
              <label class="field"><span>Mobile (alertes)</span><input class="input" name="phone" type="tel" placeholder="06 12 34 56 78"></label>
            </div>
            <label class="field"><span>Métier</span><select class="input" name="sector"><option value="btp">Bâtiment / maçonnerie / rénovation</option><option value="electricien">Électricité / plomberie / CVC</option><option value="archi">Architecture / maîtrise d’œuvre</option><option value="agence">Agence / conseil</option><option value="garage">Garage / maintenance</option><option value="event">Événementiel / traiteur</option></select></label>
            <label class="field"><span>Email professionnel</span><input class="input" name="email" type="email" required autocomplete="email"></label>
            <label class="field"><span>Mot de passe</span><input class="input" name="password" type="password" required minlength="8" autocomplete="new-password"></label>
            <button class="btn btn-primary btn-lg btn-block" id="suNext" type="button">Continuer vers les infos devis →</button>
          </div>
          <div id="suStep2" class="stack hidden">
            <p class="tiny muted" style="margin:0">Ces informations apparaissent automatiquement sur tous vos devis et avenants PDF pour qu’ils soient conformes dès le 1er envoi.</p>
            <div class="grid g2">
              <label class="field"><span>Statut juridique</span><select class="input" name="legal_form"><option value="EI">EI / Micro-entreprise</option><option value="SASU">SASU</option><option value="EURL">EURL</option><option value="SARL">SARL</option><option value="SAS">SAS</option><option value="">Autre</option></select></label>
              <label class="field"><span>SIRET (14 chiffres) <small id="siretCnt" class="muted">0/14</small></span><input class="input" name="siret" required inputmode="numeric" maxlength="17" placeholder="912 345 678 00019"></label>
            </div>
            <label class="field"><span>Adresse du siège / entreprise</span><input class="input" name="address" required placeholder="12 rue Garibaldi, 69003 Lyon"></label>
            <label class="field"><span>Régime de TVA</span><select class="input" name="vat_exempt"><option value="">Assujetti à la TVA (10 % / 20 % / 5,5 %)</option><option value="1">Franchise en base — 0 % (art. 293 B CGI)</option></select></label>
            <label class="field"><span>Assurance RC Pro / Décennale <small class="muted">(facultatif)</small></span><input class="input" name="insurance" placeholder="Ex : AXA France · police n°…"></label>
            <label class="check small" style="margin-top:2px"><input type="checkbox" name="accept_terms" required><span>J’accepte les <a href="/mentions#cgu" target="_blank" rel="noopener">CGU</a>, les <a href="/mentions#cgv" target="_blank" rel="noopener">CGV B2B</a> et l’<a href="/mentions#dpa" target="_blank" rel="noopener">accord RGPD (DPA art. 28)</a>.</span></label>
            <div class="row" style="gap:8px">
              <button class="btn btn-ghost btn-lg" id="suBack" type="button">← Retour</button>
              <button class="btn btn-primary btn-lg" style="flex:1" type="submit">Créer mon compte gratuit</button>
            </div>
          </div>` : `
          <label class="field"><span>Email professionnel</span><input class="input" name="email" type="email" required autocomplete="email"></label>
          <label class="field"><span>Mot de passe</span><input class="input" name="password" type="password" required minlength="8" autocomplete="current-password"></label>
          <button class="btn btn-primary btn-lg btn-block" type="submit">Se connecter</button>`}
        <p class="tiny muted center" style="margin:0">0 cookie pub · Conforme RGPD · Sans carte bancaire</p>
      </form>
      <hr class="sep">
      <button class="btn btn-ghost btn-block" id="demoBtn">▶ Explorer la démo sans inscription</button>
    </div></div>
  </div>`;
  $$('.seg [data-m]').forEach((b) => b.addEventListener('click', () => { history.replaceState(null, '', b.dataset.m === 'signup' ? '#signup' : '#'); renderAuth(b.dataset.m); }));
  if (mode === 'signup') {
    const f = $('#authForm');
    const setSuStep = (n) => {
      $('#suStep1').classList.toggle('hidden', n !== 1);
      $('#suStep2').classList.toggle('hidden', n !== 2);
      $('#si1').classList.toggle('on', n === 1);
      $('#si2').classList.toggle('on', n === 2);
    };
    $('#suNext').addEventListener('click', () => {
      const inputs = $$('#suStep1 input, #suStep1 select');
      for (const el of inputs) if (!el.reportValidity()) return;
      setSuStep(2);
      f.siret.focus();
    });
    $('#suBack').addEventListener('click', () => setSuStep(1));
    $('#suStep1').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#suNext').click(); } });
    f.siret.addEventListener('input', () => {
      f.siret.value = formatSiretInput(f.siret.value);
      const n = f.siret.value.replace(/\D/g, '').length;
      const cnt = $('#siretCnt');
      cnt.textContent = n === 14 ? '14/14 ✓' : `${n}/14`;
      cnt.className = n === 14 ? 'siret-ok' : 'muted';
    });
  }
  $('#authForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (mode === 'signup') {
      if (!$('#suStep1').classList.contains('hidden')) { $('#suNext').click(); return; }
      for (const el of $$('#suStep2 input, #suStep2 select')) if (!el.reportValidity()) return;
      if (e.target.siret.value.replace(/\D/g, '').length !== 14) {
        toast('SIRET invalide : saisissez exactement 14 chiffres', 'err');
        e.target.siret.focus();
        return;
      }
    }
    const btn = e.submitter || e.target.querySelector('button[type=submit]');
    busy(btn, async () => {
      try {
        const body = Object.fromEntries(new FormData(e.target));
        if (mode === 'signup') { body.accept_terms = !!e.target.accept_terms?.checked; body.vat_exempt = body.vat_exempt === '1'; }
        await api(`/api/auth/${mode}`, { method: 'POST', body }); location.replace('/app#/'); location.reload();
      }
      catch (err) { toast(err.message, 'err'); }
    });
  });
  $('#demoBtn').addEventListener('click', (e) => busy(e.currentTarget, async () => { await api('/api/auth/demo', { method: 'POST' }); location.replace('/app#/'); location.reload(); }));
}

// ---------- Coquille ----------
const NAV = [
  ['#/', 'dashboard', 'Tableau de bord'], ['#/avenants', 'file', 'Avenants'], ['#/clients', 'users', 'Clients'], ['#/team', 'hardhat', 'Équipe terrain'], ['#/settings', 'settings', 'Réglages'],
];
function planShortLabel(plan) {
  return { trial: 'Essai', solo: 'Solo', team: 'Équipe', enterprise: 'Entreprise' }[plan] || 'Essai';
}
function planUsageLine() {
  const p = ME.company.plan;
  const L = ME.limits || {};
  const U = ME.usage || { signed: ME.trial.signed, monthSent: 0, users: 1 };
  if (p === 'trial') return `${U.signed}/${L.maxSigned || ME.trial.free} avenants signés offerts`;
  if (L.maxPerMonth) return `${U.monthSent}/${L.maxPerMonth} avenants ce mois · ${U.users}/${L.maxUsers} util.`;
  return ME.company.is_demo ? 'Compte démo · envois illimités' : 'Envois & équipe illimités';
}
function syncSideUsage() {
  const sf = $('.side-foot .tiny');
  if (sf) sf.textContent = planUsageLine();
}
function renderShell() {
  const m = ME.modes;
  const p = ME.company.plan;
  const isTrial = p === 'trial';
  root.innerHTML = `
  <div class="shell">
    <aside class="side">
      <a href="/" class="logo"><span class="logo-mark">✓</span>ExtraFlow</a>
      <a href="#/new" class="btn btn-primary side-new">${ico('plus')} Nouvel avenant</a>
      ${NAV.map(([h, i, l]) => `<a class="nav-i" href="${h}" data-nav="${h}"><span class="ico">${ico(i)}</span>${l}${h === '#/avenants' ? '<span class="count hidden" id="valCount"></span>' : ''}</a>`).join('')}
      <div class="side-foot">
        <div class="side-foot-top"><b>${esc(ME.company.name)}</b><span class="side-plan ${isTrial ? 'trial' : ''}">${planShortLabel(p)}</span></div>
        ${esc(ME.user.name)}<br>
        <span class="tiny">${planUsageLine()}</span>
        ${isTrial ? `<a href="#/settings#billing" class="btn btn-primary btn-sm btn-block side-up">${ico('sparkles')} Passer en payant</a>`
          : p === 'solo' ? `<a href="#/settings#billing" class="btn btn-sm btn-block side-up ghost">Passer en Équipe →</a>`
          : `<a href="#/settings#billing" class="tiny side-up-link">${ME.company.is_demo ? 'Tester une autre offre →' : 'Gérer mon offre →'}</a>`}
      </div>
    </aside>
    <div class="main">
      <div class="topbar">
        <h1 id="pageTitle">Tableau de bord</h1>
        <div class="row">
          <div class="modes">
            ${m.sms === 'demo' ? '<span class="demo-tag" title="Aucun fournisseur SMS configuré : les SMS sont affichés dans le tableau de bord">SMS simulés</span>' : ''}
            ${m.payments === 'demo' ? '<span class="demo-tag" title="Stripe non configuré : paiements simulés">Paiements simulés</span>' : ''}
          </div>
          <a href="#/settings#billing" class="mob-plan-btn ${isTrial ? '' : 'paid'}">${isTrial ? 'Tarifs' : planShortLabel(p)}</a>
          <a href="#/new" class="btn btn-primary btn-sm">${ico('plus')} Avenant</a>
        </div>
      </div>
      ${ME.trial.blocked ? `<div class="alert alert-amber trial-banner">Vos ${ME.trial.free} avenants offerts ont été signés : ExtraFlow a déjà fait ses preuves. <a href="#/settings#billing">Activer l’abonnement</a> pour continuer à envoyer.</div>` : ''}
      <div class="page" id="page"></div>
    </div>
    <nav class="bottom-nav">
      <a href="#/" data-nav="#/"><span class="ico">${ico('dashboard')}</span>Accueil</a>
      <a href="#/avenants" data-nav="#/avenants"><span class="ico">${ico('file')}</span>Avenants</a>
      <a href="#/new" class="plus" data-nav="#/new"><span class="ico">${ico('plus', 'lg')}</span>Nouveau</a>
      <a href="#/team" data-nav="#/team"><span class="ico">${ico('hardhat')}</span>Terrain</a>
      <a href="#/settings" data-nav="#/settings"><span class="ico">${ico('settings')}</span>Réglages</a>
    </nav>
  </div>`;
}

function setActive(hash, title) {
  $$('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === hash));
  $('#pageTitle').textContent = title;
  document.title = `${title} — ExtraFlow`;
}

async function router() {
  const h = location.hash || '#/';
  const page = $('#page');
  closeModal();
  try {
    let m;
    if (h === '#/' || h === '#' || h === '') { setActive('#/', 'Tableau de bord'); await viewDashboard(page); }
    else if (h === '#/new') { setActive('#/new', 'Nouvel avenant'); await viewEditor(page); }
    else if ((m = h.match(/^#\/edit\/(\d+)/))) { setActive('#/avenants', 'Valider le prix'); await viewEditor(page, Number(m[1])); }
    else if ((m = h.match(/^#\/avenant\/(\d+)/))) { setActive('#/avenants', 'Avenants'); await viewAvenants(page); openAvenant(Number(m[1])); }
    else if (h.startsWith('#/avenants')) { setActive('#/avenants', 'Avenants'); await viewAvenants(page); }
    else if (h === '#/clients') { setActive('#/clients', 'Clients'); await viewClients(page); }
    else if (h === '#/team') { setActive('#/team', 'Équipe terrain'); await viewTeam(page); }
    else if (h.startsWith('#/settings')) {
      setActive('#/settings', 'Réglages');
      await viewSettings(page);
      if (h.includes('#billing')) { requestAnimationFrame(() => $('#billing')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); return; }
      if (h.includes('#catalog')) { requestAnimationFrame(() => $('#catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); return; }
    }
    else { location.hash = '#/'; }
    scrollTo(0, 0);
  } catch (e) {
    if (e.status === 401) return location.reload();
    page.innerHTML = `<div class="alert alert-red">${esc(e.message)}</div>`;
  }
}

const linkify = (s) => esc(s).replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u.replace(/^https?:\/\//, '').slice(0, 42)}…</a>`);
const KIND = { avenant: 'Avenant', otp: 'Code OTP', reminder: 'Relance', notif: 'Alerte pro', team: 'Lien terrain' };

// ---------- Tableau de bord ----------
async function viewDashboard(page) {
  const d = await api('/api/dashboard');
  const s = d.stats;
  const toValidate = d.avenants.filter((a) => a.status === 'to_validate');
  const notInvoiced = d.avenants.filter((a) => ['signed', 'paid'].includes(a.status) && !a.invoiced_at);
  const vc = $('#valCount'); if (vc) { vc.textContent = toValidate.length; vc.classList.toggle('hidden', !toValidate.length); }
  const ob = d.onboarding || { catalog: 0, clients: 0, avenants: 0 };
  const obDone = (ob.catalog > 0 ? 1 : 0) + (ob.clients > 0 ? 1 : 0) + (ob.avenants > 0 ? 1 : 0);
  const showOb = !ME.company.is_demo && obDone < 3;
  page.innerHTML = `
  <div class="grid" style="grid-template-columns:minmax(0,1fr)">
    ${showOb ? `<div class="card ob-card">
      <div class="row between"><h3>${ico('sparkles')} Démarrez en 90 secondes</h3><span class="badge b-green">${obDone} / 3</span></div>
      <div class="ob-bar"><i style="width:${Math.round(obDone * 100 / 3)}%"></i></div>
      <div class="grid g3 ob-steps">
        <a href="#/settings" class="ob-step ${ob.catalog ? 'done' : ''}"><span>${ob.catalog ? '✓' : '1'}</span><div><b>Ajoutez 1 tarif</b><small>Pour chiffrer automatiquement vos dictées</small></div></a>
        <a href="#/clients" class="ob-step ${ob.clients ? 'done' : ''}"><span>${ob.clients ? '✓' : '2'}</span><div><b>Ajoutez 1 client test</b><small>Avec votre propre numéro de mobile</small></div></a>
        <a href="#/new" class="ob-step ${ob.avenants ? 'done' : ''}"><span>${ob.avenants ? '✓' : '3'}</span><div><b>Envoyez 1 avenant</b><small>Testez la signature sur votre téléphone</small></div></a>
      </div>
    </div>` : ''}
    <div class="grid g-side">
      <div class="card money">
        <div class="row between"><div class="lbl">${ico('shield')} Argent sécurisé ce mois-ci</div>${(ME.company.plan === 'trial' || ME.limits?.maxPerMonth) ? `<a href="#/settings#billing" class="money-usage" style="text-decoration:none">${ME.company.plan === 'trial' ? `${ME.usage?.signed ?? ME.trial.signed} / ${ME.trial.free} signés offerts` : `${ME.usage?.monthSent ?? 0} / ${ME.limits.maxPerMonth} ce mois`}</a>` : ''}</div>
        <div class="big">${euros(s.secured_month)}</div>
        <div class="sub">${s.secured_month ? `Soit <b>× ${String(s.roi).replace('.', ',')}</b> votre abonnement · <b>${s.signed_count} accord${s.signed_count > 1 ? 's' : ''}</b> scellé${s.signed_count > 1 ? 's' : ''}${s.delay_days_protected ? ` · <b>+${s.delay_days_protected} j</b> de délai protégé${s.delay_days_protected > 1 ? 's' : ''}` : ''}.` : 'Envoyez votre premier avenant : chaque extra signé et chaque jour de délai validé apparaît ici.'}</div>
      </div>
      <div class="grid g2">
        <div class="card kpi"><div class="lbl">Encaissé</div><div class="val">${eurosRound(s.collected)}</div></div>
        <div class="card kpi"><div class="lbl">En attente (${s.pending_count})</div><div class="val">${eurosRound(s.pending_amount)}</div></div>
        <div class="card kpi"><div class="lbl">Taux de signature</div><div class="val">${s.sign_rate == null ? '—' : s.sign_rate + ' %'}</div></div>
        <div class="card kpi"><div class="lbl">Signé non facturé</div><div class="val ${s.not_invoiced ? 'red' : ''}">${eurosRound(s.not_invoiced_ht)}<small class="tiny muted"> HT</small></div></div>
      </div>
    </div>

    <div class="grid g2">
      <div class="card">
        <div class="row between"><h3>${ico('hardhat')} Prix à valider <span class="muted">(terrain)</span></h3><span class="badge b-violet">${toValidate.length}</span></div>
        ${toValidate.length ? toValidate.map((a) => `<div class="task"><div class="t-main"><b>${esc(a.title)}</b><span class="small muted">${esc(a.client?.name)} · par ${esc(a.author || '—')}</span></div><a class="btn btn-primary btn-sm" href="#/edit/${a.id}">Fixer le prix</a></div>`).join('') : '<p class="muted small">Rien à valider. Les extras déclarés par vos équipes arrivent ici.</p>'}
      </div>
      <div class="card">
        <div class="row between"><h3>${ico('receipt')} Signés, à reporter sur facture</h3><span class="badge ${notInvoiced.length ? 'b-red' : 'b-gray'}">${notInvoiced.length}</span></div>
        ${notInvoiced.length ? notInvoiced.slice(0, 6).map((a) => `<div class="task"><div class="t-main"><b>${esc(a.title)}</b><span class="small muted">${esc(a.client?.name)} · ${euros(a.total_ht)} HT</span></div><button class="btn btn-ghost btn-sm" data-inv="${a.id}">${ico('check')} Facturé</button></div>`).join('') : '<p class="muted small">Tout est facturé. Aucun extra oublié.</p>'}
      </div>
    </div>

    <div class="grid ${d.sms.length ? 'g-side' : ''}">
      <div class="card">
        <div class="row between"><h3>Derniers avenants</h3><a href="#/avenants" class="small">Tout voir →</a></div>
        ${avTable(d.avenants.slice(0, 8))}
      </div>
      ${d.sms.length ? `<div class="card">
        <div class="row between"><h3>${ico('phone')} SMS envoyés</h3><span class="demo-tag">MODE DÉMO</span></div>
        <p class="tiny muted">Aucun fournisseur SMS n’est configuré : voici les SMS qui seraient partis. Cliquez sur les liens pour jouer le rôle du client.</p>
        ${d.sms.map((m) => `<div class="sms"><div class="meta"><span>${esc(KIND[m.kind] || m.kind)} → ${esc(m.to_phone)}</span><span>${fmtDate(m.at)}</span></div>${linkify(m.body)}</div>`).join('')}
      </div>` : ''}
    </div>

    ${ME.company.is_demo ? `<div class="card alert-blue" style="background:var(--blue-50);border-color:#bfdbfe">
      <h3>🧭 Parcours de démo conseillé (2 minutes)</h3>
      <ol class="guide small" style="margin:0;padding-left:18px">
        <li>Cliquez sur <b>« Fixer le prix »</b> pour les spots déclarés par Karim, puis envoyez : vous verrez le SMS client apparaître ci-dessus.</li>
        <li>Ouvrez le lien du SMS : vous êtes le client. Demandez le code, signez au doigt et payez l’acompte.</li>
        <li>Revenez ici : le compteur « Argent sécurisé » augmente et le certificat de preuve est disponible.</li>
        <li>Dans <a href="#/team">Équipe terrain</a>, ouvrez le lien de Karim sur votre téléphone pour tester la dictée.</li>
      </ol></div>` : ''}
  </div>`;
  bindAvTable(page);
  $$('[data-inv]', page).forEach((b) => b.addEventListener('click', () => busy(b, async () => { await api(`/api/avenants/${b.dataset.inv}/invoiced`, { method: 'POST' }); toast('Marqué comme facturé', 'ok'); router(); })));
}

function avTable(list) {
  if (!list.length) return `<div class="empty"><div class="ico">📄</div>Aucun avenant pour l’instant.<br><a href="#/new" class="btn btn-primary btn-sm" style="margin-top:12px">Créer mon premier avenant</a></div>`;
  return `<div class="table-wrap"><table class="table table-click"><thead><tr><th>N°</th><th>Objet</th><th>Client</th><th>Statut</th><th class="num">TTC</th></tr></thead><tbody>
    ${list.map((a) => `<tr data-open="${a.id}"><td class="small muted">${esc(a.number)}</td><td><b>${esc(a.title)}</b><div class="tiny muted">${fmtDate(a.created_at)}${a.author_role === 'field' ? ' · terrain : ' + esc(a.author) : ''}</div></td><td class="small">${esc(a.client?.name)}</td><td>${badge(a.status)}${['signed', 'paid'].includes(a.status) && !a.invoiced_at ? ' <span class="badge b-amber">à facturer</span>' : ''}</td><td class="num"><b>${a.total_ttc ? euros(a.total_ttc) : '—'}</b></td></tr>`).join('')}
  </tbody></table></div>`;
}
function bindAvTable(el) { $$('[data-open]', el).forEach((tr) => tr.addEventListener('click', () => openAvenant(Number(tr.dataset.open)))); }

// ---------- Liste des avenants ----------
async function viewAvenants(page) {
  const d = await api('/api/dashboard');
  const filters = { all: ['Tous', () => true], val: ['Prix à valider', (a) => a.status === 'to_validate'], wait: ['En attente', (a) => ['sent', 'viewed', 'draft'].includes(a.status)], ok: ['Signés', (a) => ['signed', 'paid'].includes(a.status)], lost: ['Refusés / expirés', (a) => ['refused', 'expired'].includes(a.status)] };
  let f = 'all'; let q = '';
  page.innerHTML = `
    <div class="row between" style="margin-bottom:16px">
      <div class="seg" id="flt">${Object.entries(filters).map(([k, [l]]) => `<button data-f="${k}" class="${k === f ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="row"><a class="btn btn-ghost" href="#/clients">${ico('users')} Clients</a><input class="input" id="q" placeholder="Rechercher…" style="width:200px"><a class="btn btn-ghost" href="/api/export.csv">${ico('download')} Export comptable (CSV)</a></div>
    </div>
    <div class="card" id="list"></div>`;
  const draw = () => {
    const list = d.avenants.filter(filters[f][1]).filter((a) => !q || `${a.title} ${a.number} ${a.client?.name}`.toLowerCase().includes(q));
    $('#list').innerHTML = avTable(list); bindAvTable($('#list'));
  };
  $('#flt').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; f = b.dataset.f; $$('#flt button').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
  $('#q').addEventListener('input', (e) => { q = e.target.value.toLowerCase(); draw(); });
  draw();
}

// ---------- Modale ----------
function modal(title, html, sub = '') {
  closeModal();
  const bg = document.createElement('div');
  bg.className = 'modal-bg'; bg.id = 'modal';
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><div><h2 style="margin:0;font-size:1.2rem">${title}</h2>${sub}</div><button class="x" data-close aria-label="Fermer">×</button></div><div class="modal-body">${html}</div></div>`;
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.hasAttribute('data-close')) { closeModal(); if (location.hash.startsWith('#/avenant/')) history.replaceState(null, '', '#/avenants'); } });
  document.body.appendChild(bg);
  return bg;
}
function closeModal() { $('#modal')?.remove(); }

const EV = { created: '📝', sent: '📤', viewed: '👀', otp_sent: '🔐', otp_failed: '⚠️', otp_verified: '✅', waiver: '📜', pay_locked: '⏳', pay_unlocked: '🔓', signed: '✍️', paid: '💶', transfer_pending: '🏦', checkout: '💳', reminder: '🔔', refused: '❌', expired: '⌛', cancelled: '🚫', invoiced: '🧾', edited: '✏️' };

async function openAvenant(id) {
  const a = await api(`/api/avenants/${id}`);
  const t = totalsOf(a.lines, a.vat_rate);
  const isLive = ['sent', 'viewed'].includes(a.status);
  const isSigned = ['signed', 'paid'].includes(a.status);
  const m = modal(`${esc(a.title)}`, `
    <div class="grid g-side" style="gap:22px">
      <div class="stack">
        <div class="row small muted"><span>👤 <b style="color:var(--ink)">${esc(a.client?.name)}</b> ${a.client?.kind === 'b2b' ? '(pro)' : '(particulier)'}</span><span>📍 ${esc(a.client?.project || '—')}</span></div>
        ${a.description ? `<p class="small" style="margin:0">${esc(a.description)}</p>` : ''}
        <div class="table-wrap"><table class="table"><thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">P.U. HT</th><th class="num">Total</th></tr></thead><tbody>
          ${a.lines.map((l) => `<tr><td>${esc(l.label)}${l.detail ? `<div class="tiny muted">${esc(l.detail)}</div>` : ''}</td><td class="num">${esc(l.qty)} ${esc(l.unit)}</td><td class="num">${l.unit_price ? euros(l.unit_price) : '<span class="badge b-amber">à fixer</span>'}</td><td class="num">${euros(l.total)}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="totals"><div><span>Total HT</span><span>${euros(t.ht)}</span></div><div><span>TVA ${String(a.vat_rate).replace('.', ',')} %</span><span>${euros(t.tva)}</span></div><div class="grand"><span>Total TTC</span><span>${euros(a.total_ttc)}</span></div></div>
        ${a.delay_days ? `<p class="small">⏱ Impact délai : <b>+${a.delay_days} jour${a.delay_days > 1 ? 's' : ''}</b></p>` : ''}
        ${a.photo ? `<img src="${a.photo}" class="photo-prev" alt="Photo du chantier">` : ''}
        ${a.refuse_reason ? `<div class="alert alert-red">Motif du refus : ${esc(a.refuse_reason)}</div>` : ''}
      </div>
      <div class="stack">
        ${isLive || isSigned ? `<label class="field"><span>Lien client</span><div class="link-box"><input class="input" readonly value="${esc(a.link)}"><button class="btn btn-ghost btn-sm" data-copy="${esc(a.link)}">Copier</button></div></label>` : ''}
        <div class="stack">
          <button class="btn btn-ghost btn-block" data-pdf type="button">${ico('printer')} Voir / imprimer en A4 (PDF)</button>
          ${['draft', 'to_validate'].includes(a.status) ? `<a class="btn btn-primary btn-block" href="#/edit/${a.id}">${a.total_ht ? `${ico('pen')} Modifier puis envoyer` : `${ico('euro')} Fixer le prix et envoyer`}</a>${a.total_ht ? `<button class="btn btn-dark btn-block" data-act="send">${ico('send')} Envoyer au client</button>` : ''}` : ''}
          ${isLive ? `<a class="btn btn-ghost btn-block" href="${esc(a.link)}" target="_blank" rel="noopener">${ico('eye')} Voir la page client</a><button class="btn btn-ghost btn-block" data-act="remind">${ico('bell')} Relancer par SMS</button>` : ''}
          ${isSigned ? `<a class="btn btn-primary btn-block" href="${esc(a.cert)}" target="_blank" rel="noopener">${ico('shield')} Certificat de preuve</a>` : ''}
          ${isSigned && !a.invoiced_at ? `<button class="btn btn-dark btn-block" data-act="invoiced">${ico('receipt')} Marquer comme facturé</button>` : ''}
          ${a.status === 'signed' && a.payment_status === 'transfer_pending' ? `<button class="btn btn-ghost btn-block" data-act="transfer-received">${ico('bank')} Virement reçu</button>` : ''}
          ${!isSigned && !['cancelled', 'refused', 'expired'].includes(a.status) ? '<button class="btn btn-danger btn-block" data-act="cancel">Annuler</button>' : ''}
        </div>
        ${isSigned ? `<div class="plan-box small"><div class="row between"><span>Acompte demandé</span><b>${euros(a.deposit_amount)}</b></div><div class="row between"><span>Encaissé</span><b>${euros(a.paid_amount)}</b></div><div class="row between"><span>Facturé</span><b>${a.invoiced_at ? fmtDate(a.invoiced_at) : 'non'}</b></div></div>` : ''}
        <div><h3 style="font-size:.95rem">Journal de preuve</h3><ul class="timeline">${a.events.map((e) => `<li><b>${EV[e.type] || '•'} ${esc(e.detail || e.type)}</b><div class="tiny muted">${fmtDate(e.at)}</div></li>`).join('')}</ul></div>
      </div>
    </div>`, `<div class="row" style="margin-top:6px"><span class="small muted">${esc(a.number)}</span>${badge(a.status)}${a.reminders_sent ? `<span class="tiny muted">${a.reminders_sent} relance(s)</span>` : ''}</div>`);
  $$('[data-copy]', m).forEach((b) => b.addEventListener('click', async () => { await navigator.clipboard.writeText(b.dataset.copy); toast('Lien copié', 'ok'); }));
  $('[data-pdf]', m)?.addEventListener('click', () => openQuotePreview({ ...a, company: ME.company }));
  $$('[data-act]', m).forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.act === 'cancel' && !confirm('Annuler cet avenant ? Le lien client ne fonctionnera plus.')) return;
    busy(b, async () => {
      try {
        await api(`/api/avenants/${a.id}/${b.dataset.act}`, { method: 'POST' });
        toast({ send: 'Envoyé au client par SMS', remind: 'Relance envoyée', invoiced: 'Marqué comme facturé', cancel: 'Avenant annulé', 'transfer-received': 'Paiement enregistré' }[b.dataset.act], 'ok');
        await router(); openAvenant(a.id);
      } catch (e) { toast(e.message, 'err'); }
    });
  }));
}

// ---------- Création / validation ----------
function depositPreview(ttc, mode = 'distance', isB2c = true) {
  const c = ME.company;
  if (ttc <= 0) return '';
  if (isB2c && mode === 'off_premises') {
    return `${ico('shield')} <b>Protection art. L221-10 :</b> signature immédiate, et acompte automatiquement <b>bloqué 7 jours</b> puis envoyé par SMS à J+7.`;
  }
  if (ttc <= c.deposit_threshold) return `${ico('card')} Le client paiera <b>${euros(ttc)}</b> (100 %) à la signature.`;
  let amt = Math.round(ttc * c.deposit_pct / 100); let capped = false;
  if (amt > c.card_cap) { amt = c.card_cap; capped = true; }
  return `${ico('card')} Acompte de <b>${euros(amt)}</b> (${Math.round(amt * 100 / ttc)} %) demandé à la signature${capped ? ', plafonné pour éviter un refus de carte' : ''}. Virement possible.`;
}

async function viewEditor(page, editId = null) {
  const [clients, existing] = await Promise.all([api('/api/clients'), editId ? api(`/api/avenants/${editId}`) : null]);
  if (existing && !['draft', 'to_validate'].includes(existing.status)) { location.hash = `#/avenant/${editId}`; return; }
  let photo = existing?.photo || '';
  let docType = existing?.doc_type || 'avenant';
  let vatTouched = !!existing;
  const startsOpen = !!existing;
  const btpSector = ['btp', 'archi', 'electricien'].includes(ME.company.sector);
  const defaultVat = existing?.vat_rate ?? (ME.company.vat_exempt ? 0 : (btpSector ? 10 : 20));
  page.innerHTML = `
  <div class="steps-new stack" style="max-width:900px">
    ${existing?.status === 'to_validate' ? `<div class="alert alert-blue">${ico('hardhat')} Déclaré depuis le terrain par <b>${esc(existing.author || 'votre équipe')}</b>. Vérifiez la description, fixez les prix puis envoyez : le client recevra le SMS du « Service facturation ».</div>` : ''}
    <div class="card">
      <div class="row between" style="margin-bottom:12px">
        <div class="sn-title" style="margin:0"><h3>Client &amp; document</h3></div>
        <div class="seg" id="docTypeSeg" role="group" aria-label="Type de document">
          <button type="button" data-dt="devis" class="${docType === 'devis' ? 'on' : ''}">Devis</button>
          <button type="button" data-dt="avenant" class="${docType !== 'devis' ? 'on' : ''}">Avenant</button>
        </div>
      </div>
      ${existing ? `<p style="margin:0"><b>${esc(existing.client?.name)}</b> <span class="muted small">· ${esc(existing.client?.project || '')}</span></p>` : `
      ${clients.length ? `
      ${clients.length > 6 ? '<input class="input" id="clientFilter" placeholder="Rechercher un client par nom…" style="margin-bottom:8px;padding:8px 12px;font-size:.88rem">' : ''}
      <div class="row">
        <select class="input" id="client" style="flex:1;min-width:200px">
          <option value="">— Choisir un client —</option>
          ${clients.map((c) => `<option value="${c.id}">${esc(c.name)}${c.project ? ' · ' + esc(c.project) : ''}</option>`).join('')}
        </select>
        <button class="btn btn-ghost" id="newClientBtn" type="button">＋ Nouveau</button>
      </div>` : '<select id="client" class="hidden"><option value=""></option></select>'}
      <div id="newClient" class="${clients.length ? 'hidden' : ''}" style="${clients.length ? 'margin-top:10px;padding-top:10px;border-top:1px dashed var(--line)' : ''}">
        <div class="express-client">
          <input class="input" name="name" placeholder="Nom du client (ex : Mme Martin)" autocomplete="off">
          <input class="input" name="phone" type="tel" placeholder="Mobile SMS (06 12 34 56 78)" autocomplete="off">
          <select class="input" name="kind" style="width:auto"><option value="b2c">Particulier</option><option value="b2b">Pro</option></select>
        </div>
        <div id="moreClient" class="grid g3 hidden" style="margin-top:8px">
          <input class="input" name="project" placeholder="Chantier / adresse (facultatif)">
          <input class="input" name="email" type="email" placeholder="Email (facultatif)">
          <input class="input" name="base_quote_ref" placeholder="Réf. devis initial (facultatif)">
        </div>
        <div class="row between" style="margin-top:8px;gap:8px">
          <div class="row" style="gap:10px">
            <button type="button" class="link-btn tiny" id="moreClientBtn">＋ Chantier / email</button>
            ${canPickContact ? `<button type="button" class="btn btn-ghost btn-sm" id="pickContact">${ico('users')} Depuis mes contacts</button>` : ''}
          </div>
          <div class="row" style="gap:8px">
            <span class="tiny muted">Enregistré auto à l’envoi</span>
            <button class="btn btn-dark btn-sm" id="saveClient" type="button">OK</button>
          </div>
        </div>
      </div>`}
    </div>

    <div class="card">
      <div class="sn-title"><h3>Dictez la demande</h3></div>
      <div class="dict-zone">
        <div class="center">
          <button class="mic" id="mic" type="button" title="Appuyer pour dicter" aria-label="Appuyer pour dicter">${ico('mic', 'xl')}</button>
          <div class="tiny muted" id="micBadge" style="margin-top:8px;font-weight:600">${ME.modes.stt !== 'browser' ? 'Dictée IA active' : 'Micro navigateur'}</div>
        </div>
        <div>
          <textarea class="input" id="dict" rows="3" placeholder="Ex : « Ajout de 3 prises dans la cuisine et 4 mètres de saignée, plus un jour de délai »">${esc(existing?.transcript || existing?.description || '')}</textarea>
          <div class="row between" style="margin-top:10px;gap:8px">
            <div class="row" style="gap:8px">
              <label class="photo-pill ${photo ? 'hidden' : ''}" id="photoLabel"><input id="photo" type="file" accept="image/*" capture="environment">${ico('camera')} <span>Photo</span></label>
              <span class="photo-mini ${photo ? '' : 'hidden'}" id="photoMini"><img id="photoThumb" src="${photo}" alt=""><span>Photo jointe</span><button type="button" id="photoRm" aria-label="Retirer la photo">×</button></span>
              <button type="button" class="btn btn-ghost btn-sm" id="dictRestart" title="Effacer et recommencer la dictée">${ico('rotate')} Recommencer</button>
              <span class="hint" id="micHint" style="margin:0">Parlez puis réappuyez — ou tapez.</span>
            </div>
            <button class="btn btn-dark" id="parse" type="button">${ico('sparkles')} Rédiger le document</button>
          </div>
          <div id="micErr" class="alert alert-amber small hidden" style="margin-top:10px"></div>
          <div class="chips" id="dictChips">
            <span class="tiny muted" style="align-self:center">Exemples :</span>
            <button class="chip" type="button" data-ex="Ajout de 3 prises dans la cuisine et 4 mètres de saignée, plus 1 jour de délai">3 prises + 4 m saignée</button>
            <button class="chip" type="button" data-ex="Pose de 6 spots LED dans le salon, plus 2 jours de délai">6 spots LED (+2 j)</button>
            <button class="chip" type="button" data-ex="Peinture mur entrée 14 m², 2 couches">Peinture 14 m²</button>
            ${ME.company.is_demo ? '<button class="chip" type="button" data-ex="Remplacement de 3 ampoules LED dans le couloir">3 ampoules LED (choix modèle)</button>' : ''}
          </div>
          ${startsOpen ? '' : '<div style="margin-top:10px"><button type="button" class="link-btn tiny muted" id="manualBtn">Ou saisir les lignes manuellement →</button></div>'}
        </div>
      </div>
    </div>

    <div class="card ${startsOpen ? '' : 'hidden'}" id="step3">
      <div class="sn-title"><h3>Prêt à envoyer</h3></div>
      <div class="qs-card" id="quickSummary">
        <div class="qs-top">
          <div style="min-width:0;flex:1">
            <h4 class="qs-title" id="qsTitle">${esc(existing?.title || 'Nouvel avenant')}</h4>
            <div class="row" style="gap:6px">
              <span class="badge b-blue hidden" id="qsDelay"></span>
              <span class="badge b-gray hidden" id="qsPhoto">${ico('camera')} Photo jointe</span>
              <span class="badge b-amber hidden" id="qsWarn">Prix à compléter</span>
            </div>
          </div>
          <div class="qs-total"><b id="qsTtc">0,00 €</b><small id="qsSub">0,00 € HT · TVA 20 %</small></div>
        </div>
        <p class="small muted hidden" id="qsDesc" style="margin:8px 0 0;line-height:1.45"></p>
        <ul class="qs-lines" id="qsLines"></ul>
        <div class="qs-mode">
          <span>TVA :</span>
          <select class="input" id="qsVat">
            <option value="10">10 % (réno logement &gt; 2 ans)</option>
            <option value="20">20 % (neuf / pro)</option>
            <option value="5.5">5,5 % (énergétique)</option>
            <option value="0">0 % (art. 293 B CGI)</option>
          </select>
          <span id="qsModeRow" class="row hidden" style="gap:6px">
            <span>Cadre :</span>
            <select class="input" id="qsMode">
              <option value="distance">À distance / bureau (immédiat)</option>
              <option value="off_premises">À domicile hors urgence (J+7)</option>
              <option value="urgent">Réparation urgente (immédiat)</option>
            </select>
          </span>
        </div>
        <div class="small muted" id="qsPay" style="margin-top:6px"></div>
        <p class="tiny muted" id="qsVatNote" style="margin:4px 0 0"></p>
        <div class="qs-actions">
          <button class="btn btn-primary btn-lg" id="sendBtn" type="button">${ico('send')} Envoyer au client par SMS</button>
          <button class="btn btn-ghost" id="previewPdf" type="button">${ico('printer')} Aperçu A4 / PDF</button>
          <button class="btn btn-ghost" id="saveDraft" type="button">Brouillon</button>
        </div>
      </div>

      <button type="button" class="details-toggle" id="toggleDetails" aria-expanded="${startsOpen ? 'true' : 'false'}">
        <span id="toggleLbl">${startsOpen ? 'Masquer les détails ▴' : 'Modifier les détails (lignes, TVA, cadre légal) ▾'}</span>
      </button>

      <div class="details-box stack ${startsOpen ? '' : 'hidden'}" id="detailsBox">
        <label class="field"><span>Objet</span><input class="input" id="title" value="${esc(existing?.title || '')}" placeholder="Ex : Ajout de 3 prises cuisine"></label>
        <label class="field"><span>Description pour le client</span><textarea class="input" id="desc" rows="2">${esc(existing?.description || '')}</textarea></label>
        <div id="lines"></div>
        <div class="grid g2">
          <label class="field"><span>TVA</span><select class="input" id="vat">${[10, 20, 5.5, 0].map((v) => `<option value="${v}" ${defaultVat == v ? 'selected' : ''}>${String(v).replace('.', ',')} %</option>`).join('')}</select><div class="hint">10 % pour rénovation logement &gt; 2 ans, 5,5 % énergétique, 20 % neuf/pro, 0 % franchise en base.</div></label>
          <label class="field"><span>Impact délai (jours)</span><input class="input" id="delay" type="number" min="0" value="${existing?.delay_days || 0}"></label>
        </div>
        <label class="field" id="modeWrap"><span>Cadre du contrat (clients particuliers — art. L221-10)</span>
          <select class="input" id="cmode">
            <option value="distance" ${(existing?.contract_mode || 'distance') === 'distance' ? 'selected' : ''}>À distance / au bureau (ou client pro) — paiement immédiat</option>
            <option value="off_premises" ${existing?.contract_mode === 'off_premises' ? 'selected' : ''}>Au domicile du particulier, hors urgence — acompte bloqué 7 jours (art. L221-10)</option>
            <option value="urgent" ${existing?.contract_mode === 'urgent' ? 'selected' : ''}>Réparation urgente à domicile — paiement immédiat autorisé (art. L221-28 8°)</option>
          </select>
        </label>
        <img id="photoPrev" class="photo-prev ${photo ? '' : 'hidden'}" src="${photo}" alt="">
        <div class="row between" style="align-items:flex-start">
          <div class="plan-box" id="plan" style="flex:1;min-width:240px"></div>
          <div class="totals" id="tot"></div>
        </div>
        <div class="sticky-actions">
          <button class="btn btn-ghost" type="button" data-draft>Enregistrer le brouillon</button>
          <button class="btn btn-primary btn-lg" type="button" data-send>${ico('send')} Envoyer au client par SMS</button>
        </div>
      </div>
    </div>
  </div>`;

  let aiAssisted = !!existing?.ai_assisted;
  const setDetailsOpen = (open) => {
    $('#detailsBox').classList.toggle('hidden', !open);
    $('#toggleDetails').setAttribute('aria-expanded', open ? 'true' : 'false');
    $('#toggleLbl').textContent = open ? 'Masquer les détails ▴' : 'Modifier les détails (lignes, TVA, cadre légal) ▾';
  };
  const focusMissingPrice = () => {
    const emptyPrice = [...$('#lines').querySelectorAll('input[data-k="unit_price"]')].find((i) => !Number(String(i.value).replace(',', '.')));
    if (emptyPrice) { emptyPrice.focus(); emptyPrice.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  };
  const revealStep3 = ({ openDetails = false, focusMissing = false } = {}) => {
    $('#step3').classList.remove('hidden');
    setDetailsOpen(openDetails);
    refresh();
    if (focusMissing) setTimeout(focusMissingPrice, 60);
    else $('#step3').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  const selectedIsB2c = () => {
    if (existing) return existing.client?.kind !== 'b2b';
    const cid = $('#client')?.value;
    if (cid) {
      const found = clients.find((c) => String(c.id) === String(cid));
      return found ? found.kind !== 'b2b' : true;
    }
    const nc = $('#newClient');
    if (nc && !nc.classList.contains('hidden')) return $('[name=kind]', nc)?.value !== 'b2b';
    return true;
  };
  const syncPhotoUi = () => {
    $('#photoLabel').classList.toggle('hidden', !!photo);
    $('#photoMini').classList.toggle('hidden', !photo);
    $('#photoThumb').src = photo;
    $('#photoPrev').src = photo;
    $('#photoPrev').classList.toggle('hidden', !photo);
    $('#qsPhoto').classList.toggle('hidden', !photo);
  };
  const refresh = () => {
    const vat = Number($('#vat').value);
    const lines = editor.lines;
    const t = totalsOf(lines, vat);
    const missing = lines.length === 0 || lines.some((l) => !l.unit_price);
    const delay = Math.max(0, Math.round(Number($('#delay').value) || 0));
    const isB2c = selectedIsB2c();
    const mode = $('#cmode').value;
    $('#tot').innerHTML = `<div><span>Total HT</span><span>${euros(t.ht)}</span></div><div><span>TVA</span><span>${euros(t.tva)}</span></div><div class="grand"><span>Total TTC</span><span>${euros(t.ttc)}</span></div>`;
    $('#plan').innerHTML = missing ? '⚠️ Certaines lignes n’ont pas de prix. <b>Un extra sans prix est un extra perdu</b> : complétez avant d’envoyer.' : (depositPreview(t.ttc, mode, isB2c) || 'Ajoutez au moins une ligne chiffrée.');
    $('#qsTitle').textContent = $('#title').value.trim() || lines[0]?.label || 'Nouvel avenant';
    $('#qsTtc').textContent = euros(t.ttc);
    $('#qsSub').textContent = `${euros(t.ht)} HT · TVA ${String(vat).replace('.', ',')} %`;
    $('#qsDelay').textContent = `+${delay} jour${delay > 1 ? 's' : ''} de délai`;
    $('#qsDelay').classList.toggle('hidden', !delay);
    $('#qsWarn').classList.toggle('hidden', !missing);
    $('#qsLines').innerHTML = lines.length
      ? lines.map((l) => `<li><span>${esc(l.qty)} ${esc(l.unit || 'u')} · <b>${esc(l.label)}</b>${l.detail ? `<div class="tiny muted">${esc(l.detail)}</div>` : ''}</span><b>${l.unit_price ? euros(Math.round((Number(l.qty) || 0) * l.unit_price)) + ' HT' : '<span class="badge b-amber">prix fournisseur</span>'}</b></li>`).join('')
      : '<li class="muted"><span>Aucune ligne chiffrée pour l’instant.</span></li>';
    const descTxt = $('#desc').value.trim();
    const qsDesc = $('#qsDesc');
    if (descTxt && descTxt !== $('#title').value.trim()) { qsDesc.textContent = descTxt; qsDesc.classList.remove('hidden'); }
    else qsDesc.classList.add('hidden');
    $('#qsVat').value = String(vat);
    $('#qsVatNote').textContent = vatLegalNote(vat) + ' · Rédaction assistée par IA (AI Act art. 50) : relisez toujours avant envoi.';
    $('#qsModeRow').classList.toggle('hidden', !isB2c || !lines.length);
    $('#qsMode').value = mode;
    $('#qsPay').innerHTML = missing ? 'Complétez le(s) prix ci-dessous avant d’envoyer — ou <a href="#/settings#catalog">importez votre catalogue</a>.' : depositPreview(t.ttc, mode, isB2c);
    syncPhotoUi();
  };
  const editor = linesEditor($('#lines'), existing?.lines?.length ? existing.lines : [{ label: '', qty: 1, unit: 'u', unit_price: 0 }], { onChange: refresh });
  $('#vat').addEventListener('change', () => { vatTouched = true; refresh(); });
  $('#qsVat').addEventListener('change', () => { vatTouched = true; $('#vat').value = $('#qsVat').value; refresh(); });
  $('#delay').addEventListener('input', refresh);
  $('#title').addEventListener('input', refresh);
  $('#desc').addEventListener('input', refresh);
  $('#cmode').addEventListener('change', refresh);
  $('#qsMode').addEventListener('change', () => { $('#cmode').value = $('#qsMode').value; refresh(); });
  $('#docTypeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-dt]'); if (!b) return;
    docType = b.dataset.dt;
    $$('#docTypeSeg [data-dt]').forEach((x) => x.classList.toggle('on', x === b));
  });
  $('#client')?.addEventListener('change', () => {
    if (!vatTouched && !ME.company.vat_exempt) { $('#vat').value = (btpSector && selectedIsB2c()) ? '10' : '20'; }
    refresh();
  });
  $('#previewPdf').addEventListener('click', () => {
    const cid = $('#client')?.value;
    const nc = $('#newClient');
    const typed = (!cid && nc && !nc.classList.contains('hidden')) ? readClientForm(nc) : null;
    const cl = existing?.client || clients.find((c) => String(c.id) === String(cid)) || { name: typed?.name || 'Client', phone: typed?.phone || '', email: typed?.email || '', project: typed?.project || '', base_quote_ref: typed?.base_quote_ref || '', kind: selectedIsB2c() ? 'b2c' : 'b2b' };
    openQuotePreview({
      doc_type: docType, number: existing?.number || (docType === 'devis' ? 'DEV-APERÇU' : 'AV-APERÇU'),
      title: $('#title').value, description: $('#desc').value, lines: editor.lines,
      vat_rate: Number($('#vat').value), delay_days: Number($('#delay').value) || 0,
      photo, contract_mode: $('#cmode').value, company: ME.company, client: cl,
    });
  });
  $('#toggleDetails').addEventListener('click', () => setDetailsOpen($('#detailsBox').classList.contains('hidden')));
  $('#manualBtn')?.addEventListener('click', () => { revealStep3({ openDetails: true }); $('#title').focus(); });
  refresh();
  if (existing && (existing.status === 'to_validate' || existing.lines.some((l) => !l.unit_price))) setTimeout(focusMissingPrice, 80);

  // Dictée vocale fiable (Whisper/Gemini serveur ou Web Speech API)
  let waveEl = null;
  const dict = createDictation({
    transcribeUrl: '/api/ai/transcribe',
    preferServer: ME.modes.stt !== 'browser',
    onText: (t, meta) => {
      $('#dict').value = t;
      if (meta?.final && t.trim()) {
        $('#micHint').innerHTML = '<b>✓ Dictée transcrite.</b> Génération des lignes…';
        $('#parse').click();
      }
    },
    onLevel: (lvl) => updateWave(waveEl, lvl),
    onError: (msg) => {
      const box = $('#micErr');
      if (!msg) { box.classList.add('hidden'); box.textContent = ''; return; }
      box.textContent = msg; box.classList.remove('hidden');
    },
    onState: ({ active, transcribing, seconds, mode }) => {
      const btn = $('#mic');
      btn.classList.toggle('rec', active);
      btn.classList.toggle('busy', transcribing);
      btn.disabled = transcribing;
      if (transcribing) {
        btn.innerHTML = '<span class="spinner" style="width:34px;height:34px;border-width:3px"></span>';
        $('#micHint').innerHTML = '<b>Transcription en cours…</b> (quelques instants)';
      } else if (active) {
        btn.innerHTML = ico('stop', 'xl');
        btn.setAttribute('aria-label', 'Arrêter la dictée');
        $('#micHint').innerHTML = `${waveHtml}<b>Enregistrement ${fmtSec(seconds)}</b> — parlez puis réappuyez sur le bouton rouge.`;
        waveEl = $('#micHint .wave');
        if (mode === 'browser') waveEl.classList.add('idle');
      } else {
        btn.innerHTML = ico('mic', 'xl');
        btn.setAttribute('aria-label', 'Appuyer pour dicter');
        waveEl = null;
        if (!$('#micErr').textContent) $('#micHint').textContent = 'Parlez puis réappuyez — ou tapez.';
      }
    },
  });
  $('#mic').addEventListener('click', () => dict.toggle($('#dict').value));
  $('#dict').addEventListener('input', () => dict.syncText($('#dict').value));
  $('#dictRestart').addEventListener('click', () => {
    const wasActive = dict.active;
    dict.restart('');
    $('#micErr').classList.add('hidden');
    if (!existing) { $('#step3').classList.add('hidden'); editor.set([{ label: '', qty: 1, unit: 'u', unit_price: 0 }]); }
    if (!wasActive) { $('#micHint').textContent = 'Texte effacé — parlez ou tapez votre demande.'; $('#dict').focus(); }
  });
  addEventListener('hashchange', () => dict.cancel(), { once: true });
  $$('#dictChips [data-ex]').forEach((c) => c.addEventListener('click', () => {
    dict.cancel();
    $('#dict').value = c.dataset.ex; $('#micErr').classList.add('hidden'); $('#parse').click();
  }));
  $('#parse').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    try {
      let textToParse = $('#dict').value;
      if (!existing && !$('#client').value && !$('#newClient [name=name]')?.value.trim()) {
        const dc = extractDictatedClient(textToParse);
        if (dc.name || dc.phone) {
          const digits = dc.phone.replace(/\D/g, '').slice(-9);
          const normN = dc.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(m\.|mme|mlle)\s+/, '');
          const match = clients.find((c) => (digits.length === 9 && c.phone.replace(/\D/g, '').endsWith(digits))
            || (normN.length >= 3 && c.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(normN)));
          if (match) {
            $('#client').value = match.id;
            $('#newClient').classList.add('hidden');
            toast(`Client reconnu : ${match.name}`, 'ok');
          } else {
            $('#newClient').classList.remove('hidden');
            if (dc.name) $('#newClient [name=name]').value = dc.name;
            if (dc.phone) $('#newClient [name=phone]').value = dc.phone;
            $('#newClient [name=kind]').value = dc.kind;
            toast(`Client pré-rempli : ${dc.name || dc.phone}`, 'ok');
          }
          if (!vatTouched && !ME.company.vat_exempt) $('#vat').value = (btpSector && selectedIsB2c()) ? '10' : '20';
          if (dc.rest.length >= 3) textToParse = dc.rest;
        }
      }
      const r = await api('/api/ai/parse', { method: 'POST', body: { text: textToParse, doc_type: docType, vat_rate: vatTouched ? Number($('#vat').value) : (ME.company.vat_exempt ? 0 : undefined), client_kind: selectedIsB2c() ? 'b2c' : 'b2b' } });
      aiAssisted = true;
      $('#title').value = r.title; $('#desc').value = r.description; $('#delay').value = r.delay_days;
      if (!vatTouched && r.vat_rate != null) $('#vat').value = String(ME.company.vat_exempt ? 0 : r.vat_rate);
      const rawLines = r.lines.length ? r.lines : [{ label: '', qty: 1, unit: 'u', unit_price: 0 }];
      const hadAmb = rawLines.some((l) => l.candidates?.length > 1);
      const lines = await openChoiceModal(rawLines);
      if (hadAmb && lines.length === 1 && lines[0].label) $('#title').value = lines[0].label.slice(0, 80);
      editor.set(lines);
      const hasMissing = lines.some((l) => !l.unit_price);
      revealStep3({ openDetails: hasMissing, focusMissing: hasMissing });
      toast(hasMissing ? 'Document rédigé : saisissez le prix fournisseur manquant' : `${docType === 'devis' ? 'Devis' : 'Avenant'} rédigé et prêt ✓`, 'ok');
    } catch (err) { toast(err.message, 'err'); }
  }));

  // Photo
  $('#photo').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    photo = await compressImage(f); syncPhotoUi();
  });
  $('#photoRm').addEventListener('click', () => { photo = ''; $('#photo').value = ''; syncPhotoUi(); });

  // Client express (2 champs + création auto à l'envoi)
  const ensureClientId = async () => {
    if (existing) return existing.client_id;
    const cid = $('#client').value;
    if (cid) return cid;
    const nc = $('#newClient');
    const data = readClientForm(nc);
    if (!data.name?.trim() && !data.phone?.trim()) {
      nc.classList.remove('hidden');
      $('[name=name]', nc).focus();
      $('[name=name]', nc).scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast('Indiquez juste le nom et le mobile du client (2 champs)', 'err');
      return null;
    }
    const c = await api('/api/clients', { method: 'POST', body: data });
    clients.push(c);
    const o = document.createElement('option'); o.value = c.id; o.textContent = c.name + (c.project ? ' · ' + c.project : '');
    $('#client').appendChild(o); $('#client').value = c.id;
    if (clients.length === 1) $('#client').classList.remove('hidden');
    $$('input', nc).forEach((i) => { i.value = ''; });
    nc.classList.add('hidden');
    return c.id;
  };
  if (!existing) {
    $('#clientFilter')?.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      [...$('#client').options].forEach((o, i) => { if (i > 0) o.hidden = !!q && !o.textContent.toLowerCase().includes(q); });
    });
    $('#client')?.addEventListener('change', () => { if ($('#client').value) $('#newClient').classList.add('hidden'); });
    $('#newClientBtn')?.addEventListener('click', () => {
      const nc = $('#newClient');
      const show = nc.classList.toggle('hidden');
      if (!show) { $('#client').value = ''; $('[name=name]', nc).focus(); }
      refresh();
    });
    $('#moreClientBtn')?.addEventListener('click', (e) => {
      const hidden = $('#moreClient').classList.toggle('hidden');
      e.currentTarget.textContent = hidden ? '＋ Chantier / email' : '− Masquer options';
    });
    $('#pickContact')?.addEventListener('click', async () => {
      const ct = await pickPhoneContact();
      if (!ct) return;
      const nc = $('#newClient');
      if (ct.name) $('[name=name]', nc).value = ct.name;
      if (ct.phone) $('[name=phone]', nc).value = ct.phone;
      if (ct.email) { $('[name=email]', nc).value = ct.email; $('#moreClient').classList.remove('hidden'); }
      toast('Contact importé ✓', 'ok');
    });
    $('#newClient [name=kind]')?.addEventListener('change', () => {
      if (!vatTouched && !ME.company.vat_exempt) $('#vat').value = (btpSector && selectedIsB2c()) ? '10' : '20';
      refresh();
    });
    $('#saveClient')?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
      try { if (await ensureClientId()) { refresh(); toast('Client ajouté ✓', 'ok'); } }
      catch (err) { toast(err.message, 'err'); }
    }));
  }

  const submit = (send) => async (e) => busy(e.currentTarget, async () => {
    const body = { doc_type: docType, title: $('#title').value, description: $('#desc').value, transcript: $('#dict').value, lines: editor.lines, vat_rate: Number($('#vat').value), delay_days: Number($('#delay').value), photo, contract_mode: $('#cmode').value, ai_assisted: aiAssisted, send };
    if (send && (!editor.lines.length || editor.lines.some((l) => !l.unit_price))) {
      revealStep3({ openDetails: true, focusMissing: true });
      return toast('Fixez le prix de chaque ligne avant d’envoyer', 'err');
    }
    try {
      const clientId = await ensureClientId();
      if (!existing && !clientId) return;
      const a = existing ? await api(`/api/avenants/${existing.id}`, { method: 'PUT', body }) : await api('/api/avenants', { method: 'POST', body: { ...body, client_id: clientId } });
      ME = await api('/api/me'); syncSideUsage();
      toast(send ? '📤 Envoyé ! Le client a reçu le SMS.' : 'Enregistré', 'ok');
      location.hash = `#/avenant/${a.id}`;
    } catch (err) { toast(err.message, 'err'); }
  });
  $('#sendBtn').addEventListener('click', submit(true));
  $('#saveDraft').addEventListener('click', submit(false));
  $$('[data-send]', page).forEach((b) => b.addEventListener('click', submit(true)));
  $$('[data-draft]', page).forEach((b) => b.addEventListener('click', submit(false)));
}

// ---------- Clients ----------
function clientFormHtml(c = {}) {
  return `<div class="grid g2" data-cf>
    <label class="field"><span>Nom</span><input class="input" name="name" value="${esc(c.name || '')}" placeholder="Mme Claire Martin"></label>
    <label class="field"><span>Mobile (pour le SMS)</span><input class="input" name="phone" type="tel" value="${esc(c.phone || '')}" placeholder="06 12 34 56 78"></label>
    <label class="field"><span>Type</span><select class="input" name="kind"><option value="b2c" ${c.kind !== 'b2b' ? 'selected' : ''}>Particulier (clause L221-25 ajoutée)</option><option value="b2b" ${c.kind === 'b2b' ? 'selected' : ''}>Professionnel</option></select></label>
    <label class="field"><span>Email</span><input class="input" name="email" type="email" value="${esc(c.email || '')}"></label>
    <label class="field"><span>Chantier / projet</span><input class="input" name="project" value="${esc(c.project || '')}" placeholder="Rénovation appartement — 8 quai…"></label>
    <label class="field"><span>Réf. devis initial</span><input class="input" name="base_quote_ref" value="${esc(c.base_quote_ref || '')}" placeholder="DEV-2026-118"></label>
  </div>`;
}
const readClientForm = (el) => Object.fromEntries($$('[name]', el).map((i) => [i.name, i.value]));

async function viewClients(page) {
  const list = await api('/api/clients');
  page.innerHTML = `
    <div class="row between" style="margin-bottom:16px"><p class="muted" style="margin:0">${list.length} client(s). Le numéro de mobile sert à l’envoi du lien et du code de signature.</p><button class="btn btn-primary" id="add">＋ Nouveau client</button></div>
    <div class="card">${list.length ? `<div class="table-wrap"><table class="table table-click"><thead><tr><th>Client</th><th>Mobile</th><th>Type</th><th>Projet</th></tr></thead><tbody>
      ${list.map((c) => `<tr data-id="${c.id}"><td><b>${esc(c.name)}</b><div class="tiny muted">${esc(c.email)}</div></td><td class="small">${esc(c.phone)}</td><td>${c.kind === 'b2b' ? '<span class="badge b-blue">Pro</span>' : '<span class="badge b-gray">Particulier</span>'}</td><td class="small">${esc(c.project)}${c.base_quote_ref ? `<div class="tiny muted">Devis ${esc(c.base_quote_ref)}</div>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '<div class="empty"><div class="ico">👥</div>Ajoutez votre premier client.</div>'}</div>`;
  const edit = (c) => {
    const m = modal(c ? 'Modifier le client' : 'Nouveau client', `${clientFormHtml(c)}<div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn btn-primary" id="saveC">Enregistrer</button></div>`);
    $('#saveC', m).addEventListener('click', (e) => busy(e.currentTarget, async () => {
      try { await api(c ? `/api/clients/${c.id}` : '/api/clients', { method: c ? 'PUT' : 'POST', body: readClientForm(m) }); toast('Client enregistré', 'ok'); closeModal(); viewClients(page); }
      catch (err) { toast(err.message, 'err'); }
    }));
  };
  $('#add').addEventListener('click', () => edit(null));
  $$('[data-id]', page).forEach((tr) => tr.addEventListener('click', () => edit(list.find((c) => c.id == tr.dataset.id))));
}

// ---------- Équipe terrain ----------
async function viewTeam(page) {
  const [team, meFresh] = await Promise.all([api('/api/team'), api('/api/me')]);
  ME = meFresh; syncSideUsage();
  const L = ME.limits || {};
  const used = team.length + 1;
  const atLimit = !!(L.maxUsers && used >= L.maxUsers);
  page.innerHTML = `
  <div class="grid g-side">
    <div class="card">
      <div class="row between"><h3>Vos équipes sur le terrain</h3>${L.maxUsers ? `<span class="badge ${atLimit ? 'b-amber' : 'b-green'}">${used} / ${L.maxUsers} utilisateurs</span>` : '<span class="badge b-green">Illimité</span>'}</div>
      <p class="muted small">Chaque membre reçoit un <b>lien personnel sans mot de passe</b> : un gros bouton micro, une photo, et l’extra arrive au bureau. ${L.maxUsers ? `Votre offre ${esc(L.label)} inclut ${L.maxUsers} utilisateurs (vous + ${L.maxUsers - 1} accès terrain).` : 'Utilisateurs terrain illimités.'}</p>
      ${team.length ? team.map((u) => `<div class="task"><div class="t-main"><b>${esc(u.name)}</b><span class="tiny muted">${esc(u.phone || 'pas de mobile')}</span></div>
        <button class="btn btn-ghost btn-sm" data-copy="${esc(u.link)}">Copier le lien</button>
        <a class="btn btn-ghost btn-sm" href="${esc(u.link)}" target="_blank" rel="noopener">Ouvrir</a>
        ${u.phone ? `<button class="btn btn-ghost btn-sm" data-sms="${u.id}">Envoyer par SMS</button>` : ''}
        <button class="btn btn-danger btn-sm" data-del="${u.id}" title="Révoquer l’accès">Révoquer</button></div>`).join('') : '<div class="empty"><div class="ico">🦺</div>Ajoutez votre premier chef de chantier ou chef de projet.</div>'}
    </div>
    <div class="stack">
      <div class="card">
        <h3>＋ Ajouter un membre</h3>
        ${atLimit ? `<div class="alert alert-amber small" style="margin-bottom:12px">Limite atteinte (${used}/${L.maxUsers}) sur le plan <b>${esc(L.label)}</b>. Révoquez un accès ou passez en Équipe pour ajouter des collaborateurs sans limite.</div>
        <a href="#/settings#billing" class="btn btn-primary btn-block" style="margin-bottom:12px">${ico('sparkles')} Passer au plan Équipe</a>` : ''}
        <form id="addMember" class="stack ${atLimit ? 'is-locked' : ''}">
          <label class="field"><span>Nom</span><input class="input" name="name" required placeholder="Karim (chef de chantier)" ${atLimit ? 'disabled' : ''}></label>
          <label class="field"><span>Mobile</span><input class="input" name="phone" type="tel" placeholder="06 11 22 33 44" ${atLimit ? 'disabled' : ''}></label>
          <button class="btn btn-primary btn-block" ${atLimit ? 'disabled' : ''}>Créer son accès terrain</button>
        </form>
      </div>
      <div class="card">
        <h3>${ico('shield')} Mode 2 temps ${!L.twoStep ? '<span class="badge b-amber">Plan Équipe</span>' : ME.company.field_can_send ? '<span class="badge b-gray">désactivé</span>' : '<span class="badge b-green">actif</span>'}</h3>
        <p class="small muted" style="margin:0">${!L.twoStep ? 'La validation des prix par le bureau avant envoi au client (mode 2 temps) est incluse à partir du plan <b>Équipe</b>. <a href="#/settings#billing">Voir les offres</a>' : 'Vos équipes déclarent l’extra <b>sans parler de prix</b> au client. Vous fixez le montant au bureau en 1 clic, et le client reçoit le SMS du « Service facturation ». <a href="#/settings">Modifier</a>'}</p>
      </div>
    </div>
  </div>`;
  $$('[data-copy]', page).forEach((b) => b.addEventListener('click', async () => { await navigator.clipboard.writeText(b.dataset.copy); toast('Lien copié', 'ok'); }));
  $$('[data-sms]', page).forEach((b) => b.addEventListener('click', () => busy(b, async () => { try { await api(`/api/team/${b.dataset.sms}/send-link`, { method: 'POST' }); toast('Lien envoyé par SMS', 'ok'); } catch (e) { toast(e.message, 'err'); } })));
  $$('[data-del]', page).forEach((b) => b.addEventListener('click', () => { if (confirm('Révoquer cet accès ? Le lien ne fonctionnera plus.')) busy(b, async () => { await api(`/api/team/${b.dataset.del}`, { method: 'DELETE' }); viewTeam(page); }); }));
  $('#addMember').addEventListener('submit', (e) => { e.preventDefault(); if (atLimit) return; busy(e.submitter, async () => { try { await api('/api/team', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('Accès créé', 'ok'); viewTeam(page); } catch (err) { toast(err.message, 'err'); } }); });
}

// ---------- Réglages ----------
const PLAN_CARDS = [
  { id: 'solo', name: 'Solo', m: 79, a: 63, desc: 'Artisan ou indépendant', items: ['2 utilisateurs (vous + 1 terrain)', '25 avenants envoyés / mois', 'Dictée IA + OTP + certificat', 'Protection L221-10 (J+7) & acompte'] },
  { id: 'team', name: 'Équipe', m: 149, a: 119, desc: 'PME de 3 à 30 personnes', pop: true, items: ['Équipe terrain illimitée', 'Avenants illimités', 'Mode 2 temps (validation bureau)', 'Relances SMS auto, webhook & marque'] },
  { id: 'enterprise', name: 'Entreprise', m: 299, a: 239, desc: 'Multi-équipes, multi-agences', items: ['Tout le plan Équipe', 'Plusieurs entités', 'Archivage probatoire 10 ans', 'Accompagnement dédié'] },
];
async function viewSettings(page) {
  ME = await api('/api/me');
  const c = ME.company;
  const L = ME.limits || {};
  const catalog = await api('/api/catalog');
  const e2 = (v) => (v / 100).toFixed(0);
  const lock = (ok) => ok ? '' : '<a href="#/settings#billing" class="lock-pill">Plan Équipe</a>';
  let cycle = 'annual';
  page.innerHTML = `
  <form id="settings" class="stack" style="max-width:900px">
    <div class="card">
      <h3>${ico('bank')} Entreprise</h3>
      <div class="grid g2">
        <label class="field"><span>Raison sociale</span><input class="input" name="name" value="${esc(c.name)}"></label>
        <div class="grid g2" style="gap:8px">
          <label class="field"><span>Statut</span><select class="input" name="legal_form">${['', 'EI', 'SASU', 'EURL', 'SARL', 'SAS'].map((lf) => `<option value="${lf}" ${(c.legal_form || '') === lf ? 'selected' : ''}>${lf || 'Autre'}</option>`).join('')}</select></label>
          <label class="field"><span>SIRET (14 chiffres)</span><input class="input" name="siret" maxlength="17" inputmode="numeric" value="${esc(c.siret)}"></label>
        </div>
        <label class="field"><span>Adresse</span><input class="input" name="address" value="${esc(c.address)}"></label>
        <label class="field"><span>Mobile pour vos alertes (signature, paiement…)</span><input class="input" name="phone" value="${esc(c.phone)}"></label>
        <label class="field ${L.branding ? '' : 'is-locked'}"><span>Nom d’expéditeur SMS (11 caractères)${lock(L.branding)}</span><input class="input" name="sms_sender" maxlength="11" value="${esc(c.sms_sender)}" ${L.branding ? '' : 'disabled'}></label>
        <label class="field ${L.branding ? '' : 'is-locked'}"><span>Couleur de votre marque${lock(L.branding)}</span><input class="input" name="brand_color" type="color" value="${esc(c.brand_color)}" style="height:46px;padding:4px" ${L.branding ? '' : 'disabled'}></label>
        <label class="field"><span>Médiateur de la consommation (B2C)</span><input class="input" name="mediator" value="${esc(c.mediator || '')}" placeholder="Ex : CM2C — cm2c.net"></label>
        <label class="field"><span>Assurance RC Pro / Décennale</span><input class="input" name="insurance" value="${esc(c.insurance || '')}" placeholder="Ex : AXA France · police n°… (France)"></label>
      </div>
      <label class="check small" style="margin-top:12px"><input type="checkbox" name="vat_exempt" ${c.vat_exempt ? 'checked' : ''}><span><b>Franchise en base de TVA (0 % — art. 293 B du CGI)</b> : applique 0 % automatiquement sur tous vos nouveaux devis.</span></label>
    </div>
    <div class="card">
      <h3>${ico('card')} Encaissement</h3>
      <div class="grid g3">
        <label class="field"><span>Paiement intégral jusqu’à (€ TTC)</span><input class="input" name="deposit_threshold" type="number" value="${e2(c.deposit_threshold)}"></label>
        <label class="field"><span>Acompte au-dessus (%)</span><input class="input" name="deposit_pct" type="number" min="10" max="100" value="${c.deposit_pct}"></label>
        <label class="field"><span>Plafond carte (€)</span><input class="input" name="card_cap" type="number" value="${e2(c.card_cap)}"><div class="hint">Évite les refus liés aux plafonds bancaires.</div></label>
        <label class="field"><span>IBAN (pour le virement)</span><input class="input" name="iban" value="${esc(c.iban)}"></label>
        <label class="field"><span>BIC</span><input class="input" name="bic" value="${esc(c.bic)}"></label>
      </div>
      <hr class="sep">
      <div class="row between"><div><b>Paiement carte, Apple Pay, Google Pay</b><div class="small muted">${ME.modes.payments === 'stripe' ? (c.stripe_account_id ? 'Compte Stripe connecté : les fonds arrivent directement sur votre compte.' : 'Connectez votre compte Stripe pour recevoir les paiements.') : 'Mode démo : configurez STRIPE_SECRET_KEY pour l’encaissement réel.'}</div></div>
        ${ME.modes.payments === 'stripe' ? `<button class="btn btn-dark" type="button" id="connect">${c.stripe_account_id ? 'Gérer mon compte Stripe' : 'Connecter Stripe'}</button>` : '<span class="demo-tag">DÉMO</span>'}</div>
    </div>
    <div class="card">
      <h3>${ico('hardhat')} Terrain & relances</h3>
      <div class="stack">
        <label class="switch ${L.twoStep ? '' : 'is-locked'}"><input type="checkbox" name="field_can_send" ${(!L.twoStep || c.field_can_send) ? 'checked' : ''} ${L.twoStep ? '' : 'disabled'}><span><b>Autoriser l’envoi direct depuis le terrain</b>${lock(L.twoStep)}<br><span class="small muted">${L.twoStep ? 'Désactivé = mode 2 temps : le bureau valide chaque prix avant l’envoi (recommandé).' : 'Sur Solo, le terrain envoie directement ou crée un brouillon. Le mode 2 temps (validation bureau) nécessite le plan Équipe.'}</span></span></label>
        <label class="field ${L.autoRemind ? '' : 'is-locked'}" style="max-width:360px"><span>Première relance automatique après (minutes)${lock(L.autoRemind)}</span><input class="input" name="remind_after_min" type="number" min="30" max="1440" value="${c.remind_after_min}" ${L.autoRemind ? '' : 'disabled'}><div class="hint">${L.autoRemind ? 'Puis ×3 (ex. 2 h, 6 h, 18 h). Expiration à 15 jours.' : 'Relances automatiques désactivées sur Solo (relance manuelle disponible).'}</div></label>
      </div>
    </div>
    <div class="card ${L.webhook ? '' : 'is-locked'}">
      <h3>${ico('receipt')} Logiciel de facturation${lock(L.webhook)}</h3>
      <label class="field"><span>Webhook (Pennylane, Obat, Zapier, Make…)</span><input class="input" name="webhook_url" placeholder="https://hooks.zapier.com/…" value="${esc(c.webhook_url)}" ${L.webhook ? '' : 'disabled'}><div class="hint">${L.webhook ? 'Chaque avenant signé et chaque paiement y est envoyé en JSON. ' : 'Réservé au plan Équipe. '}Ou utilisez l’<a href="/api/export.csv">export CSV</a> (inclus dans toutes les offres).</div></label>
    </div>
    <div class="row" style="justify-content:flex-end"><button class="btn btn-primary btn-lg" type="submit">Enregistrer les réglages</button></div>
  </form>

  <div class="card" id="catalog" style="max-width:900px;margin-top:16px">
    <div class="row between" style="margin-bottom:6px">
      <div class="row" style="gap:8px"><h3 style="margin:0">${ico('file')} Catalogue de prix</h3><span class="badge b-gray">${catalog.length} article${catalog.length > 1 ? 's' : ''}</span></div>
      <div class="row" style="gap:8px">
        <button type="button" class="btn btn-ghost btn-sm" id="dlTpl">${ico('download')} Modèle CSV</button>
        <button type="button" class="btn btn-primary btn-sm" id="openImport">${ico('upload')} Importer CSV / Excel</button>
      </div>
    </div>
    <p class="small muted">L’IA applique automatiquement vos prix quand le produit est unique ou précisé. En cas d’ambiguïté entre plusieurs modèles (ex. « 3 ampoules »), un écran de choix multiple s’affiche.</p>
    ${catalog.length > 6 ? '<input class="input" id="catSearch" placeholder="Filtrer le catalogue (nom, référence, mot-clé)…" style="margin-bottom:10px">' : ''}
    ${catalog.length ? `<div class="cat-scroll"><table class="table" id="catTable"><thead><tr><th>Désignation &amp; réf.</th><th>Mots-clés</th><th class="num">Prix HT</th><th></th></tr></thead><tbody>${catalog.map((i) => `<tr data-cat-q="${esc(`${i.label} ${i.ref || ''} ${i.keywords || ''}`.toLowerCase())}"><td><b>${esc(i.label)}</b>${i.ref ? ` <span class="kbd">${esc(i.ref)}</span>` : ''}</td><td class="small muted">${esc(i.keywords)}</td><td class="num">${euros(i.unit_price)} / ${esc(i.unit)}</td><td class="num"><button class="x" data-delcat="${i.id}">×</button></td></tr>`).join('')}</tbody></table></div>` : ''}
    <form id="addCat" class="grid g4" style="margin-top:12px;align-items:end">
      <label class="field"><span>Prestation / produit</span><input class="input" name="label" required placeholder="Ampoule LED E27"></label>
      <div class="grid g2" style="gap:8px"><label class="field"><span>Réf.</span><input class="input" name="ref" placeholder="AMP-E27"></label><label class="field"><span>Mots-clés</span><input class="input" name="keywords" placeholder="ampoule,led"></label></div>
      <div class="grid g2" style="gap:8px"><label class="field"><span>Prix HT €</span><input class="input" name="unit_price" type="number" step="0.01" required></label><label class="field"><span>Unité</span><input class="input" name="unit" value="u"></label></div>
      <button class="btn btn-dark">Ajouter</button>
    </form>
  </div>

  <div class="card" id="billing" style="max-width:900px;margin-top:16px">
    <div class="row between">
      <div>
        <h3>${ico('sparkles')} Abonnement <span class="badge ${c.plan === 'trial' ? 'b-amber' : 'b-green'}">${esc(L.label || planShortLabel(c.plan))}</span></h3>
        <p class="small muted" style="margin:0">${planUsageLine()}${ME.modes.payments !== 'stripe' ? ' · <b>Mode démo :</b> changez d’offre en 1 clic pour tester les limites.' : ''}</p>
      </div>
      <div class="seg" id="appBillToggle">
        <button type="button" data-c="monthly">Mensuel</button>
        <button type="button" data-c="annual" class="on">Annuel -20 %</button>
      </div>
    </div>
    <div class="plan-grid">
      ${PLAN_CARDS.map((p) => {
        const cur = c.plan === p.id;
        return `<div class="p-card ${cur ? 'current' : ''}">
          <div class="row between"><h4>${p.name}</h4>${cur ? '<span class="badge b-green">Actuelle</span>' : p.pop ? '<span class="badge b-blue">Populaire</span>' : ''}</div>
          <div class="tiny muted" style="margin-top:-6px">${p.desc}</div>
          <div class="p-price"><span data-pp="${p.id}">${p.a}</span> €<small> HT / mois</small></div>
          <ul>${p.items.map((it) => `<li>${it}</li>`).join('')}</ul>
          <button type="button" class="btn ${cur ? 'btn-ghost' : p.pop ? 'btn-primary' : 'btn-dark'} btn-sm btn-block" data-up="${p.id}" ${cur ? 'disabled' : ''}>${cur ? 'Offre active' : `Choisir ${p.name}`}</button>
        </div>`;
      }).join('')}
    </div>
    <hr class="sep">
    <h3>${ico('shield')} Mes données personnelles (RGPD)</h3>
    <p class="small muted">Exportez l’intégralité de vos données (art. 20) ou supprimez définitivement votre compte (art. 17). Consultez nos <a href="/mentions" target="_blank" rel="noopener">CGU, CGV, DPA et politique de confidentialité</a>.</p>
    <div class="row between" style="margin-top:10px">
      <div class="row">
        <a class="btn btn-ghost" href="/api/account/export">${ico('download')} Exporter mes données (JSON)</a>
        <button class="btn btn-danger" id="delAcct" type="button">Supprimer mon compte</button>
      </div>
      <button class="btn btn-ghost" id="logout" type="button">Se déconnecter</button>
    </div>
  </div>`;

  $$('.lock-pill', page).forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); $('#billing')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  if (location.hash.includes('upgraded=1')) toast('Abonnement activé !', 'ok');
  $('#settings [name=siret]')?.addEventListener('input', (e) => { e.target.value = formatSiretInput(e.target.value); });
  $('#settings').addEventListener('submit', (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    body.vat_exempt = !!e.target.vat_exempt.checked;
    if (!e.target.field_can_send.disabled) body.field_can_send = e.target.field_can_send.checked;
    busy(e.submitter, async () => { try { await api('/api/company', { method: 'PUT', body }); ME = await api('/api/me'); toast('Réglages enregistrés', 'ok'); } catch (err) { toast(err.message, 'err'); } });
  });
  $('#catSearch')?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    $$('#catTable tbody tr', page).forEach((tr) => tr.classList.toggle('hidden', !!q && !tr.dataset.catQ.includes(q)));
  });
  $('#dlTpl')?.addEventListener('click', downloadCatalogTemplate);
  $('#openImport')?.addEventListener('click', () => {
    let parsed = { items: [], skipped: 0 };
    const m = modal('Importer votre catalogue', `
      <div class="stack">
        <label class="import-drop"><input type="file" id="impFile" accept=".csv,.tsv,.txt,.json">${ico('upload')} <span>Choisir un fichier CSV (Excel), TXT ou JSON</span></label>
        <label class="field"><span>Ou collez directement des lignes depuis Excel / Google Sheets</span>
          <textarea class="input" id="impText" rows="5" placeholder="Référence;Désignation;Prix HT;Unité;Mots-clés&#10;AMP-E27;Ampoule LED E27 9W (Philips);4,50;u;ampoule,led,e27"></textarea>
        </label>
        <div id="impPrev" class="small muted">Colonnes reconnues automatiquement : <b>Désignation</b>, <b>Prix HT</b>, Unité, Référence, Mots-clés (séparateur <code>;</code>, <code>,</code> ou tabulation).</div>
        <div class="row between" style="margin-top:6px">
          <div class="seg" id="impMode"><button type="button" data-r="0" class="on">Ajouter au catalogue</button><button type="button" data-r="1">Remplacer tout</button></div>
          <button type="button" class="btn btn-primary" id="impGo" disabled>Importer</button>
        </div>
      </div>`);
    let replace = false;
    const updatePrev = () => {
      parsed = parseCatalogText($('#impText', m).value);
      const btn = $('#impGo', m);
      if (parsed.error) { $('#impPrev', m).innerHTML = `<div class="alert alert-red small">${esc(parsed.error)}</div>`; btn.disabled = true; return; }
      btn.disabled = !parsed.items.length;
      btn.textContent = parsed.items.length ? `Importer ${parsed.items.length} article${parsed.items.length > 1 ? 's' : ''}` : 'Importer';
      if (!parsed.items.length) { $('#impPrev', m).textContent = 'Aucun article valide détecté pour l’instant (désignation + prix HT > 0 requis).'; return; }
      $('#impPrev', m).innerHTML = `<div class="row" style="gap:8px;margin-bottom:8px"><span class="badge b-green">${parsed.items.length} prêt(s)</span>${parsed.skipped ? `<span class="badge b-amber">${parsed.skipped} ignoré(s)</span>` : ''}</div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Désignation</th><th>Réf.</th><th class="num">Prix HT</th></tr></thead><tbody>
          ${parsed.items.slice(0, 6).map((it) => `<tr><td>${esc(it.label)}</td><td class="tiny muted">${esc(it.ref || '—')}</td><td class="num">${euros(Math.round(it.unit_price * 100))} / ${esc(it.unit)}</td></tr>`).join('')}
        </tbody></table></div>${parsed.items.length > 6 ? `<div class="tiny muted" style="margin-top:4px">… et ${parsed.items.length - 6} autre(s) article(s).</div>` : ''}`;
    };
    $('#impFile', m).addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const buf = await f.arrayBuffer();
      let txt = new TextDecoder('utf-8').decode(buf);
      if (txt.includes('\uFFFD')) txt = new TextDecoder('windows-1252').decode(buf);
      $('#impText', m).value = txt; updatePrev();
    });
    $('#impText', m).addEventListener('input', updatePrev);
    $('#impMode', m).addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b) return; replace = b.dataset.r === '1'; $$('#impMode button', m).forEach((x) => x.classList.toggle('on', x === b)); });
    $('#impGo', m).addEventListener('click', (e) => busy(e.currentTarget, async () => {
      try {
        const r = await api('/api/catalog/import', { method: 'POST', body: { items: parsed.items, replace } });
        toast(`${r.imported} article(s) importé(s)${r.skipped ? ` (${r.skipped} ignoré(s))` : ''}`, 'ok');
        closeModal(); await viewSettings(page); $('#catalog')?.scrollIntoView({ block: 'start' });
      } catch (err) { toast(err.message, 'err'); }
    }));
  });
  $('#addCat').addEventListener('submit', (e) => { e.preventDefault(); busy(e.submitter, async () => { try { await api('/api/catalog', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); viewSettings(page); } catch (err) { toast(err.message, 'err'); } }); });
  $$('[data-delcat]', page).forEach((b) => b.addEventListener('click', async () => { await api(`/api/catalog/${b.dataset.delcat}`, { method: 'DELETE' }); viewSettings(page); }));
  $('#connect')?.addEventListener('click', (e) => busy(e.currentTarget, async () => { try { location.href = (await api('/api/stripe/connect', { method: 'POST' })).url; } catch (err) { toast(err.message, 'err'); } }));
  $$('#appBillToggle [data-c]', page).forEach((b) => b.addEventListener('click', () => {
    cycle = b.dataset.c;
    $$('#appBillToggle [data-c]', page).forEach((x) => x.classList.toggle('on', x === b));
    PLAN_CARDS.forEach((p) => { const el = $(`[data-pp="${p.id}"]`, page); if (el) el.textContent = cycle === 'annual' ? p.a : p.m; });
  }));
  $$('[data-up]', page).forEach((b) => b.addEventListener('click', () => busy(b, async () => {
    try {
      const r = await api('/api/billing/upgrade', { method: 'POST', body: { plan: b.dataset.up, cycle } });
      if (r.url) location.href = r.url;
      else { toast(`Plan ${r.label} activé (simulation)`, 'ok'); location.replace('/app#/settings#billing'); location.reload(); }
    } catch (err) { toast(err.message, 'err'); }
  })));
  $('#delAcct')?.addEventListener('click', async () => {
    const confirmWord = prompt('Attention : action irréversible. Pensez à exporter vos avenants signés avant.\n\nTapez SUPPRIMER pour confirmer :');
    if (confirmWord !== 'SUPPRIMER') return;
    const password = ME.company.is_demo ? '' : (prompt('Saisissez votre mot de passe pour confirmer la suppression :') ?? '');
    if (!ME.company.is_demo && !password) return;
    try { await api('/api/account', { method: 'DELETE', body: { confirm: 'SUPPRIMER', password } }); location.href = '/'; }
    catch (err) { toast(err.message, 'err'); }
  });
  $('#logout').addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST' }); location.href = '/'; });
}

boot().catch((e) => { root.innerHTML = `<div class="container" style="padding:40px"><div class="alert alert-red">${esc(e.message)}</div></div>`; });
