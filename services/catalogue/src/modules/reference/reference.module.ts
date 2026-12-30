import { Controller, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe } from '@nestjs/common';
import { FieldWork, IndustryFields, StudyFields, studyFieldOf } from '@edulaunch/contracts';
import { DRIZZLE, Public, type Database } from '@edulaunch/nest-kit';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import * as schema from '../../infrastructure/db/schema.js';

const activityCols = {
  id: schema.activities.id,
  fieldId: schema.activities.fieldId,
  title: schema.activities.title,
  titleEn: schema.activities.titleEn,
  type: schema.activities.type,
  summary: schema.activities.summary,
  summaryEn: schema.activities.summaryEn,
  minutes: schema.activities.minutes,
};

/** Read-only lookup data (query side). No business rules, so no domain layer. */
@Injectable()
export class ReferenceQueries {
  constructor(@Inject(DRIZZLE) private readonly db: Database<typeof schema>) {}

  subjects() {
    return this.db
      .select({
        id: schema.subjects.id,
        name: schema.subjects.name,
        nameEn: schema.subjects.nameEn,
        aliases: schema.subjects.aliases,
        qualification: schema.subjects.qualification,
        category: schema.subjects.category,
        isMandatory: schema.subjects.isMandatory,
      })
      .from(schema.subjects)
      .orderBy(schema.subjects.name);
  }

  fields() {
    return this.db.select().from(schema.fields).orderBy(schema.fields.name);
  }

  beforeDegree() {
    const p = schema.programs;
    return this.db.select({ name: p.name, necCode: p.necCode }).from(p).where(and(eq(p.publishStatus, 'published'), inArray(p.studyLevel, ['diploma', 'certificate']))).orderBy(p.name, p.necCode);
  }

  /** National Education Code fields (code, name and the broad field it belongs to), to name a field of study. */
  necFields() {
    return this.db.select({ code: schema.necFields.code, name: schema.necFields.name, nameMs: schema.necFields.nameMs, fieldId: schema.necFields.fieldId }).from(schema.necFields).orderBy(schema.necFields.code);
  }

  /** Exploration activities that have content, with the field each one belongs to. Steps only for one activity. */
  activities() {
    return this.db
      .select({ ...activityCols, fieldName: schema.fields.name, fieldNameEn: schema.fields.nameEn })
      .from(schema.activities)
      .innerJoin(schema.fields, eq(schema.fields.id, schema.activities.fieldId))
      .where(isNotNull(schema.activities.content))
      .orderBy(schema.activities.title);
  }

  async activity(id: string) {
    const [row] = await this.db
      .select({ ...activityCols, content: schema.activities.content, fieldName: schema.fields.name, fieldNameEn: schema.fields.nameEn })
      .from(schema.activities)
      .innerJoin(schema.fields, eq(schema.fields.id, schema.activities.fieldId))
      .where(eq(schema.activities.id, id));
    return row?.content ? row : undefined;
  }

  /** Distinct ePanduan institution codes, for the content service's weekly re-check. */
  async epanduanCodes() {
    const rows = await this.db.selectDistinct({ code: schema.institutions.epanduanCode }).from(schema.institutions).where(isNotNull(schema.institutions.epanduanCode));
    return rows.map((r) => r.code!).filter((c) => /^[A-Z]{2}$/.test(c)).sort();
  }

  institutions() {
    return this.db
      .select({
        id: schema.institutions.id,
        name: schema.institutions.name,
        shortName: schema.institutions.shortName,
        type: schema.institutions.type,
        websiteUrl: schema.institutions.websiteUrl,
        /** Whether students can see any of its programmes; the public pages list only those that have some. */
        hasPublished: sql<boolean>`exists (select 1 from ${schema.programs} p where p.institution_id = ${schema.institutions.id} and p.publish_status = 'published')`,
      })
      .from(schema.institutions)
      .orderBy(schema.institutions.name);
  }
}

@Controller()
export class ReferenceController {
  constructor(private readonly queries: ReferenceQueries) {}

  @Public()
  @Get('subjects')
  subjects() {
    return this.queries.subjects();
  }

  @Public()
  @Get('fields')
  fields() {
    return this.queries.fields();
  }

  @Public()
  @Get('nec-fields')
  necFields() {
    return this.queries.necFields();
  }

  @Public()
  @Get('activities')
  activities() {
    return this.queries.activities();
  }

  @Public()
  @Get('activities/:id')
  async activity(@Param('id', ParseUUIDPipe) id: string) {
    const row = await this.queries.activity(id);
    if (!row) throw new NotFoundException();
    return row;
  }

  /** Service-to-service (internal token only; the gateway does not route /internal). */
  @Public()
  @Get('internal/epanduan-codes')
  epanduanCodes() {
    return this.queries.epanduanCodes();
  }

  /** Published diplomas and certificates by name with their field of study, whose related fields the content service's AI works out. */
  @Public()
  @Get('internal/programme-fields')
  async programmeFields() {
    const fields = new Map<string, string>();
    for (const p of await this.queries.beforeDegree()) {
      const field = studyFieldOf(p);
      if (field && !fields.has(p.name)) fields.set(p.name, field);
    }
    return [...fields].map(([name, field]) => ({ name, field }));
  }

  /** What the content service's AI is given to place a skills or vocational course in a field of study. */
  @Public()
  @Get('internal/course-fields')
  courseFields() {
    return { fields: StudyFields.map((f) => ({ key: f.key, name: f.en, work: FieldWork[f.key] ?? '' })), industries: IndustryFields };
  }

  @Public()
  @Get('institutions')
  institutions() {
    return this.queries.institutions();
  }
}

@Module({ controllers: [ReferenceController], providers: [ReferenceQueries] })
export class ReferenceModule {}
