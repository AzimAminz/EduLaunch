import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCaller, Roles, ZodPipe, type Caller } from '@edulaunch/nest-kit';
import { GetRoadmap } from '../application/get-roadmap.use-case.js';
import { UnverifiedQualifications } from '../domain/progression.js';

const RoadmapQuery = z.object({
  /** A field of study (see StudyFields); an unknown one falls back to the best fit. */
  field: z.string().max(60).optional(),
  /** Look at the path of a qualification EduLaunch holds no verified requirements for (IGCSE, IB…). */
  as: z.enum(UnverifiedQualifications).optional(),
});
type RoadmapQuery = z.infer<typeof RoadmapQuery>;

@Roles('student')
@Controller('me/roadmap')
export class RoadmapController {
  constructor(private readonly roadmap: GetRoadmap) {}

  @Get()
  get(@CurrentCaller() caller: Caller, @Query(new ZodPipe(RoadmapQuery)) query: RoadmapQuery) {
    return this.roadmap.execute({ caller, field: query.field ?? null, viewAs: query.as ?? null });
  }
}
