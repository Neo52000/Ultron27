(function (root) {
  'use strict';
  // Le mot doit ouvrir la phrase. Pas de correspondance partielle ni d'exécution.
  function wakeCommand(text) {
    if (typeof text !== 'string') return null;
    const match = text.trim().normalize('NFC').match(/^(?:(?:dis|salut|bonjour|hey)\s+)?(ultron|jarvis)(?=$|[\s,.:;!?])(?:[\s,.:;!?]*)(.*)$/iu);
    return match ? { wake: match[1].toLowerCase(), command: match[2].trim() } : null;
  }

  // Un seul cycle à la fois. Les opérations IPC déjà parties ne sont pas
  // annulables : le résultat tardif est ignoré et le verrou reste actif.
  function createSession({ allowed, capture, transcribe, draft, status }) {
    let current = null;
    const state = () => current ? current.phase : 'idle';
    const active = () => current !== null;
    function emit(session, phase, message) {
      session.phase = phase;
      status(phase, message);
    }
    function cancel() {
      if (!current || current.cancel.signal.aborted) return;
      current.cancel.abort();
      emit(current, 'cancelled', 'Écoute annulée. Aucun résultat ne sera ajouté.');
    }
    function release() {
      const session = current;
      if (!session || session.mode !== 'ptt') return;
      if (session.phase === 'authorizing' || session.phase === 'acquiring') cancel();
      else if (session.phase === 'recording') session.finish.abort();
    }
    async function start(mode) {
      if (current || !['ptt', 'wake'].includes(mode)) return false;
      const session = { mode, cancel: new AbortController(), finish: new AbortController(), phase: 'authorizing' };
      current = session;
      const signal = session.cancel.signal;
      try {
        emit(session, 'authorizing', 'Vérification de la permission micro…');
        const granted = await allowed();
        if (signal.aborted) return false;
        if (!granted) throw Error('Micro non autorisé. Active « Écouter le micro » dans Sécurité et coûts.');
        emit(session, 'acquiring', 'Ouverture du microphone…');
        const audio = await capture({
          signal, finish: session.finish.signal, maxMs: mode === 'wake' ? 10000 : 29000,
          onRecording: () => {
            if (!signal.aborted) emit(session, 'recording', mode === 'wake'
              ? 'Écoute 10 s : dis « Ultron » ou « Jarvis », suivi de ta demande.'
              : 'Écoute en cours. Relâche pour transcrire.');
          },
        });
        if (signal.aborted) return false;
        emit(session, 'transcribing', 'Transcription locale en cours…');
        const text = await transcribe(audio);
        if (signal.aborted) return false;
        // La permission peut avoir été révoquée pendant la transcription.
        const stillAllowed = await allowed();
        if (signal.aborted) return false;
        if (!stillAllowed) throw Error('Permission micro révoquée.');
        if (mode === 'wake') {
          const result = wakeCommand(text);
          if (!result) {
            emit(session, 'result', 'Mot d’éveil non détecté. Aucun texte ajouté.');
            return false;
          }
          if (!result.command) {
            emit(session, 'result', 'Mot d’éveil détecté. Relance l’écoute avec ta demande ou utilise le bouton parler.');
            return true;
          }
          draft(result.command);
          emit(session, 'result', 'Mot d’éveil détecté. Relis la demande puis envoie-la.');
        } else {
          if (typeof text !== 'string' || !text.trim()) throw Error('Aucune parole reconnue.');
          draft(text.trim());
          emit(session, 'result', 'Transcription prête : relis puis envoie.');
        }
        return true;
      } catch (error) {
        if (!signal.aborted) emit(session, 'error', String(error));
        return false;
      } finally {
        if (current === session) {
          current = null;
          status('idle', null);
        }
      }
    }
    return { start, release, cancel, state, active };
  }

  // Les pistes sont libérées avant le décodage/transfert, même si
  // l'autorisation arrive après annulation ou si MediaRecorder échoue.
  async function captureWav({ signal, finish, maxMs, onRecording }, env) {
    const { mediaDevices, Recorder, AudioCtx, OfflineCtx, encodeWav } = env;
    const stream = await mediaDevices.getUserMedia({ audio: true });
    let tracksClosed = false;
    const closeTracks = () => {
      if (tracksClosed) return;
      tracksClosed = true;
      stream.getTracks().forEach((track) => track.stop());
    };
    let blob;
    try {
      if (signal.aborted || finish.aborted) throw Error('Écoute annulée.');
      blob = await new Promise((resolve, reject) => {
        const recorder = new Recorder(stream);
        const chunks = [];
        let timer, settled = false;
        function cleanup() {
          clearTimeout(timer);
          signal.removeEventListener('abort', abort);
          finish.removeEventListener('abort', stop);
          closeTracks();
        }
        function settle(error) {
          if (settled) return;
          settled = true;
          cleanup();
          if (error) reject(error);
          else resolve(new Blob(chunks, { type: recorder.mimeType }));
        }
        function stop() {
          try { if (recorder.state !== 'inactive') recorder.stop(); }
          catch (error) { settle(error); }
        }
        function abort() {
          settle(Error('Écoute annulée.'));
          stop();
        }
        recorder.ondataavailable = (event) => {
          if (!settled && event.data.size) chunks.push(event.data);
        };
        recorder.onstop = () => settle(null);
        recorder.onerror = () => settle(Error('Enregistrement impossible.'));
        signal.addEventListener('abort', abort, { once: true });
        finish.addEventListener('abort', stop, { once: true });
        try {
          if (signal.aborted || finish.aborted) { abort(); return; }
          recorder.start();
          timer = setTimeout(stop, maxMs);
          onRecording();
        } catch (error) { settle(error); }
      });
    } finally { closeTracks(); }
    if (signal.aborted || !blob.size) throw Error('Audio vide ou écoute annulée.');
    const ctx = new AudioCtx();
    let decoded;
    try { decoded = await ctx.decodeAudioData(await blob.arrayBuffer()); }
    finally { await ctx.close(); }
    if (signal.aborted) throw Error('Écoute annulée.');
    const off = new OfflineCtx(1, Math.min(480000, Math.max(1, Math.ceil(decoded.duration * 16000))), 16000);
    const source = off.createBufferSource();
    source.buffer = decoded;
    source.connect(off.destination);
    source.start();
    const rendered = await off.startRendering();
    if (signal.aborted) throw Error('Écoute annulée.');
    return encodeWav(rendered.getChannelData(0), 16000);
  }
  const api = { wakeCommand, createSession, captureWav };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.UltronVoice = api;
})(globalThis);
