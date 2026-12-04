/* Builds the story cards from the stats. Every value that came from the export is escaped. */
(function (CW) {
  'use strict';
  const U = CW.U, esc = U.esc, n = U.n;

  const C = { cobalt: '#2340ff', tomato: '#ff5b3a', sun: '#ffd43b', gum: '#ff9ad5', lilac: '#b9a7ff', tang: '#ff8a1f', sky: '#8fd0ff', mint: '#38d9a9', ink: '#0f1024', cream: '#fff5e4', night: '#171a3a' };
  const MONTH_COLORS = ['#8fd0ff', '#6f86ff', '#b9a7ff', '#ff9ad5', '#ff5b3a', '#ff8a1f', '#ffd43b', '#38d9a9', '#8fd0ff', '#b9a7ff', '#ff9ad5', '#ffd43b'];

  const TOOL_LABELS = {
    web_search: 'web searches', web_fetch: 'web pages read', artifacts: 'artifacts made', repl: 'code runs', analysis: 'code runs',
    bash_tool: 'commands run', bash: 'commands run', create_file: 'files created', str_replace: 'file edits', str_replace_based_edit_tool: 'file edits',
    view: 'files opened', image_search: 'image searches', google_drive_search: 'Drive searches', google_drive_fetch: 'Drive docs read',
    conversation_search: 'past chats searched', recent_chats: 'past chats searched', present_files: 'files shared back'
  };

  // Decorative cut-paper shapes. [kind, color, x%, y%, size in cqi, seconds, rotation]
  function deco(list) {
    return '<div class="deco" aria-hidden="true">' + list.map(([k, c, x, y, s, t, r]) =>
      `<div class="sh ${k}" style="left:${x}%;top:${y}%;width:${s}cqi;height:${k === 'pill' ? s * 0.42 : s}cqi;--t:${t || 9}s;--r:${r || 0}deg"><i style="--c:${c}"></i></div>`
    ).join('') + '</div>';
  }

  const rise = (d, html, cls) => `<div class="rise ${cls || ''}" style="--d:${d}s">${html}</div>`;

  function intro(S) {
    const hey = S.userName ? 'Hey ' + esc(S.userName) + '.' : 'Hey you.';
    return {
      id: 'intro', bg: C.cobalt, fg: C.cream, energy: 0, dur: 6000,
      deco: deco([['dot', C.sun, 102, 40, 36, 11, 0], ['ring', C.tomato, 4, 88, 46, 13, 0], ['sq', C.gum, 94, 66, 18, 8, 22], ['dot', C.cream, 80, 56, 6, 7, 0]]),
      html: `
        ${rise(0.1, '<p class="k">Claude Wrapped' + (S.demo ? ' · demo data' : '') + '</p>')}
        ${rise(0.3, `<h1 class="h1 xl">${hey}</h1>`)}
        ${rise(0.8, `<p class="p">${S.year} was a whole year of questions, drafts, fixes and late nights.</p>`)}
        ${rise(1.4, '<p class="p">Let’s rewind it, one chat at a time.</p>')}
        <div class="yearbig" aria-hidden="true">${String(S.year).split('').map((d, i) => `<span style="--d:${0.5 + i * 0.12}s">${d}</span>`).join('')}</div>`
    };
  }

  function total(S) {
    const per = S.chats > 420 ? Math.ceil(S.chats / 420) : 1;
    const months = S.chatMonths.filter((_, i) => i % per === 0);
    const cols = U.clamp(Math.ceil(Math.sqrt(months.length * 1.5)), 6, 28);
    const step = Math.min(0.02, 1.4 / months.length);
    const squares = months.map((m, i) => `<i style="--c:${MONTH_COLORS[m]};--i:${i}"></i>`).join('');
    const legend = U.MON.map((m, i) => `<span><b style="background:${MONTH_COLORS[i]}"></b>${m[0]}</span>`).join('');
    return {
      id: 'total', bg: C.ink, fg: C.cream, energy: 1, dur: 8000,
      deco: deco([['ring', C.cobalt, 102, 20, 34, 12, 0], ['dot', C.tomato, 2, 97, 20, 8, 0]]),
      html: `
        ${rise(0.1, '<p class="k">This year you started</p>')}
        ${rise(0.2, `<div class="mega" data-count="${S.chats}">0</div>`)}
        ${rise(0.35, `<h2 class="h2">${U.plural(S.chats, 'conversation')} with Claude</h2>`)}
        <div class="sq" style="--cols:${cols};--step:${step}s">${squares}</div>
        ${rise(0.6, `<div class="legend">${legend}</div><p class="sm">${per > 1 ? `Each square is ${per} chats` : 'Each square is a chat'}, colored by the month it started.</p>`)}
        ${rise(0.9, `<p class="p">You sent <b>${n(S.humanMsgs)}</b> messages. Claude sent <b>${n(S.aiMsgs)}</b> back.</p>`)}`
    };
  }

  function days(S) {
    const months = [];
    const levels = d => {
      const v = S.dayMsgs.get(d) || 0;
      return v ? 1 + Math.min(3, Math.floor(Math.sqrt(v / S.dayMax) * 4)) : 0;
    };
    for (let m = 0; m < 12; m++) {
      const off = new Date(S.year, m, 1).getDay();
      const dim = new Date(S.year, m + 1, 0).getDate();
      let cells = '<i class="b"></i>'.repeat(off);
      for (let d = 1; d <= dim; d++) {
        const dk = U.dayKey(S.year, m, d);
        const cls = [];
        if (dk > S.todayDk && S.isCurrent) cls.push('f');
        else cls.push('l' + levels(dk));
        if (S.streak.len >= 2 && dk >= S.streak.start && dk <= S.streak.end) cls.push('s');
        cells += `<i class="${cls.join(' ')}"></i>`;
      }
      months.push(`<div class="mm1" style="--k:${m}"><b>${U.MON[m]}</b><div class="g">${cells}</div></div>`);
    }
    const so = S.isCurrent ? 'so far this year' : 'in ' + S.year;
    const streak = S.streak.len >= 2
      ? `Longest streak: <b>${S.streak.len} days in a row</b>, ${U.fmtDK(S.streak.start)} to ${U.fmtDK(S.streak.end)}.`
      : 'You never went two days in a row. Every chat was an event.';
    return {
      id: 'days', bg: C.sun, fg: C.ink, energy: 1, dur: 8500,
      deco: deco([['dot', C.tomato, 94, 6, 26, 10, 0], ['ring', C.cobalt, 2, 98, 30, 12, 0]]),
      html: `
        ${rise(0.1, '<p class="k">You showed up on</p>')}
        <div class="row-num">${rise(0.2, `<div class="mega" data-count="${S.activeDays}">0</div>`)}${rise(0.35, `<h2 class="h2">different ${U.plural(S.activeDays, 'day')}</h2>`)}</div>
        ${rise(0.5, `<p class="p">That’s <b>${S.activePct}%</b> of the days ${so}.</p>`)}
        <div class="mm">${months.join('')}</div>
        ${rise(1.2, `<p class="p sm2">${streak}</p>`)}`
    };
  }

  function firstChat(S) {
    const f = S.first;
    let quote = U.trunc(f.text || '', 150);
    if (!quote) quote = '(a file, no words needed)';
    return {
      id: 'first', bg: C.tomato, fg: C.ink, energy: 1, dur: 8500,
      deco: deco([['dot', C.sun, 92, 94, 46, 12, 0], ['sq', C.cream, 5, 93, 14, 9, -14], ['ring', C.ink, 99, 18, 15, 10, 0]]),
      html: `
        ${rise(0.1, '<p class="k">It all started on</p>')}
        ${rise(0.25, `<h1 class="h1">${U.fmtDKLong(f.dk)}</h1>`)}
        ${rise(0.55, '<p class="p">with a chat called</p>')}
        ${rise(0.7, `<p class="quote">“${esc(U.trunc(f.title, 70))}”</p>`)}
        ${rise(1.1, `<div class="bubble"><span class="who">You</span><span class="type" data-text="${esc(quote)}"></span></div>`)}
        ${rise(1.4, `<p class="sm">Your first message of ${S.year}, sent at ${U.timeLabel(f.hr, f.mn)}.</p>`)}`,
      enter(el, api) {
        const t = el.querySelector('.type');
        const full = t.dataset.text;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { t.textContent = full; return; }
        let i = 0;
        const t0 = performance.now() + 1300;
        api.every(now => {
          if (now < t0) return true;
          i = Math.min(full.length, Math.floor((now - t0) / 28));
          t.textContent = full.slice(0, i);
          return i < full.length;
        });
      }
    };
  }

  function months(S) {
    const max = Math.max(...S.monthMsgs) || 1;
    const bars = S.monthMsgs.map((v, m) => {
      const future = S.isCurrent && m > S.lastMonth;
      return `<div class="b${m === S.bigMonth ? ' top' : ''}${future ? ' fut' : ''}" style="--h:${(v / max).toFixed(3)};--k:${m}">
        ${m === S.bigMonth ? `<span class="v">${n(v)}</span>` : ''}<i></i><span class="l">${U.MON[m][0]}</span></div>`;
    }).join('');
    const quiet = S.quietMonth >= 0 ? `Your quietest month was ${U.MONTHS[S.quietMonth]}, with ${n(S.monthMsgs[S.quietMonth])}.` : '';
    return {
      id: 'months', bg: C.cream, fg: C.ink, energy: 2, dur: 7500,
      deco: deco([['dot', C.cobalt, 102, 34, 22, 11, 0], ['dot', C.gum, 4, 96, 28, 10, 0]]),
      html: `
        ${rise(0.1, '<p class="k">Your year, month by month</p>')}
        ${rise(0.25, `<h1 class="h1">${U.MONTHS[S.bigMonth]} was your biggest month</h1>`)}
        <div class="mb" role="img" aria-label="Messages per month">${bars}</div>
        ${rise(0.9, `<p class="p"><b>${n(S.monthMsgs[S.bigMonth])}</b> messages in ${U.MONTHS[S.bigMonth]} alone. ${quiet}</p>`)}`
    };
  }

  function clock(S) {
    const max = Math.max(...S.hourMsgs) || 1, cx = 180, cy = 180, r0 = 58, rl = 92;
    let lines = '';
    S.hourMsgs.forEach((v, h) => {
      const a = (h / 24) * Math.PI * 2 - Math.PI / 2, len = 5 + rl * (v / max);
      const x1 = cx + Math.cos(a) * r0, y1 = cy + Math.sin(a) * r0, x2 = cx + Math.cos(a) * (r0 + len), y2 = cy + Math.sin(a) * (r0 + len);
      lines += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="${h === S.peakHour ? 'pk' : ''}" style="--len:${len.toFixed(1)};--k:${h}"/>`;
    });
    const labels = [[0, '12a'], [6, '6a'], [12, '12p'], [18, '6p']].map(([h, l]) => {
      const a = (h / 24) * Math.PI * 2 - Math.PI / 2;
      return `<text x="${(cx + Math.cos(a) * 166).toFixed(1)}" y="${(cy + Math.sin(a) * 166 + 5).toFixed(1)}" class="lb">${l}</text>`;
    }).join('');
    const svg = `<svg class="ck" viewBox="0 0 360 360" role="img" aria-label="Messages by hour of day, peak at ${U.hourLabel(S.peakHour)}">
      <circle cx="${cx}" cy="${cy}" r="${r0 - 8}" class="face"/>${lines}${labels}
      <text x="${cx}" y="${cy + 4}" class="ct">${U.hourLabel(S.peakHour)}</text><text x="${cx}" y="${cy + 24}" class="cs">peak hour</text></svg>`;
    const ln = S.lateNight;
    const late = ln ? `<p class="fact">Latest night: <b>${U.timeLabel(ln.hr, ln.mn)}</b> on ${U.fmtDK(ln.dk)}, in “${esc(U.trunc(ln.title, 48))}”.</p>` : '';
    return {
      id: 'clock', bg: C.night, fg: C.cream, energy: 2, dur: 9500,
      deco: deco([['dot', C.sun, 88, 17, 3, 6, 0], ['dot', C.cream, 94, 30, 2, 7, 0], ['dot', C.cream, 76, 24, 1.6, 5, 0], ['ring', C.lilac, 100, 100, 40, 14, 0]]),
      html: `
        ${rise(0.1, '<p class="k">Your Claude clock</p>')}
        ${rise(0.25, `<h1 class="h1">You’re a ${esc(S.timeType.name)}</h1>`)}
        ${rise(0.4, `<p class="p">${esc(S.timeType.line)}</p>`)}
        <div class="ckw">${svg}</div>
        ${rise(1.0, `<p class="p sm2">${S.nightPct}% of your messages came after 10 PM. Favorite day: <b>${U.DAYS[S.favDay]}</b>.</p>`)}
        ${late ? rise(1.3, late) : ''}`
    };
  }

  function busiest(S) {
    const B = S.busiest;
    const chips = B.titles.map((t, i) => `<li class="rise" style="--d:${1.1 + i * 0.15}s">${esc(U.trunc(t, 42))}</li>`).join('');
    return {
      id: 'busiest', bg: C.gum, fg: C.ink, energy: 2, dur: 8000,
      deco: deco([['sq', C.cobalt, 100, 40, 20, 10, 18], ['dot', C.sun, 5, 92, 34, 12, 0]]),
      html: `
        ${rise(0.1, '<p class="k">Your busiest day</p>')}
        ${rise(0.25, `<h1 class="h1">${U.fmtDKLong(B.dk)}</h1>`)}
        ${rise(0.45, `<div class="mega" data-count="${B.n}">0</div>`)}
        ${rise(0.6, `<h2 class="h2">${U.plural(B.n, 'message')} in one day</h2>`)}
        ${rise(0.9, `<p class="p">across ${B.chats} ${U.plural(B.chats, 'chat')}${B.titles.length ? ', including:' : '.'}</p>`)}
        <ul class="chips">${chips}</ul>`
    };
  }

  function topics(S) {
    if (S.topics.length < 2) return null;
    const items = S.topics.map((t, i) => `<li class="rise" style="--d:${0.35 + i * 0.22}s"><span class="no">${i + 1}</span><span class="t">${esc(t.word)}</span><span class="c">${n(t.n)} ${U.plural(t.n, 'chat')}</span></li>`).join('');
    return {
      id: 'topics', bg: C.cobalt, fg: C.cream, energy: 3, dur: 8500,
      deco: deco([['ring', C.sun, 94, 96, 46, 12, 0], ['dot', C.tomato, 101, 26, 14, 9, 0]]),
      html: `
        ${rise(0.1, '<p class="k">Your top topics</p>')}
        ${rise(0.2, `<h1 class="h1">You kept coming back to ${esc(S.topics[0].word)}</h1>`)}
        <ol class="rank">${items}</ol>
        ${rise(1.6, '<p class="sm">Pulled from the titles of your chats.</p>')}`
    };
  }

  function topChats(S) {
    const items = S.topChats.map((c, i) => `<li class="rise" style="--d:${0.3 + i * 0.2}s"><span class="no">${i + 1}</span>
      <span class="tt"><b>${esc(U.trunc(c.title, 46))}</b><small>${n(c.n)} messages · ${U.fmtDK(c.dk)}</small></span>
      <span class="eq" aria-hidden="true"><i></i><i></i><i></i></span></li>`).join('');
    return {
      id: 'topchats', bg: C.ink, fg: C.cream, energy: 3, dur: 9500,
      deco: deco([['dot', C.tomato, 100, 100, 50, 13, 0], ['ring', C.gum, 101, 21, 20, 10, 0]]),
      html: `
        ${rise(0.1, '<p class="k">Your top chats</p>')}
        ${rise(0.2, '<h1 class="h1">The ones that went the distance</h1>')}
        <ol class="tracks">${items}</ol>
        ${rise(1.4, '<p class="sm">Ranked by number of messages.</p>')}`
    };
  }

  function words(S) {
    const W = S.aiWords;
    let compare;
    if (W >= 587000) compare = `That’s about <b>${(W / 587000).toFixed(1)}×</b> the length of <i>War and Peace</i>.`;
    else if (W >= 90000) compare = `That’s about <b>${Math.round(W / 90000)}</b> ${U.plural(Math.round(W / 90000), 'novel')} worth of words.`;
    else compare = `That’s about <b>${n(Math.max(1, Math.round(W / 300)))}</b> printed pages.`;
    const ratio = S.youWords ? Math.max(1, Math.round(W / S.youWords)) : 0;
    const max = S.words.length ? S.words[0].n : 1;
    const cloud = S.words.slice(0, 12).map((w, i) => `<li class="rise" style="--d:${1.0 + i * 0.08}s;--w:${(w.n / max).toFixed(2)}">${esc(w.word)}</li>`).join('');
    return {
      id: 'words', bg: C.tang, fg: C.ink, energy: 3, dur: 9500,
      deco: deco([['dot', C.cream, 94, 8, 24, 10, 0], ['sq', C.cobalt, 5, 95, 22, 11, 30]]),
      html: `
        ${rise(0.1, '<p class="k">Words, words, words</p>')}
        <div class="duo">
          ${rise(0.2, `<div><div class="mega md" data-count="${S.youWords}">0</div><p class="p">words from you</p></div>`)}
          ${rise(0.45, `<div><div class="mega md" data-count="${W}">0</div><p class="p">words from Claude</p></div>`)}
        </div>
        ${rise(0.8, `<p class="p">${compare}${ratio > 1 ? ` For every word you typed, Claude wrote ${ratio}.` : ''}</p>`)}
        ${cloud ? rise(0.95, '<p class="k">Your most-used words</p>') + `<ul class="cloud">${cloud}</ul>` : ''}`
    };
  }

  function code(S) {
    const tools = S.tools.filter(([k]) => k !== 'artifact_edit').map(([k, v]) => [TOOL_LABELS[k] || k.replace(/_/g, ' ') + ' calls', v]);
    const merged = new Map();
    for (const [l, v] of tools) merged.set(l, (merged.get(l) || 0) + v);
    const tiles = [...merged.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    if (S.codeBlocks < 3 && !tiles.length) return null;
    const lmax = S.langs.length ? S.langs[0][1] : 1;
    const bars = S.langs.map(([l, v], i) => `<li class="rise" style="--d:${0.6 + i * 0.12}s"><span>${esc(l)}</span><i style="--w:${(v / lmax).toFixed(3)}"></i><em>${n(v)}</em></li>`).join('');
    const tileHtml = tiles.map(([l, v], i) => `<div class="tile rise" style="--d:${1.1 + i * 0.12}s"><b data-count="${v}">0</b><span>${esc(l)}</span></div>`).join('');
    const hasCode = S.codeBlocks >= 3;
    return {
      id: 'code', bg: C.sky, fg: C.ink, energy: 3, dur: 9000,
      deco: deco([['sq', C.cobalt, 101, 24, 16, 9, 12], ['ring', C.cobalt, 3, 97, 34, 12, 0]]),
      html: hasCode ? `
        ${rise(0.1, '<p class="k">Under the hood</p>')}
        <div class="row-num">${rise(0.2, `<div class="mega md" data-count="${S.codeBlocks}">0</div>`)}${rise(0.35, '<h2 class="h2">code blocks from Claude</h2>')}</div>
        ${rise(0.45, `<p class="p">across ${n(S.codeChats)} ${U.plural(S.codeChats, 'chat')}.${S.langs[0] ? ` Your top language: <b>${esc(S.langs[0][0])}</b>.` : ''}</p>`)}
        ${bars ? `<ul class="hbars">${bars}</ul>` : ''}
        ${tileHtml ? `<div class="tiles t2">${tileHtml}</div>` : ''}` : `
        ${rise(0.1, '<p class="k">Behind the scenes</p>')}
        ${rise(0.25, '<h1 class="h1">Claude did some legwork for you</h1>')}
        <div class="tiles t2">${tileHtml}</div>`
    };
  }

  function quirks(S) {
    const tiles = [];
    tiles.push([`<b data-count="${S.questions}">0</b>`, `questions asked (${Math.round(100 * S.questions / S.humanMsgs)}% of your messages)`]);
    if (S.please) tiles.push([`<b data-count="${S.please}">0</b>`, `times you said please`]);
    if (S.thanks) tiles.push([`<b data-count="${S.thanks}">0</b>`, U.plural(S.thanks, 'thank-you')]);
    if (S.emoji.length) tiles.push([`<b class="emo">${esc(S.emoji[0][0])}</b>`, `your top emoji, used ${n(S.emoji[0][1])} ${U.plural(S.emoji[0][1], 'time')}`]);
    if (S.longest && S.longest.w > 30) tiles.push([`<b data-count="${S.longest.w}">0</b>`, 'words in your longest message']);
    if (S.files) tiles.push([`<b data-count="${S.files}">0</b>`, `files shared${S.exts[0] ? ', mostly ' + esc(S.exts[0][0].toUpperCase()) : ''}`]);
    tiles.push([`<b data-count="${S.hours}" data-prefix="~">0</b>`, 'hours chatting (our best guess)']);
    const html = tiles.slice(0, 6).map(([v, l], i) => `<div class="tile rise" style="--d:${0.3 + i * 0.14}s">${v}<span>${l}</span></div>`).join('');
    return {
      id: 'quirks', bg: C.lilac, fg: C.ink, energy: 3, dur: 9500,
      deco: deco([['dot', C.sun, 93, 95, 32, 11, 0], ['ring', C.cobalt, 0, 90, 22, 9, 0]]),
      html: `
        ${rise(0.1, '<p class="k">The little things</p>')}
        ${rise(0.2, '<h1 class="h1">Your habits, in numbers</h1>')}
        <div class="tiles">${html}</div>`
    };
  }

  function catchphrases(S) {
    const list = S.phrases.map((v, i) => [CW.PHRASES[i], v]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
    if (!list.length) return null;
    const items = list.map(([p, v], i) => `<li class="rise" style="--d:${0.35 + i * 0.2}s"><span class="no">${i + 1}</span><span class="t">“${esc(p)}${p === 'Let me' ? '…' : ''}”</span><span class="c">${n(v)}×</span></li>`).join('');
    const abs = S.phrases[0], gq = S.phrases[1];
    let joke = '';
    if (abs > 0) joke = `Claude told you “You’re absolutely right” <b>${n(abs)}</b> ${U.plural(abs, 'time')}. Were you, though?`;
    else if (gq > 0) joke = `Apparently <b>${n(gq)}</b> of your questions were great.`;
    return {
      id: 'catch', bg: C.sun, fg: C.ink, energy: 3, dur: 8500,
      deco: deco([['dot', C.gum, 95, 7, 28, 10, 0], ['sq', C.tomato, 6, 94, 18, 9, -20]]),
      html: `
        ${rise(0.1, '<p class="k">Claude’s catchphrases</p>')}
        ${rise(0.2, '<h1 class="h1">Things Claude kept saying to you</h1>')}
        <ol class="rank sm-rank">${items}</ol>
        ${joke ? rise(1.4, `<p class="p joke">${joke}</p>`) : ''}`
    };
  }

  function personality(S) {
    const P = S.persona;
    const tmax = Math.max(...P.traits.map(t => t.pct)) || 1;
    const traits = P.traits.map((t, i) => `<li class="rise" style="--d:${0.9 + i * 0.15}s"><span>${esc(t.name)}</span><i style="--w:${(t.pct / tmax).toFixed(3)}"></i><em>${t.pct}%</em></li>`).join('');
    return {
      id: 'persona', bg: C.ink, fg: C.cream, energy: 2, dur: 12000,
      reveal: { bg: P.aura[0], fg: P.aura[2], accent: P.aura[1] },
      deco: `<div class="deco" aria-hidden="true"><div class="orbit"><i></i><i></i><i></i></div></div>`,
      html: `
        <div class="sus">
          ${rise(0.1, '<p class="k">One last thing</p>')}
          ${rise(0.3, '<h1 class="h1 xl">Your Claude personality is…</h1>')}
          <div class="dots" aria-hidden="true"><i></i><i></i><i></i></div>
        </div>
        <div class="rev" aria-live="polite">
          ${rise(0.1, '<p class="k">Your Claude personality</p>')}
          ${rise(0.2, `<h1 class="h1 xl">${esc(P.title)}</h1>`)}
          ${rise(0.5, `<p class="p">${esc(P.desc)}</p>`)}
          <ul class="hbars traits">${traits}</ul>
          ${rise(1.5, `<p class="sm">Time type: ${esc(S.timeType.name)}. Peak hour: ${U.hourLabel(S.peakHour)}.</p>`)}
        </div>`,
      enter(el, api) {
        const m = api.music();
        let ms = m ? m.dropIn(3.2) : null;
        if (ms == null) ms = 3200;
        api.setDur(ms + 8500);
        api.later(() => {
          el.classList.add('revealed');
          el.style.setProperty('--bg', P.aura[0]);
          el.style.setProperty('--fg', P.aura[2]);
          el.style.setProperty('--acc', P.aura[1]);
          api.recolor(P.aura[0], P.aura[2]);
        }, ms);
      }
    };
  }

  function song(S) {
    const P = S.persona, G = S.song;
    return {
      id: 'song', bg: C.ink, fg: C.cream, energy: 4, dur: 11000,
      deco: deco([['dot', P.aura[0], 101, 24, 24, 10, 0], ['ring', P.aura[1], 100, 100, 34, 12, 0]]),
      html: `
        ${rise(0.1, `<p class="k">Your ${S.year} soundtrack</p>`)}
        ${rise(0.2, `<div class="disc" style="--a:${P.aura[0]};--b:${P.aura[1]}" aria-hidden="true"><span></span></div>`, 'disc-w')}
        ${rise(0.45, `<h1 class="h1">“${esc(G.title)}”</h1>`)}
        ${rise(0.6, `<p class="p">An original track made from your chats. ${G.bpm} BPM, ${esc(G.key)}.</p>`)}
        <canvas class="viz rise" style="--d:.7s" aria-hidden="true"></canvas>
        <button class="btn sound-on rise" style="--d:.8s" data-act="sound-on">Turn the sound on</button>
        <ul class="recipe">
          ${rise(0.9, `<li><b>Key</b> from your peak hour, ${U.hourLabel(S.peakHour)}</li>`)}
          ${rise(1.05, `<li><b>Tempo</b> from your pace, about ${n(G.pace)} messages a day</li>`)}
          ${rise(1.2, `<li><b>Chords</b> from your personality, ${esc(P.typeName)}</li>`)}
        </ul>`,
      enter(el, api) {
        const cv = el.querySelector('.viz'), g = cv.getContext('2d');
        const btn = el.querySelector('.sound-on');
        const bins = new Uint8Array(64);
        const sync = () => { const m = api.music(); btn.hidden = !!(m && !m.muted); };
        sync();
        btn.addEventListener('click', () => { api.enableSound(); sync(); });
        api.every(now => {
          const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
          if (!W || !H) return true;
          if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
          g.clearRect(0, 0, W, H);
          const m = api.music();
          if (m && m.analyser && !m.muted) m.analyser.getByteFrequencyData(bins);
          else for (let i = 0; i < 64; i++) bins[i] = 60 + 50 * Math.sin(now / 400 + i * 0.5);
          const bars = 28, gap = 4, bw = (W - gap * (bars - 1)) / bars;
          g.fillStyle = P.aura[0] === C.ink ? C.cream : P.aura[0];
          for (let i = 0; i < bars; i++) {
            const v = bins[2 + Math.floor(i * 1.6)] / 255;
            const h = Math.max(4, v * H);
            const x = i * (bw + gap), y = (H - h) / 2;
            g.beginPath();
            if (g.roundRect) g.roundRect(x, y, bw, h, bw / 2); else g.rect(x, y, bw, h);
            g.fill();
          }
          sync();
          return true;
        });
      }
    };
  }

  function summary(S) {
    return {
      id: 'summary', bg: C.ink, fg: C.cream, energy: 3, dur: Infinity,
      deco: deco([['dot', S.persona.aura[0], 100, 100, 36, 12, 0]]),
      html: `
        ${rise(0.1, '<p class="k">That’s a wrap</p>')}
        ${rise(0.2, `<h1 class="h2">Your ${S.year}, on one card</h1>`)}
        <div class="card-prev rise" style="--d:.35s"><img alt="Your Claude Wrapped summary card" hidden><span class="wait">Drawing your card…</span></div>
        <div class="acts rise" style="--d:.6s">
          <button class="btn primary" data-act="save">Save image</button>
          <button class="btn" data-act="share" hidden>Share</button>
          <button class="btn" data-act="copy">Copy as text</button>
          <button class="btn" data-act="replay">Watch again</button>
        </div>
        <p class="sm rise" style="--d:.8s">On a phone, you can also press and hold the card to save it.</p>`,
      enter(el, api) { api.mountSummary(el); }
    };
  }

  CW.buildSlides = function (S) {
    return [intro(S), total(S), days(S), firstChat(S), months(S), clock(S), busiest(S), topics(S), topChats(S), words(S), code(S), quirks(S), catchphrases(S), personality(S), song(S), summary(S)].filter(Boolean);
  };
})(window.CW);
