import {Module} from '@nestjs/common';
import {ConfigModule,ConfigService} from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { ApiThrottlerGuard } from './common/guards/api-throttler.guard.js';
import {AppController} from './app.controller.js';
import {AppService} from './app.service.js';
import {PrismaModule} from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { WarehousesModule } from './warehouses/warehouses.module.js';
import { SuppliersModule } from './suppliers/suppliers.module.js';
import { ProductsModule } from './products/products.module.js';
import { StockMovementsModule } from './stock-movements/stock-movements.module.js';
import { PurchaseOrdersModule } from './purchase-orders/purchase-orders.module.js';
import { AuditModule } from './audit/audit.module.js';
import { validateEnv } from './config/env.validation.js';
import { RedisModule } from './redis/redis.module.js';
import { RedisService } from './redis/redis.service.js';
import { RedisThrottlerStorage } from './redis/redis-throttler.storage.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Eksik/hatalı ortam değişkeninde uygulama başlamaz
      validate: validateEnv,
    }),
    
       
        RedisModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService, RedisService],
      useFactory: (config: ConfigService, redis: RedisService) => ({
        // REDIS_URL varsa sayaçlar Redis'te, yoksa bellekte (varsayılan) tutulur
        storage: redis.client ? new RedisThrottlerStorage(redis.client) : undefined,
        throttlers: [
          { name: 'default', ttl: 60_000, limit: Number(config.get('THROTTLE_LIMIT', 300)) },
          { name: 'auth', ttl: 60_000, limit: 10 },
        ],
      }),
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    CategoriesModule,
    WarehousesModule,
    SuppliersModule,
    ProductsModule,
    StockMovementsModule,
    PurchaseOrdersModule,
    AuditModule,
  ],
  controllers: [AppController],
    providers: [
    AppService,
    { provide: APP_GUARD, useClass: ApiThrottlerGuard },
  ],
})
export class AppModule {}
