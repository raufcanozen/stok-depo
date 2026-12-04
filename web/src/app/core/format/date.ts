const pad = (n: number) => String(n).padStart(2, '0');

/** Yerel saate göre 'YYYY-MM-DD' (ör. 2026-12-02). Dosya adları ve tarih alanları için. */
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Yerel saate göre 'DD.MM.YYYY HH:mm' (ör. 02.12.2026 14:05) */
export function localDateTime(date: Date): string {
  return (
    `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** Günün başlangıcı (yerel saatle 00:00:00.000) */
export function startOfDay(date = new Date()): Date {
  return new Date(new Date(date).setHours(0, 0, 0, 0));
}

/** Günün sonu (yerel saatle 23:59:59.999) */
export function endOfDay(date = new Date()): Date {
  return new Date(new Date(date).setHours(23, 59, 59, 999));
}
