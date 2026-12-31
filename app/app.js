'use strict';
const C = window.UltronCore,
  $ = (id) => document.getElementById(id),
  invoke = window.__TAURI__?.core?.invoke;
let projects = [],
  messages = [],
  busy = false,
  ready = false;
let voiceSession = null, player = null, speechPending = false, speechEpoch = 0;
const notice = (t) => {
  $('notice').textContent = t;
};
const orb = window.UltronOrb.create($('orb'), {
  reduced: !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
});
let orbTimer = 0;
function setOrb(state) {
  clearTimeout(orbTimer);
  orb.setState(state);
  $('orb-label').textContent = window.UltronOrb.params(state).label;
  if (state === 'error') orbTimer = setTimeout(() => setOrb('idle'), 2500);
}
orb.start();

function el(tag, text) {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
}
function navigate(id) {
  if (id !== "chat") { voiceSession?.cancel(); stopPlayback(); }
  document.querySelectorAll('.view').forEach((e) => (e.hidden = e.id !== id));
  document.querySelectorAll('nav button').forEach((e) => {
    e.classList.toggle('active', e.dataset.view === id);
    e.setAttribute('aria-current', e.dataset.view === id ? 'page' : 'false');
  });
  $('breadcrumb').textContent = document
    .querySelector('nav button[data-view="' + id + '"]')
    .textContent.trim();
}
document
  .querySelectorAll('[data-view],[data-jump]')
  .forEach((e) => e.addEventListener('click', () => navigate(e.dataset.view || e.dataset.jump)));
for (const [name, desc, status] of C.modules) {
  const card = el('article', '');
  card.append(el('small', status.toUpperCase()), el('strong', name), el('p', desc));
  $('modules').append(card);
}
function renderProjects() {
  if (typeof fillMemProjects === 'function') fillMemProjects();
  $('count').textContent = projects.length;
  $('projects-list').replaceChildren();
  for (const p of projects) {
    const card = el('article', '');
    const del = el('button', 'Supprimer');
    del.disabled = !ready;
    del.onclick = async () => {
      if (!confirm('Supprimer « ' + p.name + ' » ?')) return;
      try {
        if (invoke) {
          await invoke('delete_project', { id: p.id });
          projects = await invoke('list_projects');
        } else {
          const next = projects.filter((x) => x.id !== p.id);
          localStorage.setItem('ultron27-projects', JSON.stringify(next));
          projects = next;
        }
        renderProjects();
        notice('Projet supprimé.');
      } catch (e) {
        notice(String(e));
      }
    };
    card.append(el('strong', p.name), el('p', p.note || 'Aucune note.'), del);
    $('projects-list').append(card);
  }
}
$('project-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!ready) {
    notice('Stockage indisponible.');
    return;
  }
  const button = e.target.querySelector('button');
  button.disabled = true;
  try {
    const p = C.validateProject($('project-name').value, $('project-note').value);
    if (invoke) {
      await invoke('add_project', p);
      projects = await invoke('list_projects');
    } else {
      const next = [...projects, { ...p, id: crypto.randomUUID() }];
      localStorage.setItem('ultron27-projects', JSON.stringify(next));
      projects = next;
    }
    e.target.reset();
    renderProjects();
    notice('Projet enregistré.');
  } catch (err) {
    notice(String(err));
  } finally {
    button.disabled = false;
  }
});
function renderMessages() {
  $('messages').replaceChildren();
  for (const m of messages) {
    const box = el('div', '');
    box.className = 'message';
    box.append(
      el('b', m.role === 'user' ? 'Vous' : 'ULTRON27'),
      document.createTextNode(m.content),
    );
    $('messages').append(box);
  }
  $('messages').scrollTop = $('messages').scrollHeight;
}
function sendState() {
  const listening = !!voiceSession?.active();
  const talking = speechPending || !!player;
  $('send').disabled = !invoke || busy || listening || talking || !$('model').value;
  $('ptt').disabled = !invoke || busy || talking;
  $('wake').disabled = !invoke || busy || talking || listening;
  $('voice-cancel').disabled = !listening || voiceSession.state() === 'cancelled';
  $('speak').disabled = !invoke || busy || listening;
  $('clear').disabled = busy;
  $('refresh').disabled = !invoke || busy;
  $('model').disabled = busy || !invoke;
  for (const id of ['save-history', 'load-history', 'delete-history'])
    $(id).disabled = busy || !invoke || !ready;
}
async function refresh() {
  if (!invoke) {
    $('modelstatus').textContent =
      'Aperçu navigateur : conversation IA disponible uniquement dans l’application Windows compilée.';
    sendState();
    return;
  }
  $('refresh').disabled = true;
  try {
    const models = await invoke('list_models');
    $('model').replaceChildren(new Option('Sélectionner un modèle', ''));
    for (const m of models) $('model').append(new Option(m, m));
    $('modelstatus').textContent = models.length
      ? models.length + ' modèle(s) local(aux) détecté(s).'
      : 'Aucun modèle local autorisé. Installez un modèle dans Ollama séparément.';
  } catch (e) {
    $('model').replaceChildren(new Option('Indisponible', ''));
    $('modelstatus').textContent = String(e);
  } finally {
    sendState();
  }
}
async function historyAction(action) {
  if (busy || !invoke || !ready) return;
  busy = true;
  sendState();
  try {
    if (action === 'save') {
      if (!confirm('Remplacer la sauvegarde locale ? Les données ne sont pas chiffrées.')) return;
      await invoke('save_history', { messages: C.snapshot(messages) });
      notice('Conversation sauvegardée.');
    } else if (action === 'load') {
      if (!confirm('Remplacer la conversation en cours par la sauvegarde ?')) return;
      messages = C.snapshot(await invoke('load_history'));
      renderMessages();
      notice('Conversation restaurée.');
    } else {
      if (!confirm('Supprimer définitivement la sauvegarde locale ?')) return;
      await invoke('delete_history');
      notice('Sauvegarde supprimée de la base (sans garantie d’effacement physique).');
    }
  } catch (e) {
    notice(String(e));
  } finally {
    busy = false;
    sendState();
  }
}
$('save-history').onclick = () => historyAction('save');
$('load-history').onclick = () => historyAction('load');
$('delete-history').onclick = () => historyAction('delete');
$('refresh').onclick = refresh;
$('model').onchange = sendState;
$('clear').onclick = () => {
  messages = [];
  renderMessages();
};
$('chat-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !invoke || voiceSession?.active() || speechPending || player) return;
  let userMsg = null,
    assistant = null,
    prompt = '';
  try {
    const model = C.validateModel($('model').value);
    prompt = C.validatePrompt($('prompt').value);
    busy = true;
    sendState();
    userMsg = { role: 'user', content: prompt };
    messages.push(userMsg);
    const context = C.context(messages);
    renderMessages();
    $('prompt').value = '';
    notice('Génération locale en cours…');
    setOrb('thinking');
    const channel = new window.__TAURI__.core.Channel();
    channel.onmessage = (text) => {
      setOrb('speaking');
      if (!assistant) {
        assistant = { role: 'assistant', content: '' };
        messages.push(assistant);
      }
      assistant.content += text;
      renderMessages();
    };
    const answer = await invoke('chat', { model, messages: context, onChunk: channel });
    if (!assistant) {
      assistant = { role: 'assistant', content: '' };
      messages.push(assistant);
    }
    assistant.content = answer;
    renderMessages();
    notice('Réponse reçue.');
    setOrb('idle');
  } catch (err) {
    if (userMsg) {
      messages = messages.filter((m) => m !== userMsg && m !== assistant);
      renderMessages();
      $('prompt').value = prompt;
    }
    setOrb('error');
    notice(String(err));
  } finally {
    busy = false;
    sendState();
  }
});
async function loadPermissions() {
  const box = $('perms');
  if (!invoke) {
    box.textContent = 'Disponible dans l’application Windows.';
    return;
  }
  const list = await invoke('list_permissions');
  box.replaceChildren();
  for (const p of list) {
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = p.granted;
    cb.onchange = async () => {
      try {
        let confirmed = false;
        if (cb.checked && p.risk === 'sensitive') {
          confirmed = confirm('Autoriser : ' + p.label + ' ?');
          if (!confirmed) {
            cb.checked = false;
            return;
          }
        }
        await invoke('set_permission', { id: p.id, granted: cb.checked, confirmed });
        if (!cb.checked && p.id === 'voice_listen') voiceSession?.cancel();
        if (!cb.checked && p.id === 'voice_speak') stopPlayback();
        notice('Permission mise à jour.');
        await loadAudit();
      } catch (e) {
        notice(String(e));
        await loadPermissions();
      }
    };
    label.append(
      cb,
      document.createTextNode(' ' + p.label + (p.risk === 'sensitive' ? ' (sensible)' : '')),
    );
    box.append(label);
  }
}
async function loadAudit() {
  const box = $('audit-list');
  if (!invoke) {
    box.textContent = 'Disponible dans l’application Windows.';
    return;
  }
  const entries = await invoke('list_audit', { limit: 20 });
  box.replaceChildren();
  if (!entries.length) box.append(el('p', 'Aucune action enregistrée.'));
  for (const e of entries) {
    const when = new Date(e.ts * 1000).toLocaleString('fr-FR');
    const detail = e.detail ? ' · ' + e.detail : '';
    box.append(
      el('div', when + ' · ' + e.capability + ' · ' + e.action + ' · ' + e.outcome + detail),
    );
  }
}
$('audit-refresh').onclick = () => loadAudit().catch((e) => notice(String(e)));
$('audit-verify').onclick = async () => {
  if (!invoke) return;
  try {
    const n = await invoke('verify_audit');
    notice('Journal intact : ' + n + ' entrée(s) vérifiée(s).');
  } catch (e) {
    notice(String(e));
  }
};
const memSel = $('mem-project');
function fillMemProjects() {
  const keep = memSel.value;
  memSel.replaceChildren(new Option('Choisir un projet', ''));
  for (const p of projects) memSel.append(new Option(p.name, String(p.id)));
  if ([...memSel.options].some((o) => o.value === keep)) memSel.value = keep;
}
async function loadMemories() {
  const box = $('mem-list');
  box.replaceChildren();
  if (!invoke) {
    box.textContent = 'Disponible dans l’application Windows.';
    return;
  }
  const projectId = Number(memSel.value);
  if (!projectId) return;
  const q = $('mem-search').value.trim();
  const list = q
    ? await invoke('search_memories', { projectId, query: q })
    : await invoke('list_memories', { projectId, limit: 50 });
  if (!list.length) box.append(el('p', 'Aucun souvenir.'));
  for (const m of list) {
    const card = el('article', '');
    const del = el('button', 'Supprimer');
    del.onclick = async () => {
      if (!confirm('Supprimer ce souvenir ?')) return;
      try {
        await invoke('delete_memory', { projectId, id: m.id });
        await loadMemories();
      } catch (e) {
        notice(String(e));
      }
    };
    card.append(
      el('small', new Date(m.created_at * 1000).toLocaleString('fr-FR')),
      el('p', m.content),
      del,
    );
    box.append(card);
  }
}
memSel.onchange = () => loadMemories().catch((e) => notice(String(e)));
$('mem-search').onchange = () => loadMemories().catch((e) => notice(String(e)));
$('mem-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!invoke) return;
  const projectId = Number(memSel.value);
  if (!projectId) {
    notice('Choisis d’abord un projet.');
    return;
  }
  try {
    await invoke('add_memory', { projectId, content: $('mem-text').value });
    $('mem-text').value = '';
    notice('Souvenir enregistré.');
    await loadMemories();
  } catch (err) {
    notice(String(err));
  }
});
$('briefing-btn').onclick = async () => {
  const box = $('briefing');
  if (!invoke) {
    box.textContent = 'Disponible dans l’application Windows.';
    return;
  }
  try {
    const b = await invoke('get_briefing');
    const day = new Date().toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    box.textContent = 'Briefing du ' + day + '\n' + b.text;
  } catch (e) {
    notice(String(e));
  }
};
function stopPlayback() {
  const wasActive = !!player || speechPending;
  speechEpoch++;
  if (player) {
    const old = player;
    player = null;
    old.audio.onended = old.audio.onerror = null;
    old.audio.pause();
    URL.revokeObjectURL(old.url);
  }
  if (wasActive && !busy && !voiceSession?.active()) setOrb('idle');
  if (wasActive) sendState();
}
async function speakLast() {
  if (!invoke || busy || voiceSession?.active()) return;
  if (player || speechPending) {
    stopPlayback();
    notice('Lecture arrêtée.');
    return;
  }
  const last = [...messages].reverse().find((m) => m.role === 'assistant' && m.content);
  if (!last) { notice('Aucune réponse à lire.'); return; }
  const epoch = ++speechEpoch;
  speechPending = true;
  sendState();
  try {
    const perms = await invoke('list_permissions');
    if (epoch !== speechEpoch) return;
    if (!perms.some((p) => p.id === 'voice_speak' && p.granted)) {
      notice('Lecture vocale non autorisée. Active « Lire les réponses à voix haute » dans Sécurité et coûts.');
      return;
    }
    notice('Synthèse vocale locale en cours… Clique encore pour annuler.');
    setOrb('thinking');
    const bytes = await invoke('speak', { text: last.content.slice(0, 2000) });
    if (epoch !== speechEpoch) return;
    const after = await invoke('list_permissions');
    if (epoch !== speechEpoch) return;
    if (!after.some((p) => p.id === 'voice_speak' && p.granted)) throw Error('Permission de lecture révoquée.');
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'audio/wav' }));
    try {
      const audio = new Audio(url);
      player = { audio, url };
      audio.onended = () => { if (epoch === speechEpoch) stopPlayback(); };
      audio.onerror = () => {
        if (epoch !== speechEpoch) return;
        stopPlayback();
        notice('Lecture audio impossible.');
      };
      setOrb('speaking');
      await audio.play();
      if (epoch === speechEpoch) notice('Lecture en cours. Clique encore pour arrêter.');
    } catch (error) {
      if (!player) URL.revokeObjectURL(url);
      throw error;
    }
  } catch (error) {
    if (epoch === speechEpoch) { stopPlayback(); setOrb('error'); notice(String(error)); }
  } finally {
    speechPending = false;
    sendState();
  }
}
$('speak').onclick = speakLast;
voiceSession = window.UltronVoice.createSession({
  allowed: async () => {
    const permissions = await invoke('list_permissions');
    return permissions.some((p) => p.id === 'voice_listen' && p.granted);
  },
  capture: (options) => window.UltronVoice.captureWav(options, {
    mediaDevices: navigator.mediaDevices, Recorder: MediaRecorder,
    AudioCtx: AudioContext, OfflineCtx: OfflineAudioContext, encodeWav: C.encodeWav,
  }),
  transcribe: (wav) => invoke('transcribe', { wav: Array.from(wav) }),
  draft: (text) => {
    const combined = C.validatePrompt(($('prompt').value + ' ' + text).trim());
    $('prompt').value = combined;
  },
  status: (phase, message) => {
    if (message) $('voice-status').textContent = message;
    if (phase === 'recording') setOrb('listening');
    else if (phase === 'transcribing') setOrb('thinking');
    else if (phase === 'error') setOrb('error');
    else if (phase !== 'idle') setOrb('idle');
    sendState();
  },
});
const ptt = $('ptt');
function startVoice(mode) {
  if (!invoke || busy || speechPending || player || document.hidden || $('chat').hidden) return;
  voiceSession.start(mode);
}
ptt.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !event.isPrimary) return;
  try { ptt.setPointerCapture(event.pointerId); } catch { /* release is also handled on window */ }
  startVoice('ptt');
});
window.addEventListener('pointerup', (event) => { if (event.isPrimary && event.button === 0) voiceSession.release(); });
ptt.addEventListener('pointercancel', () => voiceSession.cancel());
ptt.addEventListener('lostpointercapture', () => voiceSession.release());
ptt.addEventListener('keydown', (event) => {
  if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
    event.preventDefault();
    startVoice('ptt');
  }
});
window.addEventListener('keyup', (event) => {
  if (event.key === ' ' || event.key === 'Enter') voiceSession.release();
});
$('wake').onclick = () => startVoice('wake');
$('voice-cancel').onclick = () => voiceSession.cancel();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { voiceSession.cancel(); stopPlayback(); }
});
window.addEventListener('pagehide', () => { voiceSession.cancel(); stopPlayback(); });
window.addEventListener('blur', () => voiceSession.cancel());
sendState();
(async () => {
  $('runtime').textContent = invoke ? 'APPLICATION NATIVE' : 'APERÇU NAVIGATEUR';
  try {
    projects = invoke
      ? await invoke('list_projects')
      : JSON.parse(localStorage.getItem('ultron27-projects') || '[]');
    if (!Array.isArray(projects)) throw Error('Format de stockage invalide.');
    ready = true;
  } catch (e) {
    projects = [];
    notice('Stockage indisponible : ' + String(e));
  }
  renderProjects();
  await refresh();
  try {
    await loadPermissions();
    await loadAudit();
  } catch (e) {
    notice(String(e));
  }
})();
