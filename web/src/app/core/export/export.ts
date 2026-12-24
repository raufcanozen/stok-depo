import { CsvCell, downloadCsv } from './csv';

/** Listelerin indirilebildiği biçimler */
export type ExportFormat = 'csv' | 'xlsx' | 'pdf';

/** Dışa aktarılacak tablo: başlıklar ve satırlar (hücre metin, sayı veya boş) */
export interface ExportTable {
  /** Uzantısız dosya adı, ör. urunler-2026-12-24 */
  fileName: string;
  /** PDF'in başlığı ve Excel sayfasının adı, ör. "Ürünler" */
  title: string;
  headers: string[];
  rows: CsvCell[][];
}

/**
 * Tabloyu seçilen biçimde indirir. Excel ve PDF kütüphaneleri büyük olduğu için
 * yalnızca o biçim ilk kez seçildiğinde yüklenir (uygulamanın açılışını yavaşlatmaz).
 */
export async function exportTable(format: ExportFormat, table: ExportTable): Promise<void> {
  if (format === 'csv') {
    downloadCsv(`${table.fileName}.csv`, table.headers, table.rows);
  } else if (format === 'xlsx') {
    await downloadXlsx(table);
  } else {
    await downloadPdf(table);
  }
}

/** Sütunda kuruşlu bir sayı varsa (ör. fiyat) o sütun 2 ondalıkla gösterilir */
function decimalColumns(table: ExportTable): boolean[] {
  return table.headers.map((_, i) =>
    table.rows.some((r) => typeof r[i] === 'number' && !Number.isInteger(r[i])),
  );
}

/** Sütunun tamamı sayıysa (boşlar hariç) sağa yaslanır ve dar tutulur */
function numericColumns(table: ExportTable): boolean[] {
  return table.headers.map((_, i) =>
    table.rows.every((r) => r[i] === null || r[i] === undefined || typeof r[i] === 'number'),
  );
}

async function downloadXlsx(table: ExportTable): Promise<void> {
  const { fileName, title, headers, rows } = table;
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const decimals = decimalColumns(table);
  const header = headers.map((value) => ({ value, fontWeight: 'bold' as const }));
  const body = rows.map((row) =>
    row.map((cell, i) =>
      typeof cell === 'number'
        ? { value: cell, type: Number, format: decimals[i] ? '#,##0.00' : '#,##0' }
        : { value: cell ?? '', type: String },
    ),
  );
  // Sütun genişliği: başlık ve en uzun değere göre (karakter cinsinden, 8–50 arası)
  const columns = headers.map((h, i) => ({
    width: Math.min(50, Math.max(8, h.length, ...rows.map((r) => String(r[i] ?? '').length)) + 2),
  }));
  await writeXlsxFile([header, ...body], {
    sheet: title.slice(0, 31), // Excel sayfa adı en fazla 31 karakter
    columns,
    stickyRowsCount: 1,
  }).toFile(`${fileName}.xlsx`);
}

async function downloadPdf(table: ExportTable): Promise<void> {
  const { fileName, title, headers, rows } = table;
  const [{ default: pdfMake }, { default: vfs }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);
  // Roboto yazı tipi pdfmake ile gelir ve Türkçe karakterleri (ğ, ş, ı, İ) destekler
  pdfMake.addVirtualFileSystem(vfs);

  const integer = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
  const money = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const decimals = decimalColumns(table);
  const numeric = numericColumns(table);
  const body = [
    headers.map((text, i) => ({
      text,
      bold: true,
      fillColor: '#f0f0f2',
      alignment: numeric[i] ? 'right' : 'left',
    })),
    ...rows.map((row) =>
      row.map((cell, i) =>
        typeof cell === 'number'
          ? { text: (decimals[i] ? money : integer).format(cell), alignment: 'right' }
          : { text: cell ?? '' },
      ),
    ),
  ];
  const createdAt = new Date().toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' });

  await pdfMake
    .createPdf({
      // Çok sütunlu tablolar yan sayfaya sığar
      pageOrientation: headers.length > 5 ? 'landscape' : 'portrait',
      pageMargins: [32, 40, 32, 40],
      info: { title },
      defaultStyle: { font: 'Roboto', fontSize: 8 },
      content: [
        { text: title, fontSize: 16, bold: true },
        { text: `${createdAt} · ${rows.length} kayıt`, color: '#6b6b70', margin: [0, 2, 0, 12] },
        {
          // Sayı sütunları içeriği kadar, metin sütunları kalan genişliği paylaşır
          table: { headerRows: 1, widths: numeric.map((n) => (n ? 'auto' : '*')), body },
          layout: 'lightHorizontalLines',
        },
      ],
      footer: (page: number, pages: number) => ({
        text: `Stok ve Depo Yönetimi · ${page} / ${pages}`,
        alignment: 'center',
        fontSize: 7,
        color: '#6b6b70',
      }),
    })
    .download(`${fileName}.pdf`);
}
