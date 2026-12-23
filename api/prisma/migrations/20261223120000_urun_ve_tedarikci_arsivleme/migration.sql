-- Ürün ve tedarikçi arşivleme (soft delete).
-- Geçmişi olan kayıt silinmek istendiğinde gerçekten silinmez; deleted_at doldurulur.


-- AlterTable
ALTER TABLE "products" ADD COLUMN "deleted_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "suppliers" ADD COLUMN "deleted_at" TIMESTAMP(3);

-- SKU ve vergi numarası yalnızca arşivlenmemiş kayıtlar arasında tekil olur:
-- arşivlenen ürünün SKU'su (tedarikçinin vergi numarası) yeni bir kayıtta tekrar kullanılabilir.
DROP INDEX "products_sku_key";
CREATE UNIQUE INDEX "products_sku_key" ON "products"("sku") WHERE (deleted_at IS NULL);

DROP INDEX "suppliers_tax_number_key";
CREATE UNIQUE INDEX "suppliers_tax_number_key" ON "suppliers"("tax_number") WHERE (deleted_at IS NULL);