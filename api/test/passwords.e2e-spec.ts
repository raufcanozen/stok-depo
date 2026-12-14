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

const OLD = 'EskiSifre1';
const NEW = 'YeniSifre2';

/** Şifre değiştirme (kullanıcının kendisi) ve şifre sıfırlama (Admin) */
describe('Şifre işlemleri (e2e)', () => {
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

  /**
   * Kullanıcı oluşturup gerçek login endpoint'iyle giriş yapar. Her çağrıda farklı e-posta:
   * giriş deneme sınırı (e-posta başına dakikada 10) testler arasında birikmesin.
   */
  let counter = 0;
  async function signIn(role: Role) {
    const email = `${role.toLowerCase()}${++counter}@test.com`;
    const passwordHash = await bcrypt.hash(OLD, 4);
    const user = await prisma.user.create({ data: { name: role, email, passwordHash, role } });
    const res = await login(email, OLD).expect(200);
    return {
      id: user.id,
      email,
      auth: { Authorization: `Bearer ${res.body.accessToken}` },
      refreshToken: res.body.refreshToken as string,
    };
  }

  function login(email: string, password: string) {
    return request(app.getHttpServer()).post('/api/auth/login').send({ email, password });
  }

  function refresh(refreshToken: string) {
    return request(app.getHttpServer()).post('/api/auth/refresh-token').send({ refreshToken });
  }

  describe('POST /auth/change-password', () => {
    it('şifreyi değiştirir; eski şifre ve eski oturumlar artık geçmez', async () => {
      const staff = await signIn(Role.STAFF);

      await request(app.getHttpServer())
        .post('/api/auth/change-password')
        .set(staff.auth)
        .send({ currentPassword: OLD, newPassword: NEW })
        .expect(204);

      await login(staff.email, OLD).expect(401);
      await login(staff.email, NEW).expect(200);
      await refresh(staff.refreshToken).expect(401);
    });

    it('mevcut şifre yanlışsa 400 verir ve şifre değişmez', async () => {
      const staff = await signIn(Role.STAFF);

      const res = await request(app.getHttpServer())
        .post('/api/auth/change-password')
        .set(staff.auth)
        .send({ currentPassword: 'Yanlis123', newPassword: NEW })
        .expect(400);
      expect(res.body.message).toBe('Mevcut şifre hatalı');

      await login(staff.email, OLD).expect(200);
      await refresh(staff.refreshToken).expect(200);
    });

    it('yeni şifre mevcut şifreyle aynı olamaz', async () => {
      const staff = await signIn(Role.STAFF);

      const res = await request(app.getHttpServer())
        .post('/api/auth/change-password')
        .set(staff.auth)
        .send({ currentPassword: OLD, newPassword: OLD })
        .expect(400);
      expect(res.body.message).toBe('Yeni şifre mevcut şifreyle aynı olamaz');
    });

    it('yeni şifre kurallara uymalı (en az bir rakam)', async () => {
      const staff = await signIn(Role.STAFF);

      const res = await request(app.getHttpServer())
        .post('/api/auth/change-password')
        .set(staff.auth)
        .send({ currentPassword: OLD, newPassword: 'sadeceharf' })
        .expect(400);
      expect(res.body.message).toContain('Yeni şifre en az bir harf ve bir rakam içermeli');
    });
  });

  describe('POST /users/:id/reset-password', () => {
    it('admin yeni şifre belirler; kullanıcının oturumları kapanır', async () => {
      const admin = await signIn(Role.ADMIN);
      const staff = await signIn(Role.STAFF);

      await request(app.getHttpServer())
        .post(`/api/users/${staff.id}/reset-password`)
        .set(admin.auth)
        .send({ newPassword: NEW })
        .expect(204);

      await login(staff.email, OLD).expect(401);
      await login(staff.email, NEW).expect(200);
      await refresh(staff.refreshToken).expect(401);
    });

    it('yeni şifre denetim kaydına yazılmaz', async () => {
      const admin = await signIn(Role.ADMIN);
      const staff = await signIn(Role.STAFF);

      await request(app.getHttpServer())
        .post(`/api/users/${staff.id}/reset-password`)
        .set(admin.auth)
        .send({ newPassword: NEW })
        .expect(204);

      // Denetim kaydı yanıttan sonra yazılır; kısa bir süre beklenir
      await new Promise((resolve) => setTimeout(resolve, 200));
      const logs = await prisma.auditLog.findMany({ where: { entity: 'users' } });
      expect(logs).toHaveLength(1);
      expect(JSON.stringify(logs[0].body ?? {})).not.toContain(NEW);
    });

    it('admin kendi şifresini buradan sıfırlayamaz', async () => {
      const admin = await signIn(Role.ADMIN);

      await request(app.getHttpServer())
        .post(`/api/users/${admin.id}/reset-password`)
        .set(admin.auth)
        .send({ newPassword: NEW })
        .expect(400);
      await login(admin.email, OLD).expect(200);
    });

    it('olmayan kullanıcı için 404', async () => {
      const admin = await signIn(Role.ADMIN);

      await request(app.getHttpServer())
        .post('/api/users/999999/reset-password')
        .set(admin.auth)
        .send({ newPassword: NEW })
        .expect(404);
    });
  });
});
