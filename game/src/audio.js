// Procedural WebAudio: engine hum tied to throttle, wind, ring chimes,
// a touchdown thump and a small dawn fanfare. No audio files.

export class SkyAudio {
  constructor() { this.ctx = null; this.muted = false; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0.0;
    this.oscA = ctx.createOscillator(); this.oscA.type = 'sawtooth';
    this.oscB = ctx.createOscillator(); this.oscB.type = 'square';
    this.oscA.connect(this.engineFilter); this.oscB.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.oscA.start(); this.oscB.start();
    // Wind: filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.wind = ctx.createBufferSource(); this.wind.buffer = buf; this.wind.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 700;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    this.wind.connect(wf); wf.connect(this.windGain); this.windGain.connect(this.master);
    this.wind.start();
  }

  update(throttle, speedKmh, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 55 + throttle * 95 : 0;
    this.oscA.frequency.setTargetAtTime(rpm, t, 0.08);
    this.oscB.frequency.setTargetAtTime(rpm * 0.5 + 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(this.muted || !flying ? 0 : 0.05 + throttle * 0.06, t, 0.1);
    this.windGain.gain.setTargetAtTime(this.muted || !flying ? 0 : Math.min(0.12, speedKmh / 2200), t, 0.15);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  ringChime(combo) { this.tone(880 + combo * 60, 0.35); this.tone(1320 + combo * 60, 0.5, 'sine', 0.12, 0.07); }
  warning() { this.tone(196, 0.22, 'square', 0.07); }
  thump() { this.tone(58, 0.4, 'sine', 0.4); this.tone(92, 0.25, 'triangle', 0.2, 0.02); }
  crash() { this.tone(44, 0.9, 'sawtooth', 0.3); this.tone(70, 0.7, 'square', 0.18, 0.05); }
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.18, i * 0.13)); }
  click() { this.tone(660, 0.08, 'triangle', 0.1); }
}
