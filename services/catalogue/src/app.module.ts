import { Module } from '@nestjs/common';
import { DatabaseModule, HealthModule, MessagingModule } from '@edulaunch/nest-kit';
import * as schema from './infrastructure/db/schema.js';
import { env } from './config.js';
import { ProgrammesModule } from './modules/programmes/programmes.module.js';
import { RequirementsModule } from './modules/requirements/requirements.module.js';
import { ReferenceModule } from './modules/reference/reference.module.js';
import { PublishingModule } from './modules/publishing/publishing.module.js';
import { CareersModule } from './modules/careers/careers.module.js';
import { InstitutionsModule } from './modules/institutions/institutions.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { CareerDraftsModule } from './modules/career-drafts/career-drafts.module.js';
import { AfterForm3Module } from './modules/after-form3/after-form3.module.js';
import { TranslationsModule } from './modules/translations/translations.module.js';

@Module({
  imports: [
    DatabaseModule.forRoot({ url: env.DATABASE_URL, schema }),
    MessagingModule.forRoot({ serviceName: 'catalogue', url: env.RABBITMQ_URL }),
    HealthModule,
    PublishingModule,
    ProgrammesModule,
    RequirementsModule,
    ReferenceModule,
    CareersModule,
    InstitutionsModule,
    AdminModule,
    CareerDraftsModule,
    TranslationsModule,
    AfterForm3Module,
  ],
})
export class AppModule {}
