// Synthesized ice sounds — no assets, no network. Granite clack, brush
// hiss whose brightness follows sweep power, and a low end-of-end bell.
let ctx = null, master = null, muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  } catch { ctx = null; }
}

export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

function tone(freq, dur, type, gain, slideTo) {
  if (!ctx || muted) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  o.connect(g); g.connect(master); o.start(); o.stop(ctx.currentTime + dur);
}

function noise(dur, filterFreq, gain, type = 'bandpass') {
  if (!ctx || muted) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq; f.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(f); f.connect(g); g.connect(master); src.start();
}

export const sfx = {
  release() { noise(0.35, 900, 0.10, 'lowpass'); },
  clack(force) { const v = Math.min(1, force / 220); noise(0.07, 2600, 0.25 * v); tone(1180, 0.09, 'triangle', 0.12 * v, 760); },
  sweep(power) { noise(0.16, 1800 + power * 2600, 0.05 + power * 0.10); },
  score() { tone(659, 0.35, 'sine', 0.16); setTimeout(() => tone(880, 0.5, 'sine', 0.16), 140); },
  blank() { tone(440, 0.4, 'sine', 0.12, 392); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.55, 'triangle', 0.16), i * 160)); },
  call() { tone(990, 0.08, 'square', 0.05); },
};
