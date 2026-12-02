// Ember Coast Rush — all sound is synthesised live with WebAudio.
// No audio files: engine hum, skid noise, countdown beeps, finish jingle.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.skidSrc = null;
    this.skidGain = null;
    this.started = false;
  }

  // Must be called from a user gesture at least once.
  ensure() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      this._buildEngine();
      this._buildSkid();
      this.started = true;
    } catch {
      this.ctx = null;
    }
  }

  _buildEngine() {
    const ctx = this.ctx;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineFilter.Q.value = 2;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc1 = ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 62;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 93;
    this.engineOsc2.detune.value = 7;
    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc1.start();
    this.engineOsc2.start();
  }

  _buildSkid() {
    const ctx = this.ctx;
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.skidSrc = ctx.createBufferSource();
    this.skidSrc.buffer = buf;
    this.skidSrc.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 950;
    band.Q.value = 1.1;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSrc.connect(band);
    band.connect(this.skidGain);
    this.skidGain.connect(this.master);
    this.skidSrc.start();
  }

  // speedRatio 0..1 drives pitch, filter and volume.
  setSpeed(ratio) {
    if (!this.ctx || !this.engineOsc1) return;
    const t = this.ctx.currentTime;
    const r = Math.max(0, Math.min(1, ratio));
    this.engineOsc1.frequency.setTargetAtTime(58 + r * 165, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(87 + r * 240, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(380 + r * 2400, t, 0.08);
    this.engineGain.gain.setTargetAtTime(r > 0.02 ? 0.05 + r * 0.1 : 0, t, 0.1);
  }

  setSkid(on) {
    if (!this.ctx || !this.skidGain) return;
    this.skidGain.gain.setTargetAtTime(on ? 0.12 : 0, this.ctx.currentTime, 0.05);
  }

  beep(freq = 660, dur = 0.12, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  countdownBeep(final) {
    this.beep(final ? 990 : 620, final ? 0.34 : 0.14);
  }

  finishJingle() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => this.beep(f, 0.22, i * 0.13));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }
}
