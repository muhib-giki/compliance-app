import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(cookieParser())

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,            // strip fields not in the DTO
      forbidNonWhitelisted: true, // 400 if the body has unknown fields
      transform: true,            // give the controller a real DTO instance
    })
  )

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Compliance API')
    .setDescription('US LLC compliance command-center API')
    .setVersion('1.0')
    .addBearerAuth()                 // adds the "Authorize" button for JWTs
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);   // serves the UI at /docs

  await app.listen(process.env.PORT ?? 4000);
}
void bootstrap();
