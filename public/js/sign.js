import { $, $$, esc, euros, fmtDate, api, toast, busy, ico, signaturePad, openQuotePreview, vatLegalNote } from './common.js?v=8';

const TOKEN = location.pathname.split('/').pop();
const app = $('#app');
let D;

async function load() {
  const sid = new URLSearchParams(location.search).get('session_id');
  if (sid) {
    try { await api(`/api/sign/${TOKEN}/verify-payment`, { method: 'POST', body: { session_id: sid } }); } catch { /* le webhook prendra le relais */ }
    history.replaceState(null, '', location.pathname);
  }
  try { D = await api(`/api/sign/${TOKEN}`); }
  catch (e) {
    $('#co').textContent = 'ExtraFlow';
    app.innerHTML = `<div class="s-card state"><div class="ic gray">!</div><h2>Lien indisponible</h2><p class="muted">${esc(e.message)}</p></div>`;
    return;
  }
  document.documentElement.style.setProperty('--b', D.company.brand_color);
  $('#co').innerHTML = `${esc(D.company.name)}<small>${D.company.siret ? 'SIRET ' + esc(D.company.siret) : 'Service facturation'}</small>`;
  document.title = `${D.company.name} — ${D.title}`;
  render();
}

function docHtml() {
  const tva = D.total_ttc - D.total_ht;
  return `
  <div class="s-card">
    <div class="step-lbl">${D.doc_type === 'devis' ? 'Devis' : 'Demande de travaux supplémentaires'} · ${esc(D.number)}</div>
    <div class="s-title">${esc(D.title)}</div>
    <p class="small muted" style="margin:0 0 12px">Pour <b>${esc(D.client.name)}</b>${D.client.project ? ` · ${esc(D.client.project)}` : ''}${D.client.base_quote_ref ? `<br>En complément du devis n° <b>${esc(D.client.base_quote_ref)}</b>` : ''}</p>
    ${D.photo ? `<img src="${D.photo}" class="photo-prev" alt="Photo de la zone concernée" style="margin-bottom:12px">` : ''}
    ${D.description && D.description !== D.title ? `<p class="small">${esc(D.description)}</p>` : ''}
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">Total HT</th></tr></thead>
      <tbody>${D.lines.map((l) => `<tr><td>${esc(l.label)}${l.detail ? `<div class="tiny muted">${esc(l.detail)}</div>` : ''}<div class="tiny muted">${euros(l.unit_price)} HT / ${esc(l.unit)}</div></td><td class="num">${esc(l.qty)} ${esc(l.unit)}</td><td class="num">${euros(l.total)}</td></tr>`).join('')}</tbody>
    </table></div>
    <div class="totals" style="margin-top:8px"><div><span>Total HT</span><span>${euros(D.total_ht)}</span></div><div><span>TVA ${String(D.vat_rate).replace('.', ',')} %</span><span>${euros(tva)}</span></div></div>
    <div class="big-total"><span>Total TTC</span><b>${euros(D.total_ttc)}</b></div>
    <p class="tiny muted" style="margin:6px 0 0">${esc(vatLegalNote(D.vat_rate))}</p>
    <div style="margin-top:10px"><button type="button" class="btn btn-ghost btn-sm" id="viewPdfBtn">${ico('printer')} Voir le ${D.doc_type === 'devis' ? 'devis' : 'document'} complet A4 / imprimer</button></div>
    ${D.delay_days ? `<p class="small" style="margin:12px 0 0">${ico('clock')} Ces travaux allongent le délai de <b>${D.delay_days} jour${D.delay_days > 1 ? 's' : ''}</b>.</p>` : ''}
    ${D.plan.amount && ['sent', 'viewed'].includes(D.status) ? `<p class="small muted" style="margin:10px 0 0">${ico('card')} ${D.plan.mode === 'full' ? `Règlement de ${euros(D.plan.amount)} à la signature.` : `Acompte de ${euros(D.plan.amount)} (${D.plan.pct} %) à la signature, solde à la facture.`}</p>` : ''}
  </div>`;
}

const powered = '<p class="powered">Signature électronique simple transmise via <a href="/" target="_blank" rel="noopener">ExtraFlow</a> · <a href="/mentions#confidentialite" target="_blank" rel="noopener">Confidentialité</a> · <a href="/mentions#retractation" target="_blank" rel="noopener">Rétractation</a></p>';

function render() {
  if (['sent', 'viewed'].includes(D.status)) renderSign();
  else if (D.status === 'signed') renderPay();
  else if (D.status === 'paid') renderDone();
  else {
    const map = { refused: ['✕', 'red', 'Demande refusée', 'Vous avez refusé ces travaux. Le professionnel en a été informé et ne les réalisera pas.'], expired: ['⌛', 'gray', 'Demande expirée', 'Ce lien a expiré. Contactez le professionnel si vous souhaitez toujours ces travaux.'] };
    const [ic, cls, t, p] = map[D.status] || ['!', 'gray', 'Indisponible', ''];
    app.innerHTML = `<div class="s-card state"><div class="ic ${cls}">${ic}</div><h2>${t}</h2><p class="muted">${p}</p></div>${docHtml()}${powered}`;
  }
  $('#viewPdfBtn')?.addEventListener('click', () => openQuotePreview({ ...D, number: D.number }));
}

// ---------- Signature ----------
function renderSign() {
  const b2c = D.client.kind === 'b2c';
  app.innerHTML = `${docHtml()}
  <div class="s-card" id="signCard">
    <div class="step-lbl">Validation en 3 étapes</div>
    <h3 style="margin-bottom:14px">Acceptez-vous ces travaux et leur prix ?</h3>
    <div class="stack">
      <label class="field"><span>Vos nom et prénom</span><input class="input" id="name" autocomplete="name" value="${esc(D.client.name.replace(/^(M\.|Mme|Mlle|Monsieur|Madame)\s+/i, ''))}"></label>
      <label class="check"><input type="checkbox" id="accept"><span>J’accepte les travaux supplémentaires décrits ci-dessus pour <b>${euros(D.total_ttc)} TTC</b>${D.delay_days ? ` et l’allongement du délai de ${D.delay_days} jour(s)` : ''}.</span></label>
      ${b2c ? `<label class="check"><input type="checkbox" id="waiver"><span>${D.contract_mode === 'urgent' ? 'Je confirme qu’il s’agit de travaux d’entretien ou de réparation à réaliser <b>en urgence</b> à mon domicile, expressément sollicités par moi, et je reconnais l’exclusion du droit de rétractation (art. L221-28 8° du Code de la consommation).' : 'Je demande expressément que ces travaux soient exécutés <b>immédiatement</b>, avant la fin du délai de rétractation de 14 jours, et je reconnais qu’une fois pleinement exécutés je ne pourrai plus exercer ce droit (art. L221-25 et L221-28 du Code de la consommation).'}</span></label>` : ''}
      <button class="btn btn-brand btn-lg btn-block" id="otpBtn">${ico('lock')} Recevoir mon code par SMS</button>
      <p class="tiny muted center" style="margin:0">Code à usage unique envoyé au ${esc(D.client.phone_masked)}</p>
    </div>
    <div id="step2" class="hidden stack" style="margin-top:20px">
      <hr class="sep" style="margin:0 0 6px">
      <div class="step-lbl">Code reçu par SMS</div>
      <div class="otp" id="otp">${'<input inputmode="numeric" maxlength="1" autocomplete="one-time-code">'.repeat(6)}</div>
      <div id="demoCode"></div>
      <div class="step-lbl" style="margin-top:8px">Votre signature</div>
      <canvas class="sigpad" id="pad" aria-label="Zone de signature"></canvas>
      <div class="row between"><span class="tiny muted">Signez avec le doigt ou la souris</span><button class="link-btn small" id="clear" type="button">Effacer</button></div>
      <button class="btn btn-brand btn-lg btn-block" id="signBtn">${ico('pen')} Signer et valider</button>
      <button class="link-btn small center" id="resend" type="button">Renvoyer un code</button>
    </div>
    <p class="trust"><span>${ico('lock')} Code à usage unique</span><span>${ico('clock')} Horodatage</span><span>${ico('shield')} Empreinte SHA-256</span></p>
    ${(D.company.address || D.company.mediator || D.company.insurance) ? `<p class="tiny muted center" style="margin:12px 0 0">${[D.company.address, D.company.insurance ? 'Assurance : ' + D.company.insurance : '', D.company.mediator ? 'Médiateur : ' + D.company.mediator : ''].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
    <p class="tiny muted center" style="margin:8px 0 0">Vos données (nom, mobile, IP, signature) sont traitées pour la preuve de cet accord par ${esc(D.company.name)} via ExtraFlow (sous-traitant RGPD).</p>
  </div>
  <div class="center"><button class="link-btn small" id="refuse" style="color:var(--muted)">Je refuse ces travaux</button></div>
  ${powered}`;

  const pad = signaturePad($('#pad'));
  $('#clear').addEventListener('click', () => pad.clear());

  const checkBoxes = () => {
    if ($('#name').value.trim().length < 2) { toast('Indiquez votre nom', 'err'); return false; }
    if (!$('#accept').checked) { toast('Cochez l’acceptation des travaux', 'err'); return false; }
    if (b2c && !$('#waiver').checked) { toast('Cochez la demande d’exécution immédiate pour que les travaux puissent démarrer', 'err'); return false; }
    return true;
  };
  const askOtp = (btn) => busy(btn, async () => {
    try {
      const r = await api(`/api/sign/${TOKEN}/otp`, { method: 'POST' });
      $('#step2').classList.remove('hidden');
      pad.ensureSized();
      $('#demoCode').innerHTML = r.demo_code ? `<div class="alert alert-amber small">Mode démonstration (aucun SMS réel) — votre code : <b class="kbd">${r.demo_code}</b></div>` : '';
      toast(`Code envoyé au ${r.phone}`, 'ok');
      $('#otp input').focus();
      $('#otpBtn').classList.add('hidden');
    } catch (e) { toast(e.message, 'err'); }
  });
  $('#otpBtn').addEventListener('click', (e) => { if (checkBoxes()) askOtp(e.currentTarget); });
  $('#resend').addEventListener('click', (e) => askOtp(e.currentTarget));

  const inputs = $$('#otp input');
  inputs.forEach((inp, i) => {
    inp.addEventListener('input', () => {
      const v = inp.value.replace(/\D/g, '');
      if (v.length > 1) { v.split('').slice(0, 6).forEach((d, k) => { if (inputs[k]) inputs[k].value = d; }); inputs[Math.min(5, v.length - 1)].focus(); return; }
      inp.value = v; if (v && inputs[i + 1]) inputs[i + 1].focus();
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !inp.value && inputs[i - 1]) inputs[i - 1].focus(); });
  });

  $('#signBtn').addEventListener('click', (e) => {
    if (!checkBoxes()) return;
    const code = inputs.map((i) => i.value).join('');
    if (code.length !== 6) return toast('Saisissez les 6 chiffres du code', 'err');
    if (!pad.hasInk()) return toast('Signez dans le cadre', 'err');
    busy(e.currentTarget, async () => {
      try {
        await api(`/api/sign/${TOKEN}/confirm`, { method: 'POST', body: { code, signature: pad.toDataURL(), signer_name: $('#name').value, accept: true, waiver: b2c ? $('#waiver').checked : false } });
        toast('Signé ✓', 'ok');
        await load(); scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) { toast(err.message, 'err'); }
    });
  });

  $('#refuse').addEventListener('click', async () => {
    const reason = prompt('Pouvez-vous indiquer pourquoi ? (facultatif)');
    if (reason === null) return;
    try { await api(`/api/sign/${TOKEN}/refuse`, { method: 'POST', body: { reason } }); await load(); } catch (e) { toast(e.message, 'err'); }
  });
}

// ---------- Paiement ----------
function renderPay() {
  const transfer = D.payment_status === 'transfer_pending';
  const locked = D.pay_locked;
  app.innerHTML = `
  <div class="s-card state"><div class="ic">✓</div><h2>Merci, c’est signé !</h2><p class="muted">Signé par ${esc(D.signer_name)} le ${fmtDate(D.signed_at, false)}. Pensez à conserver votre certificat ci-dessous.</p></div>
  ${locked ? `
  <div class="s-card">
    <div class="step-lbl">Protection consommateur · art. L221-10</div>
    <h3>Aucun paiement à effectuer aujourd’hui</h3>
    <p class="small muted" style="margin:0">Pour un contrat conclu à domicile hors urgence, la loi interdit tout paiement pendant <b>7 jours</b>. L’acompte de <b>${euros(D.plan.amount)}</b> sera débloqué le <b>${fmtDate(D.pay_unlock_at, false)}</b> et un lien vous sera automatiquement envoyé par SMS à cette date.</p>
  </div>` : `
  <div class="s-card">
    <div class="step-lbl">Dernière étape</div>
    <h3>${D.plan.mode === 'full' ? 'Règlement' : `Acompte de ${D.plan.pct} %`} : ${euros(D.plan.amount)}</h3>
    <p class="small muted">${D.plan.mode === 'full' ? 'Le règlement permet au professionnel de démarrer sans attendre.' : `Le solde de ${euros(D.total_ttc - D.plan.amount)} sera réglé avec la facture.`}</p>
    <div class="stack" id="payZone">
      ${(!transfer && D.card_enabled) ? `<button class="btn pay-btn btn-lg btn-block" id="card">Payer ${euros(D.plan.amount)} · Carte, Apple Pay, Google Pay</button>` : ''}
      ${D.company.iban ? `<button class="btn btn-ghost btn-lg btn-block" id="transfer">${transfer ? 'Afficher les coordonnées du virement' : 'Payer par virement bancaire'}</button>` : ''}
      ${(!D.card_enabled && !D.company.iban) ? '<p class="small muted" style="margin:0">Contactez le professionnel pour convenir du règlement.</p>' : ''}
      <div id="ibanBox"></div>
      ${D.payments === 'demo' && !transfer ? '<p class="tiny muted center" style="margin:0">Mode démonstration : aucun débit réel ne sera effectué.</p>' : ''}
    </div>
  </div>`}
  <div class="center"><a class="btn btn-ghost" href="/c/${TOKEN}" target="_blank" rel="noopener">${ico('shield')} Voir le certificat de signature</a></div>
  ${powered}`;
  $('#card')?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
    try {
      const r = await api(`/api/sign/${TOKEN}/pay`, { method: 'POST', body: { method: 'card' } });
      if (r.url) { location.href = r.url; return; }
      if (r.demo) { await api(`/api/sign/${TOKEN}/demo-pay`, { method: 'POST' }); toast('Paiement accepté ✓', 'ok'); await load(); }
    } catch (err) { toast(err.message, 'err'); }
  }));
  $('#transfer')?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
    try {
      const r = await api(`/api/sign/${TOKEN}/pay`, { method: 'POST', body: { method: 'transfer' } }).catch((err) => { if (err.status === 409 && transfer) return { iban: D.company.iban, bic: D.company.bic, holder: D.company.name, reference: D.number, amount: D.plan.amount }; throw err; });
      $('#ibanBox').innerHTML = `<div class="iban"><div><span>Bénéficiaire</span><b>${esc(r.holder)}</b></div><div><span>IBAN</span><b class="mono" style="font-size:.85rem">${esc(r.iban)}</b></div>${r.bic ? `<div><span>BIC</span><b>${esc(r.bic)}</b></div>` : ''}<div><span>Montant</span><b>${euros(r.amount)}</b></div><div><span>Référence obligatoire</span><b>${esc(r.reference)}</b></div></div><p class="tiny muted" style="margin:8px 0 0">Indiquez bien la référence : le professionnel confirmera la réception.</p>`;
      $('#card')?.remove();
    } catch (err) { toast(err.message, 'err'); }
  }));
}

function renderDone() {
  app.innerHTML = `
  <div class="s-card state"><div class="ic">✓</div><h2>Tout est en ordre</h2>
    <p class="muted">Travaux signés par ${esc(D.signer_name)} le ${fmtDate(D.signed_at, false)}${D.paid_amount ? ` · ${euros(D.paid_amount)} réglés` : ''}.<br>${esc(D.company.name)} peut réaliser les travaux.</p>
    <a class="btn btn-brand btn-lg" href="/c/${TOKEN}" target="_blank" rel="noopener">${ico('shield')} Télécharger le certificat</a>
  </div>${docHtml()}${powered}`;
}

load();
