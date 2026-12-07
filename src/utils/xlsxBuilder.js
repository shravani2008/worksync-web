// Pure JavaScript OOXML (.xlsx) workbook builder with auto-fitted column widths,
// wrapped text, dynamic row heights, UTF-8 support, and zero external dependencies.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function sanitizeSheetName(name) {
  const cleaned = String(name || 'Report').replace(/[\\/?*[\]:]/g, ' ').trim();
  return (cleaned || 'Report').slice(0, 31);
}

function colIndexToLetter(index) {
  let n = index + 1;
  let col = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col;
}

function estimateLines(text, colWidth) {
  const str = String(text ?? '');
  if (!str) return 1;
  const usable = Math.max(8, Math.floor(colWidth - 3));
  return str.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / usable)), 0);
}

function buildZipStore(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = typeof entry.content === 'string' ? encoder.encode(entry.content) : entry.content;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORE compression
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of localParts) {
    result.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    result.set(part, pos);
    pos += part.length;
  }
  result.set(eocd, pos);
  return result;
}

function buildStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF15803D"/><name val="Calibri"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="8">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" wrapText="1"/>
    </xf>
  </cellXfs>
</styleSheet>`;
}

/**
 * Builds a complete, auto-fitted OOXML .xlsx byte array.
 * @param {{ sheetName: string, title?: string, headers: string[], rows: any[][], numericCols?: number[], totalsRow?: any[] }} options
 * @returns {{ bytes: Uint8Array, columnWidths: number[] }}
 */
export function buildFormattedXlsx({
  sheetName = 'WorkSync Report',
  title = '',
  headers = [],
  rows = [],
  numericCols = [],
  totalsRow = null,
}) {
  const safeSheet = sanitizeSheetName(sheetName);
  const numericSet = new Set(numericCols);
  const colCount = headers.length;

  const allTableRows = [headers, ...rows, ...(totalsRow ? [totalsRow] : [])];

  // Auto-calculate generous column widths so zero cells ever clip or turn into ###
  const columnWidths = headers.map((header, colIdx) => {
    let maxLineLen = String(header ?? '').length;
    for (const row of allTableRows) {
      const cellStr = String(row?.[colIdx] ?? '');
      for (const line of cellStr.split('\n')) {
        if (line.length > maxLineLen) {
          maxLineLen = line.length;
        }
      }
    }
    // Cap super-long text columns at 50 chars and wrap cleanly vertically
    const capped = Math.min(48, maxLineLen);
    return Math.max(13, Math.ceil(capped * 1.18 + 5));
  });

  const colsXml = columnWidths
    .map(
      (width, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`
    )
    .join('');

  const xmlRows = [];
  let rowNum = 1;

  // Optional Title Banner Row (Merged across all columns)
  let mergeXml = '';
  if (title) {
    const endCol = colIndexToLetter(Math.max(0, colCount - 1));
    const titleCells = [];
    for (let c = 0; c < colCount; c++) {
      const ref = `${colIndexToLetter(c)}${rowNum}`;
      if (c === 0) {
        titleCells.push(`<c r="${ref}" t="inlineStr" s="1"><is><t>${escapeXml(title)}</t></is></c>`);
      } else {
        titleCells.push(`<c r="${ref}" s="1"/>`);
      }
    }
    xmlRows.push(`<row r="${rowNum}" ht="30" customHeight="1">${titleCells.join('')}</row>`);
    if (colCount > 1) {
      mergeXml = `<mergeCells count="1"><mergeCell ref="A1:${endCol}1"/></mergeCells>`;
    }
    rowNum++;
  }

  const headerRowNum = rowNum;
  // Header Row
  const headerMaxLines = Math.max(
    1,
    ...headers.map((h, idx) => estimateLines(h, columnWidths[idx]))
  );
  const headerHt = Math.max(28, headerMaxLines * 16 + 10);
  const headerCells = headers
    .map((h, idx) => {
      const ref = `${colIndexToLetter(idx)}${rowNum}`;
      return `<c r="${ref}" t="inlineStr" s="2"><is><t>${escapeXml(h)}</t></is></c>`;
    })
    .join('');
  xmlRows.push(`<row r="${rowNum}" ht="${headerHt}" customHeight="1">${headerCells}</row>`);
  rowNum++;

  // Data Rows
  rows.forEach((row, rIdx) => {
    const isAlt = rIdx % 2 === 1;
    let maxLines = 1;
    const cells = [];

    for (let c = 0; c < colCount; c++) {
      const val = row[c];
      const ref = `${colIndexToLetter(c)}${rowNum}`;
      const isNum = typeof val === 'number' && Number.isFinite(val);
      const isRight = isNum || numericSet.has(c);
      const style = isAlt ? (isRight ? 5 : 4) : (isRight ? 3 : 0);

      maxLines = Math.max(maxLines, estimateLines(val, columnWidths[c]));

      if (isNum) {
        cells.push(`<c r="${ref}" s="${style}"><v>${val}</v></c>`);
      } else {
        cells.push(
          `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${escapeXml(val ?? '')}</t></is></c>`
        );
      }
    }

    const rowHt = Math.max(24, maxLines * 16 + 8);
    xmlRows.push(`<row r="${rowNum}" ht="${rowHt}" customHeight="1">${cells.join('')}</row>`);
    rowNum++;
  });

  // Optional Summary Totals Row
  if (totalsRow) {
    const cells = [];
    for (let c = 0; c < colCount; c++) {
      const val = totalsRow[c];
      const ref = `${colIndexToLetter(c)}${rowNum}`;
      const isNum = typeof val === 'number' && Number.isFinite(val);
      const isRight = isNum || numericSet.has(c);
      const style = isRight ? 7 : 6;
      if (isNum) {
        cells.push(`<c r="${ref}" s="${style}"><v>${val}</v></c>`);
      } else {
        cells.push(
          `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${escapeXml(val ?? '')}</t></is></c>`
        );
      }
    }
    xmlRows.push(`<row r="${rowNum}" ht="28" customHeight="1">${cells.join('')}</row>`);
  }

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="${headerRowNum}" topLeftCell="A${headerRowNum + 1}" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="24" defaultColWidth="16"/>
  <cols>${colsXml}</cols>
  <sheetData>${xmlRows.join('')}</sheetData>
  ${mergeXml}
</worksheet>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(safeSheet)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const bytes = buildZipStore([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: relsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: buildStylesXml() },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ]);

  return { bytes, columnWidths };
}
