/* Wires the landing page, file loading, the year picker and the story together. */
(function (CW) {
  'use strict';
  const U = CW.U;
  const $ = s => document.querySelector(s);
  const st = { data: null, years: [], year: null, demo: false, story: null };

  function show(view) {
    $('#panel-drop').hidden = view !== 'drop';
    $('#panel-loading').hidden = view !== 'loading';
    $('#panel-ready').hidden = view !== 'ready';
  }

  function setProgress(msg, frac) {
    $('#load-msg').textContent = msg;
    const bar = $('#load-bar');
    bar.classList.toggle('indet', frac == null);
    if (frac != null) bar.style.setProperty('--p', U.clamp(frac, 0, 1).toFixed(3));
  }

  function showError(msg) {
    show('drop');
    const e = $('#drop-err');
    e.textContent = msg;
    e.hidden = false;
  }

  async function loadFiles(files) {
    if (!files || !files.length) return;
    $('#drop-err').hidden = true;
    show('loading');
    setProgress('Opening your export…', null);
    try {
      const input = await CW.readInput([...files], setProgress);
      const all = [].concat(...input.lists);
      const convs = await CW.normalize(all, f => setProgress('Reading your chats… ' + Math.round(f * 100) + '%', f));
      if (!convs.length) throw new Error('Your export has no chats with messages in it yet.');
      ready({ convs, userName: input.userName }, false);
    } catch (e) {
      console.error(e);
      showError(e && e.message ? e.message : 'Something went wrong reading that file.');
    }
  }

  async function loadDemo() {
    $('#drop-err').hidden = true;
    show('loading');
    setProgress('Making up a year for Alex…', null);
    await U.tick();
    const raw = CW.makeDemo(new Date().getFullYear());
    const convs = await CW.normalize(raw.conversations, f => setProgress('Reading demo chats… ' + Math.round(f * 100) + '%', f));
    ready({ convs, userName: 'Alex' }, true);
  }

  function ready(data, demo) {
    st.data = data;
    st.demo = demo;
    st.years = CW.yearsIn(data);
    const cur = new Date().getFullYear();
    st.year = st.years.some(([y]) => y === cur) ? cur : st.years[0][0];
    const ys = st.years.map(([y]) => y);
    const span = ys.length > 1 ? `from ${Math.min(...ys)} to ${Math.max(...ys)}` : `from ${ys[0]}`;
    const hello = demo ? 'Demo data: a made-up year for a fictional user named Alex. ' : (data.userName ? `Hi ${U.esc(data.userName)}! ` : '');
    $('#found').innerHTML = `${hello}Found <b>${U.n(data.convs.length)} chats</b> ${span}.`;
    renderYears();
    show('ready');
    $('#play').focus();
  }

  function renderYears() {
    $('#years').innerHTML = st.years.map(([y, c]) =>
      `<button class="chip${y === st.year ? ' on' : ''}" role="radio" aria-checked="${y === st.year}" data-year="${y}">${y}<small>${U.n(c)} ${U.plural(c, 'chat')}</small></button>`
    ).join('');
    $('#play-label').textContent = st.demo ? `Play Alex’s ${st.year} Wrapped` : `Play my ${st.year} Wrapped`;
  }

  function play() {
    if (st.story) return;
    const S = CW.computeStats(st.data, st.year, { demo: st.demo });
    if (!S) { showError(`No messages from you in ${st.year}. Try another year.`); show('ready'); return; }
    let music = null;
    if ($('#sound').checked) {
      music = new CW.Soundtrack(S.song);
      if (!music.start()) music = null;
    }
    try { localStorage.setItem('cw-sound', $('#sound').checked ? '1' : '0'); } catch (e) { /* optional */ }
    const card = CW.share.render(S);
    const root = $('#story');
    root.hidden = false;
    document.body.classList.add('playing');
    $('#landing').inert = true;
    st.story = new CW.Story(root, {
      slides: CW.buildSlides(S), music, year: S.year, demo: st.demo,
      makeMusic: () => new CW.Soundtrack(S.song),
      mountSummary: (el, story) => mountSummary(el, story, S, card),
      onClose: () => {
        root.hidden = true;
        document.body.classList.remove('playing');
        $('#landing').inert = false;
        st.story = null;
        $('#play').focus();
      }
    });
    st.story.start();
    CW.current = st.story; // handy for debugging in the console
  }

  function flash(b, txt) {
    const o = b.textContent;
    b.textContent = txt;
    setTimeout(() => { b.textContent = o; }, 1600);
  }

  async function mountSummary(el, story, S, cardP) {
    const img = el.querySelector('.card-prev img'), wait = el.querySelector('.wait');
    const share = el.querySelector('[data-act=share]');
    let card = null, file = null;
    try { card = await cardP; } catch (e) { wait.textContent = 'This browser could not draw the card.'; }
    if (!el.isConnected) return;
    if (card) { img.src = card.url; img.hidden = false; wait.hidden = true; }
    const fileName = `claude-wrapped-${S.year}.png`;
    try {
      if (card && card.blob && navigator.canShare) {
        file = new File([card.blob], fileName, { type: 'image/png' });
        share.hidden = !navigator.canShare({ files: [file] });
      }
    } catch (e) { share.hidden = true; }
    el.querySelector('.acts').addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'save' && card) {
        const a = document.createElement('a');
        a.href = card.url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else if (act === 'share' && file) {
        try { await navigator.share({ files: [file], title: 'My Claude Wrapped', text: 'Make yours: ' + CW.SITE }); } catch (err) { /* cancelled */ }
      } else if (act === 'copy') {
        try { await navigator.clipboard.writeText(CW.share.text(S)); flash(b, 'Copied'); } catch (err) { flash(b, 'Copy was blocked'); }
      } else if (act === 'replay') {
        story.go(0, -1);
      }
    });
  }

  // Dropping a whole unzipped folder works too: walk it for the export files.
  async function filesFromDrop(dt) {
    const entries = [...(dt.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (!entries.some(e => e.isDirectory)) return [...dt.files];
    const out = [];
    async function walk(entry, depth) {
      if (entry.isFile) {
        if (/\.zip$/i.test(entry.name) || /^conversations.*\.json$/i.test(entry.name) || /^users?\.json$/i.test(entry.name)) {
          out.push(await new Promise((res, rej) => entry.file(res, rej)));
        }
      } else if (entry.isDirectory && depth < 3) {
        const reader = entry.createReader();
        let batch;
        do {
          batch = await new Promise((res, rej) => reader.readEntries(res, rej));
          for (const e of batch) await walk(e, depth + 1);
        } while (batch.length);
      }
    }
    for (const e of entries) await walk(e, 0);
    return out;
  }

  function init() {
    const dz = $('#drop');
    const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
    let depth = 0;
    document.addEventListener('dragenter', e => { if (!hasFiles(e) || st.story) return; e.preventDefault(); depth++; dz.classList.add('over'); });
    document.addEventListener('dragover', e => { if (!hasFiles(e) || st.story) return; e.preventDefault(); });
    document.addEventListener('dragleave', e => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) dz.classList.remove('over'); });
    document.addEventListener('drop', e => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      dz.classList.remove('over');
      if (st.story) return;
      filesFromDrop(e.dataTransfer).then(loadFiles, err => showError(err.message));
    });
    $('#file').addEventListener('change', e => { loadFiles(e.target.files); e.target.value = ''; });
    $('#pick').addEventListener('click', () => $('#file').click());
    $('#demo').addEventListener('click', loadDemo);
    $('#years').addEventListener('click', e => {
      const b = e.target.closest('[data-year]');
      if (!b) return;
      st.year = +b.dataset.year;
      renderYears();
      const on = $('#years .on');
      if (on) on.focus();
    });
    $('#years').addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const i = st.years.findIndex(([y]) => y === st.year);
      const j = U.clamp(i + (e.key === 'ArrowRight' ? 1 : -1), 0, st.years.length - 1);
      st.year = st.years[j][0];
      renderYears();
      $('#years .on').focus();
    });
    $('#play').addEventListener('click', play);
    $('#again').addEventListener('click', () => show('drop'));
    try { if (localStorage.getItem('cw-sound') === '0') $('#sound').checked = false; } catch (e) { /* optional */ }
    if (location.hash === '#demo') loadDemo();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window.CW);
