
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

  const redisUrl = text('REDIS_URL');
  if (redisUrl && !/^rediss?:\/\//.test(redisUrl)) {
    errors.push('REDIS_URL redis:// ile başlamalı');
  }

  for (const key of [
    'JWT_REFRESH_EXPIRES_DAYS',
    'PORT',
    'THROTTLE_LIMIT',
    'TRUST_PROXY',
    'DB_POOL_MAX',
    'DB_POOL_TIMEOUT_MS',
    'DB_STATEMENT_TIMEOUT_MS',
  ]) {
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