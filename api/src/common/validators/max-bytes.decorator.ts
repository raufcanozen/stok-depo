import { ValidateBy, ValidationOptions } from 'class-validator';
/**
 * Metnin UTF-8 bayt uzunluğu en fazla `max` olmalı. Karakter sayısından farklıdır:
 * "ğ", "ş", "ü" gibi harfler 2 bayt yer kaplar.
 */
export function MaxBytes(max: number, options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'maxBytes',
      constraints: [max],
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= max,
        defaultMessage: () => `En fazla ${max} bayt olabilir`,
      },
    },
    options,
  );
}