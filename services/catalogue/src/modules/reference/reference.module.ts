import { Controller, Get, Inject, Injectable, Module } from '@nestjs/common';
import { DRIZZLE, Public, type Database } from '@edulaunch/nest-kit';
import * as schema from '../../infrastructure/db/schema.js';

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

  /** National Education Code fields (code, name and the broad field it belongs to), to name a field of study. */
  necFields() {
    return this.db.select({ code: schema.necFields.code, name: schema.necFields.name, fieldId: schema.necFields.fieldId }).from(schema.necFields).orderBy(schema.necFields.code);
  }

  institutions() {
    return this.db
      .select({
        id: schema.institutions.id,
        name: schema.institutions.name,
        shortName: schema.institutions.shortName,
        type: schema.institutions.type,
        websiteUrl: schema.institutions.websiteUrl,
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
  @Get('institutions')
  institutions() {
    return this.queries.institutions();
  }
}

@Module({ controllers: [ReferenceController], providers: [ReferenceQueries] })
export class ReferenceModule {}
