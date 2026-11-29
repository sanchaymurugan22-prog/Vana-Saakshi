/* Voice: text-to-speech with the browser, speech-to-text with Groq Whisper (if a key is set)
   or the browser's own speech recognition. Typing and the keypad always work as a fallback. */
(function () {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let current = null; // active listener, so it can be stopped
  let stream = null;

  const voice = {
    muted: false,
    canListen() { return Boolean((VS.state.config.groq && navigator.mediaDevices && window.MediaRecorder) || SR); },
    engineName() { return VS.state.config.groq ? 'Groq Whisper' : SR ? 'browser speech recognition' : 'typing only'; },

    speak(text, lang, opts = {}) {
      return new Promise(resolve => {
        if (!text) return resolve();
        if (voice.muted || !window.speechSynthesis) return setTimeout(resolve, Math.min(2500, 300 + text.length * 18));
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text.replace(/V S (\d) (\d) (\d) (\d)/g, 'V S, $1 $2 $3 $4'));
        const locale = lang || VS.locale();
        u.lang = locale;
        const voices = speechSynthesis.getVoices();
        u.voice = voices.find(v => v.lang === locale) || voices.find(v => v.lang && v.lang.startsWith(locale.slice(0, 2))) || voices.find(v => v.lang === 'en-IN') || null;
        u.rate = opts.rate || 0.98;
        if (opts.pitch) u.pitch = opts.pitch;
        let done = false;
        const finish = () => { if (!done) { done = true; clearTimeout(t); resolve(); } };
        const t = setTimeout(finish, 1500 + text.length * 85);
        u.onend = finish; u.onerror = finish;
        speechSynthesis.speak(u);
      });
    },

    stop() {
      if (current) { try { current.stop(); } catch (e) { /* ignore */ } current = null; }
    },

    async listen({ onPartial, onLevel } = {}) {
      voice.stop();
      if (VS.state.config.groq && navigator.mediaDevices && window.MediaRecorder) {
        try { return await recordAndTranscribe(onLevel); } catch (e) { console.warn('Groq STT failed, using browser', e); }
      }
      if (SR) return browserListen(onPartial);
      return null;
    }
  };

  function browserListen(onPartial) {
    return new Promise(resolve => {
      const rec = new SR();
      rec.lang = VS.locale();
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let final = '', settled = false;
      const finish = v => { if (!settled) { settled = true; clearTimeout(timer); current = null; resolve(v); } };
      const timer = setTimeout(() => { try { rec.stop(); } catch (e) { /* */ } }, 12000);
      rec.onresult = e => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) final += e.results[i][0].transcript; else interim += e.results[i][0].transcript;
        }
        if (onPartial) onPartial(final + interim);
      };
      rec.onerror = () => finish(final.trim() || '');
      rec.onend = () => finish(final.trim() || '');
      current = { stop: () => { try { rec.stop(); } catch (e) { /* */ } } };
      try { rec.start(); } catch (e) { finish(''); }
    });
  }

  async function recordAndTranscribe(onLevel) {
    if (!stream) stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser(); an.fftSize = 1024; src.connect(an);
    const buf = new Uint8Array(an.fftSize);
    const type = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
    const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks = [];
    mr.ondataavailable = e => e.data.size && chunks.push(e.data);
    const stopped = new Promise(r => { mr.onstop = r; });
    mr.start();
    let heard = false, lastLoud = Date.now(), started = Date.now(), cancelled = false;
    current = { stop: () => { cancelled = true; } };
    await new Promise(resolve => {
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let sum = 0; for (const v of buf) { const x = (v - 128) / 128; sum += x * x; }
        const rms = Math.sqrt(sum / buf.length);
        if (onLevel) onLevel(rms);
        if (rms > 0.035) { heard = true; lastLoud = Date.now(); }
        const t = Date.now();
        if (cancelled || (heard && t - lastLoud > 1300) || (!heard && t - started > 8000) || t - started > 15000) return resolve();
        requestAnimationFrame(tick);
      };
      tick();
    });
    mr.stop(); await stopped; ctx.close(); current = null;
    if (!heard || cancelled) return '';
    const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
    const res = await fetch('/api/stt?lang=' + encodeURIComponent(VS.state.lang), { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data.text || '';
  }

  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
  VS.voice = voice;
})();
