import { ProductInput } from '../product.models';

/** Bir dosyada en fazla kaç ürün içe aktarılabilir (istek sınırına takılmamak için) */
export const MAX_IMPORT_ROWS = 200;

/** Backend'deki SKU kuralı (CreateProductDto ile aynı) */
const SKU_PATTERN = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;

/** Dosyadaki sütun başlıkları. "Dışa aktar → CSV" ile alınan dosyanın başlıklarıyla aynıdır. */
export const IMPORT_HEADERS = [
  'SKU',
  'Ad',
  'Kategori',
  'Depo',
  'Stok',
  'Kritik stok',
  'Birim fiyat',
  'Açıklama',
] as const;

type Field =
  'sku' | 'name' | 'category' | 'warehouse' | 'stock' | 'criticalStock' | 'price' | 'description';

/** Başlık → alan. Bilinmeyen sütunlar (ör. "Stok değeri") yok sayılır. */
const HEADER_FIELDS: Record<string, Field> = {
  sku: 'sku',
  ad: 'name',
  'ürün adı': 'name',
  kategori: 'category',
  depo: 'warehouse',
  stok: 'stock',
  'başlangıç stoğu': 'stock',
  'kritik stok': 'criticalStock',
  'birim fiyat': 'price',
  fiyat: 'price',
  açıklama: 'description',
};

const REQUIRED: Field[] = ['sku', 'name', 'category', 'warehouse', 'price'];

/** Önizleme ve sonuç tablosundaki bir satır */
export interface ImportRow {
  /** Dosyadaki satır numarası (başlık 1. satır) */
  line: number;
  sku: string;
  name: string;
  category: string;
  warehouse: string;
  stock: string;
  criticalStock: string;
  price: string;
  description: string;
  /** Doğrulama geçtiyse backend'e gönderilecek gövde */
  input: ProductInput | null;
  /** Arayüzde bulunan hatalar */
  errors: string[];
  status: 'ready' | 'invalid' | 'created' | 'failed';
  /** Backend'in döndürdüğü hata (ör. aynı SKU'lu ürün zaten var) */
  message?: string;
}

/** Ad karşılaştırması: baş/son boşluk ve büyük/küçük harf (Türkçe kurallarıyla) önemsiz */
export function normalizeName(value: string): string {
  return value.trim().toLocaleLowerCase('tr');
}

/**
 * "1.234,56", "1234,56", "1.000" (Türkçe binlik ayırıcı) ve "1234.56" biçimlerini sayıya çevirir;
 * geçersizse NaN. Virgül yoksa ve noktalar üçer haneli grupları ayırıyorsa (1.000, 12.500)
 * nokta binlik ayırıcı sayılır; aksi halde (12.5) ondalık ayırıcıdır.
 */
export function parseNumber(value: string): number {
  const text = value.replace(/\s/g, '');
  if (text === '') return NaN;
  const thousands = /^-?\d{1,3}(\.\d{3})+$/.test(text);
  const normalized =
    text.includes(',') || thousands ? text.replace(/\./g, '').replace(',', '.') : text;
  return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
}

/**
 * CSV tablosunu (ilk satır başlık) önizleme satırlarına çevirir ve her satırı
 * backend'deki CreateProductDto kurallarıyla doğrular. Kategori ve depo adları id'ye eşlenir.
 */
export function buildImportRows(
  table: string[][],
  categories: Map<string, number>,
  warehouses: Map<string, number>,
): { rows: ImportRow[]; error?: string } {
  const [header, ...body] = table;
  if (!header || body.length === 0) {
    return { rows: [], error: 'Dosyada başlık satırından sonra en az bir ürün satırı olmalı.' };
  }

  const columns = header.map((h) => HEADER_FIELDS[normalizeName(h)]);
  const missing = REQUIRED.filter((f) => !columns.includes(f));
  if (missing.length > 0) {
    const names = missing.map((f) =>
      IMPORT_HEADERS.find((h) => HEADER_FIELDS[normalizeName(h)] === f),
    );
    return { rows: [], error: `Eksik sütun: ${names.join(', ')}. Şablondaki başlıkları kullanın.` };
  }
  if (body.length > MAX_IMPORT_ROWS) {
    return {
      rows: [],
      error: `Bir dosyada en fazla ${MAX_IMPORT_ROWS} ürün olabilir (dosyada ${body.length} satır var).`,
    };
  }

  const seenSkus = new Set<string>();
  const rows = body.map((cells, index) => {
    const value = (field: Field) => cells[columns.indexOf(field)]?.trim() ?? '';
    const row: ImportRow = {
      line: index + 2,
      sku: value('sku').toUpperCase(),
      name: value('name'),
      category: value('category'),
      warehouse: value('warehouse'),
      stock: value('stock'),
      criticalStock: value('criticalStock'),
      price: value('price'),
      description: value('description'),
      input: null,
      errors: [],
      status: 'invalid',
    };
    validate(row, seenSkus, categories, warehouses);
    return row;
  });
  return { rows };
}

function validate(
  row: ImportRow,
  seenSkus: Set<string>,
  categories: Map<string, number>,
  warehouses: Map<string, number>,
): void {
  const errors = row.errors;

  if (!row.sku) errors.push('SKU boş');
  else if (row.sku.length > 50) errors.push('SKU en fazla 50 karakter');
  else if (!SKU_PATTERN.test(row.sku)) errors.push('SKU yalnızca harf, rakam ve tek tire içermeli');
  else if (seenSkus.has(row.sku)) errors.push('Bu SKU dosyada birden fazla kez geçiyor');
  seenSkus.add(row.sku);

  if (!row.name) errors.push('Ad boş');
  else if (row.name.length > 150) errors.push('Ad en fazla 150 karakter');

  if (row.description.length > 1000) errors.push('Açıklama en fazla 1000 karakter');

  const categoryId = categories.get(normalizeName(row.category));
  if (!row.category) errors.push('Kategori boş');
  else if (!categoryId) errors.push(`"${row.category}" adında kategori yok`);

  const warehouseId = warehouses.get(normalizeName(row.warehouse));
  if (!row.warehouse) errors.push('Depo boş');
  else if (!warehouseId) errors.push(`"${row.warehouse}" adında depo yok`);

  const price = parseNumber(row.price);
  if (!row.price) errors.push('Birim fiyat boş');
  else if (Number.isNaN(price) || price < 0)
    errors.push('Birim fiyat 0 veya daha büyük bir sayı olmalı');
  else if (price > 99999999.99) errors.push('Birim fiyat en fazla 99.999.999,99');
  else if (Math.round(price * 100) / 100 !== price)
    errors.push('Birim fiyat en fazla 2 ondalıklı olmalı');

  const stock = optionalCount(row.stock, 'Stok', errors);
  const criticalStock = optionalCount(row.criticalStock, 'Kritik stok', errors);

  if (errors.length > 0) return;
  row.status = 'ready';
  row.input = {
    name: row.name,
    sku: row.sku,
    description: row.description || undefined,
    categoryId: categoryId!,
    warehouseId: warehouseId!,
    price,
    stock,
    criticalStock,
  };
}

/** Boş bırakılabilen tam sayı alanı (stok, kritik stok); boşsa gönderilmez */
function optionalCount(value: string, label: string, errors: string[]): number | undefined {
  if (!value) return undefined;
  const n = parseNumber(value);
  if (!Number.isInteger(n) || n < 0) {
    errors.push(`${label} 0 veya daha büyük bir tam sayı olmalı`);
    return undefined;
  }
  return n;
}
