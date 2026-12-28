// Tabele za razmenu sa dobavljačima: čita Excel (.xlsx) i CSV, pravi .xlsx. Bez dodatnih biblioteka;
// radi i u pregledaču i u Node-u. Barkod u Excelu mora da bude tekst, inače ga Excel prikaže i
// sačuva kao 8,6E+12, pa zato spisak za dobavljača pravimo kao .xlsx, a ne kao CSV.

const MAX_FILE = 25 * 1024 * 1024
const MAX_ROWS = 20000

export class SpreadsheetError extends Error {}

// ---------------------------------------------------------------- CSV

function decodeText(bytes: Uint8Array): string {
  const text = new TextDecoder('utf-8').decode(bytes)
  // stariji Excel snima CSV u windows-1250
  return (text.indexOf('\uFFFD') >= 0 ? new TextDecoder('windows-1250').decode(bytes) : text).replace(/^\uFEFF/, '')
}

export function parseCsv(text: string): string[][] {
  const first = text.split(/\r?\n/).filter((line) => line.trim())[0] || ''
  const count = (sign: string) => first.split(sign).length
  const delimiter = [';', '\t', ','].sort((a, b) => count(b) - count(a))[0]
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const endRow = () => {
    row.push(cell.trim())
    cell = ''
    if (row.some(Boolean)) rows.push(row)
    row = []
  }
  for (let i = 0; i < text.length && rows.length < MAX_ROWS; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = false
    } else if (c === '"' && !cell.trim()) {
      cell = ''
      quoted = true
    } else if (c === delimiter) {
      row.push(cell.trim())
      cell = ''
    } else if (c === '\n') endRow()
    else if (c !== '\r') cell += c
  }
  if (cell || row.length) endRow()
  return rows
}

// ---------------------------------------------------------------- .xlsx, čitanje

interface ZipEntry {
  method: number
  start: number
  size: number
}

function zipEntries(bytes: Uint8Array): Record<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = bytes.length - 22
  const floor = Math.max(0, end - 65535)
  while (end >= floor && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < floor) throw new SpreadsheetError('Fajl nije ispravan Excel (.xlsx).')
  const out: Record<string, ZipEntry> = {}
  let at = view.getUint32(end + 16, true)
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new SpreadsheetError('Excel fajl je oštećen.')
    const nameLength = view.getUint16(at + 28, true)
    const local = view.getUint32(at + 42, true)
    out[decodeText(bytes.subarray(at + 46, at + 46 + nameLength))] = {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      start: local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true),
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return out
}

async function unzipText(bytes: Uint8Array, entry: ZipEntry | undefined): Promise<string> {
  if (!entry) return ''
  const packed = bytes.slice(entry.start, entry.start + entry.size)
  if (entry.method === 0) return decodeText(packed)
  if (entry.method !== 8) throw new SpreadsheetError('Excel fajl koristi nepodržano pakovanje.')
  if (typeof DecompressionStream === 'undefined') throw new SpreadsheetError('Ovaj pregledač ne čita Excel. Sačuvajte tabelu kao CSV.')
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return decodeText(new Uint8Array(await new Response(stream).arrayBuffer()))
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const unescapeXml = (value: string): string =>
  value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== '#') return ENTITIES[code] || whole
    const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
    return isFinite(n) ? String.fromCharCode(n) : whole
  })

function matchAll(text: string, pattern: RegExp, visit: (m: RegExpExecArray) => void): void {
  const re = new RegExp(pattern.source, 'g')
  let m = re.exec(text)
  while (m) {
    visit(m)
    m = re.exec(text)
  }
}

const attribute = (attrs: string, name: string): string => {
  const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)
  return m ? unescapeXml(m[1]) : ''
}

/** Tekst iz <t> delova; izgovor (<rPh>) nije deo teksta. */
function richText(xml: string): string {
  let out = ''
  matchAll(xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), /<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/, (m) => (out += unescapeXml(m[1])))
  return out
}

/** Broj iz Excela: 8.600123456789E12 je barkod, pa ide bez stepena. */
function numberText(value: string): string {
  if (!/e/i.test(value)) return value
  const n = Number(value)
  return isFinite(n) && Math.abs(n) < 1e15 && Math.round(n) === n ? n.toFixed(0) : value
}

function columnIndex(ref: string): number {
  let n = 0
  for (let i = 0; i < ref.length; i++) {
    const c = ref.charCodeAt(i)
    if (c < 65 || c > 90) break
    n = n * 26 + (c - 64)
  }
  return n - 1
}

export async function parseXlsx(bytes: Uint8Array): Promise<string[][]> {
  const zip = zipEntries(bytes)
  const workbook = await unzipText(bytes, zip['xl/workbook.xml'])
  const links = await unzipText(bytes, zip['xl/_rels/workbook.xml.rels'])
  if (!workbook) throw new SpreadsheetError('Fajl nije ispravan Excel (.xlsx).')
  const targets: Record<string, string> = {}
  matchAll(links, /<(?:\w+:)?Relationship\s([^>]*)>/, (m) => {
    const target = attribute(m[1], 'Target')
    targets[attribute(m[1], 'Id')] = target[0] === '/' ? target.slice(1) : `xl/${target}`
  })
  const shared: string[] = []
  matchAll(await unzipText(bytes, zip['xl/sharedStrings.xml']), /<(?:\w+:)?si(?:\s[^>]*)?\/>|<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>/, (m) => {
    shared.push(m[1] ? richText(m[1]) : '')
  })
  const sheets: string[] = []
  matchAll(workbook, /<(?:\w+:)?sheet\s([^>]*)>/, (m) => {
    const path = targets[attribute(m[1], 'r:id') || attribute(m[1], 'id')]
    if (path && zip[path] && !/hidden/i.test(attribute(m[1], 'state'))) sheets.push(path)
  })
  // prvi list koji ima bar dva reda; naslovna strana kataloga često stoji ispred tabele
  for (let s = 0; s < sheets.length; s++) {
    const rows = sheetRows(await unzipText(bytes, zip[sheets[s]]), shared)
    if (rows.length > 1) return rows
  }
  return []
}

function sheetRows(xml: string, shared: string[]): string[][] {
  const rows: string[][] = []
  matchAll(xml, /<(?:\w+:)?row(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?row>/, (rowMatch) => {
    if (rows.length >= MAX_ROWS) return
    const row: string[] = []
    matchAll(rowMatch[1], /<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/, (m) => {
      const attrs = m[1] || ''
      const body = m[2] || ''
      const ref = attribute(attrs, 'r')
      const at = ref ? columnIndex(ref) : row.length
      if (at < 0 || at > 200) return
      while (row.length < at) row.push('')
      const type = attribute(attrs, 't')
      const raw = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body)
      let value = ''
      if (type === 'inlineStr') value = richText(body)
      else if (raw) value = type === 's' ? shared[Number(raw[1])] || '' : type === 'str' ? unescapeXml(raw[1]) : type === 'e' ? '' : numberText(raw[1])
      row[at] = value.trim()
    })
    if (row.some(Boolean)) rows.push(row)
  })
  return rows
}

/** Redovi tabele iz fajla dobavljača. */
export async function readSpreadsheet(file: Blob): Promise<string[][]> {
  if (file.size > MAX_FILE) throw new SpreadsheetError('Fajl je veći od 25 MB. Podelite tabelu na delove.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return parseXlsx(bytes)
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new SpreadsheetError('Stari Excel (.xls) ne može da se pročita. Otvorite ga i sačuvajte kao .xlsx.')
  if (bytes[0] === 0x25 && bytes[1] === 0x50) throw new SpreadsheetError('PDF ne može da se uveze. Tražite od dobavljača Excel ili CSV.')
  return parseCsv(decodeText(bytes))
}

// ---------------------------------------------------------------- .xlsx, pravljenje

const CRC = (() => {
  const table: number[] = []
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table.push(c >>> 0)
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const escapeXml = (value: string): string =>
  value
    // znakovi koje XML ne prima
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

function columnName(index: number): string {
  let n = index + 1
  let out = ''
  while (n > 0) {
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}

/** Jedan list; sve ćelije su tekst, prvi red je podebljan i ostaje na vrhu pri pomeranju. */
export function buildXlsx(title: string, rows: string[][], widths: number[]): Uint8Array {
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const pkg = 'http://schemas.openxmlformats.org/package/2006'
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  const sheet = rows
    .map(
      (row, r) =>
        `<row r="${r + 1}">${row
          .map((value, c) => (value ? `<c r="${columnName(c)}${r + 1}" s="${r ? 1 : 2}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>` : `<c r="${columnName(c)}${r + 1}" s="${r ? 1 : 2}"/>`))
          .join('')}</row>`,
    )
    .join('')
  const files: [string, string][] = [
    [
      '[Content_Types].xml',
      `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`,
    ],
    ['_rels/.rels', `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${escapeXml(title.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    [
      'xl/_rels/workbook.xml.rels',
      `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    ],
    // stil 1 = tekst (format „@”), stil 2 = podebljano zaglavlje
    [
      'xl/styles.xml',
      `<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf numFmtId="49" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="49" fontId="1" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>`,
    ],
    [
      'xl/worksheets/sheet1.xml',
      `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${sheet}</sheetData></worksheet>`,
    ],
  ]

  const encoder = new TextEncoder()
  const parts: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  let centralSize = 0
  files.forEach(([name, xml]) => {
    const nameBytes = encoder.encode(name)
    const data = encoder.encode(head + xml)
    const header = (signature: number, size: number) => {
      const v = new DataView(new ArrayBuffer(size))
      v.setUint32(0, signature, true)
      return v
    }
    const fields = (v: DataView, at: number) => {
      v.setUint16(at, 20, true) // potrebna verzija
      v.setUint16(at + 2, 0x0800, true) // nazivi su UTF-8
      v.setUint16(at + 4, 0, true) // bez pakovanja
      v.setUint32(at + 6, 0x00210000, true) // 1. 1. 1980.
      v.setUint32(at + 10, crc32(data), true)
      v.setUint32(at + 14, data.length, true)
      v.setUint32(at + 18, data.length, true)
      v.setUint16(at + 22, nameBytes.length, true)
    }
    const local = header(0x04034b50, 30)
    fields(local, 4)
    const entry = header(0x02014b50, 46)
    entry.setUint16(4, 20, true)
    fields(entry, 6)
    entry.setUint32(42, offset, true)
    parts.push(new Uint8Array(local.buffer), nameBytes, data)
    central.push(new Uint8Array(entry.buffer), nameBytes)
    offset += 30 + nameBytes.length + data.length
    centralSize += 46 + nameBytes.length
  })
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, centralSize, true)
  end.setUint32(16, offset, true)
  const all = parts.concat(central, [new Uint8Array(end.buffer)])
  const out = new Uint8Array(offset + centralSize + 22)
  let at = 0
  all.forEach((part) => {
    out.set(part, at)
    at += part.length
  })
  return out
}
