import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import pg from 'pg';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DocumentsModule } from './documents/documents.module.js';
import { ResetModule } from './reset/reset.module.js';
import { StudentsModule } from './students/students.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const common = {
          type: 'postgres' as const,
          // Passed explicitly (TypeORM would otherwise load it by name) so Vercel ships it.
          driver: pg,
          autoLoadEntities: true,
          // Schema is created from the entities. Fine for a demo; production would use migrations.
          synchronize: config.get('DB_SYNCHRONIZE', 'true') === 'true',
          // Small pool: on Vercel every running function instance opens its own connections.
          extra: { max: Number(config.get('DB_POOL_MAX', 5)) },
        };
        // Hosted databases (Neon) give one connection string and require SSL.
        const url = config.get<string>('DATABASE_URL');
        if (url) return { ...common, url, ssl: true };
        return {
          ...common,
          host: config.get<string>('DB_HOST', 'localhost'),
          port: Number(config.get('DB_PORT', 5432)),
          username: config.get<string>('DB_USER', 'postgres'),
          password: config.get<string>('DB_PASSWORD', 'postgres'),
          database: config.get<string>('DB_NAME', 'student_forms'),
        };
      },
    }),
    StudentsModule,
    DocumentsModule,
    AuthModule,
    AdminModule,
    ResetModule,
  ],
})
export class AppModule {}
