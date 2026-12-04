import { Module } from '@nestjs/common';
import { ProductStockController } from './product-stock.controller.js';
import { StockMovementsController } from './stock-movements.controller.js';
import { StockLedgerService } from './stock-ledger.service.js';
import { StockMovementsService } from './stock-movements.service.js';

@Module({
  providers: [StockMovementsService, StockLedgerService],
  controllers: [StockMovementsController, ProductStockController],
  // Ürün oluşturma ve sipariş teslimi de stoğu yalnızca bu servis üzerinden değiştirir
  exports: [StockLedgerService],
})
export class StockMovementsModule {}
