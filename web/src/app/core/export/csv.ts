export type CsvCell = string | number | null | undefined;

export function downloadCsv(fileName: string, headers: string[], rows: CsvCell[][]): void {
  const lines = [headers, ...rows].map((row) => row.map(formatCell).join(';'));
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });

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

/** Dosya adı ve CSV için yerel tarih: 2026-11-30 */
export function dateStamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
