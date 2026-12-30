import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCaller, Roles, ZodPipe, type Caller } from '@edulaunch/nest-kit';
import { GetRoadmap } from '../application/get-roadmap.use-case.js';
import { GetNextProgrammes } from '../application/get-next-programmes.use-case.js';
import { Qualifications, UnverifiedQualifications } from '../domain/progression.js';

const RoadmapQuery = z.object({
  /** A field of study (see StudyFields); an unknown one falls back to the best fit. */
  field: z.string().max(60).optional(),
  /** Look at the path of a qualification EduLaunch holds no verified requirements for (IGCSE, IB…). */
  as: z.enum(UnverifiedQualifications).optional(),
});
type RoadmapQuery = z.infer<typeof RoadmapQuery>;

const NextQuery = z.object({
  field: z.string().max(60),
  /** The qualification taken before, and the programme, course or stream chosen there. */
  from: z.enum(Qualifications),
  name: z.string().max(300).optional(),
  to: z.enum(Qualifications),
});
type NextQuery = z.infer<typeof NextQuery>;

@Roles('student')
@Controller('me/roadmap')
export class RoadmapController {
  constructor(
    private readonly roadmap: GetRoadmap,
    private readonly next: GetNextProgrammes,
  ) {}

  @Get()
  get(@CurrentCaller() caller: Caller, @Query(new ZodPipe(RoadmapQuery)) query: RoadmapQuery) {
    return this.roadmap.execute({ caller, field: query.field ?? null, viewAs: query.as ?? null });
  }

  /** Programmes that follow on from the one chosen before. */
  @Get('next')
  after(@CurrentCaller() caller: Caller, @Query(new ZodPipe(NextQuery)) query: NextQuery) {
    return this.next.execute({ caller, field: query.field, before: { qualification: query.from, name: query.name ?? null }, to: query.to });
  }
}
