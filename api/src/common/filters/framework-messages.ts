
export function translateFrameworkMessage(
  statusCode: number,
  message: string | string[],
): string | string[] {
  if (Array.isArray(message)) {
    // ValidationPipe (forbidNonWhitelisted): "property hack should not exist",
    // iç içe alanlarda "items.0.property hack should not exist"
    return message.map((m) =>
      m.replace(/^(.*?)property (\S+) should not exist$/, '$1$2 alanı kabul edilmiyor'),
    );
  }

  if (statusCode === 413) {
    return 'İstek gövdesi çok büyük (en fazla 100 KB)';
  }
  if (statusCode === 404 && /^Cannot [A-Z]+ /.test(message)) {
    return `Adres bulunamadı: ${message.slice('Cannot '.length)}`;
  }
  if (statusCode === 400 && message === 'Validation failed (numeric string is expected)') {

    return 'Adresteki id bir tam sayı olmalı';
  }
  if (statusCode === 400 && /JSON/.test(message)) {
    return 'İstek gövdesi geçerli bir JSON değil';
  }
  return message;
}