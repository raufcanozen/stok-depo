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

/** NestJS dokümantasyonundaki öneriler: güncel kullanıcı, eşit hata yanıtı, bcrypt bayt sınırı */
describe('Kimlik doğrulama güvenliği (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  /** Kullanıcı oluşturup gerçek login endpoint'iyle access token alır */
  async function signIn(email: string, role: Role) {
    const passwordHash = await bcrypt.hash('Sifre123!', 4);
    const user = await prisma.user.create({ data: { name: role, email, passwordHash, role } });
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: 'Sifre123!' })
      .expect(200);
    return { id: user.id, token: res.body.accessToken as string };
  }

  it('pasifleştirilen kullanıcının elindeki access token hemen geçersiz olur', async () => {
    const staff = await signIn('personel@test.com', Role.STAFF);
    const server = app.getHttpServer();
    const auth = { Authorization: `Bearer ${staff.token}` };

    await request(server).get('/api/categories').set(auth).expect(200);
    await prisma.user.update({ where: { id: staff.id }, data: { isActive: false } });
    await request(server).get('/api/categories').set(auth).expect(401);
  });

  it('rolü değişen kullanıcıya yeni rolü token süresini beklemeden uygulanır', async () => {
    const manager = await signIn('mudur@test.com', Role.WAREHOUSE_MANAGER);
    const server = app.getHttpServer();
    const auth = { Authorization: `Bearer ${manager.token}` };

    // Yetkili: boş gövdeyle doğrulamaya kadar ilerler (400)
    await request(server).post('/api/categories').set(auth).send({}).expect(400);
    await prisma.user.update({ where: { id: manager.id }, data: { role: Role.VIEWER } });
    await request(server).post('/api/categories').set(auth).send({}).expect(403);
  });

  it('kayıtlı olmayan e-posta ile yanlış şifre aynı yanıtı alır', async () => {
    await signIn('admin@test.com', Role.ADMIN);
    const server = app.getHttpServer();

    const unknown = await request(server)
      .post('/api/auth/login')
      .send({ email: 'yok@test.com', password: 'Sifre123!' })
      .expect(401);
    const wrong = await request(server)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'Yanlis123!' })
      .expect(401);
    expect(unknown.body.message).toBe(wrong.body.message);
  });

  it('72 bayttan uzun şifre kabul edilmez (72 karakterden kısa olsa da)', async () => {
    // 40 karakter, ama "ş" 2 bayt: 2 + 38 × 2 = 78 bayt
    const password = 'A1' + 'ş'.repeat(38);
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'Uzun Şifre', email: 'uzun@test.com', password })
      .expect(400);
    expect(JSON.stringify(res.body.message)).toContain('72 bayt');
  });
});