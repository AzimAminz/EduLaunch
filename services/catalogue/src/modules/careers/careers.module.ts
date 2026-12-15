import { Controller, Get, Inject, Injectable, Module, Query } from '@nestjs/common';
import { and, eq, inArray, like } from 'drizzle-orm';
import { DRIZZLE, Public, type Database } from '@edulaunch/nest-kit';
import * as schema from '../../infrastructure/db/schema.js';
import { groupCareers, type CareerGroup } from './careers.js';

export interface CareersAnswer {
  /**
   * exact: occupations eMASCO links to this NEC field; reviewed: none are linked, so EduLaunch admins chose these
   * from the nearest field's MASCO occupations; narrow: occupations of the same narrow field (first three digits).
   */
  match: 'exact' | 'reviewed' | 'narrow' | 'none';
  release: { edition: string; source: string; url: string; retrievedAt: string } | null;
  groups: CareerGroup[];
}

/** Careers for a field of study, from MASCO 2020 (read-only reference data, query side). */
@Injectable()
export class CareerQueries {
  constructor(@Inject(DRIZZLE) private readonly db: Database<typeof schema>) {}

  async forNec(nec: string): Promise<CareersAnswer> {
    const [release] = await this.db.select().from(schema.mascoReleases).limit(1);
    if (!/^\d{4}$/.test(nec) || !release) return { match: 'none', release: release ?? null, groups: [] };
    const exact = await this.occupations(eq(schema.mascoOccupationNecs.necCode, nec));
    if (exact.length) return { match: 'exact', release, groups: groupCareers(exact) };
    const approved = this.db
      .select({ code: schema.careerDrafts.occupationCode })
      .from(schema.careerDrafts)
      .where(and(eq(schema.careerDrafts.necCode, nec), eq(schema.careerDrafts.status, 'approved')));
    const reviewed = await this.rows(inArray(schema.mascoOccupations.code, approved));
    if (reviewed.length) return { match: 'reviewed', release, groups: groupCareers(reviewed) };
    // NEC narrow fields end in 0 (0610 covers 0611–0619), so a broad programme code also looks one level wider.
    const rows = await this.occupations(like(schema.mascoOccupationNecs.necCode, `${nec.slice(0, 3)}%`));
    return { match: rows.length ? 'narrow' : 'none', release, groups: groupCareers(rows) };
  }

  /** Every unit group with its occupations and their NEC fields: what Ask AI indexes about careers. */
  async unitGroups() {
    const [release] = await this.db.select().from(schema.mascoReleases).limit(1);
    const units = await this.db.select().from(schema.mascoUnitGroups).orderBy(schema.mascoUnitGroups.code);
    const occupations = await this.db.select().from(schema.mascoOccupations).orderBy(schema.mascoOccupations.code);
    const necs = await this.db.select().from(schema.mascoOccupationNecs);
    const necBy = new Map<string, string[]>();
    for (const n of necs) necBy.set(n.occupationCode, [...(necBy.get(n.occupationCode) ?? []), n.necCode]);
    const byUnit = new Map<string, Array<{ code: string; title: string; titleEn: string | null; nec: string[] }>>();
    for (const o of occupations) byUnit.set(o.unitCode, [...(byUnit.get(o.unitCode) ?? []), { code: o.code, title: o.title, titleEn: o.titleEn, nec: necBy.get(o.code) ?? [] }]);
    return { release: release ?? null, unitGroups: units.map((u) => ({ ...u, occupations: byUnit.get(u.code) ?? [] })) };
  }

  private occupations(where: ReturnType<typeof eq>) {
    const codes = this.db.selectDistinct({ code: schema.mascoOccupationNecs.occupationCode }).from(schema.mascoOccupationNecs).where(where);
    return this.rows(inArray(schema.mascoOccupations.code, codes));
  }

  private rows(where: ReturnType<typeof eq>) {
    return this.db
      .select({
        code: schema.mascoOccupations.code,
        title: schema.mascoOccupations.title,
        titleEn: schema.mascoOccupations.titleEn,
        tvet: schema.mascoOccupations.tvet,
        unitCode: schema.mascoUnitGroups.code,
        unitTitle: schema.mascoUnitGroups.title,
        unitTitleEn: schema.mascoUnitGroups.titleEn,
        critical: schema.mascoUnitGroups.critical,
        salaries: schema.mascoUnitGroups.salaries,
      })
      .from(schema.mascoOccupations)
      .innerJoin(schema.mascoUnitGroups, eq(schema.mascoOccupations.unitCode, schema.mascoUnitGroups.code))
      .where(where);
  }
}

@Controller('careers')
export class CareersController {
  constructor(private readonly queries: CareerQueries) {}

  @Public()
  @Get('unit-groups')
  unitGroups() {
    return this.queries.unitGroups();
  }

  /** Careers linked to a NEC field of study (4 digits), e.g. GET /careers?nec=0613. */
  @Public()
  @Get()
  forNec(@Query('nec') nec = '') {
    return this.queries.forNec(nec);
  }
}

@Module({ controllers: [CareersController], providers: [CareerQueries] })
export class CareersModule {}
