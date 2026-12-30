import { Module } from '@nestjs/common';
import { DatabaseModule, HealthModule, MessagingModule } from '@edulaunch/nest-kit';
import * as schema from './infrastructure/db/schema.js';
import { env } from './config.js';

/** Nothing runs here at the moment: student notices were removed on 31 Dec 2026. The empty tables are kept. */
@Module({
  imports: [
    DatabaseModule.forRoot({ url: env.DATABASE_URL, schema }),
    MessagingModule.forRoot({ serviceName: 'engagement', url: env.RABBITMQ_URL }),
    HealthModule,
  ],
})
export class AppModule {}
