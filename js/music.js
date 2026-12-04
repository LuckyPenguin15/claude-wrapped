/* An original soundtrack, synthesized live with the Web Audio API.
   Key, mode, tempo, chords and melody all come from the listener's stats,
   so every person's Wrapped gets its own track. No audio files, no samples. */
(function (CW) {
  'use strict';
  const U = CW.U;

  const SCALES = {
    aeolian: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], ionian: [0, 2, 4, 5, 7, 9, 11],
    lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10]
  };
  const ARP_PATS = [[0, 1, 2, 3, 4, 5, 4, 3], [0, 2, 1, 3, 2, 4, 3, 5], [0, 3, 1, 3, 2, 3, 1, 3], [0, 1, 2, 1, 3, 2, 4, 3], [5, 4, 3, 2, 1, 0, 1, 2], [0, 2, 4, 2, 1, 3, 5, 3]];
  // [step in bar, scale steps above the chord root, length in 16ths]
  const BASS_PATS = [
    [[0, 0, 3], [3, 0, 1], [6, 0, 2], [8, 0, 3], [11, 0, 1], [14, 4, 2]],
    [[0, 0, 6], [6, 0, 2], [8, 0, 4], [12, 2, 2], [14, 4, 2]],
    [[0, 0, 2], [2, 0, 2], [4, 7, 2], [6, 0, 2], [8, 0, 2], [10, 0, 2], [12, 4, 2], [14, 7, 2]],
    [[0, 0, 4], [4, 0, 2], [7, 0, 1], [8, 0, 4], [12, 4, 2], [14, 2, 2]]
  ];
  // Two-bar melody rhythms: [step, length]
  const LEAD_RHYTHMS = [
    [[0, 3], [3, 3], [6, 2], [8, 4], [12, 2], [14, 2], [16, 6], [22, 2], [24, 4], [28, 4]],
    [[0, 2], [2, 2], [4, 4], [10, 2], [12, 4], [16, 2], [18, 2], [20, 4], [26, 6]],
    [[0, 6], [6, 2], [8, 2], [10, 6], [16, 3], [19, 3], [22, 2], [24, 8]]
  ];
  // Bus levels per energy level 0..4
  const LEVELS = [
    { pad: 0.6, arp: 0.25, bass: 0, drums: 0, lead: 0, lp: 750 },
    { pad: 0.55, arp: 0.34, bass: 0.6, drums: 0.5, lead: 0, lp: 1600 },
    { pad: 0.5, arp: 0.4, bass: 0.75, drums: 0.85, lead: 0, lp: 3400 },
    { pad: 0.46, arp: 0.42, bass: 0.8, drums: 0.95, lead: 0.55, lp: 7500 },
    { pad: 0.46, arp: 0.45, bass: 0.85, drums: 1, lead: 0.65, lp: 13000 }
  ];
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  let unlockEl = null;
  function unlockIOS() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not supported */ }
    if (unlockEl) { unlockEl.play().catch(() => {}); return; }
    try {
      const n = 2205, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
      const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
      v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 22050, true); v.setUint32(28, 44100, true);
      v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
      unlockEl = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
      unlockEl.loop = true;
      unlockEl.play().catch(() => {});
    } catch (e) { /* optional */ }
  }

  class Soundtrack {
    constructor(p) {
      this.p = p;
      const r = U.rng(p.seed || 7);
      this.scale = SCALES[p.mode] || SCALES.aeolian;
      this.prog = p.prog || [0, 5, 2, 6];
      this.arpPat = ARP_PATS[Math.floor(r() * ARP_PATS.length)];
      this.bassPat = BASS_PATS[Math.floor(r() * BASS_PATS.length)];
      this.leadR = LEAD_RHYTHMS[Math.floor(r() * LEAD_RHYTHMS.length)];
      let cur = 4;
      this.leadNotes = this.leadR.map(([st]) => {
        if (st % 8 === 0) cur = [0, 2, 4, 7][Math.floor(r() * 4)];
        else cur = U.clamp(cur + [-2, -1, 1, 2, 3][Math.floor(r() * 5)], -1, 9);
        return cur;
      });
      this.energy = 0;
      this.muted = false;
      this.onBeat = null;
      this.drop = null;
    }

    get stepDur() { return 60 / this.p.bpm / 4; }
    deg(d, base) { const o = Math.floor(d / 7), i = ((d % 7) + 7) % 7; return base + 12 * o + this.scale[i]; }

    start() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = this.ctx = new AC();
      unlockIOS();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});

      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.75;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.78;
      this.master.connect(comp); comp.connect(this.analyser); this.analyser.connect(ctx.destination);

      // Reverb from a generated impulse
      const len = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8);
      }
      this.verb = ctx.createConvolver(); this.verb.buffer = ir;
      this.verbIn = ctx.createGain(); this.verbIn.gain.value = 1;
      const verbOut = ctx.createGain(); verbOut.gain.value = 0.32;
      this.verbIn.connect(this.verb); this.verb.connect(verbOut); verbOut.connect(this.master);

      // Dotted-eighth echo
      this.delay = ctx.createDelay(2);
      this.delay.delayTime.value = this.stepDur * 3;
      const fb = ctx.createGain(); fb.gain.value = 0.36;
      const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2800;
      this.delayIn = ctx.createGain();
      const delayOut = ctx.createGain(); delayOut.gain.value = 0.42;
      this.delayIn.connect(this.delay); this.delay.connect(dlp); dlp.connect(fb); fb.connect(this.delay); dlp.connect(delayOut); delayOut.connect(this.master);

      // Synths go through a filter that opens with the energy, then a sidechain "pump"
      this.pump = ctx.createGain(); this.pump.connect(this.master);
      this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.8; this.lp.frequency.value = 750;
      this.lp.connect(this.pump);
      this.bus = {};
      for (const k of ['pad', 'arp', 'bass', 'drums', 'lead']) { const g = ctx.createGain(); g.gain.value = 0; this.bus[k] = g; }
      this.bus.pad.connect(this.lp); this.bus.arp.connect(this.lp); this.bus.bass.connect(this.pump);
      this.bus.drums.connect(this.master); this.bus.lead.connect(this.master);

      const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), nd = nb.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.noise = nb;

      this.setEnergy(this.energy, true);
      this.t0 = ctx.currentTime + 0.15;
      this.step = 0;
      this.nextTime = this.t0;
      this.timer = setInterval(() => this.tick(), 25);
      return true;
    }

    tick() {
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const sd = this.stepDur;
      if (this.nextTime < ctx.currentTime - 0.05) { // fell behind (tab was asleep): skip ahead quietly
        this.step = Math.ceil((ctx.currentTime + 0.05 - this.t0) / sd);
        this.nextTime = this.t0 + this.step * sd;
      }
      while (this.nextTime < ctx.currentTime + 0.14) {
        this.schedule(this.step, this.nextTime);
        this.step++;
        this.nextTime = this.t0 + this.step * sd;
      }
    }

    setEnergy(e, now) {
      this.energy = e;
      if (!this.ctx) return;
      this.applyLevels(e, this.ctx.currentTime, now ? 0.02 : 0.5);
    }

    applyLevels(e, t, tc) {
      const L = LEVELS[e];
      for (const k of ['pad', 'arp', 'bass', 'drums', 'lead']) {
        this.bus[k].gain.cancelScheduledValues(t);
        this.bus[k].gain.setTargetAtTime(L[k], t, tc);
      }
      this.lp.frequency.cancelScheduledValues(t);
      this.lp.frequency.setTargetAtTime(L.lp, t, tc);
    }

    // Schedules a build-up and a drop on a bar line at least minSec away. Returns ms until the drop.
    dropIn(minSec) {
      if (!this.ctx || this.ctx.state !== 'running') return null;
      const now = this.ctx.currentTime, sd = this.stepDur;
      let step = Math.ceil((now + minSec - this.t0) / sd);
      step = Math.ceil(step / 16) * 16;
      const t = this.t0 + step * sd;
      this.drop = { step };
      this.riser(now + 0.05, t);
      return (t - now) * 1000;
    }

    schedule(s, t) {
      const st = s % 16, bar = Math.floor(s / 16), sd = this.stepDur;
      if (this.drop && s === this.drop.step) {
        this.energy = 4;
        this.applyLevels(4, t, 0.01);
        this.impact(t);
        this.drop = null;
      }
      const e = this.energy;
      const chord = this.prog[bar % this.prog.length];
      const base = this.p.root;

      if (st % 4 === 0 && this.onBeat) {
        const ms = Math.max(0, (t - this.ctx.currentTime) * 1000);
        setTimeout(() => this.onBeat && this.onBeat(st / 4, this.energy), ms);
      }
      if (st === 0) this.padChord(t, chord, base + 12, sd * 16);

      const every = e >= 2 ? 1 : 2;
      if (st % every === 0) {
        const k = Math.floor(s / every);
        const tones = [0, 2, 4, 7, 9, 11].map(x => this.deg(chord + x, base + 24));
        this.arp(t, tones[this.arpPat[k % this.arpPat.length]], sd * every);
      }

      if (e >= 1) {
        const cd = chord >= 4 ? chord - 7 : chord;
        const pat = e === 1 ? [[0, 0, 14]] : this.bassPat;
        for (const [bs, iv, l] of pat) if (bs === st) this.bassNote(t, this.deg(cd + iv, base), sd * l);
        this.drums(st, t, e, bar);
      }

      if (e >= 3 && (e >= 4 || bar % 8 >= 4)) {
        const ls = s % 32;
        for (let j = 0; j < this.leadR.length; j++) {
          if (this.leadR[j][0] === ls) this.leadNote(t, this.deg(chord + this.leadNotes[j], base + 24), sd * this.leadR[j][1]);
        }
      }

      if (this.drop && s >= this.drop.step - 16) {
        const k = s - (this.drop.step - 16);
        if (k % (k < 8 ? 2 : 1) === 0) this.snare(t, 0.25 + k * 0.045, true);
      }
    }

    drums(st, t, e, bar) {
      if (e === 1) {
        if (st === 0) this.kick(t, 0.6);
        if (st % 4 === 2) this.hat(t, 0.6);
        return;
      }
      const fill = bar % 8 === 7;
      const kicks = e >= 3 ? [0, 4, 8, 12] : [0, 10];
      if (kicks.includes(st) && !(fill && st === 12)) this.kick(t, 1);
      if (st === 4 || st === 12) this.snare(t, 1);
      if (fill && st >= 13) this.snare(t, 0.5 + (st - 13) * 0.15);
      if (e >= 3) { if (st % 2 === 1 || e === 3) this.hat(t, st % 2 ? 0.9 : 0.5); }
      else if (st % 2 === 0) this.hat(t, st % 4 ? 0.9 : 0.5);
      if (e >= 4 && st % 4 === 2) this.hat(t, 0.7, true);
    }

    kick(t, v) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.95 * v, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      o.connect(g); g.connect(this.bus.drums);
      o.start(t); o.stop(t + 0.45);
      const p = this.pump.gain;
      p.cancelScheduledValues(t);
      p.setValueAtTime(0.5, t);
      p.linearRampToValueAtTime(1, t + this.stepDur * 3);
    }

    snare(t, v, roll) {
      const c = this.ctx, n = c.createBufferSource(), hp = c.createBiquadFilter(), g = c.createGain();
      n.buffer = this.noise;
      hp.type = 'highpass'; hp.frequency.value = 1400;
      const d = roll ? 0.09 : 0.17;
      g.gain.setValueAtTime(0.42 * v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      n.connect(hp); hp.connect(g); g.connect(this.bus.drums); g.connect(this.verbIn);
      n.start(t, Math.random() * 0.5); n.stop(t + d + 0.02);
      if (!roll) {
        const o = c.createOscillator(), og = c.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
        og.gain.setValueAtTime(0.28 * v, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
        o.connect(og); og.connect(this.bus.drums);
        o.start(t); o.stop(t + 0.12);
      }
    }

    hat(t, v, open) {
      const c = this.ctx, n = c.createBufferSource(), hp = c.createBiquadFilter(), g = c.createGain();
      n.buffer = this.noise;
      hp.type = 'highpass'; hp.frequency.value = 7500;
      const d = open ? 0.24 : 0.04;
      g.gain.setValueAtTime(0.14 * v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      n.connect(hp); hp.connect(g); g.connect(this.bus.drums);
      n.start(t, Math.random() * 0.5); n.stop(t + d + 0.02);
    }

    bassNote(t, m, dur) {
      const c = this.ctx, o = c.createOscillator(), sub = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.value = mtof(m);
      sub.type = 'sine'; sub.frequency.value = mtof(m - 12);
      f.type = 'lowpass'; f.Q.value = 6;
      f.frequency.setValueAtTime(1300, t);
      f.frequency.exponentialRampToValueAtTime(240, t + Math.min(dur, 0.3));
      const end = t + Math.max(0.08, dur * 0.92);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.008);
      g.gain.setTargetAtTime(0.2, t + 0.05, 0.1);
      g.gain.setTargetAtTime(0.0001, end, 0.03);
      o.connect(f); sub.connect(f); f.connect(g); g.connect(this.bus.bass);
      o.start(t); sub.start(t); o.stop(end + 0.2); sub.stop(end + 0.2);
    }

    padChord(t, chord, base, dur) {
      const c = this.ctx;
      const top = base + 15;
      for (const x of [0, 2, 4, 6]) {
        let m = this.deg(chord + x, base);
        while (m > top) m -= 12;
        for (const det of [-7, 7]) {
          const o = c.createOscillator(), g = c.createGain();
          o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(x === 6 ? 0.028 : 0.05, t + 0.45);
          g.gain.setValueAtTime(x === 6 ? 0.028 : 0.05, t + dur - 0.05);
          g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.7);
          o.connect(g); g.connect(this.bus.pad); g.connect(this.verbIn);
          o.start(t); o.stop(t + dur + 0.8);
        }
      }
    }

    arp(t, m, dur) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = mtof(m);
      const d = Math.min(0.32, dur * 1.7);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.bus.arp); g.connect(this.delayIn);
      o.start(t); o.stop(t + d + 0.02);
    }

    leadNote(t, m, dur) {
      const c = this.ctx, o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      const lfo = c.createOscillator(), lg = c.createGain();
      o1.type = 'sawtooth'; o2.type = 'square';
      o1.frequency.value = o2.frequency.value = mtof(m);
      o2.detune.value = 5;
      lfo.frequency.value = 5.5;
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(9, t + Math.min(0.4, dur));
      lfo.connect(lg); lg.connect(o1.detune); lg.connect(o2.detune);
      f.type = 'lowpass'; f.frequency.value = 2600; f.Q.value = 2;
      const end = t + Math.max(0.1, dur * 0.95);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.085, t + 0.02);
      g.gain.setTargetAtTime(0.065, t + 0.08, 0.15);
      g.gain.setTargetAtTime(0.0001, end, 0.06);
      o1.connect(f); o2.connect(f); f.connect(g);
      g.connect(this.bus.lead); g.connect(this.delayIn); g.connect(this.verbIn);
      [o1, o2, lfo].forEach(x => { x.start(t); x.stop(end + 0.4); });
    }

    riser(t0, t1) {
      const c = this.ctx, n = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
      n.buffer = this.noise; n.loop = true;
      bp.type = 'bandpass'; bp.Q.value = 3;
      bp.frequency.setValueAtTime(300, t0);
      bp.frequency.exponentialRampToValueAtTime(7000, t1);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.22, t1 - 0.02);
      g.gain.linearRampToValueAtTime(0.0001, t1 + 0.02);
      n.connect(bp); bp.connect(g); g.connect(this.master); g.connect(this.verbIn);
      n.start(t0); n.stop(t1 + 0.05);
    }

    impact(t) {
      const c = this.ctx;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(90, t);
      o.frequency.exponentialRampToValueAtTime(32, t + 1.3);
      g.gain.setValueAtTime(0.9, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 1.7);
      const n = c.createBufferSource(), hp = c.createBiquadFilter(), ng = c.createGain();
      n.buffer = this.noise; n.loop = true;
      hp.type = 'highpass'; hp.frequency.value = 3500;
      ng.gain.setValueAtTime(0.3, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
      n.connect(hp); hp.connect(ng); ng.connect(this.master); ng.connect(this.verbIn);
      n.start(t); n.stop(t + 2.3);
    }

    pause() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }

    setMuted(m) {
      this.muted = m;
      if (!this.ctx) return;
      this.master.gain.setTargetAtTime(m ? 0 : 0.75, this.ctx.currentTime, 0.08);
      if (!m) { this.resume(); unlockIOS(); }
    }

    stop() {
      clearInterval(this.timer);
      this.onBeat = null;
      if (unlockEl) unlockEl.pause();
      if (this.ctx) { const ctx = this.ctx; this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.1); setTimeout(() => ctx.close().catch(() => {}), 400); }
      this.ctx = null;
    }
  }

  CW.Soundtrack = Soundtrack;
})(window.CW);
