import {Module} from '@nestjs/common';
import {ConfigModule} from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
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

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Eksik/hatalı ortam değişkeninde uygulama başlamaz
      validate: validateEnv,
    }),
    
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 10 }], // dakikada 10 deneme
      errorMessage: 'Çok fazla deneme yaptınız. Lütfen bir dakika sonra tekrar deneyin.',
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
  providers: [AppService],
})
export class AppModule {}
