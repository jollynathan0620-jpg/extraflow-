import { $, $$, esc, euros, api, toast, busy, compressImage, createDictation, waveHtml, fmtSec, updateWave, linesEditor, badge, ico, canPickContact, pickPhoneContact } from './common.js?v=8';

const TOKEN = location.pathname.split('/').pop();
const fapi = (p, o = {}) => api(p, { ...o, headers: { 'X-Field-Token': TOKEN } });
const app = $('#app');
let ME; let photo = ''; let direct = false; let editor = null;

async function boot() {
  try { ME = await fapi('/api/field/me'); }
  catch (e) { app.innerHTML = `<div class="t-card center"><div style="font-size:2.4rem">🔒</div><h3>Accès indisponible</h3><p class="muted">${esc(e.message)}</p></div>`; return; }
  $('#co').textContent = ME.company.name;
  $('#who').textContent = ME.user.name;
  document.documentElement.style.setProperty('--brand', ME.company.brand_color);
  render();
}

function render() {
  const soloMode = ME.limits?.twoStep === false;
  photo = ''; direct = soloMode; editor = null;
  app.innerHTML = `
    <div class="t-card">
      <label class="field"><span>1. Chez quel client ?</span>
        <select class="input big-input" id="client"><option value="">— Choisir —</option>${ME.clients.map((c) => `<option value="${c.id}">${esc(c.name)}${c.project ? ' · ' + esc(c.project.slice(0, 30)) : ''}</option>`).join('')}<option value="new">＋ Nouveau client…</option></select>
      </label>
      <div id="nc" class="${ME.clients.length ? 'hidden' : ''} stack" style="margin-top:12px">
        ${canPickContact ? `<button class="btn btn-ghost btn-block" id="tPickContact" type="button">${ico('users')} Importer depuis mes contacts</button>` : ''}
        <input class="input" id="ncName" placeholder="Nom du client">
        <input class="input" id="ncPhone" type="tel" placeholder="Mobile du client (06…)">
        <select class="input" id="ncKind"><option value="b2c">Particulier</option><option value="b2b">Professionnel</option></select>
        <button class="btn btn-dark btn-block" id="ncSave" type="button">Ajouter (ou auto à l’envoi)</button>
      </div>
    </div>

    <div class="t-card">
      <span class="small" style="font-weight:700;font-size:.95rem;color:var(--ink)">2. Qu’est-ce que le client demande en plus ?</span>
      <div class="t-mic-zone"><button class="mic" id="mic" type="button" aria-label="Appuyer pour dicter">${ico('mic', 'xl')}</button><p id="micTxt">Appuyez et parlez</p><button type="button" class="btn btn-ghost btn-sm" id="tRestart" style="margin-top:8px">${ico('rotate')} Recommencer</button></div>
      <p class="tiny muted center" style="margin:4px 0 8px">Dictée assistée par IA · relue avant envoi</p>
      <div id="micErr" class="alert alert-amber small hidden" style="margin:10px 0"></div>
      <textarea class="input big-input" id="dict" rows="3" placeholder="Ex : il veut 6 spots en plus dans l’open space côté fenêtres"></textarea>
      <div class="chips" id="tChips">
        <button class="chip" type="button" data-ex="Le client veut 3 prises en plus dans la cuisine">+3 prises cuisine</button>
        <button class="chip" type="button" data-ex="Pose de 6 spots LED dans l’open space">+6 spots LED</button>
        <button class="chip" type="button" data-ex="Ajout d’une prise USB près du lit">+1 prise USB</button>
      </div>
    </div>

    <div class="t-card">
      <span class="small" style="font-weight:600">3. Une photo (fortement conseillé)</span>
      <label class="photo-btn" style="margin-top:10px"><input type="file" id="photo" accept="image/*" capture="environment">${ico('camera')} <span id="photoTxt">Prendre une photo</span></label>
      <img id="prev" class="photo-prev hidden" style="margin-top:10px" alt="">
    </div>

    ${ME.company.field_can_send ? `<div class="t-card">
      <label class="switch"><input type="checkbox" id="direct" ${soloMode ? 'checked' : ''}><span><b>Je fixe le prix et j’envoie au client</b><br><span class="small muted">${soloMode ? 'Plan Solo : sinon enregistré en brouillon.' : 'Sinon, le bureau s’occupe du prix.'}</span></span></label>
      <div id="pricing" class="${soloMode ? '' : 'hidden'}" style="margin-top:14px"><button class="btn btn-ghost btn-block" id="parse" type="button">${ico('sparkles')} Préparer les lignes</button><div id="lines" style="margin-top:10px"></div></div>
    </div>` : `<div class="alert alert-green small" style="margin-bottom:14px">${ico('shield')} Pas besoin de parler prix au client : <b>le bureau chiffre et lui envoie la demande</b>.</div>`}

    <button class="btn btn-primary btn-lg btn-block" id="submit" type="button">Envoyer ${ME.company.field_can_send ? '' : 'au bureau'} ✓</button>

    ${ME.recent.length ? `<div class="t-card recent" style="margin-top:18px"><b>Mes derniers extras</b>${ME.recent.map((r) => `<div><span>${esc(r.title)}</span>${badge(r.status)}</div>`).join('')}</div>` : ''}`;

  $('#client').addEventListener('change', (e) => $('#nc').classList.toggle('hidden', e.target.value !== 'new'));
  $('#tPickContact')?.addEventListener('click', async () => {
    const ct = await pickPhoneContact();
    if (!ct) return;
    if (ct.name) $('#ncName').value = ct.name;
    if (ct.phone) $('#ncPhone').value = ct.phone;
    toast('Contact importé ✓', 'ok');
  });
  $('#ncSave').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    try {
      const c = await fapi('/api/field/clients', { method: 'POST', body: { name: $('#ncName').value, phone: $('#ncPhone').value, kind: $('#ncKind').value } });
      ME.clients.unshift(c);
      const o = document.createElement('option'); o.value = c.id; o.textContent = c.name;
      $('#client').insertBefore(o, $('#client').options[1]); $('#client').value = c.id; $('#nc').classList.add('hidden');
      toast('Client ajouté', 'ok');
    } catch (err) { toast(err.message, 'err'); }
  }));

  let waveEl = null;
  const dict = createDictation({
    transcribeUrl: '/api/field/ai/transcribe',
    headers: { 'X-Field-Token': TOKEN },
    preferServer: ME.stt !== 'browser',
    onText: (t) => { $('#dict').value = t; },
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
        $('#micTxt').textContent = 'Transcription en cours…';
      } else if (active) {
        btn.innerHTML = ico('stop', 'xl');
        btn.setAttribute('aria-label', 'Arrêter la dictée');
        $('#micTxt').innerHTML = `${waveHtml}J’écoute (${fmtSec(seconds)}) — appuyez pour arrêter`;
        waveEl = $('#micTxt .wave');
        if (mode === 'browser') waveEl.classList.add('idle');
      } else {
        btn.innerHTML = ico('mic', 'xl');
        btn.setAttribute('aria-label', 'Appuyer pour dicter');
        waveEl = null;
        $('#micTxt').textContent = $('#dict').value.trim() ? '✓ C’est noté (réappuyez pour compléter)' : 'Appuyez et parlez';
      }
    },
  });
  $('#mic').addEventListener('click', () => dict.toggle($('#dict').value));
  $('#dict').addEventListener('input', () => dict.syncText($('#dict').value));
  $('#tRestart').addEventListener('click', () => {
    const wasActive = dict.active;
    dict.restart('');
    $('#micErr').classList.add('hidden');
    if (!wasActive) { $('#micTxt').textContent = 'Appuyez et parlez'; $('#dict').focus(); }
  });
  $$('#tChips [data-ex]').forEach((c) => c.addEventListener('click', () => {
    $('#dict').value = c.dataset.ex; $('#micErr').classList.add('hidden'); $('#micTxt').textContent = '✓ C’est noté';
  }));

  $('#photo').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    photo = await compressImage(f); $('#prev').src = photo; $('#prev').classList.remove('hidden'); $('#photoTxt').textContent = 'Changer la photo';
  });

  if (ME.company.field_can_send) {
    $('#direct').addEventListener('change', (e) => { direct = e.target.checked; $('#pricing').classList.toggle('hidden', !direct); });
    $('#parse').addEventListener('click', (e) => busy(e.currentTarget, async () => {
      if (!$('#dict').value.trim()) return toast('Dictez d’abord la demande', 'err');
      try {
        const r = await fapi('/api/field/ai/parse', { method: 'POST', body: { text: $('#dict').value } });
        editor = linesEditor($('#lines'), r.lines);
      } catch (err) { toast(err.message, 'err'); }
    }));
  }

  $('#submit').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    let clientId = $('#client').value;
    const text = $('#dict').value.trim();
    if (!text) return toast('Dictez ou écrivez la demande', 'err');
    try {
      if (!clientId || clientId === 'new') {
        if (!$('#ncName').value.trim()) return toast('Choisissez ou saisissez le client', 'err');
        const c = await fapi('/api/field/clients', { method: 'POST', body: { name: $('#ncName').value, phone: $('#ncPhone').value, kind: $('#ncKind').value } });
        ME.clients.unshift(c); clientId = String(c.id);
      }
      let parsed = await fapi('/api/field/ai/parse', { method: 'POST', body: { text } });
      let lines = parsed.lines;
      if (direct && editor) {
        lines = editor.lines;
        if (!lines.length || lines.some((l) => !l.unit_price)) return toast('Fixez le prix de chaque ligne, ou laissez le bureau s’en charger', 'err');
      }
      const r = await fapi('/api/field/avenants', { method: 'POST', body: { client_id: clientId, transcript: text, title: parsed.title, description: text, lines, delay_days: parsed.delay_days, photo, ai_assisted: true, send: direct } });
      done(r);
    } catch (err) { toast(err.message, 'err'); }
  }));
}

function done(r) {
  const sent = r.status === 'sent';
  const draft = r.status === 'draft';
  app.innerHTML = `<div class="done">
    <div class="ok">✓</div>
    <h2>${sent ? 'Envoyé au client !' : draft ? 'Enregistré en brouillon !' : 'Transmis au bureau !'}</h2>
    <p class="muted">${sent ? 'Le client a reçu le SMS pour valider et signer. Attendez sa signature avant de réaliser les travaux.' : draft ? 'Retrouvez-le dans votre espace pro pour le chiffrer et l’envoyer.' : 'Le bureau fixe le prix et envoie la demande au client. Vous serez prévenu une fois signé.'}</p>
    <p class="small muted">Réf. ${esc(r.number)}</p>
    <button class="btn btn-primary btn-lg btn-block" id="again">＋ Déclarer un autre extra</button></div>`;
  $('#again').addEventListener('click', async () => { ME = await fapi('/api/field/me'); render(); scrollTo(0, 0); });
}

boot();
