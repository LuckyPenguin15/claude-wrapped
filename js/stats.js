/* Turns normalized conversations into the numbers the story shows, for one calendar year. */
(function (CW) {
  'use strict';
  const U = CW.U;

  const STOP = new Set(('a about above after again against all almost also although always am among an and another any anyone anything anyway are aren\'t around as at ' +
    'back be because been before being below between both but by can can\'t cannot could couldn\'t did didn\'t do does doesn\'t doing don\'t done down during each either ' +
    'else even ever every everything few for from further get gets getting go goes going gonna got gotten had hadn\'t has hasn\'t have haven\'t having he he\'d he\'ll ' +
    'he\'s her here here\'s hers herself him himself his how how\'s however i i\'d i\'ll i\'m i\'ve if in into is isn\'t it it\'s its itself just know let let\'s like ' +
    'likely made make makes making many may maybe me might mine more most much must my myself need needs never new no nor not now of off often oh ok okay on once one ' +
    'only onto or other others our ours ourselves out over own per please pls plz quite rather re really right said same say says see seem seems she she\'d she\'ll ' +
    'she\'s should shouldn\'t since so some something sometimes still such sure than that that\'s the their theirs them themselves then there there\'s these they ' +
    'they\'d they\'ll they\'re they\'ve thing things think this those though through thus to too toward under until up upon us use used uses using very via want wanted ' +
    'wants was wasn\'t way we we\'d we\'ll we\'re we\'ve well were weren\'t what what\'s whatever when where where\'s whether which while who who\'s whom whose why will ' +
    'with within without won\'t would wouldn\'t yes yet you you\'d you\'ll you\'re you\'ve your yours yourself yourselves im ive id youre thats whats theres heres cant ' +
    'wont didnt doesnt dont isnt arent wasnt werent shouldnt wouldnt couldnt hasnt havent hadnt lets u ur ya yeah yep nope hi hey hello thanks thank thx ty also ' +
    'actually basically already etc vs just lot lots bit kind sort give gives given take takes took put puts try tried trying tries help helps helped helping tell ' +
    'told ask asked asking question questions answer answers answered write wrote written writing explain explained explaining show shows showed find found change ' +
    'changed add added remove removed fix fixed create created work works worked working look looks looking looked needed keep kept call called mean means meant ' +
    'feel felt claude can will shall first second third last next again two three four five six seven eight nine ten good great better best here there instead ' +
    'part parts example examples based following below above give provide provided include includes including different same another other thing okay sure').split(/\s+/));

  const TITLE_STOP = new Set(('help request assistance overview guide explanation explaining understanding understand analysis analyzing tips ideas idea creating ' +
    'writing fixing issue issues problem problems solution solutions answer answers step steps question questions discussion conversation chat untitled summary ' +
    'summarizing information info details detail basic basics simple quick general introduction intro calculating calculation calculations completing completion ' +
    'complete checking check improving improve improvement improvements options choosing finding converting conversion comparison comparing format formatting ' +
    'formatted requests task tasks guidance strategies strategy approach approaches methods method process generation generating generate considerations exploring ' +
    'explore request vs and with for the of to in on a an how what why from into your my about using use between best new simple part').split(/\s+/));

  const STUDY_RE = /\b(exam|exams|quiz|quizzes|test|tests|homework|hw|study|studying|lab|labs|prelab|prelabs|postlab|postlabs|assignment|assignments|midterm|midterms|final|finals|lecture|course|class|chapter|textbook|practice|worksheet|notes|syllabus|ap|ib|calculus|physics|chemistry|biology|algebra|geometry|statistics|proof|theorem|equation|equations)\b/i;
  const WRITE_RE = /\b(essay|email|emails|letter|draft|drafting|rewrite|rewriting|resume|cv|story|poem|post|caption|edit|editing|proofread|proofreading|blog|speech|bio|statement|article|script|toast|newsletter|copy|message|reply|outline|summary)\b/i;

  const TYPES = {
    builder: { name: 'Builder', desc: 'You came to make things. Scripts, apps, fixes: Claude was your pair programmer, minus the coffee breaks.', aura: ['#2340ff', '#8fd0ff', '#fff5e4'] },
    scholar: { name: 'Scholar', desc: 'Problem sets, labs and study guides. Claude was the study partner who never left the library.', aura: ['#ffd43b', '#ff5b3a', '#0f1024'] },
    wordsmith: { name: 'Wordsmith', desc: 'Drafts, rewrites and the perfect email. You went back and forth until every sentence landed.', aura: ['#ff9ad5', '#2340ff', '#0f1024'] },
    diver: { name: 'Deep Diver', desc: "You don't do small talk. Your chats ran long, and you kept pulling the thread until it made sense.", aura: ['#1b2a8f', '#ff9ad5', '#fff5e4'] },
    sprinter: { name: 'Sprinter', desc: 'Quiet stretches, then huge bursts. When something was due, you and Claude went all in.', aura: ['#ff5b3a', '#ffd43b', '#0f1024'] },
    regular: { name: 'Regular', desc: 'Day after day, you showed up. Claude was part of your routine, like a morning coffee.', aura: ['#ff8a1f', '#fff5e4', '#0f1024'] },
    curious: { name: 'Curious Mind', desc: 'Question after question. You wanted the how and the why, not just the what.', aura: ['#b9a7ff', '#ffd43b', '#0f1024'] }
  };
  CW.TYPES = TYPES;

  function timeType(peak) {
    if (peak <= 4) return { key: 'midnight', name: 'Midnight Oil Burner', short: 'Midnight', line: 'When everyone else was asleep, you were deep in a chat.' };
    if (peak <= 8) return { key: 'early', name: 'Early Bird', short: 'Early Bird', line: 'You did your best thinking before most alarms went off.' };
    if (peak <= 16) return { key: 'day', name: 'Day Shifter', short: 'Daylight', line: 'You kept it civilized. Most of your chats happened in daylight.' };
    if (peak <= 20) return { key: 'golden', name: 'Golden Hour Thinker', short: 'Golden Hour', line: 'Evenings were when you sat down to figure things out.' };
    return { key: 'night', name: 'Night Owl', short: 'Night Owl', line: 'Things picked up when the sun went down.' };
  }

  // Count each token once per document, remember the most common spelling, merge plurals.
  function rankTokens(docs, stop, minLen) {
    const count = new Map(), spell = new Map();
    for (const toks of docs) {
      const seen = new Set();
      for (const raw of toks) {
        const k = raw.toLowerCase();
        if (seen.has(k) || stop.has(k)) continue;
        if (k.length < minLen && raw !== raw.toUpperCase()) continue;
        if (k.length < 2) continue;
        seen.add(k);
        count.set(k, (count.get(k) || 0) + 1);
        let sp = spell.get(k);
        if (!sp) spell.set(k, sp = new Map());
        sp.set(raw, (sp.get(raw) || 0) + 1);
      }
    }
    for (const k of [...count.keys()]) {
      let base = null;
      if (k.endsWith('ies') && count.has(k.slice(0, -3) + 'y')) base = k.slice(0, -3) + 'y';
      else if (k.endsWith('es') && count.has(k.slice(0, -2)) && /(s|x|z|ch|sh)es$/.test(k)) base = k.slice(0, -2);
      else if (k.endsWith('s') && !k.endsWith('ss') && k.length > 3 && count.has(k.slice(0, -1))) base = k.slice(0, -1);
      if (base) { count.set(base, count.get(base) + count.get(k)); count.delete(k); }
    }
    const display = k => {
      const sp = spell.get(k);
      let best = k, bn = -1;
      if (sp) for (const [s, n] of sp) if (n > bn || (n === bn && s !== s.toLowerCase())) { best = s; bn = n; }
      if (best === best.toLowerCase()) best = U.titleCase(best);
      return best;
    };
    return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, n]) => ({ key: k, word: display(k), n }));
  }

  function titleTokens(title) {
    const toks = (title.match(/\p{L}[\p{L}\p{N}+#'’.-]*/gu) || []).map(t => t.replace(/[.'’-]+$/, ''));
    if (/(^|[\s(/])C(?=[\s,):/]|$)/.test(title)) toks.push('C');
    if (/(^|[\s(/])R(?=[\s,):/]|$)/.test(title)) toks.push('R');
    return toks.filter(Boolean);
  }

  function textTokens(text) {
    const clean = text.replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' ');
    return (clean.match(/\p{L}[\p{L}'’]*/gu) || []).map(t => t.replace(/['’]s$/i, '').replace(/['’]+$/, ''));
  }

  function computeStats(data, year, opts) {
    opts = opts || {};
    const now = new Date();
    const todayDk = U.dayKey(now.getFullYear(), now.getMonth(), now.getDate());
    const isCurrent = year === now.getFullYear();
    const yearStart = U.dayKey(year, 0, 1);
    const yearDays = U.dayKey(year + 1, 0, 1) - yearStart;
    const daysSoFar = isCurrent ? U.clamp(todayDk - yearStart + 1, 1, yearDays) : yearDays;

    const S = {
      year, isCurrent, userName: data.userName || '', demo: !!opts.demo,
      chats: 0, humanMsgs: 0, aiMsgs: 0, youWords: 0, aiWords: 0,
      monthMsgs: new Array(12).fill(0), hourMsgs: new Array(24).fill(0), dowMsgs: new Array(7).fill(0),
      chatMonths: [], dayMsgs: new Map(), todayDk, yearStart, yearDays, daysSoFar,
      questions: 0, please: 0, thanks: 0, files: 0, codeBlocks: 0, codeChats: 0,
      phrases: new Array(CW.PHRASES.length).fill(0)
    };

    const dayChats = new Map();
    const langs = new Map(), tools = new Map(), emoji = new Map(), exts = new Map();
    const titleDocs = [], wordDocs = [];
    const chatSizes = [];
    let first = null, latest = null, longest = null, lateNight = null;
    let studyN = 0, writeN = 0, seconds = 0;

    for (const c of data.convs) {
      const ms = c.msgs.filter(m => m.y === year);
      if (!ms.length) continue;
      S.chats++;
      S.chatMonths.push(ms[0].mo);
      titleDocs.push(titleTokens(c.title));
      if (STUDY_RE.test(c.title)) studyN++;
      if (WRITE_RE.test(c.title)) writeN++;
      chatSizes.push({ title: c.title, n: ms.length, dk: ms[0].dk });
      let hasCode = false;
      let prevT = null;
      for (const m of ms) {
        if (prevT !== null) { const gap = (m.t - prevT) / 1000; seconds += gap <= 1800 ? gap : 60; } else seconds += 60;
        prevT = m.t;
        if (m.h) {
          S.humanMsgs++;
          S.youWords += m.w;
          S.monthMsgs[m.mo]++;
          S.hourMsgs[m.hr]++;
          S.dowMsgs[m.dw]++;
          S.dayMsgs.set(m.dk, (S.dayMsgs.get(m.dk) || 0) + 1);
          let dc = dayChats.get(m.dk);
          if (!dc) dayChats.set(m.dk, dc = new Map());
          dc.set(c.title, (dc.get(c.title) || 0) + 1);
          if (m.q) S.questions++;
          if (m.pl) S.please++;
          if (m.th) S.thanks++;
          if (m.em) for (const e of m.em) emoji.set(e, (emoji.get(e) || 0) + 1);
          if (m.f) { S.files += m.f; for (const x of m.fx) exts.set(x, (exts.get(x) || 0) + 1); }
          if (!first || m.t < first.t) first = { t: m.t, dk: m.dk, hr: m.hr, mn: m.mn, title: c.title, text: m.text };
          if (!latest || m.t > latest.t) latest = { t: m.t, dk: m.dk, title: c.title };
          if (!longest || m.w > longest.w) longest = { w: m.w, dk: m.dk, title: c.title };
          if (m.hr < 5) {
            const score = m.hr * 60 + m.mn;
            if (!lateNight || score > lateNight.score) lateNight = { score, hr: m.hr, mn: m.mn, dk: m.dk, title: c.title };
          }
          if (m.text && m.len <= 1500) wordDocs.push(textTokens(m.text));
        } else {
          S.aiMsgs++;
          S.aiWords += m.w;
          if (m.cb) { S.codeBlocks += m.cb; hasCode = true; }
          if (m.cl) for (const l of m.cl) langs.set(l, (langs.get(l) || 0) + 1);
          if (m.ph) for (const p of m.ph) S.phrases[p]++;
          if (m.tl) for (const t of m.tl) tools.set(t, (tools.get(t) || 0) + 1);
        }
      }
      if (hasCode) S.codeChats++;
    }

    if (!S.chats || !S.humanMsgs) return null;

    // Calendar
    S.activeDays = S.dayMsgs.size;
    S.activePct = Math.round(100 * S.activeDays / S.daysSoFar);
    const days = [...S.dayMsgs.keys()].sort((a, b) => a - b);
    let best = 0, bestStart = days[0], run = 0, runStart = days[0], prev = null;
    for (const d of days) {
      if (prev !== null && d === prev + 1) run++; else { run = 1; runStart = d; }
      if (run > best) { best = run; bestStart = runStart; }
      prev = d;
    }
    S.streak = { len: best, start: bestStart, end: bestStart + best - 1 };
    S.dayMax = Math.max(...S.dayMsgs.values());

    // Busiest day
    let bd = days[0];
    for (const d of days) if (S.dayMsgs.get(d) > S.dayMsgs.get(bd)) bd = d;
    const bdc = [...dayChats.get(bd).entries()].sort((a, b) => b[1] - a[1]);
    S.busiest = { dk: bd, n: S.dayMsgs.get(bd), chats: bdc.length, titles: bdc.slice(0, 3).map(x => x[0]) };

    // Months
    S.chatMonths.sort((a, b) => a - b);
    let bigM = 0;
    for (let m = 1; m < 12; m++) if (S.monthMsgs[m] > S.monthMsgs[bigM]) bigM = m;
    const lastMonth = isCurrent ? now.getMonth() : 11;
    let quietM = -1;
    for (let m = 0; m <= lastMonth; m++) if (S.monthMsgs[m] > 0 && (quietM < 0 || S.monthMsgs[m] < S.monthMsgs[quietM])) quietM = m;
    S.bigMonth = bigM; S.quietMonth = quietM === bigM ? -1 : quietM; S.lastMonth = lastMonth;

    // Clock
    let peak = 0;
    for (let h = 1; h < 24; h++) if (S.hourMsgs[h] > S.hourMsgs[peak]) peak = h;
    let smooth = 0, smoothBest = -1;
    for (let h = 0; h < 24; h++) {
      const v = S.hourMsgs[(h + 23) % 24] + 2 * S.hourMsgs[h] + S.hourMsgs[(h + 1) % 24];
      if (v > smoothBest) { smoothBest = v; smooth = h; }
    }
    S.peakHour = peak;
    S.timeType = timeType(smooth);
    let night = 0;
    for (const h of [22, 23, 0, 1, 2, 3, 4]) night += S.hourMsgs[h];
    S.nightPct = Math.round(100 * night / S.humanMsgs);
    let fav = 0;
    for (let d = 1; d < 7; d++) if (S.dowMsgs[d] > S.dowMsgs[fav]) fav = d;
    S.favDay = fav;
    S.lateNight = lateNight;

    S.first = first;
    S.latest = latest;
    S.longest = longest;
    S.hours = Math.max(1, Math.round(seconds / 3600));

    // Topics and words
    S.topics = rankTokens(titleDocs, new Set([...STOP, ...TITLE_STOP]), 3).filter(t => t.n >= 2).slice(0, 5);
    if (S.topics.length < 3) S.topics = rankTokens(titleDocs, new Set([...STOP, ...TITLE_STOP]), 3).slice(0, 5);
    S.words = rankTokens(wordDocs, STOP, 3).filter(t => t.n >= 2).slice(0, 14);
    S.topChats = chatSizes.sort((a, b) => b.n - a.n).slice(0, 5);

    S.langs = [...langs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    S.tools = [...tools.entries()].sort((a, b) => b[1] - a[1]);
    S.emoji = [...emoji.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    S.exts = [...exts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);

    // Personality
    const avgLen = (S.humanMsgs + S.aiMsgs) / S.chats;
    const sortedDays = [...S.dayMsgs.values()].sort((a, b) => b - a);
    const topN = Math.max(1, Math.ceil(sortedDays.length * 0.1));
    const burst = sortedDays.slice(0, topN).reduce((a, b) => a + b, 0) / S.humanMsgs;
    const spanStart = days[0], spanEnd = isCurrent ? todayDk : Math.max(days[days.length - 1], spanStart);
    const span = Math.max(30, spanEnd - spanStart + 1);
    const scores = {
      builder: U.clamp((S.codeChats / S.chats) / 0.35, 0, 1.2),
      scholar: U.clamp((studyN / S.chats) / 0.3, 0, 1.2),
      wordsmith: U.clamp((writeN / S.chats) / 0.25, 0, 1.2),
      diver: U.clamp((avgLen - 6) / 22, 0, 1.2),
      sprinter: U.clamp((burst - 0.25) / 0.35, 0, 1.2),
      regular: U.clamp((S.activeDays / span) / 0.6, 0, 1.2),
      curious: U.clamp((S.questions / S.humanMsgs - 0.25) / 0.45, 0, 1.2)
    };
    const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    const top3 = ranked.slice(0, 3);
    const sum = top3.reduce((a, [, v]) => a + Math.max(v, 0.05), 0);
    const kind = ranked[0][0];
    const T = TYPES[kind];
    let pcts = top3.map(([k, v]) => ({ key: k, name: TYPES[k].name, pct: Math.round(100 * Math.max(v, 0.05) / sum) }));
    const drift = 100 - pcts.reduce((a, p) => a + p.pct, 0);
    pcts[0].pct += drift;
    S.persona = { kind, title: 'The ' + S.timeType.short + ' ' + T.name, typeName: T.name, desc: T.desc, aura: T.aura, traits: pcts };

    // Soundtrack, derived from the stats
    const mode = (smooth <= 4 || smooth >= 21) ? 'aeolian' : smooth >= 17 ? 'dorian' : smooth <= 9 ? 'lydian' : 'mixolydian';
    const pace = S.humanMsgs / Math.max(1, S.activeDays);
    const progs = { builder: [0, 3, 5, 4], scholar: [0, 5, 2, 6], wordsmith: [5, 3, 0, 4], diver: [0, 5, 3, 4], sprinter: [0, 2, 5, 4], regular: [0, 4, 5, 3], curious: [0, 3, 1, 4] };
    const topic = S.topics[0] ? S.topics[0].word : (S.words[0] ? S.words[0].word : 'Everything');
    const seed = U.hash([S.chats, S.humanMsgs, topic, year, S.persona.title].join('|'));
    const r = U.rng(seed);
    const templates = ['{T} at {H}', '{T} Season', 'Notes on {T}', '{T} After Hours', 'Still Thinking About {T}'];
    const tpl = templates[Math.floor(r() * (S.timeType.key === 'night' || S.timeType.key === 'midnight' ? 5 : 3))];
    const root = 40 + ((smooth * 7) % 12);
    S.song = {
      seed, mode, root, prog: progs[kind],
      bpm: Math.round(90 + Math.min(38, pace * 1.3)),
      title: tpl.replace('{T}', topic).replace('{H}', U.hourLabel(peak)),
      pace: Math.round(pace)
    };
    const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
    const MODE = { aeolian: 'minor', dorian: 'Dorian', ionian: 'major', lydian: 'Lydian', mixolydian: 'Mixolydian' };
    S.song.key = NOTE[root % 12] + ' ' + MODE[mode];
    return S;
  }

  // Years that have messages, newest first, with how many chats each has.
  function yearsIn(data) {
    const m = new Map();
    for (const c of data.convs) {
      const ys = new Set(c.msgs.map(x => x.y));
      for (const y of ys) m.set(y, (m.get(y) || 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[0] - a[0]);
  }

  CW.computeStats = computeStats;
  CW.yearsIn = yearsIn;
})(window.CW);
