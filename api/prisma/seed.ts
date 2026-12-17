
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import {MovementType,PrismaClient,Role} from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});


const TEST_PASSWORD = 'Sifre123!';

async function seedUsers() {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);

  const users = [
    { name: 'Admin Kullanıcı', email: 'admin@stokdepo.com', role: Role.ADMIN },
    { name: 'Depo Müdürü', email: 'mudur@stokdepo.com', role: Role.WAREHOUSE_MANAGER },
    { name: 'Depo Personeli', email: 'personel@stokdepo.com', role: Role.STAFF },
    { name: 'İzleyici', email: 'izleyici@stokdepo.com', role: Role.VIEWER },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash },
    });
  }
  console.log(`✔ ${users.length} kullanıcı`);
}

async function seedCatalog() {
  const categoryNames = ['Elektronik', 'Ofis Malzemeleri', 'Temizlik'];
  const categories: Record<string, number> = {};
  for (const name of categoryNames) {
    const c = await prisma.category.upsert({ where: { name }, update: {}, create: { name } });
    categories[name] = c.id;
  }
  console.log(`✔ ${categoryNames.length} kategori`);

  const warehouseData = [
    { name: 'İstanbul Ana Depo', location: 'Tuzla, İstanbul', capacity: 10000 },
    { name: 'Ankara Depo', location: 'Sincan, Ankara', capacity: 5000 },
  ];
  const warehouses: Record<string, number> = {};
  for (const w of warehouseData) {
    const created = await prisma.warehouse.upsert({ where: { name: w.name }, update: {}, create: w });
    warehouses[w.name] = created.id;
  }
  console.log(`✔ ${warehouseData.length} depo`);

  const suppliers = [
    { name: 'Teknoloji Dağıtım A.Ş.', email: 'satis@teknodagitim.com', phone: '0212 555 10 10', taxNumber: '1234567890' },
    { name: 'Ofis Tedarik Ltd.', email: 'info@ofistedarik.com', phone: '0312 555 20 20', taxNumber: '9876543210' },
  ];
  for (const s of suppliers) {
    await prisma.supplier.upsert({ where: { taxNumber: s.taxNumber }, update: {}, create: s });
  }
  console.log(`✔ ${suppliers.length} tedarikçi`);

  const products = [
    { name: 'Kablosuz Mouse', sku: 'MOUSE-001', category: 'Elektronik', warehouse: 'İstanbul Ana Depo', stock: 150, criticalStock: 20, price: 349.9 },
    { name: 'Mekanik Klavye', sku: 'KEYB-001', category: 'Elektronik', warehouse: 'İstanbul Ana Depo', stock: 15, criticalStock: 20, price: 1299.0 },
    { name: '27" Monitör', sku: 'MON-027', category: 'Elektronik', warehouse: 'Ankara Depo', stock: 40, criticalStock: 10, price: 7499.0 },
    { name: 'A4 Fotokopi Kağıdı (500 yp)', sku: 'PAPER-A4', category: 'Ofis Malzemeleri', warehouse: 'Ankara Depo', stock: 500, criticalStock: 100, price: 189.5 },
    { name: 'Tükenmez Kalem (Mavi)', sku: 'PEN-BLUE', category: 'Ofis Malzemeleri', warehouse: 'İstanbul Ana Depo', stock: 8, criticalStock: 50, price: 12.75 },
    { name: 'Yüzey Temizleyici 1L', sku: 'CLEAN-001', category: 'Temizlik', warehouse: 'Ankara Depo', stock: 0, criticalStock: 30, price: 89.9 },
  ];
  for (const p of products) {
    const { category, warehouse, ...data } = p;
    await prisma.product.upsert({
      where: { sku: p.sku },
      update: {},
      create: { ...data, categoryId: categories[category], warehouseId: warehouses[warehouse] },
    });
  }
  console.log(`✔ ${products.length} ürün (bazıları kritik stok seviyesinde)`);
}

async function seedMovements() {
  if ((await prisma.stockMovement.count()) > 0) {
    console.log('✔ Stok hareketleri zaten var, örnek hareket eklenmedi');
    return;
  }
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@stokdepo.com' } });
  const products = await prisma.product.findMany({ orderBy: { id: 'asc' } });


  let state = 42;
  const random = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };

  const rows: {
    productId: number;
    userId: number;
    type: MovementType;
    quantity: number;
    previousStock: number;
    newStock: number;
    note: string;
    createdAt: Date;
  }[] = [];

  for (const product of products) {
  
    const unit = Math.max(1, Math.round(Math.max(product.stock, product.criticalStock) / 10));
    let stockAfter = product.stock;
    const chain: (typeof rows)[number][] = [];

    
    for (let daysAgo = 1; daysAgo <= 13; daysAgo++) {
      const count = Math.floor(random() * 3);
      for (let i = 0; i < count; i++) {
        const quantity = 1 + Math.floor(random() * unit * 2);
        // Giriş ancak öncesinde stok negatif olmayacaksa seçilebilir
        const type =
          random() < 0.4 && stockAfter >= quantity ? MovementType.IN : MovementType.OUT;
        const previousStock = type === MovementType.IN ? stockAfter - quantity : stockAfter + quantity;
        const createdAt = new Date();
        createdAt.setDate(createdAt.getDate() - daysAgo);
        createdAt.setHours(15 - i * 5, Math.floor(random() * 60), 0, 0);
        chain.push({
          productId: product.id,
          userId: admin.id,
          type,
          quantity,
          previousStock,
          newStock: stockAfter,
          note: type === MovementType.IN ? 'Örnek giriş' : 'Örnek çıkış',
          createdAt,
        });
        stockAfter = previousStock;
      }
    }
    rows.push(...chain);
  }

  await prisma.stockMovement.createMany({ data: rows });
  console.log(`✔ ${rows.length} örnek stok hareketi (son 13 gün)`);
}

async function main() {
  console.log('Seed başlıyor...');
  await seedUsers();
  await seedCatalog();
  await seedMovements();
  console.log(`Seed tamamlandı. Test kullanıcılarının şifresi: ${TEST_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());