// Procedural ambience: fridge hum + sleepy muzak + footsteps. No audio files.
export function createAudio() {
  let ctx = null;
  let started = false;
  let master = null;  // final gain
  let fxBus = null;   // slap-delay "space" send for distant sounds

  function start() {
    if (started) return;
    started = true;
    ctx = new (window.AudioContext || window.webkitAudioContext)();

    master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);
    // fade in
    master.gain.setTargetAtTime(0.9, ctx.currentTime, 2.0);

    // distant-space send: a lowpassed feedback delay = cheap cavernous reverb
    fxBus = ctx.createGain(); fxBus.gain.value = 0.5;
    const rev = ctx.createDelay(); rev.delayTime.value = 0.19;
    const revFb = ctx.createGain(); revFb.gain.value = 0.42;
    const revLp = ctx.createBiquadFilter(); revLp.type = 'lowpass'; revLp.frequency.value = 1700;
    fxBus.connect(rev); rev.connect(revLp); revLp.connect(revFb); revFb.connect(rev);
    revLp.connect(master); fxBus.connect(master);

    // ---- fridge hum: detuned low tones + filtered noise ----
    const humBus = ctx.createGain();
    humBus.gain.value = 0.18;
    humBus.connect(master);

    [50, 60, 100].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f + (i - 1) * 0.6; // slight detune -> beating
      const g = ctx.createGain();
      g.gain.value = i === 2 ? 0.05 : 0.12;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 200;
      o.connect(lp); lp.connect(g); g.connect(humBus);
      o.start();
    });

    // hiss
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf; noise.loop = true;
    const nlp = ctx.createBiquadFilter(); nlp.type = 'lowpass'; nlp.frequency.value = 600;
    const ng = ctx.createGain(); ng.gain.value = 0.03;
    noise.connect(nlp); nlp.connect(ng); ng.connect(humBus);
    noise.start();

    // ---- soundtrack: a real looping track, full-range (no filter) ----
    const muzBus = ctx.createGain(); muzBus.gain.value = 0.9;
    muzBus.connect(master);
    const trackEl = new Audio(import.meta.env.BASE_URL + 'audio/soundtrack.mp3');
    trackEl.loop = true; trackEl.crossOrigin = 'anonymous'; trackEl.preload = 'auto';
    try {
      const trackSrc = ctx.createMediaElementSource(trackEl);
      trackSrc.connect(muzBus);
      trackEl.play().catch((e) => console.warn('[audio] track play failed:', e));
    } catch (e) {
      console.warn('[audio] could not start track (is /audio/soundtrack.mp3 present?):', e);
    }
    window._track = trackEl;

    // randomly spaced ambient events
    function schedule(fn, min, max) {
      setTimeout(() => { if (!ctx) return; fn(); schedule(fn, min, max); }, (min + Math.random() * (max - min)) * 1000);
    }
    schedule(announce, 35, 80);
    schedule(clatter, 18, 45);

    window._muz = { ctx, master };
  }

  // muffled electrical thunk when the lights brown out
  function thunk() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.45, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.45);
  }

  // distant cart / dropped metal somewhere in the store
  function clatter() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const s = ctx.createBufferSource(); s.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600 + Math.random() * 1400; bp.Q.value = 1.2;
    const g = ctx.createGain(); g.gain.value = 0.045 + Math.random() * 0.04;
    s.connect(bp); bp.connect(g); g.connect(fxBus); s.start(t);
    for (let k = 0, n = 2 + (Math.random() * 2 | 0); k < n; k++) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 900 + Math.random() * 1600;
      const og = ctx.createGain(); const ot = t + Math.random() * 0.16;
      og.gain.setValueAtTime(0, ot); og.gain.linearRampToValueAtTime(0.028, ot + 0.005); og.gain.exponentialRampToValueAtTime(0.001, ot + 0.25);
      o.connect(og); og.connect(fxBus); o.start(ot); o.stop(ot + 0.3);
    }
  }

  // PA system: a ding-dong chime, then a garbled, unintelligible announcement
  function announce() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const spk = ctx.createBiquadFilter(); spk.type = 'lowpass'; spk.frequency.value = 1300;
    spk.connect(fxBus); spk.connect(master);
    [[880, 0], [660, 0.45]].forEach(([f, dt0]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); const ot = t + dt0;
      g.gain.setValueAtTime(0, ot); g.gain.linearRampToValueAtTime(0.16, ot + 0.02); g.gain.exponentialRampToValueAtTime(0.001, ot + 0.9);
      o.connect(g); g.connect(spk); o.start(ot); o.stop(ot + 1.0);
    });
    // "voice": modulated bandpass noise — sounds like speech, says nothing
    const vt = t + 1.25, dur = 1.6 + Math.random() * 1.4;
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.abs(Math.sin(i * 0.00085));
    const s = ctx.createBufferSource(); s.buffer = buf;
    const vbp = ctx.createBiquadFilter(); vbp.type = 'bandpass'; vbp.frequency.value = 1000; vbp.Q.value = 4;
    const vg = ctx.createGain(); vg.gain.value = 0.055;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 4.5;
    const lfg = ctx.createGain(); lfg.gain.value = 550;
    lfo.connect(lfg); lfg.connect(vbp.frequency); lfo.start(vt); lfo.stop(vt + dur);
    s.connect(vbp); vbp.connect(vg); vg.connect(spk); s.start(vt); s.stop(vt + dur);
  }

  function footstep() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.08, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = ctx.createBufferSource(); s.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = 0.06;
    s.connect(bp); bp.connect(g); g.connect(ctx.destination);
    s.start(t);
  }

  // fade everything out and stop the track (used by the Game Over screen)
  function stop() {
    if (!ctx) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
    try { if (window._track) { window._track.pause(); } } catch (e) {}
  }

  return { start, footstep, announce, clatter, thunk, stop, isOn: () => started };
}
