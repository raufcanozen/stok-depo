import { Module } from '@nestjs/common';
import { StockMovementsModule } from '../stock-movements/stock-movements.module.js';
import { PurchaseOrdersController } from './purchase-orders.controller.js';
import { PurchaseOrdersService } from './purchase-orders.service.js';

@Module({
  imports: [StockMovementsModule],
  providers: [PurchaseOrdersService],
  controllers: [PurchaseOrdersController],
})
export class PurchaseOrdersModule {}
