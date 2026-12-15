import { BaseServiceEnv, loadEnv } from '@edulaunch/nest-kit';
import { z } from 'zod';

export const env = loadEnv(
  BaseServiceEnv.extend({
    /** Where downloaded models are kept (shared with the recommendation service, ignored by git). */
    MODELS_DIR: z.string().default('../../.cache/models'),
    /** The multilingual text model that ranks career drafts (loaded only when an admin prepares drafts). */
    EMBEDDING_MODEL: z.string().default('Xenova/multilingual-e5-small'),
    /** The free local text model (`pnpm ai:start`) that proposes English for text the glossary cannot read. */
    LLM_URL: z.string().default('http://127.0.0.1:8090'),
  }),
);
