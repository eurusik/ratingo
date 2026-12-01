const BYTE_ORDER_MARK = /^\uFEFF/;
const QUOTE = '"';

export type CsvRecord = Record<string, string>;

export interface CsvTable {
  headers: string[];
  records: CsvRecord[];
}

const TAB = '\t';

function delimiterOf(text: string): string {
  let tabs = 0;
  let commas = 0;
  let isQuoted = false;
  for (const char of text) {
    if (char === QUOTE) isQuoted = !isQuoted;
    else if (isQuoted) continue;
    else if (char === '\n') break;
    else if (char === TAB) tabs++;
    else if (char === ',') commas++;
  }
  return tabs > commas ? TAB : ',';
}

const UTF16_LE_BOM = [0xff, 0xfe];
const UTF16_BE_BOM = [0xfe, 0xff];

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  return prefix.every((byte, index) => bytes[index] === byte);
}

export function decodeCsvBytes(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (startsWith(bytes, UTF16_LE_BOM)) return new TextDecoder('utf-16le').decode(bytes);
  if (startsWith(bytes, UTF16_BE_BOM)) return new TextDecoder('utf-16be').decode(bytes);
  return new TextDecoder('utf-8').decode(bytes);
}

function readRows(text: string): string[][] {
  const delimiter = delimiterOf(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let isQuoted = false;

  const endCell = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (isQuoted) {
      if (char !== QUOTE) cell += char;
      else if (text[index + 1] === QUOTE) {
        cell += QUOTE;
        index++;
      } else isQuoted = false;
    } else if (char === QUOTE) isQuoted = true;
    else if (char === delimiter) endCell();
    else if (char === '\n') endRow();
    else if (char !== '\r') cell += char;
  }
  if (cell !== '' || row.length > 0) endRow();
  return rows;
}

const isBlank = (row: readonly string[]) => row.every((cell) => cell.trim() === '');

export function readCsvTable(text: string): CsvTable {
  const [headerRow = [], ...rows] = readRows(text.replace(BYTE_ORDER_MARK, ''));
  const headers = headerRow.map((header) => header.trim().toLowerCase());
  const records = rows
    .filter((row) => !isBlank(row))
    .map((row) =>
      Object.fromEntries(headers.map((header, index) => [header, row[index]?.trim() ?? ''])),
    );
  return { headers, records };
}
