// ===============================================================
//  SONS (générés par le navigateur, pas besoin de fichiers audio)
// ===============================================================
let ctx = null;
let master = null;
let siren = null;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function noise(dur, { freq = 1000, type = 'lowpass', vol = 0.5, decay = dur, q = 1 } = {}) {
  const c = ac(); if (!c) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + decay);
  src.connect(f); f.connect(g); g.connect(master);
  src.start();
}

function tone(freq, dur, { type = 'sine', vol = 0.3, slide = 0, delay = 0 } = {}) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
  unlock() { ac(); },
  hit() { noise(0.18, { freq: 260, vol: 0.9 }); tone(80, 0.15, { type: 'square', vol: 0.15 }); },
  breakWood() { noise(0.5, { freq: 500, vol: 1 }); tone(60, 0.3, { type: 'sawtooth', vol: 0.2 }); },
  glass() { noise(0.6, { freq: 3500, type: 'highpass', vol: 0.8 }); for (let i = 0; i < 6; i++) tone(2500 + Math.random() * 3000, 0.12, { vol: 0.08, delay: Math.random() * 0.4 }); },
  gun() { noise(0.35, { freq: 1800, vol: 1.4, decay: 0.3 }); tone(120, 0.12, { type: 'square', vol: 0.3, slide: -80 }); },
  zap() { tone(900, 0.25, { type: 'sawtooth', vol: 0.15, slide: 400 }); noise(0.25, { freq: 4000, type: 'highpass', vol: 0.3 }); },
  swing() { noise(0.12, { freq: 900, type: 'bandpass', vol: 0.25, q: 0.7 }); },
  pick() { tone(880, 0.1, { vol: 0.2 }); tone(1320, 0.15, { vol: 0.2, delay: 0.08 }); },
  click() { tone(2200, 0.03, { type: 'square', vol: 0.08 }); },
  unlocked() { tone(600, 0.06, { type: 'square', vol: 0.12 }); tone(900, 0.08, { type: 'square', vol: 0.12, delay: 0.07 }); },
  rock() { tone(300, 0.05, { type: 'triangle', vol: 0.2 }); },
  ring() { for (let i = 0; i < 3; i++) { tone(1200, 0.08, { vol: 0.12, delay: i * 0.18 }); tone(1500, 0.08, { vol: 0.12, delay: i * 0.18 + 0.09 }); } },
  cash() { for (let i = 0; i < 5; i++) tone(1000 + i * 250, 0.1, { type: 'triangle', vol: 0.15, delay: i * 0.06 }); },
  level() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.2, delay: i * 0.12 })); },
  hurt() { tone(180, 0.15, { type: 'sawtooth', vol: 0.15, slide: -60 }); },
  alarm() { for (let i = 0; i < 4; i++) tone(i % 2 ? 700 : 950, 0.2, { type: 'square', vol: 0.08, delay: i * 0.22 }); },
  siren(on) {
    const c = ac(); if (!c) return;
    if (on && !siren) {
      const o = c.createOscillator(); o.type = 'sawtooth';
      const lfo = c.createOscillator(); lfo.frequency.value = 0.8;
      const lg = c.createGain(); lg.gain.value = 220;
      lfo.connect(lg); lg.connect(o.frequency); o.frequency.value = 760;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500;
      const g = c.createGain(); g.gain.value = 0.05;
      o.connect(f); f.connect(g); g.connect(master);
      o.start(); lfo.start();
      siren = { o, lfo, g };
    } else if (!on && siren) {
      try { siren.o.stop(); siren.lfo.stop(); } catch (e) {}
      siren = null;
    }
  },
};
