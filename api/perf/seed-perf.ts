/**
 * Performans ölçümü için büyük test verisi üretir: npm run perf:seed
 *
 * Yalnızca adında "_perf" geçen veritabanına yazar (perf/.env.perf). Asıl veritabanına
 * (stok_depo) ve test veritabanına (stok_depo_test) hiçbir koşulda dokunmaz.
 * Her çalıştırmada perf veritabanının içini boşaltıp aynı veriyi yeniden üretir.
 */
import { execSync } from 'node:child_process';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '../src/generated/prisma/client.js';

const DATABASE_URL = process.env.DATABASE_URL ?? '';
if (!new URL(DATABASE_URL).pathname.endsWith('_perf')) {
  throw new Error('perf:seed yalnızca adı _perf ile biten bir veritabanında çalışır (perf/.env.perf)');
}

const COUNTS = {
  categories: 50,
  warehouses: 10,
  suppliers: 200,
  products: 20_000,
  movements: 300_000,
  orders: 10_000, // her siparişte 2 kalem
};

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: DATABASE_URL }) });

async function main() {
  // Veritabanı yoksa oluşturulur ve tüm migration'lar uygulanır
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: process.env });

  console.log('Eski perf verisi siliniyor...');
  await prisma.$executeRaw`
    TRUNCATE users, refresh_tokens, categories, warehouses, suppliers, products,
             stock_movements, purchase_orders, purchase_order_items, audit_logs
    RESTART IDENTITY CASCADE`;

  // Ölçüm betiği admin olarak giriş yapar; şifre normal seed ile aynı
  const passwordHash = await bcrypt.hash('Sifre123!', 10);
  await prisma.user.createMany({
    data: [
      { name: 'Perf Admin', email: 'admin@stokdepo.com', role: Role.ADMIN, passwordHash },
      { name: 'Perf Müdür', email: 'mudur@stokdepo.com', role: Role.WAREHOUSE_MANAGER, passwordHash },
    ],
  });

  // Toplu üretim SQL'in generate_series'i ile: 300.000 satır birkaç saniyede yazılır
  await step('kategori', COUNTS.categories, prisma.$executeRaw`
    INSERT INTO categories (name, updated_at)
    SELECT 'Kategori ' || i, now() FROM generate_series(1, ${COUNTS.categories}) i`);

  await step('depo', COUNTS.warehouses, prisma.$executeRaw`
    INSERT INTO warehouses (name, location, capacity, updated_at)
    SELECT 'Depo ' || i, 'Şehir ' || i, 100000, now() FROM generate_series(1, ${COUNTS.warehouses}) i`);

  await step('tedarikçi', COUNTS.suppliers, prisma.$executeRaw`
    INSERT INTO suppliers (name, email, phone, tax_number, updated_at)
    SELECT 'Tedarikçi ' || i || ' Ltd.', 'tedarikci' || i || '@ornek.com', '0212 000 00 00',
           lpad(i::text, 10, '0'), now()
    FROM generate_series(1, ${COUNTS.suppliers}) i`);

  // Ürün adları birkaç kelimenin birleşimi: "Kablosuz Mouse 123" gibi gerçekçi aramalar için
  await step('ürün', COUNTS.products, prisma.$executeRaw`
    INSERT INTO products (name, sku, category_id, warehouse_id, stock, critical_stock, price, updated_at)
    SELECT (ARRAY['Kablosuz','Mekanik','Ofis','Endüstriyel','Taşınabilir','Profesyonel','Mini','Akıllı'])[1 + i % 8]
             || ' ' ||
           (ARRAY['Mouse','Klavye','Monitör','Kalem','Kağıt','Temizleyici','Kablo','Lamba','Sandalye','Masa'])[1 + (i / 8) % 10]
             || ' ' || i,
           'P-' || lpad(i::text, 6, '0'),
           1 + i % ${COUNTS.categories},
           1 + i % ${COUNTS.warehouses},
           (random() * 500)::int,
           (random() * 50)::int,
           round((random() * 5000)::numeric, 2),
           now()
    FROM generate_series(1, ${COUNTS.products}) i`);

  // Son 365 güne yayılmış hareketler
  await step('stok hareketi', COUNTS.movements, prisma.$executeRaw`
    INSERT INTO stock_movements (product_id, user_id, type, quantity, previous_stock, new_stock, created_at, updated_at)
    SELECT p, 1, t::"MovementType", q, s, CASE WHEN t = 'OUT' THEN greatest(s - q, 0) ELSE s + q END, d, d
    FROM (
      SELECT 1 + (random() * (${COUNTS.products} - 1))::int AS p,
             CASE WHEN random() < 0.55 THEN 'IN' ELSE 'OUT' END AS t,
             1 + (random() * 19)::int AS q,
             (random() * 500)::int AS s,
             now() - random() * interval '365 days' AS d
      FROM generate_series(1, ${COUNTS.movements})
    ) x`);

  await step('sipariş', COUNTS.orders, prisma.$executeRaw`
    INSERT INTO purchase_orders (order_number, supplier_id, created_by_id, status, total_amount, created_at, updated_at)
    SELECT 'PO-PERF-' || lpad(i::text, 6, '0'),
           1 + i % ${COUNTS.suppliers},
           1,
           (ARRAY['PENDING','APPROVED','RECEIVED','CANCELLED'])[1 + i % 4]::"PurchaseOrderStatus",
           0,
           now() - random() * interval '365 days',
           now()
    FROM generate_series(1, ${COUNTS.orders}) i`);

  await step('sipariş kalemi', COUNTS.orders * 2, prisma.$executeRaw`
    INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity, unit_price, updated_at)
    SELECT o, 1 + ((o * 7 + k) % ${COUNTS.products}), 1 + (o + k) % 50, round((random() * 1000)::numeric, 2), now()
    FROM generate_series(1, ${COUNTS.orders}) o, generate_series(0, 1) k`);

  await prisma.$executeRaw`
    UPDATE purchase_orders po SET total_amount = t.total
    FROM (SELECT purchase_order_id, sum(quantity * unit_price) AS total
          FROM purchase_order_items GROUP BY purchase_order_id) t
    WHERE po.id = t.purchase_order_id`;

  // Sorgu planlayıcısı yeni veri hakkında güncel istatistik kullansın
  await prisma.$executeRaw`ANALYZE`;
  console.log('Perf verisi hazır.');
}

async function step(label: string, count: number, query: Promise<number>) {
  const start = Date.now();
  await query;
  console.log(`  ${count.toLocaleString('tr-TR')} ${label} (${Date.now() - start} ms)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
