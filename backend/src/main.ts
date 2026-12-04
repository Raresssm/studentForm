import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createApp } from './app.factory.js';

const app = await createApp();
const port = Number(process.env.PORT ?? 4000);

// API docs, local only: Vercel starts the app from api/index.js, not from this file.
const docs = new DocumentBuilder()
  .setTitle('studentForm API')
  .setDescription('Student forms, PDF signing and the admin panel. Sign in through /auth, then use Authorize with the token.')
  .addBearerAuth()
  .addTag('auth')
  .addTag('students')
  .addTag('documents')
  .addTag('admin')
  .addTag('users')
  .build();
SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, docs));

await app.listen(port);
console.log(`API listening on http://localhost:${port}/api, docs at http://localhost:${port}/api/docs`);
