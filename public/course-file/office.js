/* Course File Evaluation — reads and writes Excel files, writes Word files.
   No library and no network: Office files are zipped XML, and the browser can zip and unzip by itself. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Office = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const enc = new TextEncoder(), HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const x = s => String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const un = s => s.replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))
    .replace(/_x000D_/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

  // ── Zip ────────────────────────────────────────────────────────────────
  let table = null;
  function crc(b) {
    if (!table) { table = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; } }
    let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0;
  }
  const pump = async (b, stream) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(stream)).arrayBuffer());
  async function zip(files) {
    const out = [], dir = []; let at = 0;
    for (const f of files) {
      const name = enc.encode(f.name), raw = typeof f.data === 'string' ? enc.encode(f.data) : f.data, sum = crc(raw);
      let body = raw, how = 0;
      if (!/\.png$/.test(f.name) && typeof CompressionStream !== 'undefined') { try { body = await pump(raw, new CompressionStream('deflate-raw')); how = 8; } catch (e) { body = raw; } }
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, how, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, sum, true); h.setUint32(18, body.length, true); h.setUint32(22, raw.length, true); h.setUint16(26, name.length, true);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, how, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, sum, true); c.setUint32(20, body.length, true); c.setUint32(24, raw.length, true); c.setUint16(28, name.length, true); c.setUint32(42, at, true);
      out.push(new Uint8Array(h.buffer), name, body); dir.push(new Uint8Array(c.buffer), name); at += 30 + name.length + body.length;
    }
    const size = dir.reduce((s, b) => s + b.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
    const all = [...out, ...dir, new Uint8Array(e.buffer)], res = new Uint8Array(all.reduce((s, b) => s + b.length, 0)); let p = 0;
    all.forEach(b => { res.set(b, p); p += b.length; }); return res;
  }
  // Opens the listing only; each part is unpacked when asked for, and never beyond a sane size
  function unzip(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let e = bytes.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('not-zip');
    const parts = new Map(), n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true);
    for (let i = 0; i < n; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('not-zip');
      const nl = v.getUint16(p + 28, true), name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nl));
      parts.set(name, { how: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) });
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return { has: k => parts.has(k), names: [...parts.keys()], async text(k) {
      const f = parts.get(k); if (!f) return '';
      if (f.full > 60e6) throw new Error('too-big');
      const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), b = bytes.slice(s, s + f.size);
      return new TextDecoder().decode(f.how === 0 ? b : await pump(b, new DecompressionStream('deflate-raw')));
    } };
  }

  // ── Excel: reading. Returns [{ name, rows: [[value]] }] with numbers as numbers ──
  const colNo = s => { let n = 0; for (const c of s) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  const colName = n => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const attr = (tag, k) => { const m = new RegExp('(?:^|\\s)' + k + '="([^"]*)"').exec(tag); return m ? un(m[1]) : ''; };
  const texts = s => un([...s.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m => m[1]).join(''));
  async function readXlsx(bytes) {
    const z = unzip(bytes); if (!z.has('xl/workbook.xml')) throw new Error('not-xlsx');
    const rels = {}; for (const m of (await z.text('xl/_rels/workbook.xml.rels')).matchAll(/<(?:\w+:)?Relationship\s([^>]*)>/g)) rels[attr(m[1], 'Id')] = attr(m[1], 'Target').replace(/^\/?(xl\/)?/, 'xl/');
    const shared = [...(await z.text('xl/sharedStrings.xml')).matchAll(/<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m => texts(m[1])), out = [];
    for (const m of (await z.text('xl/workbook.xml')).matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)) {
      const file = rels[attr(m[1], 'r:id')]; if (!file || !/worksheets\//.test(file)) continue;
      const rows = []; let r = -1;
      for (const w of (await z.text(file)).matchAll(/<(?:\w+:)?row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
        const no = attr(w[1] || '', 'r'); r = no ? +no - 1 : r + 1; if (r > 5000) break;
        const row = rows[r] = []; let c = -1;
        for (const k of (w[2] || '').matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
          const ref = /^[A-Z]+/.exec(attr(k[1] || '', 'r')), t = attr(k[1] || '', 't'), b = k[2] || ''; c = ref ? colNo(ref[0]) : c + 1;
          if (c > 700) continue;
          if (t === 'inlineStr') { row[c] = texts(b); continue; }
          const v = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(b); if (!v) continue;
          row[c] = t === 's' ? shared[+v[1]] || '' : t === 'str' || t === 'e' ? un(v[1]) : t === 'b' ? v[1] === '1' : +v[1];
        }
      }
      out.push({ name: attr(m[1], 'name'), rows: Array.from(rows, a => Array.from(a || [], q => q === undefined ? '' : q)) });
    }
    return out;
  }
  function readCsv(str) {
    str = str.replace(/^\ufeff/, ''); const first = str.split(/\r?\n/).slice(0, 8).join('\n'), n = c => first.split(c).length;
    const sep = [['\t', n('\t')], [';', n(';')], [',', n(',')]].sort((a, b) => b[1] - a[1])[0][0], rows = [[]]; let cell = '', q = false;
    for (let i = 0; i < str.length; i++) {
      const c = str[i];
      if (q) { if (c === '"') { if (str[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"' && cell === '') q = true;
      else if (c === sep) { rows[rows.length - 1].push(cell); cell = ''; }
      else if (c === '\n') { rows[rows.length - 1].push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
      else cell += c;
    }
    rows[rows.length - 1].push(cell); return rows;
  }

  // ── Excel: writing one sheet ───────────────────────────────────────────
  // cell: { v, f, s }  s = style name.   sheet: { name, cols, rows, heights, merges, freeze, rules }
  const FILLS = ['', 'FF0A2342', 'FFDBE7F6', 'FFF5F8FC', 'FFFDF1D3'], STY = {
    plain: [0, 0, 0, 'left', 0], title: [2, 0, 0, 'left', 0], hint: [3, 0, 0, 'left', 0], group: [1, 1, 1, 'center', 0], head: [4, 2, 1, 'center', 0], headl: [4, 2, 1, 'left', 0],
    max: [5, 4, 1, 'center', 0], maxl: [5, 4, 1, 'left', 0], text: [0, 0, 1, 'left', 0], id: [0, 0, 1, 'left', 49], grade: [0, 0, 1, 'center', 0], calc: [4, 3, 1, 'center', 0], no: [3, 3, 1, 'center', 0],
  };
  const SK = Object.keys(STY);
  async function writeXlsx(s) {
    const styles = HEAD + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="6">'
      + [['11', 'FF13233A', 0], ['11', 'FFFFFFFF', 1], ['14', 'FF0A2342', 1], ['10', 'FF56677E', 0], ['11', 'FF0F3160', 1], ['11', 'FF6B4600', 0]].map(f => `<font>${f[2] ? '<b/>' : ''}<sz val="${f[0]}"/><color rgb="${f[1]}"/><name val="Calibri"/><family val="2"/></font>`).join('')
      + '</fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' + FILLS.slice(1).map(c => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('') + '</fills>'
      + '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>' + ['left', 'right', 'top', 'bottom'].map(k => `<${k} style="thin"><color rgb="FFB7C3D3"/></${k}>`).join('') + '<diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + SK.length + '">'
      + SK.map(k => { const a = STY[k]; return `<xf numFmtId="${a[4]}" fontId="${a[0]}" fillId="${a[1] ? a[1] + 1 : 0}" borderId="${a[2]}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${a[3]}" vertical="center"${/^head|group/.test(k) ? ' wrapText="1"' : ''}/></xf>`; }).join('')
      + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    const rows = s.rows.map((r, i) => `<row r="${i + 1}"${s.heights && s.heights[i] ? ` ht="${s.heights[i]}" customHeight="1"` : ''}>` + r.map((c, k) => {
      if (!c) return ''; const at = `r="${colName(k)}${i + 1}" s="${SK.indexOf(c.s || 'plain')}"`;
      if (c.f) return `<c ${at}${c.t ? ' t="str"' : ''}><f>${x(c.f)}</f>${c.v === undefined ? '' : `<v>${x(c.v)}</v>`}</c>`;
      if (c.v === undefined || c.v === null || c.v === '') return `<c ${at}/>`;
      return typeof c.v === 'number' ? `<c ${at}><v>${c.v}</v></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${x(c.v)}</t></is></c>`;
    }).join('') + '</row>').join('');
    const fz = s.freeze, sheet = HEAD + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0">'
      + (fz ? `<pane xSplit="${fz[0]}" ySplit="${fz[1]}" topLeftCell="${colName(fz[0])}${fz[1] + 1}" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="${colName(fz[0])}${fz[1] + 1}" sqref="${colName(fz[0])}${fz[1] + 1}"/>` : '')
      + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18" customHeight="1"/><cols>' + s.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + `</cols><sheetData>${rows}</sheetData>`
      + (s.merges && s.merges.length ? `<mergeCells count="${s.merges.length}">${s.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '')
      + (s.rules && s.rules.length ? `<dataValidations count="${s.rules.length}">${s.rules.map(r => `<dataValidation type="decimal" allowBlank="1" showErrorMessage="1" errorStyle="warning" errorTitle="Check this grade" error="${x(r.say)}" sqref="${r.at}"><formula1>0</formula1><formula2>${x(r.max)}</formula2></dataValidation>`).join('')}</dataValidations>` : '')
      + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>';
    const ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml.', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    return zip([
      { name: '[Content_Types].xml', data: HEAD + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${ct}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}styles+xml"/></Types>` },
      { name: '_rels/.rels', data: HEAD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { name: 'xl/workbook.xml', data: HEAD + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets><sheet name="${x(s.name)}" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: HEAD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>` },
      { name: 'xl/styles.xml', data: styles }, { name: 'xl/worksheets/sheet1.xml', data: sheet },
    ]);
  }

  // ── Word: writing the report's blocks (see report.js) ──────────────────
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const run = r => { if (typeof r === 'string') r = { t: r };
    const p = (r.b ? '<w:b/><w:bCs/>' : '') + (r.i ? '<w:i/><w:iCs/>' : '') + (r.color ? `<w:color w:val="${r.color}"/>` : '') + (r.sz ? `<w:sz w:val="${r.sz * 2}"/><w:szCs w:val="${r.sz * 2}"/>` : '');
    return `<w:r>${p ? `<w:rPr>${p}</w:rPr>` : ''}` + String(r.t).split('\n').map((t, i) => (i ? '<w:br/>' : '') + `<w:t xml:space="preserve">${x(t)}</w:t>`).join('') + '</w:r>'; };
  const para = (runs, o) => { o = o || {}; const p = (o.style ? `<w:pStyle w:val="${o.style}"/>` : '') + (o.keep ? '<w:keepNext/>' : '') + (o.together ? '<w:keepLines/>' : '') + (o.num ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${o.num}"/></w:numPr>` : '')
      + (o.before !== undefined || o.after !== undefined || o.line ? `<w:spacing${o.before !== undefined ? ` w:before="${o.before * 20}"` : ''}${o.after !== undefined ? ` w:after="${o.after * 20}"` : ''}${o.line ? ` w:line="${o.line}" w:lineRule="auto"` : ''}/>` : '') + (o.al ? `<w:jc w:val="${o.al}"/>` : '');
    return `<w:p>${p ? `<w:pPr>${p}</w:pPr>` : ''}${[].concat(runs === undefined ? [] : runs).map(run).join('')}</w:p>`; };
  let pics = 0;
  const image = (rid, w, h, alt, o) => { const cx = Math.round(w * 360000), cy = Math.round(h * 360000), n = ++pics;
    return para([], o).replace('</w:p>', `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}" descr="${x(alt)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${rid}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`); };
  function tableXml(t) {
    const WIDTH = 9638, all = t.cols.reduce((a, b) => a + b, 0), g = t.cols.map(c => Math.round(c / all * WIDTH * (t.width || 1)));
    const hold = {}; // columns covered by a cell from the row above
    const line = t.line || 'B9CFEB', bd = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="${line}"/>`).join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="${g.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${bd}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${g.map(v => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>`
      + t.rows.map((r, ri) => { let c = 0, s = '', k = 0;
        while (c < g.length) {
          if (hold[c] && hold[c].left > 0) { const h = hold[c]; h.left--; s += `<w:tc><w:tcPr><w:tcW w:w="${h.w}" w:type="dxa"/>${h.cs > 1 ? `<w:gridSpan w:val="${h.cs}"/>` : ''}<w:vMerge/>${h.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${h.fill}"/>` : ''}</w:tcPr>${para([], { style: 'Cell' })}</w:tc>`; c += h.cs; continue; }
          const q = r[k++]; if (!q) { c++; continue; }
          const cs = q.cs || 1, w = g.slice(c, c + cs).reduce((a, b) => a + b, 0);
          if (q.rs > 1) hold[c] = { left: q.rs - 1, w, cs, fill: q.fill };
          const tight = ri < t.rows.length - 1 && ((t.keep && t.keep[ri]) || ri < (t.head || 0) || (q.rs || 1) > 1 || t.pair);
          s += `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${cs > 1 ? `<w:gridSpan w:val="${cs}"/>` : ''}${q.rs > 1 ? '<w:vMerge w:val="restart"/>' : ''}${q.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${q.fill}"/>` : ''}<w:vAlign w:val="${q.top || q.list ? 'top' : 'center'}"/></w:tcPr>`
            + [].concat(q.list || q.lines || [q.r === undefined ? '' : q.r]).map(l => para([].concat(l).map(z => { z = typeof z === 'string' ? { t: z } : z; return Object.assign({ b: q.b, color: q.color, sz: q.sz }, z); }), { style: 'Cell', al: q.al, num: q.list ? 1 : undefined, after: q.list ? 2 : undefined, keep: tight && !(t.pair && ri >= (t.head || 0) && (ri - (t.head || 0)) % 2) })).join('') + '</w:tc>';
          c += cs;
        }
        return `<w:tr><w:trPr><w:cantSplit/>${ri < (t.head || 0) ? '<w:tblHeader/>' : ''}</w:trPr>${s}</w:tr>`; }).join('') + '</w:tbl>';
  }
  // doc: { title, author, header, blocks, png: {key: Uint8Array} }
  async function writeDocx(doc) {
    pics = 0; const rid = {}, keys = Object.keys(doc.png); keys.forEach((k, i) => { rid[k] = 'rId' + (10 + i); });
    const body = doc.blocks.map(b => {
      if (b.k === 'break') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      if (b.k === 'gap') return para([], { after: b.pt, before: 0 });
      if (b.k === 'h1') return para(b.t, { style: 'Heading1' }).replace('<w:pStyle w:val="Heading1"/>', '<w:pStyle w:val="Heading1"/>' + (b.page ? '<w:pageBreakBefore/>' : ''));
      if (b.k === 'h2') return para(b.t, { style: 'Heading2' });
      if (b.k === 'p') return para(b.r, { al: b.al, keep: b.keep, before: b.before, after: b.after });
      if (b.k === 'list') return b.items.map(t => para(t, { num: 1, after: 3 })).join('');
      if (b.k === 'table') return tableXml(b) + para([], { after: b.after === undefined ? 6 : b.after, before: 0, line: 120 });
      if (b.k === 'img') return image(rid[b.key], b.w, b.h, b.alt, { al: 'center', keep: !!b.caption, after: 4, before: b.before || 0 }) + (b.caption ? para(b.caption, { style: 'Caption', al: 'center' }) : '');
      if (b.k === 'line') return para(b.r, { al: b.al, before: b.before, after: b.after });
      if (b.k === 'rule') return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="18" w:space="1" w:color="D4A72C"/></w:pBdr><w:spacing w:before="0" w:after="' + (b.after || 0) * 20 + '"/><w:ind w:left="3400" w:right="3400"/></w:pPr></w:p>';
      return '';
    }).join('');
    const st = (id, name, base, p, r, next) => `<w:style w:type="paragraph" w:styleId="${id}"${/Heading|Caption|Normal|Title|header|footer/.test(name) ? '' : ' w:customStyle="1"'}${id === 'Normal' ? ' w:default="1"' : ''}><w:name w:val="${name}"/>${base ? `<w:basedOn w:val="${base}"/>` : ''}${next ? `<w:next w:val="${next}"/>` : ''}<w:qFormat/><w:pPr>${p}</w:pPr><w:rPr>${r}</w:rPr></w:style>`;
    const styles = HEAD + `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
      + st('Normal', 'Normal', '', '', '<w:color w:val="13233A"/>') + st('Heading1', 'heading 1', 'Normal', '<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="3" w:color="0A2342"/></w:pBdr><w:spacing w:before="320" w:after="140"/><w:outlineLvl w:val="0"/>', '<w:b/><w:color w:val="0A2342"/><w:sz w:val="28"/><w:szCs w:val="28"/>', 'Normal')
      + st('Heading2', 'heading 2', 'Normal', '<w:keepNext/><w:spacing w:before="220" w:after="80"/><w:outlineLvl w:val="1"/>', '<w:b/><w:color w:val="1A56A8"/><w:sz w:val="24"/><w:szCs w:val="24"/>', 'Normal')
      + st('Caption', 'caption', 'Normal', '<w:spacing w:before="0" w:after="200"/>', '<w:b/><w:color w:val="3B4C63"/><w:sz w:val="20"/><w:szCs w:val="20"/>') + st('Cell', 'Table Cell', 'Normal', '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>', '<w:sz w:val="20"/><w:szCs w:val="20"/>') + '</w:styles>';
    const num = HEAD + `<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="454" w:hanging="284"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
    const small = '<w:rPr><w:color w:val="56677E"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>', fld = c => `<w:r>${small}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${small}<w:instrText xml:space="preserve"> ${c} </w:instrText></w:r><w:r>${small}<w:fldChar w:fldCharType="separate"/></w:r><w:r>${small}<w:t>1</w:t></w:r><w:r>${small}<w:fldChar w:fldCharType="end"/></w:r>`;
    const foot = HEAD + `<w:ftr ${W}><w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="6" w:color="B9CFEB"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="9638"/></w:tabs><w:spacing w:after="0"/></w:pPr><w:r>${small}<w:t xml:space="preserve">${x(doc.header)}</w:t></w:r><w:r>${small}<w:tab/><w:t xml:space="preserve">Page </w:t></w:r>${fld('PAGE')}<w:r>${small}<w:t xml:space="preserve"> of </w:t></w:r>${fld('NUMPAGES')}</w:p></w:ftr>`;
    const main = HEAD + `<w:document ${W}><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rId4"/><w:footerReference w:type="first" r:id="rId5"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>${doc.footerOnFirst ? '' : '<w:titlePg/>'}</w:sectPr></w:body></w:document>`;
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', ct = 'application/vnd.openxmlformats-officedocument.wordprocessingml.', now = new Date().toISOString().slice(0, 19) + 'Z';
    return zip([
      { name: '[Content_Types].xml', data: HEAD + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="${ct}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${ct}styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${ct}numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="${ct}footer+xml"/><Override PartName="/word/footer2.xml" ContentType="${ct}footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
      { name: '_rels/.rels', data: HEAD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
      { name: 'docProps/core.xml', data: HEAD + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(doc.title)}</dc:title><dc:creator>${x(doc.author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created></cp:coreProperties>` },
      { name: 'word/document.xml', data: main }, { name: 'word/styles.xml', data: styles }, { name: 'word/numbering.xml', data: num }, { name: 'word/footer1.xml', data: foot },
      { name: 'word/footer2.xml', data: HEAD + `<w:ftr ${W}><w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p></w:ftr>` },
      { name: 'word/_rels/document.xml.rels', data: HEAD + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${rel}/numbering" Target="numbering.xml"/><Relationship Id="rId4" Type="${rel}/footer" Target="footer1.xml"/><Relationship Id="rId5" Type="${rel}/footer" Target="footer2.xml"/>${keys.map((k, i) => `<Relationship Id="${rid[k]}" Type="${rel}/image" Target="media/i${i}.png"/>`).join('')}</Relationships>` },
      ...keys.map((k, i) => ({ name: `word/media/i${i}.png`, data: doc.png[k] })),
    ]);
  }
  return { zip, unzip, readXlsx, readCsv, writeXlsx, writeDocx, colName, colNo };
});
