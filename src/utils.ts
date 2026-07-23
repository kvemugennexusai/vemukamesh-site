import type { CollectionEntry } from 'astro:content';
import readingTime from 'reading-time';

export function sortByDate(a: CollectionEntry<'writing'>, b: CollectionEntry<'writing'>) {
  return b.data.pubDate.getTime() - a.data.pubDate.getTime();
}

export function formatDate(d: Date): string {
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function readMinutes(body: string | undefined): number {
  if (!body) return 1;
  return Math.max(1, Math.round(readingTime(body).minutes));
}
