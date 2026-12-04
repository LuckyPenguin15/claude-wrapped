/* Reads a Claude data export (the .zip from Settings > Privacy > Export data, or the
   conversations.json inside it) and turns every message into a small record of features.
   Everything happens in this browser tab. */
(function (CW) {
  'use strict';
  const U = CW.U;

  // Things Claude says a lot. Index order matters: stats.js reads them by position.
  CW.PHRASES = ["You're absolutely right", 'Great question', 'Good catch', 'Happy to help', 'I apologize', 'Let me', 'Hope this helps', 'Certainly', 'Delve'];
  const PHRASE_RE = /(you(?:'|’)?re absolutely right|you are absolutely right)|(great question)|(good catch)|(happy to help)|(i apologi[sz]e)|(\blet me\b)|(hope this helps)|(\bcertainly\b)|(\bdelv(?:e|es|ed|ing)\b)/gi;

  const FENCE_RE = /^[ \t]*```+[ \t]*([^\s`]*)/gm;
  const PLEASE_RE = /\b(please|pls|plz|plez)\b/i;
  const THANKS_RE = /\b(thanks|thank you|thank u|thankyou|thanku|thx|tysm|tyvm|ty)\b/i;
  const EMOJI_RE = /\p{Extended_Pictographic}/gu;

  const LANGS = {
    py: 'Python', python: 'Python', python3: 'Python', ipython: 'Python', js: 'JavaScript', javascript: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', node: 'JavaScript',
    ts: 'TypeScript', typescript: 'TypeScript', tsx: 'TypeScript', java: 'Java', c: 'C', h: 'C', cpp: 'C++', 'c++': 'C++', cc: 'C++', hpp: 'C++', cs: 'C#', csharp: 'C#', 'c#': 'C#',
    go: 'Go', golang: 'Go', rs: 'Rust', rust: 'Rust', rb: 'Ruby', ruby: 'Ruby', php: 'PHP', swift: 'Swift', kt: 'Kotlin', kotlin: 'Kotlin', scala: 'Scala', r: 'R',
    matlab: 'MATLAB', octave: 'MATLAB', sql: 'SQL', mysql: 'SQL', postgresql: 'SQL', postgres: 'SQL', sqlite: 'SQL', plsql: 'SQL', html: 'HTML', xml: 'XML', svg: 'SVG',
    css: 'CSS', scss: 'CSS', sass: 'CSS', less: 'CSS', bash: 'Shell', sh: 'Shell', shell: 'Shell', zsh: 'Shell', console: 'Shell', terminal: 'Shell', powershell: 'PowerShell',
    ps1: 'PowerShell', bat: 'Batch', cmd: 'Batch', json: 'JSON', jsonc: 'JSON', yaml: 'YAML', yml: 'YAML', toml: 'TOML', ini: 'INI', md: 'Markdown', markdown: 'Markdown',
    tex: 'LaTeX', latex: 'LaTeX', verilog: 'Verilog', v: 'Verilog', systemverilog: 'Verilog', sv: 'Verilog', vhdl: 'VHDL', lua: 'Lua', luau: 'Luau', dart: 'Dart',
    haskell: 'Haskell', hs: 'Haskell', elixir: 'Elixir', ex: 'Elixir', clojure: 'Clojure', perl: 'Perl', asm: 'Assembly', assembly: 'Assembly', nasm: 'Assembly',
    arduino: 'Arduino', ino: 'Arduino', vue: 'Vue', svelte: 'Svelte', dockerfile: 'Dockerfile', docker: 'Dockerfile', makefile: 'Makefile', graphql: 'GraphQL',
    solidity: 'Solidity', sol: 'Solidity', julia: 'Julia', jl: 'Julia', fortran: 'Fortran', cobol: 'COBOL', prolog: 'Prolog', ocaml: 'OCaml', fsharp: 'F#', zig: 'Zig',
    mermaid: 'Mermaid', regex: 'Regex', csv: 'CSV', gdscript: 'GDScript', glsl: 'GLSL', hlsl: 'HLSL', processing: 'Processing', apex: 'Apex', vba: 'VBA', vb: 'VBA'
  };

  function countWords(s) {
    let n = 0, inW = false;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c === 32 || c === 10 || c === 9 || c === 13 || c === 160) inW = false;
      else if (!inW) { inW = true; n++; }
    }
    return n;
  }

  function fileExt(f) {
    const name = String(f.file_name || f.name || f.filename || '');
    const dot = name.lastIndexOf('.');
    let e = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
    if (!e && f.file_type) e = String(f.file_type).split('/').pop().toLowerCase();
    if (e === 'jpeg') e = 'jpg';
    if (e === 'plain') e = 'txt';
    return e && e.length <= 6 ? e : 'file';
  }

  function isEmoji(ch) {
    const cp = ch.codePointAt(0);
    return cp >= 0x1F000 || (cp >= 0x2600 && cp <= 0x27BF) || (cp >= 0x2B00 && cp <= 0x2BFF);
  }

  function normMsg(m, conv) {
    if (!m || typeof m !== 'object') return null;
    const who = m.sender || m.role || (m.author && m.author.role);
    const human = who === 'human' || who === 'user';
    if (!human && who !== 'assistant') return null;
    let t = NaN;
    for (const c of [m.created_at, m.timestamp, m.updated_at, conv.created_at]) {
      if (c) { t = Date.parse(c); if (isFinite(t)) break; }
    }
    if (!isFinite(t)) return null;

    let text = '';
    let tools = null;
    if (Array.isArray(m.content) && m.content.length) {
      const parts = [];
      for (const b of m.content) {
        if (!b || typeof b !== 'object') continue;
        if (b.type === 'text' && typeof b.text === 'string') parts.push(b.text);
        else if (b.type === 'tool_use' && !human) {
          let name = String(b.name || 'tool');
          if (name === 'artifacts' && b.input && b.input.command && b.input.command !== 'create') name = 'artifact_edit';
          (tools || (tools = [])).push(name);
        }
      }
      text = parts.join('\n');
    }
    if (!text && typeof m.text === 'string') text = m.text;
    if (!text && typeof m.content === 'string') text = m.content;

    const dt = new Date(t);
    const y = dt.getFullYear(), mo = dt.getMonth();
    const o = {
      h: human, t, y, mo,
      hr: dt.getHours(), mn: dt.getMinutes(), dw: dt.getDay(),
      dk: U.dayKey(y, mo, dt.getDate()),
      w: countWords(text)
    };

    if (human) {
      const files = [].concat(m.attachments || [], m.files || [], m.files_v2 || []).filter(Boolean);
      if (files.length) { o.f = files.length; o.fx = files.map(fileExt); }
      o.len = text.length;
      o.text = text.length > 2400 ? text.slice(0, 2400) : text;
      if (text.indexOf('?') >= 0) o.q = 1;
      if (PLEASE_RE.test(text)) o.pl = 1;
      if (THANKS_RE.test(text)) o.th = 1;
      const em = text.match(EMOJI_RE);
      if (em) { const keep = em.filter(isEmoji); if (keep.length) o.em = keep; }
    } else {
      if (text.indexOf('```') >= 0) {
        let inside = false, blocks = 0, langs = null, mm;
        FENCE_RE.lastIndex = 0;
        while ((mm = FENCE_RE.exec(text))) {
          if (!inside) {
            inside = true; blocks++;
            const tag = (mm[1] || '').toLowerCase();
            const lang = LANGS[tag];
            if (lang) (langs || (langs = [])).push(lang);
          } else inside = false;
        }
        if (blocks) { o.cb = blocks; if (langs) o.cl = langs; }
      }
      PHRASE_RE.lastIndex = 0;
      let pm;
      while ((pm = PHRASE_RE.exec(text))) {
        for (let g = 1; g < pm.length; g++) if (pm[g]) { (o.ph || (o.ph = [])).push(g - 1); break; }
      }
      if (tools) o.tl = tools;
    }
    return o;
  }

  async function normalize(list, onProgress) {
    const convs = [];
    const seen = new Set();
    const total = list.length;
    for (let i = 0; i < total; i++) {
      const c = list[i];
      if (!c || typeof c !== 'object') continue;
      const id = c.uuid || c.id || 'c' + i;
      if (seen.has(id)) continue;
      seen.add(id);
      const raw = Array.isArray(c.chat_messages) ? c.chat_messages : Array.isArray(c.messages) ? c.messages : [];
      const msgs = [];
      for (const m of raw) { const x = normMsg(m, c); if (x) msgs.push(x); }
      if (!msgs.length) continue;
      msgs.sort((a, b) => a.t - b.t);
      const title = String(c.name || c.title || '').replace(/\s+/g, ' ').trim() || 'Untitled chat';
      convs.push({ id, title, msgs });
      if (i % 80 === 79) { if (onProgress) onProgress((i + 1) / total); await U.tick(); }
    }
    if (onProgress) onProgress(1);
    return convs;
  }

  function parseJSONBytes(bytes) {
    let s = new TextDecoder().decode(bytes);
    if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
    return JSON.parse(s);
  }

  function firstName(users) {
    const u = Array.isArray(users) ? users[0] : users;
    const full = u && (u.full_name || u.name || u.display_name);
    return full ? String(full).trim().split(/\s+/)[0] : '';
  }

  function classify(json, out) {
    let arr = Array.isArray(json) ? json : (json && Array.isArray(json.conversations) ? json.conversations : null);
    if (!arr) {
      if (json && (json.full_name || json.email_address)) { out.userName = out.userName || firstName(json); return; }
      throw new Error("That JSON file doesn't look like a Claude export.");
    }
    if (!arr.length) return;
    const sample = arr.find(x => x && typeof x === 'object') || {};
    if (sample.mapping) throw new Error('That looks like a ChatGPT export. This tool reads Claude exports: in Claude, go to Settings > Privacy > Export data.');
    if (sample.full_name || sample.email_address) { out.userName = out.userName || firstName(arr); return; }
    if (!('chat_messages' in sample) && !('messages' in sample)) throw new Error("That JSON file doesn't look like a Claude export.");
    out.lists.push(arr);
  }

  const mb = n => (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' MB';

  // files: File[] (zip and/or json). progress(message, fraction|null)
  async function readInput(files, progress) {
    const out = { lists: [], userName: '' };
    for (const f of files) {
      const head = new Uint8Array(await f.slice(0, 4).arrayBuffer());
      const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
      if (isZip) {
        progress('Opening ' + f.name, null);
        const z = await CW.readZip(f);
        const usable = z.entries.filter(e => !/(^|\/)(__MACOSX|\.)/.test(e.name));
        const convEntries = usable.filter(e => /(^|\/)conversations[^/]*\.json$/i.test(e.name));
        const userEntry = usable.find(e => /(^|\/)users?\.json$/i.test(e.name));
        if (!convEntries.length) throw new Error("Couldn't find conversations.json in that .zip. Make sure it's the export Claude emailed you.");
        for (const e of convEntries) {
          const bytes = await z.read(e, (got, total) => progress('Unzipping your chats… ' + mb(got), total ? got / total : null));
          progress('Reading ' + mb(bytes.length) + ' of chats…', null);
          await U.tick();
          classify(parseJSONBytes(bytes), out);
        }
        if (userEntry) { try { out.userName = firstName(parseJSONBytes(await z.read(userEntry))); } catch (e) { /* the name is optional */ } }
      } else {
        progress('Reading ' + f.name + ' (' + mb(f.size) + ')…', null);
        await U.tick();
        const bytes = new Uint8Array(await f.arrayBuffer());
        try {
          let json;
          try { json = parseJSONBytes(bytes); } catch (e) { throw new Error(f.name + " isn't a .zip or a JSON file this tool can read."); }
          classify(json, out);
        } catch (e) {
          // With several files (say, a whole unzipped export), skip the ones that aren't chats.
          if (files.length === 1) throw e;
          out.skipped = e;
        }
      }
    }
    if (!out.lists.length) throw (out.skipped || new Error("No conversations found. Drop the .zip Claude emailed you, or the conversations.json inside it."));
    return out;
  }

  CW.readInput = readInput;
  CW.normalize = normalize;
  CW.countWords = countWords;
})(window.CW);
