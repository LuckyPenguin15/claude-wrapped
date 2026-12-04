/* Shared helpers. Classic script (no modules) so the page also works when opened from disk. */
window.CW = window.CW || {};
(function (CW) {
  'use strict';

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MON = MONTHS.map(m => m.slice(0, 3));
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // Where people can make their own. Shown on the share card and in the copied summary.
  CW.SITE = 'https://luckypenguin15.github.io/claude-wrapped/';
  CW.SITE_SHORT = 'luckypenguin15.github.io/claude-wrapped';
  CW.REPO = 'https://github.com/LuckyPenguin15/claude-wrapped';

  CW.U = {
    MONTHS, MON, DAYS,

    esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    n(x) { return Math.round(x).toLocaleString('en-US'); },

    // Day keys are whole days since 1970-01-01, built from the viewer's local calendar date.
    dayKey(y, m, d) { return Math.round(Date.UTC(y, m, d) / 864e5); },
    dkParts(dk) { const d = new Date(dk * 864e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: d.getUTCDay() }; },
    fmtDK(dk) { const p = CW.U.dkParts(dk); return MON[p.m] + ' ' + p.d; },
    fmtDKLong(dk) { const p = CW.U.dkParts(dk); return MONTHS[p.m] + ' ' + p.d; },

    hourLabel(h) { return (h % 12 || 12) + ' ' + (h < 12 ? 'AM' : 'PM'); },
    timeLabel(h, m) { return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM'); },

    plural(n, one, many) { return n === 1 ? one : (many || one + 's'); },
    clamp(x, a, b) { return Math.max(a, Math.min(b, x)); },

    hash(str) {
      let h = 2166136261;
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      return h >>> 0;
    },

    // Small seeded PRNG (mulberry32), so the same data always makes the same song.
    rng(seed) {
      let a = seed >>> 0;
      return function () {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },

    trunc(s, n) {
      s = String(s || '').replace(/\s+/g, ' ').trim();
      return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
    },

    titleCase(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; },

    tick() { return new Promise(r => setTimeout(r, 0)); }
  };
})(window.CW);
