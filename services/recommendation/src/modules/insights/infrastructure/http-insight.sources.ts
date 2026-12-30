import { Injectable } from '@nestjs/common';
import { StudentFacts, StudyLevel } from '@edulaunch/contracts';
import { z } from 'zod';
import type { CatalogueGateway } from '../../recommendations/application/ports.js';
import { ServiceClient } from '../../recommendations/infrastructure/http-gateways.js';
import { InsightSources, type CatalogueSnapshot } from '../application/ports.js';

/** The catalogue changes a few times a day at most and takes some 30 pages to read: one minute's copy is shared. */
const CATALOGUE_TTL = 60_000;

@Injectable()
export class HttpInsightSources extends InsightSources {
  private readonly catalogueClient: ServiceClient;
  private readonly profileClient: ServiceClient;
  private copy: { until: number; value: Promise<CatalogueSnapshot> } | null = null;

  constructor(
    private readonly gateway: CatalogueGateway,
    urls: { catalogue: string; profile: string },
    internalToken: string,
  ) {
    super();
    this.catalogueClient = new ServiceClient(urls.catalogue, internalToken);
    this.profileClient = new ServiceClient(urls.profile, internalToken);
  }

  catalogue(): Promise<CatalogueSnapshot> {
    if (this.copy && this.copy.until > Date.now()) return this.copy.value;
    const value = this.read();
    const copy = { until: Date.now() + CATALOGUE_TTL, value };
    this.copy = copy;
    // A failed read is not kept: the next visit tries again.
    value.catch(() => {
      if (this.copy === copy) this.copy = null;
    });
    return value;
  }

  private async read(): Promise<CatalogueSnapshot> {
    const named = z.array(z.object({ id: z.uuid(), name: z.string(), nameEn: z.string().nullable().default(null) }));
    const [programmes, institutions, fields, subjects] = await Promise.all([
      this.gateway.programmesAt([...StudyLevel.options]),
      this.catalogueClient.get('/institutions', z.array(z.object({ id: z.uuid(), name: z.string(), shortName: z.string().nullable() }))),
      this.catalogueClient.get('/fields', named),
      this.catalogueClient.get('/subjects', named),
    ]);
    return { programmes, institutions, fields, subjects };
  }

  students() {
    return this.profileClient.get('/internal/insights/students', z.array(StudentFacts));
  }
}
