'use strict';
const C = window.UltronCore,
  $ = (id) => document.getElementById(id),
  invoke = window.__TAURI__?.core?.invoke;
let projects = [],
  messages = [],
  busy = false,
  ready = false;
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
  $('send').disabled = !invoke || busy || !$('model').value;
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
  if (busy || !invoke) return;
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
let player = null;
function stopPlayback() {
  if (!player) return;
  player.audio.pause();
  URL.revokeObjectURL(player.url);
  player = null;
  setOrb('idle');
}
async function speakLast() {
  if (!invoke) return;
  if (player) {
    stopPlayback();
    notice('Lecture arrêtée.');
    return;
  }
  const last = [...messages].reverse().find((m) => m.role === 'assistant' && m.content);
  if (!last) {
    notice('Aucune réponse à lire.');
    return;
  }
  try {
    const perms = await invoke('list_permissions');
    const p = perms.find((x) => x.id === 'voice_speak');
    if (!p || !p.granted) {
      notice(
        'Lecture vocale non autorisée. Active « Lire les réponses à voix haute » dans Sécurité et coûts.',
      );
      return;
    }
    notice('Synthèse vocale locale en cours…');
    setOrb('thinking');
    const bytes = await invoke('speak', { text: last.content.slice(0, 2000) });
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'audio/wav' }));
    const audio = new Audio(url);
    player = { audio, url };
    audio.onended = () => stopPlayback();
    audio.onerror = () => {
      stopPlayback();
      notice('Lecture audio impossible.');
    };
    setOrb('speaking');
    await audio.play();
    notice('Lecture en cours. Clique encore pour arrêter.');
  } catch (e) {
    stopPlayback();
    setOrb('error');
    notice(String(e));
  }
}
$('speak').disabled = !invoke;
$('speak').onclick = speakLast;
let rec = null;
async function startRecording() {
  if (!invoke || busy || rec) return;
  try {
    const perms = await invoke('list_permissions');
    const mic = perms.find((p) => p.id === 'voice_listen');
    if (!mic || !mic.granted) {
      notice('Micro non autorisé. Active « Écouter le micro » dans Sécurité et coûts.');
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    const recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const timer = setTimeout(() => stopRecording(), 30000);
    rec = { stream, recorder, chunks, timer };
    recorder.start();
    setOrb('listening');
    notice('Écoute en cours… relâche pour transcrire.');
  } catch (e) {
    rec = null;
    setOrb('error');
    notice('Micro indisponible : ' + String(e));
  }
}
async function stopRecording() {
  if (!rec) return;
  const { stream, recorder, chunks, timer } = rec;
  rec = null;
  clearTimeout(timer);
  recorder.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop());
    try {
      setOrb('thinking');
      const buf = await new Blob(chunks).arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(buf);
      ctx.close();
      const off = new OfflineAudioContext(
        1,
        Math.max(1, Math.ceil(decoded.duration * 16000)),
        16000,
      );
      const src = off.createBufferSource();
      src.buffer = decoded;
      src.connect(off.destination);
      src.start();
      const rendered = await off.startRendering();
      const wav = C.encodeWav(rendered.getChannelData(0), 16000);
      const text = await invoke('transcribe', { wav: Array.from(wav) });
      $('prompt').value = ($('prompt').value + ' ' + text).trim();
      setOrb('idle');
      notice('Transcription prête : relis puis envoie.');
    } catch (e) {
      setOrb('error');
      notice(String(e));
    }
  };
  recorder.stop();
}
const ptt = $('ptt');
ptt.disabled = !invoke;
ptt.addEventListener('pointerdown', startRecording);
ptt.addEventListener('pointerup', stopRecording);
ptt.addEventListener('pointerleave', stopRecording);
ptt.addEventListener('keydown', (e) => {
  if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
    e.preventDefault();
    startRecording();
  }
});
ptt.addEventListener('keyup', (e) => {
  if (e.key === ' ' || e.key === 'Enter') stopRecording();
});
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
