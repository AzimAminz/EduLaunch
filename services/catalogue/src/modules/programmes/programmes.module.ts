import { Module } from '@nestjs/common';
import { ProgramRepository } from './domain/program.repository.js';
import { DrizzleProgramRepository } from './infrastructure/drizzle-program.repository.js';
import { SearchProgrammes } from './application/search-programmes.use-case.js';
import { GetProgramme } from './application/get-programme.use-case.js';
import { CreateProgramme, DeleteProgramme, RecordAverageMerit, RemoveEntryRoute, ChangeProgrammeStatus, SetEntryRoutes, UpdateProgramme } from './application/manage-programme.use-cases.js';
import { ProgrammesController } from './presentation/programmes.controller.js';

@Module({
  controllers: [ProgrammesController],
  providers: [{ provide: ProgramRepository, useClass: DrizzleProgramRepository }, SearchProgrammes, GetProgramme, CreateProgramme, UpdateProgramme, ChangeProgrammeStatus, DeleteProgramme, RecordAverageMerit, SetEntryRoutes, RemoveEntryRoute],
  exports: [ProgramRepository],
})
export class ProgrammesModule {}
