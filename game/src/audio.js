// Ember Coast Rush — every sound is synthesised live with WebAudio:
// a two-oscillator engine hum, looped noise for skids, and beeps for the
// countdown and the finish jingle. No audio files anywhere.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.skidGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      // Engine: a saw and a square, detuned, through one lowpass.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 600;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      this.engineOsc2.start();
      // Skid: one second of white noise, looped through a bandpass.
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      src.connect(bp);
      bp.connect(this.skidGain);
      this.skidGain.connect(this.ctx.destination);
      src.start();
    } catch {
      this.ctx = null;
    }
  }

  // Called every frame while racing: pitch and loudness follow speed,
  // and the skid layer fades in off-road or while sliding.
  setEngine(speedRatio, offroad, sliding) {
    if (!this.ctx || this.muted) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      if (this.skidGain) this.skidGain.gain.value = 0;
      return;
    }
    const t = this.ctx.currentTime;
    const rpm = 50 + speedRatio * 260;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(400 + speedRatio * 2200, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.06, t, 0.1);
    const skid = offroad || sliding ? 0.05 : 0;
    this.skidGain.gain.setTargetAtTime(skid, t, 0.08);
  }

  beep(freq, dur, when = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime + when;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* silence is fine — the game plays without audio */ }
  }

  countdown() {
    this.beep(440, 0.18, 0);
    this.beep(440, 0.18, 0.6);
    this.beep(440, 0.18, 1.2);
    this.beep(880, 0.5, 1.8);
  }

  jingle() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => this.beep(f, 0.35, i * 0.14));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.setEngine(0, false, false);
    return this.muted;
  }
}
