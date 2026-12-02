/**
 * Uygulama açılırken ortam değişkenlerini kontrol eder (ConfigModule.forRoot({ validate })).
 * Eksik veya hatalı bir değer varsa uygulama HİÇ başlamaz ve hangi değerin sorunlu
 * olduğunu yazar. Böylece yanlış ayarla "çalışıyor gibi görünen" bir sunucu olmaz.
 */
export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const errors: string[] = [];
  const text = (key: string) => (typeof config[key] === 'string' ? (config[key] as string) : '');

  if (!/^postgres(ql)?:\/\//.test(text('DATABASE_URL'))) {
    errors.push('DATABASE_URL tanımlı değil veya postgresql:// ile başlamıyor');
  }

  // Kısa bir anahtar tahmin edilebilir; JWT imzası güvensiz olur
  if (text('JWT_ACCESS_SECRET').length < 32) {
    errors.push('JWT_ACCESS_SECRET en az 32 karakter olmalı');
  }

  const expiresIn = text('JWT_ACCESS_EXPIRES_IN');
  if (expiresIn && !/^\d+[smhd]$/.test(expiresIn)) {
    errors.push("JWT_ACCESS_EXPIRES_IN '15m', '1h' gibi bir süre olmalı");
  }

  for (const key of ['JWT_REFRESH_EXPIRES_DAYS', 'PORT']) {
    const value = text(key);
    if (value && !/^[1-9]\d*$/.test(value)) {
      errors.push(`${key} pozitif bir tam sayı olmalı`);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Ortam değişkenleri hatalı (.env dosyasını kontrol edin):\n- ${errors.join('\n- ')}`);
  }
  return config;
}