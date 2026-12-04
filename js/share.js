/* The shareable summary card (a 1080x1920 PNG drawn on a canvas) and the plain-text version. */
(function (CW) {
  'use strict';
  const U = CW.U;
  const DISPLAY = '"Unbounded", "Arial Black", system-ui, sans-serif';
  const TEXT = '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif';

  function wrap(g, text, maxW) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }

  function fitText(g, text, font, size, maxW) {
    let s = size;
    g.font = font.replace('{s}', s);
    while (g.measureText(text).width > maxW && s > 18) { s -= 2; g.font = font.replace('{s}', s); }
    return s;
  }

  async function render(S) {
    try {
      await Promise.all([
        document.fonts.load('800 100px Unbounded'), document.fonts.load('600 40px Unbounded'),
        document.fonts.load('700 40px Inter'), document.fonts.load('600 40px Inter')
      ]);
    } catch (e) { /* fall back to system fonts */ }
    const W = 1080, H = 1920, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const [bg, ac, fg] = S.persona.aura;
    const ink = '#0f1024', cream = '#fff5e4';

    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = ac;
    g.beginPath(); g.arc(W - 20, H - 470, 280, 0, Math.PI * 2); g.fill();
    g.lineWidth = 44; g.strokeStyle = fg === ink ? 'rgba(15,16,36,.14)' : 'rgba(255,245,228,.16)';
    g.beginPath(); g.arc(W - 110, 110, 150, 0, Math.PI * 2); g.stroke();

    const X = 84, MAXW = W - 2 * X;
    let y = 150;
    g.fillStyle = fg;
    g.font = `700 44px ${TEXT}`;
    g.fillText(`${S.userName ? S.userName + '’s' : 'My'} ${S.year} with Claude`, X, y);

    y += 40;
    g.font = `800 104px ${DISPLAY}`;
    const titleLines = wrap(g, S.persona.title, MAXW - 40).slice(0, 3);
    for (const l of titleLines) { y += 112; g.fillText(l, X, y); }

    y += 40;
    g.font = `500 36px ${TEXT}`;
    g.globalAlpha = 0.85;
    const desc = wrap(g, S.persona.desc, MAXW).slice(0, 3);
    for (const l of desc) { y += 48; g.fillText(l, X, y); }
    g.globalAlpha = 1;

    // Stat panel
    y += 50;
    const cells = [
      [U.n(S.chats), 'chats'], [U.n(S.humanMsgs), 'messages sent'],
      [U.n(S.activeDays), 'days active'], [S.streak.len + (S.streak.len === 1 ? ' day' : ' days'), 'longest streak'],
      [U.hourLabel(S.peakHour), 'peak hour'], ['~' + U.n(S.hours), 'hours chatting']
    ];
    const ph = 3 * 150 + 50;
    g.fillStyle = cream;
    g.beginPath();
    if (g.roundRect) g.roundRect(X - 10, y, MAXW + 20, ph, 36); else g.rect(X - 10, y, MAXW + 20, ph);
    g.fill();
    const colW = (MAXW + 20) / 2;
    cells.forEach(([v, l], i) => {
      const cx = X + 30 + (i % 2) * colW, cy = y + 40 + Math.floor(i / 2) * 150;
      g.fillStyle = ink;
      fitText(g, v, `800 {s}px ${DISPLAY}`, 70, colW - 60);
      g.fillText(v, cx, cy + 70);
      g.font = `600 30px ${TEXT}`;
      g.globalAlpha = 0.7;
      g.fillText(l, cx, cy + 112);
      g.globalAlpha = 1;
    });
    y += ph + 70;

    // Top topics
    g.fillStyle = fg;
    if (S.topics.length) {
      g.font = `700 34px ${TEXT}`;
      g.fillText('Top topics', X, y);
      y += 16;
      const rows = Math.min(S.topics.length, 5);
      for (let i = 0; i < rows; i++) {
        y += 66;
        g.font = `800 44px ${DISPLAY}`;
        g.globalAlpha = 0.55;
        g.fillText(String(i + 1), X, y);
        g.globalAlpha = 1;
        fitText(g, S.topics[i].word, `800 {s}px ${DISPLAY}`, 50, MAXW - 90);
        g.fillText(S.topics[i].word, X + 80, y);
      }
      y += 70;
    }

    if (y < H - 230) {
      g.font = `700 34px ${TEXT}`;
      g.fillText('Soundtrack', X, y);
      y += 58;
      fitText(g, '“' + S.song.title + '”', `600 {s}px ${DISPLAY}`, 46, MAXW);
      g.fillText('“' + S.song.title + '”', X, y);
    }

    g.font = `600 30px ${TEXT}`;
    g.globalAlpha = 0.8;
    g.fillText('Make yours: ' + CW.SITE_SHORT, X, H - 84);
    g.globalAlpha = 1;

    const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    return { blob, url: blob ? URL.createObjectURL(blob) : c.toDataURL('image/png') };
  }

  function text(S) {
    const lines = [
      `My ${S.year} with Claude`,
      `• ${U.n(S.chats)} chats, ${U.n(S.humanMsgs)} messages sent`,
      `• Active on ${U.n(S.activeDays)} days, longest streak ${S.streak.len} ${U.plural(S.streak.len, 'day')}`,
      `• Peak hour: ${U.hourLabel(S.peakHour)} (${S.timeType.name})`
    ];
    if (S.topics.length) lines.push('• Top topics: ' + S.topics.map(t => t.word).join(', '));
    lines.push(`• Personality: ${S.persona.title}`);
    lines.push(`• Soundtrack: “${S.song.title}” (${S.song.bpm} BPM, ${S.song.key})`);
    lines.push('Make yours: ' + CW.SITE);
    return lines.join('\n');
  }

  CW.share = { render, text };
})(window.CW);
