import { BaseServiceEnv, loadEnv } from '@edulaunch/nest-kit';
import { z } from 'zod';

export const env = loadEnv(
  BaseServiceEnv.extend({
    /** Where downloaded models are kept (shared with the recommendation service, ignored by git). */
    MODELS_DIR: z.string().default('../../.cache/models'),
    /** The multilingual text model that ranks career drafts (loaded only when an admin prepares drafts). */
    EMBEDDING_MODEL: z.string().default('Xenova/multilingual-e5-small'),
  }),
);
