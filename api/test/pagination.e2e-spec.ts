import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import { Role } from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { resetDb } from './test-db.js';

describe('Sayfalama (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let token: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    await resetDb(prisma);
    const passwordHash = await bcrypt.hash('Sifre123!', 4);
    await prisma.user.create({
      data: { name: 'İzleyici', email: 'izleyici@test.com', passwordHash, role: Role.VIEWER },
    });
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'izleyici@test.com', password: 'Sifre123!' })
      .expect(200);
    token = res.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('aynı sıralama değerine sahip kayıtlar sayfalar arasında tekrar etmez ve kaybolmaz', async () => {
    // Tek SQL cümlesiyle eklenen kayıtların created_at değeri birebir aynıdır
    await prisma.category.createMany({
      data: Array.from({ length: 25 }, (_, i) => ({ name: `Kategori ${i + 1}` })),
    });

    const ids: number[] = [];
    for (const page of [1, 2, 3]) {
      const res = await request(app.getHttpServer())
        .get('/api/categories')
        .query({ page, limit: 10, sortBy: 'createdAt', order: 'desc' })
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      ids.push(...res.body.data.map((c: { id: number }) => c.id));
    }

    expect(ids).toHaveLength(25);
    expect(new Set(ids).size).toBe(25);
    // Eşitlikte id de aynı yönde (azalan) sıralanır
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
  });
});