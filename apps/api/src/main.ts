import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,            // strip fields not in the DTO
      forbidNonWhitelisted: true, // 400 if the body has unknown fields
      transform: true,            // give the controller a real DTO instance
    })
  )
  await app.listen(process.env.PORT ?? 4000);
}
void bootstrap();
