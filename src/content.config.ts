import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const writing = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/writing' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    category: z.enum(['customer-success', 'ecosystem-strategy', 'builder-series']),
    /** Pins a post's place within a multi-part series; unset posts fall below, newest first. */
    seriesOrder: z.number().int().positive().optional(),
    tags: z.array(z.string()).default([]),
    mediumUrl: z.string().url().optional(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { writing };
