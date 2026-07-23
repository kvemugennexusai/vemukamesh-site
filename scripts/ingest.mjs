// One-time ingest: Medium HTML exports -> clean Markdown content collection entries.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { JSDOM } from 'jsdom';
import TurndownService from 'turndown';

const POSTS_DIR = '/Users/kameshvemu/personalwebsite/posts';
const OUT_DIR = '/Users/kameshvemu/vemukamesh-site/src/content/writing';
const IMG_DIR = '/Users/kameshvemu/vemukamesh-site/public/writing/images';
const IMG_URL_BASE = '/writing/images';

mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(IMG_DIR, { recursive: true });

const td = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  emDelimiter: '*',
});
// Preserve figure captions as italic line under image.
td.addRule('figure', {
  filter: 'figure',
  replacement: (content, node) => {
    const img = node.querySelector('img');
    const cap = node.querySelector('figcaption');
    if (!img) return content;
    const src = img.getAttribute('src') || '';
    const alt = (img.getAttribute('alt') || cap?.textContent || '').replace(/\n/g, ' ').trim();
    let out = `\n\n![${alt}](${src})`;
    if (cap && cap.textContent.trim()) out += `\n*${cap.textContent.trim()}*`;
    return out + '\n\n';
  },
});

function slugify(s) {
  return s.toLowerCase()
    .replace(/['’"]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 80);
}

function yamlEscape(s) {
  return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

// Tag inference from title + body text.
const TAG_RULES = [
  [/edge|jetson|orin|raspberry|dgx|mac studio|on-?device|paged attention|vector search/i, 'Edge AI'],
  [/hyperscaler|aws|azure|gcp|co-?sell/i, 'Cloud GTM'],
  [/gsi|system integrator|partner|ecosystem|business development/i, 'Partnerships'],
  [/customer success|deflection|retention|renewal/i, 'Customer Success'],
  [/value sell|roi|business value|pricing|monetiz/i, 'Value & Pricing'],
  [/gen ?ai|generative|llm|rag|agentic|turboquant|quantization|inference/i, 'Generative AI'],
  [/go-?to-?market|gtm|sales play|pipeline|coverage/i, 'GTM Strategy'],
  [/enterprise|b2b|platform/i, 'Enterprise Tech'],
];

function inferTags(title, text) {
  const hay = (title + ' ' + text).slice(0, 6000);
  const tags = [];
  for (const [re, tag] of TAG_RULES) {
    if (re.test(hay) && !tags.includes(tag)) tags.push(tag);
    if (tags.length >= 4) break;
  }
  if (tags.length < 2) tags.push('Enterprise Tech', 'GTM Strategy');
  return [...new Set(tags)].slice(0, 4);
}

async function downloadImage(url, seen) {
  try {
    // derive filename
    const idMatch = url.match(/\/([^/?#]+\.(?:jpe?g|png|gif|webp))/i);
    let fname = idMatch ? idMatch[1] : ('img-' + Buffer.from(url).toString('hex').slice(0, 12) + '.png');
    fname = fname.replace(/[^a-zA-Z0-9._-]/g, '_');
    if (seen.has(url)) return seen.get(url);
    // dedupe filename collisions
    let dest = join(IMG_DIR, fname);
    let i = 1;
    while (existsSync(dest) && !seen.hasFile?.(fname)) {
      const dot = fname.lastIndexOf('.');
      dest = join(IMG_DIR, fname.slice(0, dot) + '-' + i + fname.slice(dot));
      fname = basename(dest);
      i++;
    }
    const res = await fetch(url);
    if (!res.ok) { console.error('  ! image', res.status, url); return null; }
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(dest, buf);
    const localUrl = `${IMG_URL_BASE}/${fname}`;
    seen.set(url, localUrl);
    return localUrl;
  } catch (e) {
    console.error('  ! image error', url, e.message);
    return null;
  }
}

const files = readdirSync(POSTS_DIR)
  .filter(f => f.endsWith('.html') && !f.startsWith('draft_') && !f.startsWith('README') && !f.startsWith('ips'))
  .sort();

const manifest = [];

for (const file of files) {
  const html = readFileSync(join(POSTS_DIR, file), 'utf8');
  const dom = new JSDOM(html);
  const doc = dom.window.document;

  const title = (doc.querySelector('h1.p-name')?.textContent
    || doc.querySelector('title')?.textContent || file).trim();
  const subtitleEl = doc.querySelector('section[data-field="subtitle"], .p-summary');
  let subtitle = subtitleEl?.textContent?.trim() || '';

  const timeEl = doc.querySelector('time.dt-published, time[datetime]');
  const pubDate = timeEl?.getAttribute('datetime')?.slice(0, 10)
    || file.slice(0, 10);
  const canonical = doc.querySelector('a.p-canonical')?.getAttribute('href') || '';

  const body = doc.querySelector('section[data-field="body"], .e-content');
  if (!body) { console.error('no body:', file); continue; }

  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();

  // Remove the duplicated leading h4 title + subtitle paragraph Medium injects.
  const firstH = body.querySelector('h1,h2,h3,h4');
  if (firstH && norm(firstH.textContent) === norm(title)) firstH.remove();
  // Remove leading paragraph that just repeats the subtitle (Medium's bolded standfirst).
  const firstP = body.querySelector('p');
  if (firstP && subtitle && norm(firstP.textContent) === norm(subtitle)) firstP.remove();
  // Remove trailing hashtag paragraph
  body.querySelectorAll('p').forEach(p => {
    const t = p.textContent.trim();
    if (/^#[A-Za-z]/.test(t) && (t.match(/#/g)||[]).length >= 3) p.remove();
  });
  // strip section-divider hr at very top
  const firstHr = body.querySelector('hr');
  if (firstHr && !firstHr.previousElementSibling) firstHr.remove();

  // Download images
  const seen = new Map();
  const imgs = [...body.querySelectorAll('img')];
  for (const img of imgs) {
    const src = img.getAttribute('src');
    if (!src) continue;
    if (/^https?:\/\//.test(src)) {
      const local = await downloadImage(src, seen);
      if (local) img.setAttribute('src', local);
    }
  }

  let md = td.turndown(body.innerHTML);
  // tidy: collapse >2 blank lines
  md = md.replace(/\n{3,}/g, '\n\n').trim() + '\n';

  // Normalize heading order so there are no downward level skips (a11y
  // heading-order). The article <h1> is the page title, so the first body
  // heading is <h2> and no heading is ever more than one level deeper than
  // the one before it. Relative structure (deeper / same / shallower) is kept.
  let prevOrig = 1;
  let prevOut = 1;
  md = md.replace(/^(#{1,6}) /gm, (_, hashes) => {
    const orig = hashes.length;
    let out;
    if (orig > prevOrig) out = prevOut + 1;
    else if (orig === prevOrig) out = prevOut;
    else out = prevOut - (prevOrig - orig);
    out = Math.max(2, Math.min(out, prevOut + 1, 6));
    prevOrig = orig;
    prevOut = out;
    return '#'.repeat(out) + ' ';
  });

  const bodyText = body.textContent.replace(/\s+/g, ' ').trim();
  if (!subtitle) subtitle = bodyText.slice(0, 160).trim();
  const description = subtitle.length > 200 ? subtitle.slice(0, 197).trim() + '…' : subtitle;

  const tags = inferTags(title, bodyText);
  const slug = slugify(title.replace(/\s*[—-]\s*(Blog|Part)\b.*$/i, '').trim()) ||
    slugify(file.replace(/^\d{4}-\d{2}-\d{2}_/, '').replace(/-[a-f0-9]{8,}\.html$/, ''));
  const words = bodyText.split(/\s+/).length;

  const fm = [
    '---',
    `title: ${yamlEscape(title)}`,
    `description: ${yamlEscape(description)}`,
    `pubDate: ${pubDate}`,
    `tags: [${tags.map(yamlEscape).join(', ')}]`,
    canonical ? `mediumUrl: ${yamlEscape(canonical)}` : '',
    '---',
    '',
  ].filter(Boolean).join('\n');

  writeFileSync(join(OUT_DIR, slug + '.md'), fm + '\n' + md);
  manifest.push({ slug, title, pubDate, tags, words, images: seen.size });
  console.log('✓', pubDate, slug, `(${words}w, ${seen.size} img)`);
}

manifest.sort((a, b) => (a.pubDate < b.pubDate ? 1 : -1));
writeFileSync('/Users/kameshvemu/vemukamesh-site/scripts/manifest.json', JSON.stringify(manifest, null, 2));
console.log('\nTotal:', manifest.length, 'articles');
