/* The story player: progress bars, tap and keyboard navigation, hold to pause,
   beat-synced visuals and the soundtrack's energy following each card. */
(function (CW) {
  'use strict';
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ICONS = {
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
    on: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    off: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'
  };

  class Story {
    constructor(root, o) {
      this.root = root;
      this.o = o;
      this.slides = o.slides;
      this.music = o.music || null;
      this.i = -1;
      this.paused = false;
      this.holding = false;
      this.elapsed = 0;
      this.dur = 7000;
      this.timers = [];
      this.loops = [];
      this.last = 0;

      root.innerHTML = `
        <button class="nav prev" aria-label="Previous card">${'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'}</button>
        <div class="frame" tabindex="-1" role="region" aria-roledescription="story" aria-label="Your Claude Wrapped">
          <div class="stage"></div>
          <div class="top">
            <div class="prog">${this.slides.map(() => '<i><b></b></i>').join('')}</div>
            <div class="bar">
              <span class="brand-s"><span class="eqmini" aria-hidden="true"><i></i><i></i><i></i></span>Claude Wrapped ${o.year}</span>
              <span class="ctl">
                <button class="ib" data-act="pause" aria-label="Pause">${ICONS.pause}</button>
                <button class="ib" data-act="sound" aria-label="Mute">${ICONS.on}</button>
                <button class="ib" data-act="close" aria-label="Close">${ICONS.close}</button>
              </span>
            </div>
          </div>
          <p class="hint" aria-hidden="true">Tap right for next, left to go back, hold to pause</p>
        </div>
        <button class="nav next" aria-label="Next card">${'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'}</button>`;
      this.frame = root.querySelector('.frame');
      this.stage = root.querySelector('.stage');
      this.segs = [...root.querySelectorAll('.prog b')];
      this.btnPause = root.querySelector('[data-act=pause]');
      this.btnSound = root.querySelector('[data-act=sound]');

      this.api = {
        later: (fn, ms) => { const id = setTimeout(fn, ms); this.timers.push(id); return id; },
        every: fn => { this.loops.push(fn); },
        music: () => this.music,
        setDur: ms => { this.dur = ms; },
        recolor: (bg, fg) => { this.frame.style.setProperty('--fg', fg); root.style.setProperty('--outer', bg); },
        enableSound: () => this.enableSound(),
        mountSummary: el => this.o.mountSummary(el, this)
      };

      this.onPointerDown = e => {
        if (e.button > 0 || e.target.closest('button, a, input, .acts, .card-prev')) return;
        this.downAt = { x: e.clientX, t: performance.now() };
        clearTimeout(this.holdTimer);
        this.holdTimer = setTimeout(() => { this.holding = true; this.frame.classList.add('held'); }, 230);
      };
      this.onPointerUp = e => {
        if (!this.downAt) return;
        clearTimeout(this.holdTimer);
        const wasHolding = this.holding;
        this.holding = false;
        this.frame.classList.remove('held');
        const d = this.downAt;
        this.downAt = null;
        if (wasHolding) return;
        const r = this.frame.getBoundingClientRect();
        const fx = (d.x - r.left) / r.width;
        const fy = ((e.clientY || r.top + r.height / 2) - r.top) / r.height;
        if (fx < 0.3) this.prev(fx * 100, fy * 100); else this.next(fx * 100, fy * 100);
      };
      this.onPointerCancel = () => { clearTimeout(this.holdTimer); this.holding = false; this.downAt = null; this.frame.classList.remove('held'); };
      this.onKey = e => {
        if (e.target.closest && e.target.closest('input, textarea')) return;
        if (e.key === 'ArrowRight') { e.preventDefault(); this.next(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); this.prev(); }
        else if (e.key === ' ' || e.key === 'k') { if (e.target.closest && e.target.closest('button')) return; e.preventDefault(); this.togglePause(); }
        else if (e.key === 'm') this.toggleSound();
        else if (e.key === 'Escape') this.close();
      };
      this.onVis = () => {
        if (!this.music) return;
        if (document.hidden) this.music.pause(); else if (!this.paused) this.music.resume();
      };
      this.onClick = e => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        const act = b.dataset.act;
        if (act === 'pause') this.togglePause();
        else if (act === 'sound') this.toggleSound();
        else if (act === 'close') this.close();
      };

      this.frame.addEventListener('pointerdown', this.onPointerDown);
      this.frame.addEventListener('pointerup', this.onPointerUp);
      this.frame.addEventListener('pointercancel', this.onPointerCancel);
      this.frame.addEventListener('contextmenu', e => { if (!e.target.closest('img')) e.preventDefault(); });
      root.querySelector('.nav.prev').addEventListener('click', () => this.prev());
      root.querySelector('.nav.next').addEventListener('click', () => this.next());
      root.addEventListener('click', this.onClick);
      document.addEventListener('keydown', this.onKey);
      document.addEventListener('visibilitychange', this.onVis);
      this.bindMusic();
      this.updateSoundBtn();
    }

    bindMusic() {
      if (!this.music) return;
      this.music.onBeat = (beat, energy) => {
        if (energy < 2 || this.paused || reduced()) return;
        this.frame.classList.add('beat');
        setTimeout(() => this.frame.classList.remove('beat'), 120);
      };
    }

    start() {
      this.go(0);
      const loop = ts => {
        const dt = this.last ? Math.min(100, ts - this.last) : 0;
        this.last = ts;
        if (!this.paused && !this.holding && this.i >= 0 && isFinite(this.dur)) {
          this.elapsed += dt;
          const f = Math.min(1, this.elapsed / this.dur);
          this.segs[this.i].style.width = (f * 100).toFixed(2) + '%';
          if (f >= 1 && this.i < this.slides.length - 1) this.go(this.i + 1, 1);
        }
        if (this.loops.length) this.loops = this.loops.filter(fn => fn(ts) !== false);
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
      this.frame.focus({ preventScroll: true });
    }

    clearSlide() {
      this.timers.forEach(clearTimeout);
      this.timers = [];
      this.loops = [];
    }

    go(i, dir, ox, oy) {
      if (i < 0 || i >= this.slides.length) return;
      this.clearSlide();
      const s = this.slides[i];
      const prev = this.cur;
      const el = document.createElement('section');
      el.className = 'slide s-' + s.id;
      el.setAttribute('aria-label', 'Card ' + (i + 1) + ' of ' + this.slides.length);
      el.style.setProperty('--bg', s.bg);
      el.style.setProperty('--fg', s.fg);
      el.innerHTML = (s.deco || '') + '<div class="pad">' + s.html + '</div>';
      if (prev && !reduced()) {
        el.classList.add('wipe');
        el.style.setProperty('--ox', (ox != null ? ox : (dir < 0 ? 12 : 88)) + '%');
        el.style.setProperty('--oy', (oy != null ? oy : 50) + '%');
      }
      [...this.stage.children].forEach(c => { if (c !== prev) c.remove(); });
      this.stage.appendChild(el);
      if (prev) { if (reduced()) prev.remove(); else setTimeout(() => prev.remove(), 650); }
      this.cur = el;
      this.i = i;
      this.elapsed = 0;
      this.dur = s.dur || 7000;
      this.frame.style.setProperty('--fg', s.fg);
      this.root.style.setProperty('--outer', s.bg);
      this.segs.forEach((b, k) => { b.style.width = k < i ? '100%' : '0%'; });
      if (!isFinite(this.dur)) this.segs[i].style.width = '100%';
      if (this.music) this.music.setEnergy(s.energy == null ? 2 : s.energy);
      this.frame.classList.toggle('last', i === this.slides.length - 1);
      this.countUps(el);
      if (s.enter) s.enter(el, this.api);
    }

    next(ox, oy) { if (this.i < this.slides.length - 1) this.go(this.i + 1, 1, ox, oy); }
    prev(ox, oy) { if (this.i > 0) this.go(this.i - 1, -1, ox, oy); else this.go(0, -1, ox, oy); }

    // Shrinks a big number until it fits its box, measured at its final value.
    fit(nd) {
      let fs = parseFloat(getComputedStyle(nd).fontSize), guard = 0;
      while (nd.scrollWidth > nd.clientWidth + 1 && fs > 14 && guard++ < 24) {
        fs *= 0.92;
        nd.style.fontSize = fs.toFixed(1) + 'px';
      }
    }

    countUps(el) {
      const nodes = [...el.querySelectorAll('[data-count]')];
      if (!nodes.length) return;
      const fmt = (v, nd) => (nd.dataset.prefix || '') + Math.round(v).toLocaleString('en-US');
      nodes.forEach(nd => { nd.textContent = fmt(+nd.dataset.count, nd); this.fit(nd); });
      if (reduced()) return;
      const t0 = performance.now() + 250;
      nodes.forEach(nd => {
        const to = +nd.dataset.count;
        const D = Math.min(1700, 600 + Math.log10(to + 1) * 280);
        nd.textContent = fmt(0, nd);
        this.loops.push(now => {
          const k = Math.max(0, Math.min(1, (now - t0) / D));
          nd.textContent = fmt(to * (1 - Math.pow(1 - k, 3)), nd);
          return k < 1;
        });
      });
    }

    togglePause() {
      this.paused = !this.paused;
      this.frame.classList.toggle('paused', this.paused);
      this.btnPause.innerHTML = this.paused ? ICONS.play : ICONS.pause;
      this.btnPause.setAttribute('aria-label', this.paused ? 'Play' : 'Pause');
      if (this.music) { if (this.paused) this.music.pause(); else this.music.resume(); }
    }

    enableSound() {
      if (!this.music) {
        this.music = this.o.makeMusic();
        if (this.music && this.music.start()) {
          this.music.setEnergy(this.slides[this.i].energy || 2);
          this.bindMusic();
        } else this.music = null;
      } else if (this.music.muted) this.music.setMuted(false);
      this.savePref(true);
      this.updateSoundBtn();
    }

    toggleSound() {
      if (!this.music || this.music.muted) this.enableSound();
      else { this.music.setMuted(true); this.savePref(false); this.updateSoundBtn(); }
    }

    savePref(on) { try { localStorage.setItem('cw-sound', on ? '1' : '0'); } catch (e) { /* storage may be unavailable */ } }

    updateSoundBtn() {
      const on = !!(this.music && !this.music.muted);
      this.btnSound.innerHTML = on ? ICONS.on : ICONS.off;
      this.btnSound.setAttribute('aria-label', on ? 'Mute' : 'Turn sound on');
      this.frame.classList.toggle('sound', on);
    }

    close() {
      cancelAnimationFrame(this.raf);
      this.clearSlide();
      document.removeEventListener('keydown', this.onKey);
      document.removeEventListener('visibilitychange', this.onVis);
      if (this.music) this.music.stop();
      this.music = null;
      this.root.innerHTML = '';
      if (this.o.onClose) this.o.onClose();
    }
  }

  CW.Story = Story;
})(window.CW);
