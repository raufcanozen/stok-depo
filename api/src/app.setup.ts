import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { requestLogger } from './common/middleware/request-logger.middleware.js';


export function setupApp(app: INestApplication): void {
  app.setGlobalPrefix('api');

  
  app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));

  
  app.use(requestLogger);

  // Gelen istek gövdelerini DTO kurallarına göre doğrula
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, 
      forbidNonWhitelisted: true, 
      transform: true, // "5" gibi string'leri DTO'daki tipe (number) çevir
    }),
  );

  // Tüm hataları tek formatta döndür
  app.useGlobalFilters(new AllExceptionsFilter());
}