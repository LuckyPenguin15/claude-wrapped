// Node test runner: loads the browser scripts into a fake window and checks the parser and stats.
// Usage: node tests/run.js [path/to/export.zip]
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

global.window = global;
const root = path.join(__dirname, '..', 'js');
for (const f of ['util.js', 'zip.js', 'parse.js', 'stats.js', 'demo.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
}
const CW = global.CW;

(async () => {
  const year = new Date().getFullYear();

  // 1. Demo export -> normalize -> stats
  const demo = CW.makeDemo(year);
  const convs = await CW.normalize(demo.conversations);
  assert(convs.length > 100, 'demo should have many chats');
  const S = CW.computeStats({ convs, userName: 'Alex' }, year, { demo: true });
  assert(S, 'stats for the current year');
  assert(S.chats > 50 && S.humanMsgs > S.chats, 'counts look sane');
  assert(S.streak.len >= 19, 'demo streak of at least 19 days, got ' + S.streak.len);
  assert(S.activeDays <= S.daysSoFar, 'active days within the year');
  assert(S.topics.length >= 3, 'has topics');
  assert(S.topChats[0].n >= S.topChats[S.topChats.length - 1].n, 'top chats sorted');
  assert(S.codeBlocks > 0 && S.langs.length > 0, 'code stats');
  assert(S.phrases.some(x => x > 0), 'catchphrases counted');
  assert(S.persona.title.startsWith('The '), 'persona title');
  assert(S.persona.traits.reduce((a, t) => a + t.pct, 0) === 100, 'trait percentages add up to 100');
  assert(S.song.bpm >= 90 && S.song.bpm <= 128, 'tempo in range');
  assert(CW.yearsIn({ convs }).length === 2, 'two demo years');
  console.log('demo ok:', JSON.stringify({ chats: S.chats, msgs: S.humanMsgs, days: S.activeDays, streak: S.streak.len, persona: S.persona.title, topics: S.topics.map(t => t.word + ':' + t.n), song: S.song.title + ' / ' + S.song.key + ' / ' + S.song.bpm, words: S.words.slice(0, 6).map(w => w.word), tools: S.tools, langs: S.langs, peak: S.peakHour, time: S.timeType.name, hours: S.hours }));

  // 2. Older-style messages with only `text`, newer ones with only `content` blocks, and junk
  const odd = [{
    uuid: 'x', name: '', created_at: year + '-03-01T10:00:00Z', chat_messages: [
      { sender: 'human', text: 'Please fix my C code? thanks', created_at: year + '-03-01T10:00:00Z' },
      { sender: 'assistant', text: '', content: [{ type: 'tool_use', name: 'artifacts', input: { command: 'create' } }, { type: 'text', text: "You're absolutely right.\n```c\nint main(){}\n```" }], created_at: year + '-03-01T10:00:30Z' },
      { sender: 'system', text: 'ignored' },
      null,
      { sender: 'human', content: [{ type: 'text', text: '🎉🎉 ok' }], created_at: 'not a date' }
    ]
  }];
  const oc = await CW.normalize(odd);
  assert.strictEqual(oc[0].title, 'Untitled chat');
  assert.strictEqual(oc[0].msgs.length, 3, 'bad dates fall back to the chat date; system and null are skipped');
  const [h, emo] = oc[0].msgs.filter(m => m.h);
  assert(h.q && h.pl && h.th, 'question, please, thanks detected');
  const a = oc[0].msgs.find(m => !m.h);
  assert.deepStrictEqual(a.cl, ['C']);
  assert.deepStrictEqual(a.tl, ['artifacts']);
  assert.deepStrictEqual(a.ph, [0]);
  assert.deepStrictEqual(emo.em, ['🎉', '🎉']);

  // 3. Real zip round trip (built by Python's zipfile, deflate), via File + DecompressionStream
  const zipPath = process.argv[2];
  if (zipPath) {
    const file = new File([fs.readFileSync(zipPath)], path.basename(zipPath));
    const input = await CW.readInput([file], () => {});
    assert.strictEqual(input.userName, 'Alex');
    const zc = await CW.normalize([].concat(...input.lists));
    assert.strictEqual(zc.length, convs.length, 'zip gives the same chats as the in-memory demo');
    console.log('zip ok:', zc.length, 'chats from', zipPath);
  }

  // 4. A ChatGPT export is rejected with a helpful message
  const gpt = new File([JSON.stringify([{ title: 'x', mapping: {} }])], 'conversations.json');
  await assert.rejects(CW.readInput([gpt], () => {}), /ChatGPT/);

  console.log('all tests passed');
})().catch(e => { console.error(e); process.exit(1); });
