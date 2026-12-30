import { Module } from '@nestjs/common';
import { DatabaseModule, HealthModule, MessagingModule } from '@edulaunch/nest-kit';
import * as schema from './infrastructure/db/schema.js';
import { DrizzleAcademicRecordRepository, DrizzleStudentRepository } from './infrastructure/db/drizzle-repositories.js';
import { env } from './config.js';
import { StudentRepository } from './modules/students/domain/student.repository.js';
import { AcademicRecordRepository } from './modules/academic-records/domain/academic-record.repository.js';
import { GetOrCreateMe, GetStudentSnapshot, PreviewLevelChange, UpdateEducationLevel } from './modules/students/application/student.use-cases.js';
import { AcademicRecordService } from './modules/academic-records/application/academic-record.use-cases.js';
import { ProfileController } from './presentation/profile.controller.js';
import { InsightsController } from './presentation/insights.controller.js';
import { InterestController } from './presentation/interest.controller.js';
import { RoadmapController } from './presentation/roadmap.controller.js';
import { InterestTestService } from './modules/interests/application/interest-test.service.js';

@Module({
  imports: [
    DatabaseModule.forRoot({ url: env.DATABASE_URL, schema }),
    MessagingModule.forRoot({ serviceName: 'profile', url: env.RABBITMQ_URL }),
    HealthModule,
  ],
  controllers: [ProfileController, InterestController, RoadmapController, InsightsController],
  providers: [
    { provide: StudentRepository, useClass: DrizzleStudentRepository },
    { provide: AcademicRecordRepository, useClass: DrizzleAcademicRecordRepository },
    GetOrCreateMe,
    UpdateEducationLevel,
    PreviewLevelChange,
    GetStudentSnapshot,
    AcademicRecordService,
    InterestTestService,
  ],
})
export class AppModule {}
