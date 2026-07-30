export const SITE = {
  title: 'Kamesh Vemu',
  tagline: 'GTM strategy executive for cloud & AI platforms. Engineer first.',
  description:
    'Kamesh Vemu — senior GTM strategy & operations executive for cloud and AI platforms (VMware, EDB, Salesforce, McKinsey) with a silicon engineering foundation (Broadcom, AMD).',
  url: 'https://vemukamesh.com',
  author: 'Kamesh Vemu',
  email: 'vemukamesh@gmail.com',
  linkedin: 'https://www.linkedin.com/in/kameshvemu',
  locale: 'en_US',
};

/** Writing sections, in reading order. `slug` is the frontmatter `category` value. */
export const WRITING_CATEGORIES = [
  {
    slug: 'customer-success',
    label: 'Customer Success',
    blurb:
      'Monetizing and operationalizing customer success — offering design, pricing, value realization, and the financial case behind it.',
  },
  {
    slug: 'ecosystem-strategy',
    label: 'Ecosystem Strategy & Business Development',
    blurb:
      'Partnerships and GTM across the cloud and gen-AI ecosystem — hyperscalers, global system integrators, and where enterprise value accrues.',
  },
  {
    slug: 'builder-series',
    label: 'Builder Series',
    blurb:
      'Hands-on systems work from edge to data center — a four-machine AI lab, benchmarked end to end by a strategist who still writes code.',
  },
] as const;

export type WritingCategory = (typeof WRITING_CATEGORIES)[number]['slug'];

export const NAV = [
  { href: '/writing', label: 'Writing' },
  { href: '/projects', label: 'Projects' },
  { href: '/resume', label: 'Résumé' },
  { href: '/about', label: 'About' },
];
