import { $, esc, euros, api } from './common.js?v=8';

const TOKEN = location.pathname.split('/').pop();
$('#print').addEventListener('click', () => print());
const dt = (iso) => iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'medium' }) + ' (heure de Paris)' : '—';
const EV = { created: 'Création', sent: 'Envoi au client', viewed: 'Consultation', otp_sent: 'Envoi du code', otp_failed: 'Code erroné', otp_verified: 'Identité vérifiée', waiver: 'Exécution immédiate', pay_locked: 'Délai légal 7 j', pay_unlocked: 'Paiement débloqué', signed: 'Signature', paid: 'Paiement', transfer_pending: 'Virement annoncé', checkout: 'Paiement initié', reminder: 'Relance', invoiced: 'Facturation', edited: 'Validation du prix' };
const MODES = { distance: 'À distance / au bureau', off_premises: 'Hors établissement (domicile — art. L221-10)', urgent: 'Réparation urgente à domicile (art. L221-28 8°)' };

(async () => {
  let c;
  try { c = await api(`/api/cert/${TOKEN}`); }
  catch (e) { $('#app').innerHTML = `<div class="alert alert-red">${esc(e.message)}</div>`; return; }
  document.title = `Certificat ${c.number} — ${c.company.name}`;
  const ok = c.integrity.document && c.integrity.proof;
  $('#app').innerHTML = `
    <div class="c-head">
      <div><div class="small muted">Certificat de preuve de signature électronique</div><h1>${esc(c.number)} — ${esc(c.title)}</h1><div class="small">${esc(c.company.name)}${c.company.siret ? ' · SIRET ' + esc(c.company.siret) : ''}${c.company.address ? ' · ' + esc(c.company.address) : ''}</div></div>
      <div class="seal ${ok ? '' : 'bad'}">${ok ? '✓ DOCUMENT<br>INTÈGRE' : '✕ INTÉGRITÉ<br>NON VÉRIFIÉE'}</div>
    </div>

    <h2 class="sec">Parties</h2>
    <dl class="kv">
      <dt>Professionnel</dt><dd>${esc(c.company.name)}</dd>
      <dt>Client</dt><dd>${esc(c.client.name)} (${c.client.kind === 'b2b' ? 'professionnel' : 'particulier'})</dd>
      <dt>Projet / chantier</dt><dd>${esc(c.client.project || '—')}</dd>
      <dt>Devis initial</dt><dd>${esc(c.client.base_quote_ref || '—')}</dd>
    </dl>

    <h2 class="sec">Objet accepté</h2>
    ${c.description && c.description !== c.title ? `<p class="small">${esc(c.description)}</p>` : ''}
    <table class="table"><thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">P.U. HT</th><th class="num">Total HT</th></tr></thead><tbody>
      ${c.lines.map((l) => `<tr><td>${esc(l.label)}</td><td class="num">${esc(l.qty)} ${esc(l.unit)}</td><td class="num">${euros(l.unit_price)}</td><td class="num">${euros(l.total)}</td></tr>`).join('')}
    </tbody></table>
    <div class="totals"><div><span>Total HT</span><span>${euros(c.total_ht)}</span></div><div><span>TVA ${String(c.vat_rate).replace('.', ',')} %</span><span>${euros(c.total_ttc - c.total_ht)}</span></div><div class="grand"><span>Total TTC</span><span>${euros(c.total_ttc)}</span></div></div>
    ${c.delay_days ? `<p class="small">Allongement du délai accepté : <b>${c.delay_days} jour(s)</b>.</p>` : ''}
    ${c.photo ? `<img src="${c.photo}" alt="Photo jointe" style="max-width:320px;border-radius:8px;border:1px solid var(--line);margin-top:8px">` : ''}

    <h2 class="sec">Signature</h2>
    <dl class="kv">
      <dt>Qualification</dt><dd>Signature électronique simple renforcée (eIDAS — UE n° 910/2014 &amp; art. 1367 C. civ.)</dd>
      <dt>Cadre contractuel</dt><dd>${esc(MODES[c.contract_mode] || c.contract_mode)}</dd>
      <dt>Signataire</dt><dd>${esc(c.signer_name)}</dd>
      <dt>Date et heure</dt><dd>${dt(c.signed_at)}</dd>
      <dt>Authentification</dt><dd>Code à usage unique envoyé par SMS au ${esc(c.client.phone_masked)}, vérifié le ${dt(c.otp_verified_at)}</dd>
      ${c.client.kind === 'b2c' ? `<dt>Exécution immédiate</dt><dd>${c.waiver ? 'Demandée expressément par le client, avec reconnaissance de la perte du droit de rétractation une fois les travaux exécutés (art. L221-25 et L221-28 C. consom.)' : 'Non demandée'}</dd>` : ''}
      ${c.ip ? `<dt>Adresse IP</dt><dd class="mono">${esc(c.ip)}</dd>` : ''}
      ${c.ua ? `<dt>Appareil</dt><dd class="tiny">${esc(c.ua)}</dd>` : ''}
      <dt>Signature manuscrite</dt><dd>${c.signature ? `<img class="sig" src="${c.signature}" alt="Signature">` : '<span class="muted">—</span>'}</dd>
      <dt>Paiement</dt><dd>${c.payment_status === 'paid' ? `${euros(c.paid_amount)} réglés` : c.payment_status === 'transfer_pending' ? 'Virement annoncé, en attente de réception' : `Acompte attendu : ${euros(c.deposit_amount)}`}</dd>
    </dl>

    <h2 class="sec">Scellement cryptographique</h2>
    <dl class="kv">
      <dt>Empreinte du document (SHA-256)</dt><dd class="mono">${esc(c.doc_hash)} ${c.integrity.document ? '✓' : '✕'}</dd>
      <dt>Empreinte de la preuve (SHA-256)</dt><dd class="mono">${esc(c.proof_hash)} ${c.integrity.proof ? '✓' : '✕'}</dd>
    </dl>
    <p class="tiny muted">L’empreinte du document est calculée à l’envoi au client sur l’ensemble des données contractuelles (parties, désignations, quantités, prix, TVA, délai, photo). Toute modification ultérieure la rend invalide et bloque la signature. L’empreinte de la preuve lie le document, l’image de signature, l’horodatage, l’adresse IP, l’appareil, le nom du signataire et le numéro vérifié.</p>

    <h2 class="sec">Journal d’audit</h2>
    <table class="table"><thead><tr><th>Date (UTC)</th><th>Événement</th><th>Détail</th></tr></thead><tbody>
      ${c.events.map((e) => `<tr><td class="tiny mono" style="white-space:nowrap">${esc(e.at.replace('T', ' ').slice(0, 19))}</td><td class="small" style="white-space:nowrap"><b>${esc(EV[e.type] || e.type)}</b></td><td class="small">${esc(e.detail)}${e.ip ? `<div class="tiny muted">IP ${esc(e.ip)}</div>` : ''}</td></tr>`).join('')}
    </tbody></table>
    <p class="tiny muted" style="margin-top:24px">Document généré par ExtraFlow le ${dt(new Date().toISOString())}. Vérification en ligne : ${esc(location.href)}</p>`;
})();
