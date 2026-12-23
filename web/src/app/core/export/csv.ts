/** CSV hücresi: metin, sayı veya boş */
export type CsvCell = string | number | null | undefined;

/**
 * Satırları CSV dosyası olarak indirir.
 * Türkçe Excel'in doğrudan açabilmesi için ayraç ';', ondalık ayracı ',' ve
 * dosya başında UTF-8 BOM kullanılır.
 */
export function downloadCsv(fileName: string, headers: string[], rows: CsvCell[][]): void {
  const lines = [headers, ...rows].map((row) => row.map(formatCell).join(';'));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // Tarayıcı indirmeyi başlattıktan sonra geçici adres serbest bırakılır
  setTimeout(() => URL.revokeObjectURL(url));
}

function formatCell(value: CsvCell): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value).replace('.', ',');

  // Excel'in formül olarak çalıştırmaması için =, +, -, @ ile başlayan metinlerin başına ' eklenir
  const text = /^[=+\-@]/.test(value) ? `'${value}` : value;
  // Ayraç, tırnak veya satır sonu içeren metin tırnak içine alınır
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * CSV metnini satır ve hücrelere ayırır. downloadCsv'nin ürettiği dosyalar ile
 * Excel'in kaydettiği dosyalar okunur: ayraç ';', ',' veya sekme olabilir (ilk satırdan anlaşılır),
 * tırnak içindeki ayraç ve satır sonları korunur, boş satırlar atlanır.
 */
export function parseCsv(text: string): string[][] {
  const content = text.replace(/^\uFEFF/, '');
  const firstLine = content.slice(0, content.search(/\r?\n|$/));
  const delimiter = [';', '\t', ','].reduce((best, d) =>
    firstLine.split(d).length > firstLine.split(best).length ? d : best,
  );

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (quoted) {
      if (ch === '"' && content[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && content[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  rows.push(row);

  return rows
    .map((r) => r.map((c) => c.trim().replace(/^'(?=[=+\-@])/, '')))
    .filter((r) => r.some((c) => c !== ''));
}

export async function readTextFile(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1254').decode(bytes);
  }
}
