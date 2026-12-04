import { Module } from '@nestjs/common';
import { StockMovementsModule } from '../stock-movements/stock-movements.module.js';
import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';

@Module({
  imports: [StockMovementsModule],
  providers: [ProductsService],
  controllers: [ProductsController],
})
export class ProductsModule {}
