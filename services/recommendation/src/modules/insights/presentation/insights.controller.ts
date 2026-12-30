import { Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { MalaysianStates, StudentGroups } from '@edulaunch/contracts';
import { Roles, ZodPipe } from '@edulaunch/nest-kit';
import { InsightsService } from '../application/insights.service.js';

/** A day in Malaysia, as its first moment. */
const Day = z.iso.date().transform((d) => new Date(`${d}T00:00:00+08:00`));

const Filters = z.object({
  group: z.enum(StudentGroups).optional(),
  state: z.enum(MalaysianStates).optional(),
  /** Students who registered from this day. */
  from: Day.optional(),
  /** The last day included. */
  to: Day.transform((d) => new Date(d.getTime() + 86_400_000)).optional(),
});

/** Statistics for administrators: shares of students only, never a student or a small group. */
@Roles('admin')
@Controller('insights')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  overview(@Query(new ZodPipe(Filters)) filters: z.infer<typeof Filters>) {
    return this.insights.overview(filters);
  }

  @Post('refresh')
  @HttpCode(202)
  refresh() {
    return this.insights.refresh();
  }
}
