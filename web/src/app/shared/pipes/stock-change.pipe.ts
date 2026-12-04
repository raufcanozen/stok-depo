import { Pipe, PipeTransform } from '@angular/core';

/** Stok hareketinin işaretli değişimi: +10, −5 veya 0 */
@Pipe({ name: 'stockChange' })
export class StockChangePipe implements PipeTransform {
  transform(movement: { previousStock: number; newStock: number }): string {
    const diff = movement.newStock - movement.previousStock;
    return diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : '0';
  }
}
