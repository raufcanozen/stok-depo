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
