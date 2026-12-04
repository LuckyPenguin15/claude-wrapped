/* Made-up demo data for a fictional user, in the same shape as a real Claude export.
   It lets people (and tests) try the whole story without uploading anything. */
(function (CW) {
  'use strict';
  const U = CW.U;

  const SNIPPETS = {
    python: "for row in rows:\n    total = total + row['amount']\nprint(total)",
    javascript: 'useEffect(() => {\n  setCount(count + 1);\n});',
    sql: 'SELECT month, SUM(total)\nFROM orders\nGROUP BY month;'
  };

  const TOPICS = [
    { w: 9, kind: 'code', lang: 'python', titles: ['Python script to sort my photos', 'Python budget tracker bug', 'Fixing a Python KeyError', 'Python scraper for apartment listings', 'Speeding up a slow Python loop', 'Python CSV cleanup script', 'Python unit tests for my budget app'] },
    { w: 6, kind: 'code', lang: 'javascript', titles: ['React form validation', 'React useEffect running twice', 'React state not updating', 'Deploying my React portfolio'] },
    { w: 3, kind: 'code', lang: 'sql', titles: ['SQL query for monthly totals', 'SQL join returning duplicates', 'Indexing a slow SQL table'] },
    { w: 6, kind: 'study', titles: ['Calculus integration by parts', 'Calculus series convergence tests', 'Calculus exam practice problems', 'Related rates in calculus'] },
    { w: 4, kind: 'study', titles: ['Organic chemistry mechanisms review', 'Chemistry lab report on titration', 'Stoichiometry practice set'] },
    { w: 3, kind: 'study', titles: ['Spanish subjunctive practice', 'Spanish essay feedback'] },
    { w: 5, kind: 'write', titles: ['Cover letter for a design internship', 'Rewriting my resume summary', 'Email to my landlord about the heater', 'Toast for my sister’s wedding', 'Personal statement draft'] },
    { w: 4, kind: 'life', titles: ['Sourdough starter not rising', 'Sourdough hydration ratios', 'Sourdough schedule for a busy weekend'] },
    { w: 3, kind: 'life', titles: ['Lisbon itinerary for five days', 'Lisbon food neighborhoods', 'Packing list for Lisbon'] },
    { w: 3, kind: 'life', titles: ['Half marathon training plan', 'Half marathon fueling', 'Running form and sore shins'] },
    { w: 2, kind: 'fun', titles: ['Villain backstory for my tabletop campaign', 'Tabletop session recap', 'Names for a road trip playlist'] }
  ];

  const ASKS = {
    code: ['can you help me fix this? it keeps crashing', "here's my code:\n```{lang}\n{snip}\n```\nwhy is this so slow?", 'ok that worked!! thanks', 'wait, what does that line actually do?',
      'can you add error handling too pls', "you're right, I forgot to save the file 😅", "what's the cleanest way to test this?", 'it works now, thank you 🙏'],
    study: ['can you explain this step by step?', 'is my answer right? I got 4.2', 'make me 5 practice problems like this pls', 'thank you!! that makes so much more sense',
      'why does the sign flip here?', 'quiz me on this before my exam', 'ok one more question'],
    write: ['can you make this sound less stiff?', 'shorter please', 'perfect, thank you', 'try a warmer version?', "can you fix the grammar without changing my voice?"],
    life: ['what am I doing wrong?', 'any tips?', 'thanks! super helpful', 'lol ok that makes sense', 'what would you do?', 'can you make it a checklist?'],
    fun: ['give me 10 more ideas', 'make it weirder', 'haha love it 😂', 'ok now make the villain sympathetic']
  };

  const SENTENCES = ['The key idea is to break the problem into smaller pieces.', 'Start with the simplest version that works, then improve it.',
    'Here is what is happening under the hood.', 'This usually comes down to one small detail.', 'Once that clicks, the rest follows naturally.',
    'It helps to check each step against a quick example.', 'A common mistake is to change two things at once.', 'Try it with a small input first so you can see each step.',
    'There are a couple of ways to do this, and the first one is simpler.', 'If you want, we can go one level deeper.', 'Notice how each step only depends on the one before it.',
    'That gives you something you can reuse later.', 'Keep the version that is easiest to read.', 'The trade-off is a little more setup now for less work later.'];
  const OPENERS = ['Great question! ', "You're absolutely right, I missed that. ", 'Good catch. ', 'Let me walk through it. ', 'Happy to help. ', 'Certainly! ', '', '', '', '', ''];
  const CLOSERS = ['', '', '', ' Hope this helps!', ' Want me to keep going?'];
  const HOURS = [6, 4, 3, 1.2, 0.5, 0.3, 0.5, 1, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 6, 7, 8, 9, 10, 9];

  CW.makeDemo = function (year) {
    const r = U.rng(424242 + year);
    const pick = a => a[Math.floor(r() * a.length)];
    const weighted = (items, wf) => {
      const tot = items.reduce((a, x) => a + wf(x), 0);
      let k = r() * tot;
      for (const x of items) { k -= wf(x); if (k <= 0) return x; }
      return items[items.length - 1];
    };
    const hourIdx = HOURS.map((w, h) => h);
    const now = new Date();
    let id = 0;
    const convs = [];

    function addConv(date, hour, topic, size) {
      const t0 = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, Math.floor(r() * 60), Math.floor(r() * 60)).getTime();
      if (t0 > now.getTime()) return;
      const title = pick(topic.titles);
      const pairs = size || 1 + Math.floor(Math.pow(r(), 1.8) * 14);
      const msgs = [];
      let t = t0;
      for (let p = 0; p < pairs; p++) {
        let ask = pick(ASKS[topic.kind]);
        if (topic.lang) ask = ask.replace('{lang}', topic.lang).replace('{snip}', SNIPPETS[topic.lang]);
        const human = { uuid: 'm' + (++id), text: ask, content: [{ type: 'text', text: ask }], sender: 'human', created_at: new Date(t).toISOString(), attachments: [], files: [] };
        if (p === 0 && r() < 0.2) {
          if (topic.kind === 'study') human.attachments.push({ file_name: 'homework_' + (1 + Math.floor(r() * 9)) + '.pdf', file_type: 'application/pdf' });
          else if (topic.kind === 'code') human.files.push({ file_name: 'screenshot.png' });
          else if (topic.kind === 'write') human.attachments.push({ file_name: 'draft.docx' });
        }
        msgs.push(human);
        t += (10 + r() * 50) * 1000;
        let body = pick(OPENERS);
        const nS = 3 + Math.floor(r() * 7);
        for (let s = 0; s < nS; s++) body += (s && s % 3 === 0 ? '\n\n' : s ? ' ' : '') + pick(SENTENCES);
        if (topic.lang && r() < 0.6) body += '\n\n```' + topic.lang + '\n' + SNIPPETS[topic.lang] + '\n```';
        body += pick(CLOSERS);
        const content = [{ type: 'text', text: body }];
        if (topic.kind === 'code' && r() < 0.25) content.unshift({ type: 'tool_use', name: r() < 0.5 ? 'repl' : 'artifacts', input: { command: 'create' } });
        if (topic.kind === 'life' && r() < 0.35) content.unshift({ type: 'tool_use', name: 'web_search', input: { query: title } });
        if (topic.kind === 'study' && r() < 0.1) content.unshift({ type: 'tool_use', name: 'web_search', input: { query: title } });
        msgs.push({ uuid: 'm' + (++id), text: body, content, sender: 'assistant', created_at: new Date(t).toISOString(), attachments: [], files: [] });
        t += (40 + r() * 360) * 1000;
      }
      convs.push({ uuid: 'demo-' + (++id), name: title, created_at: new Date(t0).toISOString(), updated_at: new Date(t).toISOString(), chat_messages: msgs });
    }

    function fill(y, scale) {
      const MW = [3, 4, 5, 5, 4, 3, 3, 5, 8, 9, 10, 9];
      for (let m = 0; m < 12; m++) {
        const k = Math.round(MW[m] * scale * (0.8 + r() * 0.4));
        const dim = new Date(y, m + 1, 0).getDate();
        for (let j = 0; j < k; j++) addConv(new Date(y, m, 1 + Math.floor(r() * dim)), weighted(hourIdx, h => HOURS[h]), weighted(TOPICS, x => x.w));
      }
    }

    fill(year, 3.2);
    fill(year - 1, 1.1);
    // A streak in October and one very busy day in November
    for (let d = 0; d < 19; d++) addConv(new Date(year, 9, 4 + d), weighted(hourIdx, h => HOURS[h]), weighted(TOPICS, x => x.w));
    for (let j = 0; j < 7; j++) addConv(new Date(year, 10, 12), 13 + j, weighted(TOPICS, x => x.w), 4 + Math.floor(r() * 6));
    // A few marathon chats
    for (let j = 0; j < 5; j++) addConv(new Date(year, 2 + j * 2, 9 + j), 21, TOPICS[j % 4], 22 + Math.floor(r() * 18));

    return { conversations: convs, users: [{ uuid: 'demo-user', full_name: 'Alex Rivera', email_address: 'alex@example.com' }] };
  };
})(window.CW);
