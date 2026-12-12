// Tiny synthesized sound for Ember Vault: no audio files, just oscillators.
// Every cue is a short pitched blip; the vault hums a low drone underneath.

export class VaultAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.drone = null;
  }

  wake() {
    if (this.ctx || !this.enabled) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.startDrone();
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled && this.ctx) this.ctx.suspend();
    if (this.enabled) {
      this.wake();
      if (this.ctx) this.ctx.resume();
    }
    return this.enabled;
  }

  startDrone() {
    if (!this.ctx || this.drone) return;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.018;
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = 73.42; // D2, the vault's breathing note
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.008;
    lfo.connect(lfoGain).connect(gain.gain);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start();
    lfo.start();
    this.drone = { osc, lfo, gain };
  }

  tone(freq, seconds, type = "sine", volume = 0.12, when = 0, slideTo = null) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  step() { this.tone(175 + Math.random() * 45, 0.07, "triangle", 0.032); }
  bump() { this.tone(96, 0.11, "square", 0.05, 0, 70); }
  shard() {
    this.tone(880, 0.16, "sine", 0.13);
    this.tone(1318.5, 0.22, "sine", 0.11, 0.07);
    this.tone(1760, 0.3, "sine", 0.08, 0.14);
  }
  doorWake() {
    this.tone(392, 0.4, "triangle", 0.14);
    this.tone(587.3, 0.45, "triangle", 0.12, 0.1);
    this.tone(784, 0.6, "triangle", 0.12, 0.2);
  }
  thread() { this.tone(1200, 0.35, "sine", 0.07, 0, 500); }
  wisp() {
    this.tone(660, 0.3, "sawtooth", 0.05, 0, 220);
    this.tone(110, 0.35, "square", 0.06, 0.02, 80);
  }
  win() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      this.tone(f, 0.42, "triangle", 0.14, i * 0.12));
    this.tone(1318.5, 0.8, "sine", 0.1, 0.5);
  }
}
