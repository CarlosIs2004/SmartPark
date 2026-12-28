import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { PersonaModule } from './persona/persona.module';
import { CuentasModule } from './cuentas/cuentas.module';
import { RolModule } from './rol/rol.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal:true,
      envFilePath:"../.env"
    }),
    TypeOrmModule.forRootAsync({
      inject:[ConfigService],
      useFactory:(config:ConfigService)=>({
       type: 'postgres',
       host: config.get<string>('DB_HOST', 'localhost'),
       port: config.get<number>('DB_PORT', 5434),
       // A non-empty DB_* overrides POSTGRES_* so tests can target biblioteca_test.
       username: config.get<string>('DB_USER') || config.get<string>('POSTGRES_USER'),
       password: config.get<string>('DB_PASSWORD') || config.get<string>('POSTGRES_PASSWORD'),
       database: config.get<string>('DB_NAME') || config.get<string>('POSTGRES_DB'),
       autoLoadEntities: true,
       synchronize: false,

      })

    }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'backend',
    }),
    PersonaModule,
    RolModule,
    AuthModule,
    CuentasModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
