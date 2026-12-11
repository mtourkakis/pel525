/* ATP / CPL integrated attestation ωρών: ανάγνωση από ψηφιακό PDF της σχολής ή από κωδικό του Claude.
   Επιστρέφει πεδία με τα ίδια ονόματα που έχει η atp.html (ft_pic, xc_spic, i_fnpt2 …). */
(function (root) {
  let lib = null;
  function load() {
    if (lib) return Promise.resolve(lib);
    if (root.pdfjsLib) { lib = root.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js'; return Promise.resolve(lib); }
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = 'pdf.min.js';
      s.onload = () => { lib = root.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js'; res(lib); };
      s.onerror = () => rej(new Error('pdf.js')); document.head.appendChild(s);
    });
  }
  const TIME = /\b(\d{1,4})[:.](\d{2})\b/;
  const time = s => { const m = TIME.exec(s); return m && +m[2] < 60 ? (+m[1]) + ':' + m[2] : ''; };
  const date = s => { const m = /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})\b/.exec(s); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : ''; };

  /* γραμμές κειμένου (με τη σειρά του εντύπου) → πεδία */
  function parseLines(lines) {
    const o = {}; let s = '';
    const set = (k, v) => { if (v && !o[k]) o[k] = v; };
    const add = (k, v) => { if (!v) return; const [h, m] = v.split(':').map(Number), [h0, m0] = (o[k] || '0:00').split(':').map(Number); const t = h * 60 + m + h0 * 60 + m0; o[k] = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
    for (const raw of lines) {
      const L = raw.replace(/\s+/g, ' ').trim(); if (!L) continue;
      if (/PRE.?ENTRY/i.test(L) && !/Date/i.test(L)) { s = 'pre'; }
      if (/Pre.?Entry\s+Test/i.test(L)) set('pre', date(L));
      if (/THEORETICAL\s+TRAINING/i.test(L)) { s = 'th'; continue; }
      if (/PRACTICAL\s+TRAINING/i.test(L)) { s = 'pr'; continue; }
      if (/Total\s+Flight\s+Time/i.test(L)) { s = '1'; continue; }
      if (/Cross.?Country\s+Flight\s+Time/i.test(L)) { s = '2'; continue; }
      if (/Night\s+Flight\s+Time/i.test(L)) { s = '3'; continue; }
      if (/^\W*\d?\.?\s*Instrument\s+Time/i.test(L)) { s = '4'; continue; }
      if (/^\W*TOTAL\b/i.test(L)) continue;
      const t = time(L), spic = /\bSPIC\b|Student\s+Pilot/i.test(L), pic = !spic && /\bPIC\b|Pilot.in.Command/i.test(L);
      if (s === 'th') {
        if (/ATP/i.test(L) && /Theory/i.test(L)) set('th_atp', t);
        else if (/KSA/i.test(L)) set('th_ksa', t);
        else if (/MCC/i.test(L)) set('th_mcc', t);
        else if (/UPRT/i.test(L)) set('th_uprt', t);
        else if (/PBN/i.test(L)) set('th_pbn', t);
        else if (/Night/i.test(L)) set('th_night', t);
        else if (/SEP/i.test(L)) set('th_sep', t);
        else if (/MEP/i.test(L)) set('th_mep', t);
        continue;
      }
      if (s === '1') {
        if (spic) set('ft_spic', t); else if (pic) set('ft_pic', t);
        else if (/Ground/i.test(L)) set('ft_gnd', t); else if (/Dual/i.test(L)) set('ft_dual', t);
      } else if (s === '2') {
        if (/300\s*N\s*M|540\s*km|X.?Country/i.test(L) && !spic && !pic) {
          set('xc_300', date(L)); const r = /\b[A-Z]{4}(?:\s*[-–—>]\s*[A-Z]{4})+\b/.exec(L); if (r) set('xc_300_r', r[0].replace(/\s+/g, ''));
        } else if (spic) set('xc_spic', t); else if (pic) set('xc_pic', t);
      } else if (s === '3') {
        if (/Solo|take.?offs/i.test(L)) { const n = /#\s*(\d+)\s*T\s*\/?\s*O/i.exec(L) || /No\.?\s*(\d+)/i.exec(L) || /landings\s*:?\s*(\d+)/i.exec(L); if (n) set('n_to', n[1]); }
        const head = L.replace(/\(d\)\s*Solo.*$/i, '');
        if (/cross.?country/i.test(head)) set('n_xc', time(head)); else if (/Dual/i.test(head)) set('n_dual', time(head)); else if (pic) set('n_pic', time(head));
      } else if (s === '4') {
        if (/MCC/i.test(L)) add(/FFS/i.test(L) ? 'i_mcc_ffs' : 'i_mcc_fnpt2', t);
        else if (/FNPT\s*(?:I|1)\b(?!I)/i.test(L)) add('i_fnpt1', t);
        else if (/Ground|FSTD|FNPT|FFS|FTD/i.test(L)) add(/FFS/i.test(L) ? 'i_ffs' : /FTD/i.test(L) ? 'i_ftd2' : 'i_fnpt2', t);
        else if (spic) set('i_spic', t); else if (/Dual/i.test(L)) set('i_dual', t);
      }
    }
    if (o.n_to === undefined) { const n = lines.join(' ').match(/#\s*(\d+)\s*T\s*\/?\s*O/i); if (n) o.n_to = n[1]; }
    Object.keys(o).forEach(k => { if (!o[k]) delete o[k]; });
    return o;
  }

  async function fromPdf(bytes) {
    const pdfjs = await load();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes.slice ? bytes.slice(0) : bytes) }).promise;
    const lines = []; let chars = 0;
    for (let pn = 1; pn <= Math.min(doc.numPages, 4); pn++) {
      const pg = await doc.getPage(pn), H = pg.view[3], tc = await pg.getTextContent();
      const it = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ x: i.transform[4], y: H - i.transform[5], s: i.str }));
      chars += it.reduce((a, i) => a + i.s.length, 0);
      it.sort((a, b) => a.y - b.y || a.x - b.x);
      let row = [], y0 = null;
      const flush = () => { if (row.length) lines.push(row.sort((a, b) => a.x - b.x).map(i => i.s).join(' | ')); row = []; };
      for (const i of it) { if (y0 != null && Math.abs(i.y - y0) > 3) flush(); if (!row.length) y0 = i.y; row.push(i); }
      flush();
    }
    if (chars < 40) { const e = new Error('scan'); e.scan = true; throw e; }
    const o = parseLines(lines);
    if (/ATP\s+Theory|ATP.?\(A\)\s*Integrated|ATPL/i.test(lines.join(' '))) o._course = 'atp';
    return o;
  }
  /* κωδικός του Claude: att=<base64 JSON> (ή fill=) */
  function fromCode(txt) {
    const m = /(?:att|fill)=([A-Za-z0-9_\-+\/=]+)/.exec(txt || ''); if (!m) return null;
    const d = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')))));
    return d.att || d;
  }
  /* παλιές εγγραφές (πριν χωριστούν οι συσκευές) */
  function migrate(o) {
    if (!o) return o;
    if (o.i_fstd && !o.i_fnpt2 && !o.i_ffs && !o.i_ftd2) o.i_fnpt2 = o.i_fstd;
    if (o.i_mcc && !o.i_mcc_ffs && !o.i_mcc_fnpt2) o.i_mcc_fnpt2 = o.i_mcc;
    delete o.i_fstd; delete o.i_mcc; return o;
  }
  root.PELATP = { fromPdf, fromCode, parseLines, migrate };
})(typeof window !== 'undefined' ? window : globalThis);
