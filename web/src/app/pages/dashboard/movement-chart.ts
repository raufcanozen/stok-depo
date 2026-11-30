import { DatePipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';

/** Bir günün toplam giriş ve çıkış miktarı */
export interface DayTotal {
  date: Date;
  in: number;
  out: number;
}

/**
 * Günlük giriş/çıkış sütun grafiği. SVG yerine HTML ile çizilir:
 * genişlik ekrana göre kendiliğinden ayarlanır, yazılar ölçeklenmez.
 */
@Component({
  selector: 'app-movement-chart',
  imports: [DatePipe],
  templateUrl: './movement-chart.html',
  styleUrl: './movement-chart.css',
})
export class MovementChart {
  readonly days = input.required<DayTotal[]>();

  /** Fare veya klavye ile üzerine gelinen gün */
  protected readonly active = signal<number | null>(null);

  protected readonly totalIn = computed(() => this.days().reduce((sum, d) => sum + d.in, 0));
  protected readonly totalOut = computed(() => this.days().reduce((sum, d) => sum + d.out, 0));

  /** Y ekseni: 0'dan başlayan, yuvarlak adımlı 4 aralık */
  protected readonly ticks = computed(() => {
    const max = Math.max(...this.days().flatMap((d) => [d.in, d.out]), 0);
    const step = niceStep(max / 4);
    return [0, 1, 2, 3, 4].map((i) => i * step);
  });

  protected readonly max = computed(() => this.ticks()[4]);

  protected height(value: number): number {
    return (value / this.max()) * 100;
  }

  /** İpucu kutusu kenarlarda grafiğin dışına taşmasın */
  protected tooltipAlign(index: number): 'start' | 'center' | 'end' {
    const last = this.days().length - 1;
    return index <= 1 ? 'start' : index >= last - 1 ? 'end' : 'center';
  }
}

/** 1, 2, 5, 10, 20, 50 … dizisinden değeri karşılayan en küçük adım */
function niceStep(raw: number): number {
  if (raw <= 1) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const factor = [1, 2, 5, 10].find((f) => f * power >= raw)!;
  return factor * power;
}
