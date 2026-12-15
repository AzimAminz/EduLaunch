import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCaller, Roles, ZodPipe, type Caller } from '@edulaunch/nest-kit';
import { CheckEligibility } from '../application/check-eligibility.use-case.js';
import { FindPathways } from '../application/find-pathways.use-case.js';

const WhatIfInput = z.object({ grades: z.array(z.object({ subjectId: z.uuid(), grade: z.string().min(1).max(3) })).max(30) });
type WhatIfInput = z.infer<typeof WhatIfInput>;

@Roles('student')
@Controller('me/eligibility')
export class EligibilityController {
  constructor(private readonly check: CheckEligibility) {}

  /** "Can I enter this programme?", checked against the student's confirmed results and entry route. */
  @Get(':programId')
  programme(@CurrentCaller() caller: Caller, @Param('programId', ParseUUIDPipe) programId: string) {
    return this.check.execute({ caller, programId });
  }

  /** The same check with some grades changed ("what if I get B in Mathematics?"); nothing is saved. */
  @Post(':programId/what-if')
  @HttpCode(200)
  whatIf(@CurrentCaller() caller: Caller, @Param('programId', ParseUUIDPipe) programId: string, @Body(new ZodPipe(WhatIfInput)) body: WhatIfInput) {
    return this.check.execute({ caller, programId, overrides: body.grades });
  }
}

@Roles('student')
@Controller('me/pathways')
export class PathwaysController {
  constructor(private readonly find: FindPathways) {}

  /** Other ways into a programme the student cannot enter yet: a step first, or a similar programme. */
  @Get(':programId')
  programme(@CurrentCaller() caller: Caller, @Param('programId', ParseUUIDPipe) programId: string) {
    return this.find.execute({ caller, programId });
  }
}
