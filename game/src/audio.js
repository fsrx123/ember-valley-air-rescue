// audio.js — synthesized engine, wind and chimes with WebAudio; no audio files.
let ctx = null, engineOsc = null, engineGain = null, windSrc = null, windGain = null;
let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(low).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource(); windSrc.buffer = buf; windSrc.loop = true;
    const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 700;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windSrc.connect(band).connect(windGain).connect(ctx.destination);
    windSrc.start();
  } catch { ctx = null; }
}

export function setFlightSound(throttle, speed, flying) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(52 + throttle * 118 + speed * 0.35, t, 0.08);
  engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, t, 0.1);
  windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speed / 900) : 0, t, 0.15);
}

export function chime(kind) {
  if (!ctx || muted) return;
  const notes = { ring: [880, 1318], drop: [520, 390], rescue: [659, 880, 1174],
    alarm: [196, 185], done: [784, 988, 1174, 1568], thud: [82] }[kind] || [660];
  notes.forEach((freq, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = kind === 'thud' ? 'sine' : 'triangle'; o.frequency.value = freq;
    const t0 = ctx.currentTime + i * 0.11;
    g.gain.setValueAtTime(0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
    o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + 0.36);
  });
}

export function toggleMute() {
  muted = !muted;
  if (ctx && muted) { engineGain.gain.value = 0; windGain.gain.value = 0; }
  return muted;
}
export const isMuted = () => muted;
