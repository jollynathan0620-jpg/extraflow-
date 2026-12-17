// ExtraFlow — utilitaires front partagés
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export const euros = (c) => ((Number(c) || 0) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
export const eurosRound = (c) => ((Number(c) || 0) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' });

// Icônes vectorielles (Lucide-style, zéro dépendance)
const PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  hardhat: '<path d="M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v2z"/><path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5"/><path d="M4 15v-3a6 6 0 0 1 6-6"/><path d="M14 6a6 6 0 0 1 6 6v3"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/>',
  sparkles: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/>',
  send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
  pen: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  bank: '<line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
  euro: '<path d="M4 10h12M4 14h9M19 6a7.7 7.7 0 0 0-5.2-2A7.9 7.9 0 0 0 6 12c0 4.4 3.5 8 7.8 8 2 0 3.8-.8 5.2-2"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="m9 16 2 2 4-4"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  play: '<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/>',
  arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  rotate: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
  printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
};
export const ico = (name, cls = '') => `<svg class="ico-svg ${cls}" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name] || ''}</svg>`;
export const fmtDate = (d, withTime = true) => {
  if (!d) return '—';
  const date = typeof d === 'number' ? new Date(d) : new Date(String(d).includes('T') ? d : d.replace(' ', 'T') + 'Z');
  return date.toLocaleString('fr-FR', withTime ? { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'long', year: 'numeric' });
};

export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const r = await fetch(path, {
    method, credentials: 'same-origin',
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await r.json(); } catch { /* vide */ }
  if (!r.ok) { const e = new Error(data?.error || `Erreur ${r.status}`); e.status = r.status; throw e; }
  return data;
}

export function toast(msg, kind = '') {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 3800);
}

export const STATUS = {
  draft: ['Brouillon', 'b-gray'], to_validate: ['Prix à valider', 'b-violet'], sent: ['Envoyé', 'b-blue'], viewed: ['Vu par le client', 'b-blue'],
  signed: ['Signé', 'b-green'], paid: ['Signé & payé', 'b-green'], refused: ['Refusé', 'b-red'], expired: ['Expiré', 'b-gray'], cancelled: ['Annulé', 'b-gray'],
};
export const badge = (s) => { const [l, c] = STATUS[s] || [s, 'b-gray']; return `<span class="badge ${c}">${esc(l)}</span>`; };

export async function busy(btn, fn) {
  const html = btn.innerHTML; btn.disabled = true;
  btn.innerHTML = `<span class="spinner${btn.classList.contains('btn-ghost') ? ' dark' : ''}"></span>`;
  try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = html; }
}

// Compression photo côté navigateur (max 1280 px, JPEG)
export function compressImage(file, max = 1280, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = reject; img.src = url;
  });
}

// Dictée vocale fiable (MediaRecorder -> Whisper/Gemini OU Web Speech API en repli)
export const waveHtml = '<span class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';
export const fmtSec = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function updateWave(el, level) {
  if (!el) return;
  const bars = el.querySelectorAll('i');
  const mult = [0.55, 0.9, 1.0, 0.85, 0.5];
  bars.forEach((b, idx) => { b.style.height = `${Math.round(5 + level * 15 * mult[idx])}px`; });
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => resolve(String(r.result || '').split(',')[1] || '');
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

function pickAudioMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}

export function createDictation({ onText, onState, onLevel, onError, transcribeUrl, headers = {}, preferServer = false, maxSeconds = 45 } = {}) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let active = false;
  let starting = false;
  let transcribing = false;
  let seconds = 0;
  let tick = null;
  let raf = null;
  let restartTimer = null;
  let mode = '';
  let base = '';
  let finalAcc = '';
  let totalResultsSeen = 0;
  let ignoredResults = 0;
  let runId = 0;
  let rec = null;
  let mr = null;
  let stream = null;
  let audioCtx = null;
  let chunks = [];
  let userStopped = false;
  let latestText = '';
  let heardSpeech = false;

  const emit = () => onState?.({ active, mode, seconds, transcribing });
  const stopTimers = () => {
    if (tick) { clearInterval(tick); tick = null; }
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    onLevel?.(0);
  };
  const cleanupStream = () => {
    stopTimers();
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
  };
  const startTimer = (onLimit) => {
    stopTimers();
    seconds = 0;
    tick = setInterval(() => {
      seconds++; emit();
      if (seconds >= maxSeconds) onLimit();
    }, 1000);
  };
  const report = (msg, code = 'error') => {
    onError?.(msg, code);
    toast(msg, 'err');
  };

  async function startRecorder(myRun) {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      report('Votre navigateur ne permet pas d’accéder au microphone. Tapez directement votre demande ou utilisez Chrome, Edge ou Safari.', 'unsupported');
      return false;
    }
    let gotStream;
    try {
      try {
        gotStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      } catch (inner) {
        if (inner.name === 'OverconstrainedError' || inner.name === 'TypeError') {
          gotStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else throw inner;
      }
    } catch (e) {
      if (myRun !== runId) return false;
      const detail = `${e.name || 'Error'}${e.message ? ': ' + e.message : ''}`;
      if (/system/i.test(e.message || '')) {
        report(`Le microphone est bloqué par Windows/macOS (et non par le navigateur). Ouvrez Paramètres → Confidentialité et sécurité → Microphone et activez « Accès au microphone » (${detail}).`, 'os-denied');
      } else if (e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError' || e.name === 'SecurityError') {
        report(`Accès micro refusé (${detail}). Vérifiez à la fois l’autorisation du site dans la barre d’adresse ET les paramètres système Windows → Confidentialité → Microphone.`, 'denied');
      } else if (e.name === 'NotFoundError' || e.name === 'DevicesNotFoundError') {
        report(`Aucun microphone détecté sur cet appareil (${detail}).`, 'no-device');
      } else if (e.name === 'NotReadableError' || e.name === 'AbortError') {
        report(`Le microphone est occupé ou indisponible (${detail}). Fermez l’application qui l’utilise puis réessayez.`, 'busy');
      } else {
        report(`Impossible d’ouvrir le microphone (${detail}).`, 'mic-error');
      }
      return false;
    }
    if (myRun !== runId) { gotStream.getTracks().forEach((t) => t.stop()); return false; }
    stream = gotStream;

    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && onLevel) {
        audioCtx = new AC();
        const src = audioCtx.createMediaStreamSource(stream);
        const an = audioCtx.createAnalyser();
        an.fftSize = 256; src.connect(an);
        const data = new Uint8Array(an.frequencyBinCount);
        const loop = () => {
          if (myRun !== runId) return;
          an.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
          onLevel(Math.min(1, Math.sqrt(sum / data.length) * 4.5));
          raf = requestAnimationFrame(loop);
        };
        loop();
      }
    } catch { /* indicateur visuel optionnel */ }

    const mimeType = pickAudioMime();
    chunks = [];
    const myMr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    mr = myMr;
    myMr.ondataavailable = (e) => { if (myRun === runId && e.data && e.data.size > 0) chunks.push(e.data); };
    myMr.onstop = async () => {
      if (myRun !== runId) return;
      const blob = new Blob(chunks, { type: myMr.mimeType || mimeType || 'audio/webm' });
      cleanupStream();
      active = false;
      if (blob.size < 400 || !transcribeUrl) { emit(); return; }
      transcribing = true; emit();
      try {
        const audio = await blobToBase64(blob);
        if (myRun !== runId) return;
        const r = await api(transcribeUrl, { method: 'POST', headers, body: { audio, mimeType: blob.type } });
        if (myRun !== runId) return;
        const spoken = String(r.text || '').trim();
        if (spoken) {
          const full = (base ? base + ' ' + spoken : spoken).trim();
          onText?.(full, { final: true, spoken });
        } else {
          report('Aucune parole détectée. Parlez un peu plus près du micro et réessayez.', 'no-speech');
        }
      } catch (e) {
        if (myRun !== runId) return;
        if (e.status === 501 && SR) {
          report('Transcription serveur inactive — bascule sur la dictée du navigateur. Réappuyez sur le micro.', 'fallback');
          preferServer = false;
        } else {
          report(e.message || 'Erreur lors de la transcription vocale.', 'stt-error');
        }
      } finally {
        if (myRun === runId) { transcribing = false; emit(); }
      }
    };
    mode = 'server'; active = true; myMr.start(250);
    startTimer(() => stop());
    emit();
    return true;
  }

  function startWebSpeech(myRun) {
    if (!SR) return false;
    userStopped = false; heardSpeech = false; latestText = base;
    finalAcc = base; totalResultsSeen = 0; ignoredResults = 0;
    const myRec = new SR();
    rec = myRec;
    myRec.lang = 'fr-FR'; myRec.continuous = true; myRec.interimResults = true; myRec.maxAlternatives = 1;
    myRec.onstart = () => {
      if (myRun !== runId) return;
      mode = 'browser'; active = true;
      startTimer(() => stop());
      emit();
    };
    myRec.onresult = (e) => {
      if (myRun !== runId) return;
      totalResultsSeen = e.results.length;
      const startIdx = Math.max(e.resultIndex, ignoredResults);
      let interim = '';
      for (let i = startIdx; i < e.results.length; i++) {
        const seg = e.results[i][0]?.transcript || '';
        if (e.results[i].isFinal) { finalAcc = (finalAcc + ' ' + seg).trim(); ignoredResults = i + 1; }
        else interim += seg;
      }
      heardSpeech = true;
      latestText = (finalAcc + ' ' + interim).trim();
      onText?.(latestText, { final: false });
    };
    myRec.onerror = async (e) => {
      if (myRun !== runId) return;
      const code = e.error || 'unknown';
      stopTimers(); active = false; rec = null; emit();
      if (code === 'aborted' && userStopped) return;
      if ((code === 'network' || code === 'service-not-allowed' || code === 'language-not-supported') && transcribeUrl && !heardSpeech) {
        preferServer = true;
        await startRecorder(myRun);
        return;
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        report('Micro bloqué par le navigateur. Cliquez sur le cadenas / micro dans la barre d’adresse pour l’autoriser.', 'denied');
      } else if (code === 'audio-capture') {
        report('Aucun microphone détecté ou micro occupé par une autre application.', 'no-device');
      } else if (code === 'no-speech') {
        report('Aucune voix entendue. Rapprochez-vous du micro et parlez après le clic.', 'no-speech');
      } else if (code === 'network') {
        report('Le service vocal intégré du navigateur est bloqué (fréquent sur Brave ou derrière un pare-feu). Essayez Chrome/Edge ou configurez GROQ_API_KEY.', 'network');
      } else {
        report(`Erreur micro (${code}). Vous pouvez saisir votre demande directement.`, code);
      }
    };
    myRec.onend = () => {
      if (myRun !== runId) return;
      const wasActive = active;
      stopTimers(); active = false; rec = null; emit();
      if (wasActive && heardSpeech && latestText.trim()) onText?.(latestText.trim(), { final: true });
    };
    try { myRec.start(); return true; }
    catch { if (myRun === runId) { active = false; rec = null; emit(); } return false; }
  }

  async function start(current = '') {
    if (active || starting || transcribing) return;
    if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
    if (!window.isSecureContext && !['localhost', '127.0.0.1'].includes(location.hostname)) {
      report('Le navigateur exige une connexion sécurisée (https:// ou localhost) pour activer le microphone.', 'insecure');
      return;
    }
    const myRun = ++runId;
    starting = true;
    try {
      base = String(current || '').trim();
      finalAcc = base; latestText = base; heardSpeech = false;
      onError?.('', '');
      const useServer = typeof preferServer === 'function' ? preferServer() : preferServer;
      if (useServer && transcribeUrl) { await startRecorder(myRun); return; }
      if (SR) { startWebSpeech(myRun); return; }
      if (transcribeUrl) { await startRecorder(myRun); return; }
      report('La dictée vocale n’est pas disponible sur ce navigateur. Tapez votre demande ou utilisez un exemple ci-dessous.', 'unsupported');
    } finally {
      if (myRun === runId) starting = false;
    }
  }

  function stop() {
    userStopped = true;
    if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
    if (mode === 'server' && mr && mr.state !== 'inactive') { try { mr.stop(); } catch { cleanupStream(); active = false; emit(); } return; }
    if (mode === 'browser' && rec) { try { rec.stop(); } catch { active = false; emit(); } return; }
    cleanupStream(); active = false; emit();
  }

  function cancel() {
    runId++;
    userStopped = true; starting = false;
    if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
    if (rec) { try { rec.abort(); } catch {} rec = null; }
    if (mr && mr.state !== 'inactive') { try { mr.stop(); } catch {} }
    mr = null; chunks = [];
    cleanupStream();
    active = false; transcribing = false; seconds = 0;
    base = ''; finalAcc = ''; latestText = ''; heardSpeech = false; ignoredResults = totalResultsSeen;
    onError?.('', '');
    emit();
  }

  function restart(initial = '') {
    const wasActive = active || starting;
    cancel();
    onText?.(initial, { final: false, reset: true });
    if (wasActive) restartTimer = setTimeout(() => start(initial), 180);
  }

  function syncText(val) {
    const clean = String(val || '').trim();
    base = clean; finalAcc = clean; latestText = clean;
    if (active && mode === 'browser') {
      ignoredResults = totalResultsSeen;
      if (!clean) heardSpeech = false;
    } else if (!clean) {
      heardSpeech = false;
    }
  }

  return {
    toggle(current = '') { return active ? stop() : start(current); },
    stop, cancel, restart, syncText,
    get active() { return active; },
    get transcribing() { return transcribing; },
  };
}

// Zone de signature tactile partagée (landing démo + page client)
export function signaturePad(canvas, { onChange } = {}) {
  const ctx = canvas.getContext('2d');
  let drawing = false; let last = null; let ink = 0;
  const setupCtx = (dpr) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b1324';
  };
  const size = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    setupCtx(dpr); ink = 0; canvas.classList.remove('signed'); onChange?.(false);
    return true;
  };
  const ensureSized = () => { if (!canvas.width || !canvas.height) size(); };
  requestAnimationFrame(size);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (!ink) size(); }).observe(canvas);
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointerdown', (e) => { ensureSized(); drawing = true; last = pos(e); try { canvas.setPointerCapture(e.pointerId); } catch {} e.preventDefault(); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const p = pos(e);
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    const prev = ink > 50;
    ink += Math.hypot(p.x - last.x, p.y - last.y); last = p;
    if (!prev && ink > 50) { canvas.classList.add('signed'); onChange?.(true); }
  });
  const end = () => { drawing = false; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  return {
    clear: size,
    ensureSized,
    hasInk: () => ink > 50,
    toDataURL: () => {
      ensureSized();
      const out = document.createElement('canvas'); out.width = 600; out.height = 190;
      const o = out.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, 600, 190); o.drawImage(canvas, 0, 0, 600, 190);
      return out.toDataURL('image/png');
    },
  };
}

// Éditeur de lignes partagé (pro + terrain)
export function linesEditor(container, lines, { onChange, showPrice = true } = {}) {
  const state = lines.map((l) => ({ ...l }));
  const render = () => {
    container.innerHTML = `
      <div class="table-wrap"><table class="table lines-edit">
        <thead><tr><th>Désignation</th><th style="width:80px">Qté</th><th style="width:76px">Unité</th>${showPrice ? '<th style="width:120px">Prix u. HT</th><th class="num" style="width:110px">Total HT</th>' : ''}<th style="width:36px"></th></tr></thead>
        <tbody>${state.map((l, i) => `
          <tr data-i="${i}">
            <td><input class="input" data-k="label" value="${esc(l.label)}" placeholder="Ex : Prise supplémentaire">${l.detail ? `<input class="input tiny" data-k="detail" value="${esc(l.detail)}" placeholder="Détail technique (facultatif)" style="margin-top:4px;padding:6px 9px;color:var(--muted)">` : ''}</td>
            <td><input class="input" data-k="qty" type="number" min="0" step="0.5" value="${esc(l.qty)}"></td>
            <td><input class="input" data-k="unit" value="${esc(l.unit || 'u')}"></td>
            ${showPrice ? `<td><input class="input" data-k="unit_price" type="number" min="0" step="0.01" value="${l.unit_price ? (l.unit_price / 100).toFixed(2) : ''}" placeholder="Prix HT" title="Saisissez votre prix HT (fournisseur + marge)" ${!l.unit_price ? 'style="border-color:#f59e0b;background:#fffbeb"' : ''}></td>
            <td class="num"><b>${euros(Math.round((Number(l.qty) || 0) * (l.unit_price || 0)))}</b></td>` : ''}
            <td><button class="x" data-del="${i}" title="Supprimer" type="button">×</button></td>
          </tr>`).join('')}
        </tbody></table></div>
      <button class="btn btn-ghost btn-sm" type="button" data-add style="margin-top:8px">+ Ajouter une ligne</button>`;
  };
  render();
  container.addEventListener('input', (e) => {
    const tr = e.target.closest('tr[data-i]'); if (!tr) return;
    const l = state[tr.dataset.i]; const k = e.target.dataset.k;
    if (k === 'unit_price') l.unit_price = Math.round((parseFloat(String(e.target.value).replace(',', '.')) || 0) * 100);
    else if (k === 'qty') l.qty = parseFloat(e.target.value) || 0;
    else l[k] = e.target.value;
    if (showPrice && (k === 'qty' || k === 'unit_price')) {
      tr.querySelector('.num b').textContent = euros(Math.round((Number(l.qty) || 0) * (l.unit_price || 0)));
      e.target.style.borderColor = ''; e.target.style.background = '';
    }
    onChange?.(state);
  });
  container.addEventListener('click', (e) => {
    if (e.target.dataset.del !== undefined) { state.splice(Number(e.target.dataset.del), 1); render(); onChange?.(state); }
    if (e.target.hasAttribute('data-add')) { state.push({ label: '', qty: 1, unit: 'u', unit_price: 0 }); render(); onChange?.(state); container.querySelector('tr:last-child input')?.focus(); }
  });
  return { get lines() { return state.filter((l) => String(l.label).trim()); }, set(lines2) { state.splice(0, state.length, ...lines2.map((l) => ({ ...l }))); render(); onChange?.(state); } };
}

export function totalsOf(lines, vat) {
  const ht = lines.reduce((s, l) => s + Math.round((Number(l.qty) || 0) * (l.unit_price || 0)), 0);
  return { ht, tva: Math.round(ht * vat / 100), ttc: Math.round(ht * (1 + vat / 100)) };
}

export function vatLegalNote(vat) {
  const v = Number(vat);
  if (v === 0) return 'TVA non applicable, article 293 B du Code général des impôts.';
  if (v === 5.5) return 'TVA au taux réduit de 5,5 % (art. 278-0 bis A CGI) — travaux d’amélioration de la qualité énergétique, logement achevé depuis plus de 2 ans.';
  if (v === 10) return 'TVA au taux réduit de 10 % (art. 279-0 bis CGI) — travaux d’amélioration, transformation, aménagement et entretien, logement achevé depuis plus de 2 ans (sous réserve de conformité).';
  return 'TVA au taux normal en vigueur (20 %).';
}

// Aperçu / impression A4 d'un vrai devis ou avenant rédigé (partagé : landing, espace pro, page client)
export function openQuotePreview(doc) {
  document.getElementById('quoteModal')?.remove();
  const isDevis = doc.doc_type === 'devis';
  const color = doc.company?.brand_color || '#0e9f6e';
  const issued = doc.created_at ? new Date(doc.created_at) : new Date();
  const validUntil = new Date(issued.getTime() + (doc.validity_days || 30) * 86400000);
  const fDate = (d) => d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  const vat = Number(doc.vat_rate ?? 20);
  const vatLbl = String(vat).replace('.', ',') + ' %';
  const lines = doc.lines || [];
  const t = totalsOf(lines, vat);
  const ht = doc.total_ht ?? t.ht;
  const ttc = doc.total_ttc ?? t.ttc;
  const tva = ttc - ht;
  const hasMissing = lines.some((l) => !l.unit_price);
  const co = doc.company || {};
  const cl = doc.client || {};
  const payTerms = (cl.kind !== 'b2b' && doc.contract_mode === 'off_premises')
    ? 'Contrat hors établissement (particulier) : aucun paiement ni acompte perçu pendant 7 jours après signature (art. L221-10 C. conso).'
    : doc.plan?.amount
      ? (doc.plan.mode === 'full' ? `Règlement intégral (${euros(doc.plan.amount)}) à la commande / signature.` : `Acompte de ${euros(doc.plan.amount)} (${doc.plan.pct} %) à la signature, solde à la facturation.`)
      : 'Règlement selon conditions habituelles (carte, Apple Pay ou virement bancaire).';

  const bg = document.createElement('div');
  bg.className = 'modal-bg qm-bg'; bg.id = 'quoteModal';
  bg.innerHTML = `
    <div class="qm-wrap">
      <div class="qm-bar">
        <span class="small" style="color:#fff;font-weight:700">${isDevis ? 'Devis' : 'Avenant'} prêt à envoyer · format A4</span>
        <div class="row" style="gap:8px">
          <button class="btn btn-primary btn-sm" id="qmPrint" type="button">${ico('printer')} Imprimer / PDF</button>
          <button class="x" id="qmClose" type="button" aria-label="Fermer">×</button>
        </div>
      </div>
      <article class="quote-sheet" style="--qb:${esc(color)}">
        <div class="qs-accent"></div>
        <div class="qs-head">
          <div>
            <div class="qs-co-name">${esc(co.name || 'Votre entreprise')}</div>
            <div class="qs-co-meta">
              ${co.address ? esc(co.address) + '<br>' : ''}
              ${co.legal_form ? esc(co.legal_form) + (co.siret ? ' · ' : '<br>') : ''}${co.siret ? 'SIRET : ' + esc(co.siret) + '<br>' : ''}
              ${[co.phone, co.email].filter(Boolean).map(esc).join(' · ')}
              ${co.insurance ? '<br>Assurance : ' + esc(co.insurance) : ''}
            </div>
          </div>
          <div class="qs-doc-box">
            <div class="qs-doc-tag">${isDevis ? 'DEVIS' : 'AVENANT'}</div>
            <div><b>N° ${esc(doc.number || (isDevis ? 'DEV-APERÇU' : 'AV-APERÇU'))}</b></div>
            <div class="tiny muted">Émis le ${fDate(issued)}</div>
            <div class="tiny muted">Valable jusqu’au ${fDate(validUntil)}</div>
            ${!isDevis && cl.base_quote_ref ? `<div class="tiny" style="margin-top:4px">Réf. devis initial : <b>${esc(cl.base_quote_ref)}</b></div>` : ''}
          </div>
        </div>

        <div class="qs-parties">
          <div class="qs-box">
            <div class="qs-box-lbl">Client / Destinataire</div>
            <b>${esc(cl.name || 'Client')}</b>
            <div class="tiny muted">${cl.kind === 'b2b' ? 'Professionnel' : 'Particulier'}${cl.phone ? ' · ' + esc(cl.phone) : ''}${cl.email ? ' · ' + esc(cl.email) : ''}</div>
          </div>
          <div class="qs-box">
            <div class="qs-box-lbl">Lieu d’intervention / Chantier</div>
            <b>${esc(cl.project || 'À préciser')}</b>
            ${doc.delay_days ? `<div class="tiny" style="color:#1e40af;margin-top:3px"><b>Délai estimé / impact :</b> +${doc.delay_days} jour${doc.delay_days > 1 ? 's' : ''}</div>` : ''}
          </div>
        </div>

        <div class="qs-intro">
          <div class="qs-obj"><b>Objet :</b> ${esc(doc.title || (isDevis ? 'Proposition de travaux' : 'Travaux supplémentaires'))}</div>
          ${doc.description ? `<p>${esc(doc.description)}</p>` : ''}
        </div>

        <table class="qs-tbl">
          <thead><tr><th>Désignation &amp; descriptif</th><th class="num" style="width:74px">Qté</th><th class="num" style="width:96px">P.U. HT</th><th class="num" style="width:62px">TVA</th><th class="num" style="width:104px">Total HT</th></tr></thead>
          <tbody>
            ${lines.map((l) => `<tr>
              <td><b>${esc(l.label)}</b>${l.detail ? `<div class="qs-det">${esc(l.detail)}</div>` : ''}</td>
              <td class="num">${esc(l.qty)} ${esc(l.unit || 'u')}</td>
              <td class="num">${l.unit_price ? euros(l.unit_price) : '<span class="qs-miss">À chiffrer</span>'}</td>
              <td class="num">${vatLbl}</td>
              <td class="num"><b>${l.unit_price ? euros(Math.round((Number(l.qty) || 0) * l.unit_price)) : '—'}</b></td>
            </tr>`).join('')}
          </tbody>
        </table>
        ${hasMissing ? '<div class="qs-warn-note">Note : certaines lignes (fournitures / sur-mesure) sont marquées « À chiffrer » car leur prix dépend du fournisseur retenu.</div>' : ''}
        ${doc.photo ? `<div style="margin-top:14px"><img src="${doc.photo}" alt="Photo jointe" style="max-height:170px;border-radius:8px;border:1px solid #e2e8f0"></div>` : ''}

        <div class="qs-bottom">
          <div class="qs-cond">
            <div><b>Conditions &amp; règlement</b></div>
            <p>${esc(payTerms)}</p>
            ${co.iban ? `<p><b>Virement :</b> IBAN ${esc(co.iban)}${co.bic ? ' · BIC ' + esc(co.bic) : ''}</p>` : ''}
            <p>Devis gratuit établi selon les éléments connus à ce jour. Les travaux supplémentaires non prévus feront l’objet d’un avenant préalable. ${co.mediator ? 'Médiateur de la consommation : ' + esc(co.mediator) + '.' : ''}</p>
            <p class="tiny muted">${esc(vatLegalNote(vat))}</p>
          </div>
          <div class="qs-sum">
            <div><span>Total HT</span><span>${euros(ht)}</span></div>
            <div><span>TVA (${vatLbl})</span><span>${euros(tva)}</span></div>
            <div class="qs-ttc"><span>Total TTC</span><b>${euros(ttc)}</b></div>
          </div>
        </div>

        <div class="qs-sig">
          <div class="qs-sig-note">
            <b>Acceptation du client</b><br>
            <span class="tiny muted">Signature valant accord sur les prestations, quantités, prix${doc.delay_days ? ' et délai' : ''} indiqués ci-dessus.</span>
          </div>
          <div class="qs-sig-box">
            ${doc.signature ? `<img src="${doc.signature}" alt="Signature client"><div class="tiny muted">Signé par ${esc(doc.signer_name || '')} le ${fmtDate(doc.signed_at)}</div>` : '<span class="tiny muted">Date et signature précédée de la mention<br>« Bon pour accord »</span>'}
          </div>
        </div>
        <div class="qs-foot-tiny">Document généré avec ExtraFlow${doc.is_demo ? ' · Exemple de démonstration' : ''}${doc.doc_hash ? ' · Empreinte SHA-256 : ' + doc.doc_hash.slice(0, 16) + '…' : ''}</div>
      </article>
    </div>`;
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('#qmClose')) bg.remove(); });
  bg.querySelector('#qmPrint').addEventListener('click', () => window.print());
  document.body.appendChild(bg);
}

export function formatSiretInput(v) {
  const d = String(v || '').replace(/\D/g, '').slice(0, 14);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9), d.slice(9, 14)].filter(Boolean).join(' ');
}

// Parse CSV / TSV (Excel, Google Sheets) ou JSON en liste d'articles catalogue
export function parseCatalogText(raw) {
  const txt = String(raw || '').replace(/^\uFEFF/, '').trim();
  if (!txt) return { items: [], skipped: 0 };
  if (txt.startsWith('[') || txt.startsWith('{')) {
    try {
      const parsed = JSON.parse(txt);
      const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.items) ? parsed.items : []);
      const items = []; let skipped = 0;
      for (const o of arr) {
        const label = String(o?.label || o?.designation || o?.nom || o?.name || o?.produit || '').trim();
        const p = Number(String(o?.unit_price ?? o?.prix ?? o?.prix_ht ?? o?.price ?? '').replace(/[^\d.,-]/g, '').replace(',', '.'));
        if (!label || !(p > 0)) { skipped++; continue; }
        items.push({ label: label.slice(0, 140), ref: String(o?.ref || o?.reference || o?.code || '').trim().slice(0, 40), unit: String(o?.unit || o?.unite || 'u').trim().slice(0, 12) || 'u', unit_price: p, keywords: String(o?.keywords || o?.mots_cles || o?.categorie || '').trim().slice(0, 220) });
      }
      return { items, skipped };
    } catch { return { items: [], skipped: 0, error: 'JSON invalide' }; }
  }
  const lines = txt.split(/\r?\n/).filter((l) => l.trim());
  const first = lines[0] || '';
  const sep = (first.match(/\t/g) || []).length >= 1 ? '\t' : (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
  const splitRow = (line) => {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (ch === sep && !q) { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  const rows = lines.map(splitRow);
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const h = rows[0].map(norm);
  const findCol = (re) => h.findIndex((x) => re.test(x));
  const iLabel = findCol(/designation|libelle|produit|article|prestation|nom|name|label/);
  const iPrice = findCol(/prix|pu|tarif|montant|price|cout/);
  const hasHeader = iLabel !== -1 || iPrice !== -1;
  const colLabel = hasHeader ? (iLabel !== -1 ? iLabel : 0) : 0;
  const colPrice = hasHeader ? (iPrice !== -1 ? iPrice : (colLabel === 0 ? 1 : 0)) : 1;
  const colUnit = hasHeader ? findCol(/^u$|unite|unit/) : 2;
  const colRef = hasHeader ? findCol(/^ref|reference|code|sku|modele/) : 3;
  const colKw = hasHeader ? findCol(/mot|keyword|cle|categ|famille|marque/) : 4;
  const items = []; let skipped = 0;
  for (let r = hasHeader ? 1 : 0; r < rows.length; r++) {
    const cols = rows[r];
    const label = String(cols[colLabel] || '').trim();
    const rawP = String(cols[colPrice] || '').replace(/\s/g, '').replace(/€/g, '').replace(',', '.');
    const p = Number(rawP.replace(/[^\d.-]/g, ''));
    if (!label || !(p > 0)) { skipped++; continue; }
    items.push({
      label: label.slice(0, 140),
      unit: (colUnit >= 0 ? String(cols[colUnit] || '').trim() : '') || 'u',
      unit_price: p,
      ref: (colRef >= 0 ? String(cols[colRef] || '').trim() : '').slice(0, 40),
      keywords: (colKw >= 0 ? String(cols[colKw] || '').trim() : '').slice(0, 220),
    });
  }
  return { items, skipped };
}

export function downloadCatalogTemplate() {
  const csv = '\uFEFF' + [
    'Référence;Désignation;Prix HT;Unité;Mots-clés',
    'AMP-E27;Ampoule LED E27 9W blanc chaud (Philips);4,50;u;ampoule,led,e27,philips,chaud',
    'AMP-GU10;Ampoule LED GU10 5W blanc neutre (Osram);6,20;u;ampoule,led,gu10,osram,neutre',
    'PR-CEL;Prise 2P+T encastrée Legrand Céliane;65,00;u;prise,legrand,celiane',
    'MO-H;Main-d’œuvre qualifiée;55,00;h;heure,main d’oeuvre',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = 'modele-catalogue-extraflow.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Écran de choix multiple si une ligne dictée correspond à plusieurs modèles du catalogue
export function openChoiceModal(lines) {
  const copy = lines.map((l) => ({ ...l }));
  const ambIdx = copy.map((l, i) => (l.candidates?.length > 1 ? i : -1)).filter((i) => i >= 0);
  if (!ambIdx.length) return Promise.resolve(copy);
  return new Promise((resolve) => {
    let step = 0;
    const bg = document.createElement('div');
    bg.className = 'modal-bg'; bg.id = 'choiceModal';
    const done = () => {
      document.removeEventListener('keydown', onKey);
      bg.remove();
      copy.forEach((l) => { delete l.candidates; });
      resolve(copy);
    };
    const pick = (cand) => {
      const i = ambIdx[step];
      const l = copy[i];
      if (cand) {
        l.label = cand.label;
        l.unit = cand.unit || l.unit || 'u';
        l.unit_price = cand.unit_price;
        l.price_source = 'catalog';
        if (cand.ref) l.detail = `Réf. ${cand.ref}${l.detail ? ' — ' + l.detail : ''}`;
      } else {
        l.unit_price = 0;
        l.price_source = 'manual';
      }
      step++;
      if (step >= ambIdx.length) done(); else draw();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { pick(null); return; }
      const n = Number(e.key);
      const cands = copy[ambIdx[step]].candidates || [];
      if (n >= 1 && n <= cands.length) pick(cands[n - 1]);
    };
    const draw = () => {
      const l = copy[ambIdx[step]];
      const qty = Number(l.qty) || 1;
      bg.innerHTML = `<div class="modal choice-modal" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            <span class="badge b-amber" style="margin-bottom:6px">Choix du modèle · ${step + 1} / ${ambIdx.length}</span>
            <h2 style="margin:0;font-size:1.25rem">Plusieurs modèles trouvés</h2>
            <p class="small muted" style="margin:4px 0 0">Pour <b>« ${esc(qty)} ${esc(l.unit || 'u')} · ${esc(l.label)} »</b>, sélectionnez le modèle vendu par votre entreprise :</p>
          </div>
          <button class="x" data-skip type="button" aria-label="Saisir manuellement">×</button>
        </div>
        <div class="modal-body stack">
          <div class="stack" style="gap:10px">
            ${l.candidates.map((c, idx) => `<button type="button" class="choice-card" data-pick="${idx}">
              <span class="choice-num">${idx + 1}</span>
              <span class="choice-info">
                <b>${esc(c.label)}</b>
                <small class="muted">${c.ref ? `<span class="kbd">${esc(c.ref)}</span> ` : ''}${esc(c.unit || 'u')}</small>
              </span>
              <span class="choice-price">
                <b>${euros(c.unit_price)} HT</b>
                <small class="muted">/ ${esc(c.unit || 'u')}${qty !== 1 ? ` · = ${euros(Math.round(qty * c.unit_price))} HT` : ''}</small>
              </span>
            </button>`).join('')}
          </div>
          <div class="row between" style="margin-top:6px">
            ${step > 0 ? '<button type="button" class="btn btn-ghost btn-sm" data-prev>← Précédent</button>' : '<span></span>'}
            <button type="button" class="btn btn-ghost" data-skip>Autre modèle (saisir le prix à la main)</button>
          </div>
        </div>
      </div>`;
      bg.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => pick(l.candidates[Number(b.dataset.pick)])));
      bg.querySelectorAll('[data-skip]').forEach((b) => b.addEventListener('click', () => pick(null)));
      bg.querySelector('[data-prev]')?.addEventListener('click', () => { step--; draw(); });
    };
    document.addEventListener('keydown', onKey);
    document.body.appendChild(bg);
    draw();
  });
}

export const canPickContact = Boolean(typeof navigator !== 'undefined' && navigator.contacts && window.ContactsManager);
export async function pickPhoneContact() {
  if (!canPickContact) return null;
  try {
    const props = (await navigator.contacts.getProperties?.().catch(() => null)) || ['name', 'tel', 'email'];
    const want = ['name', 'tel', 'email'].filter((p) => props.includes(p));
    const res = await navigator.contacts.select(want.length ? want : ['name', 'tel'], { multiple: false });
    const c = res?.[0];
    if (!c) return null;
    return { name: String(c.name?.[0] || '').trim(), phone: String(c.tel?.[0] || '').trim(), email: String(c.email?.[0] || '').trim() };
  } catch { return null; }
}

// Extrait "Pour M. Durand, 06 12 34 56 78, ..." d'une dictée sans toucher aux prestations
export function extractDictatedClient(raw) {
  let rest = String(raw || '').trim();
  let phone = ''; let name = ''; let kind = 'b2c';
  const phoneRe = /(?:\+33|0033|0)\s*[1-9](?:[\s.-]*\d{2}){4}/;
  const pm = rest.match(phoneRe);
  if (pm) { phone = pm[0].trim(); rest = (rest.slice(0, pm.index) + ' ' + rest.slice(pm.index + pm[0].length)).replace(/\s{2,}/g, ' ').trim(); }
  const civRe = /(?:^|[,;\n]\s*)(?:pour\s+|chez\s+|client\s+)(m\.?|mr\.?|mme|mlle|monsieur|madame|mademoiselle|soci[eé]t[eé]|entreprise|sarl|sasu|sas|eurl|atelier|maison|garage|restaurant|h[oô]tel)\s+([a-zàâçéèêëîïôûùüÿœ'-]+(?:\s+(?!(?:ajout|ajouter|rajout|pose|poser|remplacement|montage|peinture|refaire|faire|devis|avenant|plus|et|au|t[eé]l)\b)[a-zàâçéèêëîïôûùüÿœ'-]+){0,2})\s*(?:[,;:.–-]\s*|(?=(?:ajout|ajouter|rajout|pose|poser|remplacement|montage|peinture|refaire|faire|devis|avenant|plus|\d)\b)|$)/i;
  const cm = rest.match(civRe);
  if (cm) {
    const prefix = cm[1].trim();
    const who = cm[2].trim();
    const cap = (s) => s.split(' ').map((w) => w ? w[0].toUpperCase() + w.slice(1) : '').join(' ');
    const civMap = { m: 'M.', 'm.': 'M.', mr: 'M.', 'mr.': 'M.', monsieur: 'M.', mme: 'Mme', madame: 'Mme', mlle: 'Mlle', mademoiselle: 'Mlle' };
    const cleanCiv = civMap[prefix.toLowerCase()] || cap(prefix);
    name = `${cleanCiv} ${cap(who)}`.trim();
    if (/^(soci[eé]t[eé]|entreprise|sarl|sasu|sas|eurl|atelier|garage|restaurant|h[oô]tel)$/i.test(prefix)) kind = 'b2b';
    rest = (rest.slice(0, cm.index) + ' ' + rest.slice(cm.index + cm[0].length)).replace(/^\s*[,;:.–-]\s*/, '').replace(/\s{2,}/g, ' ').trim();
  }
  return { name, phone, kind, rest: rest.replace(/^\s*(?:au|num[eé]ro|t[eé]l[eé]phone|t[eé]l|portable)\s*[,;:.–-]?\s*/i, '').trim() };
}
