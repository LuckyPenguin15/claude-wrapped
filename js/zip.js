/* Minimal ZIP reader: walks the central directory and inflates entries with the
   browser's own DecompressionStream. No libraries, nothing leaves the page. */
(function (CW) {
  'use strict';

  const u16 = (dv, o) => dv.getUint16(o, true);
  const u32 = (dv, o) => dv.getUint32(o, true);
  const u64 = (dv, o) => Number(dv.getBigUint64(o, true));

  async function readZip(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

    // End of central directory record: search backwards (it may be followed by a comment).
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
      if (u32(dv, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('That file is not a readable .zip.');

    let count = u16(dv, eocd + 10);
    let cdOff = u32(dv, eocd + 16);

    // ZIP64 archives keep the real values in a second record.
    if (cdOff === 0xffffffff || count === 0xffff) {
      const loc = eocd - 20;
      if (loc >= 0 && u32(dv, loc) === 0x07064b50) {
        const z = u64(dv, loc + 8);
        if (u32(dv, z) === 0x06064b50) { count = u64(dv, z + 32); cdOff = u64(dv, z + 48); }
      }
    }

    const dec = new TextDecoder();
    const entries = [];
    let p = cdOff;
    for (let n = 0; n < count && p + 46 <= buf.length; n++) {
      if (u32(dv, p) !== 0x02014b50) break;
      const method = u16(dv, p + 10);
      let csize = u32(dv, p + 20), usize = u32(dv, p + 24);
      const nlen = u16(dv, p + 28), xlen = u16(dv, p + 30), clen = u16(dv, p + 32);
      let lho = u32(dv, p + 42);
      const name = dec.decode(buf.subarray(p + 46, p + 46 + nlen));
      let x = p + 46 + nlen;
      const xend = x + xlen;
      while (x + 4 <= xend) {
        const id = u16(dv, x), sz = u16(dv, x + 2);
        if (id === 0x0001) {
          let q = x + 4;
          if (usize === 0xffffffff) { usize = u64(dv, q); q += 8; }
          if (csize === 0xffffffff) { csize = u64(dv, q); q += 8; }
          if (lho === 0xffffffff) { lho = u64(dv, q); q += 8; }
        }
        x += 4 + sz;
      }
      if (!name.endsWith('/')) entries.push({ name, method, csize, usize, lho });
      p += 46 + nlen + xlen + clen;
    }

    async function read(entry, onProgress) {
      const o = entry.lho;
      if (u32(dv, o) !== 0x04034b50) throw new Error('The .zip looks damaged. Try unzipping it and dropping conversations.json instead.');
      const start = o + 30 + u16(dv, o + 26) + u16(dv, o + 28);
      const data = buf.subarray(start, start + entry.csize);
      if (entry.method === 0) return data;
      if (entry.method !== 8) throw new Error('This .zip uses a compression method the browser cannot open. Unzip it and drop conversations.json instead.');
      if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unzip files. Unzip the export and drop conversations.json instead.');
      const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      const chunks = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.length;
        if (onProgress) onProgress(got, entry.usize);
      }
      const out = new Uint8Array(got);
      let k = 0;
      for (const c of chunks) { out.set(c, k); k += c.length; }
      return out;
    }

    return { entries, read };
  }

  CW.readZip = readZip;
})(window.CW);
