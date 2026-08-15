// Generate public/resume.pdf from the same data as /resume, via headless Chrome.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resume as r } from '../src/data/resume.mjs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// Inline fonts as data URIs so the PDF renders identically offline.
function fontFace(family, file, weight, style = 'normal') {
  const path = `node_modules/${file}`;
  if (!existsSync(path)) return '';
  const b64 = readFileSync(path).toString('base64');
  return `@font-face{font-family:'${family}';font-weight:${weight};font-style:${style};font-display:swap;src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
}

const fonts = [
  fontFace('Fraunces', '@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2', '100 900'),
  fontFace('Source Serif 4', '@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2', '200 900'),
  fontFace('IBM Plex Mono', '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2', '400'),
  fontFace('IBM Plex Mono', '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2', '600'),
].join('');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const contacts = r.contacts.map((c) => esc(c.label)).join(' &nbsp;·&nbsp; ');

const experience = r.experience.map((j) => `
  <article class="job">
    <div class="job-head"><h3>${esc(j.org)}</h3><span class="period">${esc(j.period)}</span></div>
    <p class="role">${esc(j.role)}${j.location ? ` <span class="loc">· ${esc(j.location)}</span>` : ''}</p>
    ${j.intro ? `<p class="intro">${esc(j.intro)}</p>` : ''}
    ${j.bullets.length ? `<ul>${j.bullets.map((b) => `<li><strong>${esc(b.label)}:</strong> ${esc(b.body)}</li>`).join('')}</ul>` : ''}
    ${j.note ? `<p class="note">${esc(j.note)}</p>` : ''}
  </article>`).join('');

const education = r.education.map((e) => `
  <li><div class="edu-head"><span class="deg">${esc(e.degree)}</span><span class="period">${esc(e.period)}</span></div>${e.detail ? `<p class="det">${esc(e.detail)}</p>` : ''}</li>`).join('');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
${fonts}
@page { size: Letter; margin: 0.5in 0.7in; }
* { box-sizing: border-box; margin: 0; }
body { font-family: 'Source Serif 4', Georgia, serif; color: #1a1f24; font-size: 10pt; line-height: 1.36; }
h1,h2,h3 { font-family: 'Fraunces', Georgia, serif; }
.head { border-bottom: 2px solid #14181c; padding-bottom: 9px; margin-bottom: 12px; }
.head h1 { font-size: 25pt; font-weight: 600; letter-spacing: -0.01em; }
.title { color: #0a4a52; font-size: 10.5pt; margin: 3px 0 2px; }
.subtitle { font-family: 'IBM Plex Mono', monospace; font-size: 7.8pt; color: #545b64; margin-bottom: 6px; }
.contacts { font-family: 'IBM Plex Mono', monospace; font-size: 7.8pt; color: #545b64; letter-spacing: 0.01em; }
.sec { margin-top: 12px; }
.sec-h { font-family: 'IBM Plex Mono', monospace; font-size: 8pt; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; color: #0f6e78; border-bottom: 1px solid #e4e2dd; padding-bottom: 4px; margin-bottom: 7px; }
.summary { color: #2a3138; }
.job { margin-bottom: 8px; page-break-inside: avoid; }
.job-head { display: flex; justify-content: space-between; align-items: baseline; }
.job-head h3 { font-size: 11.5pt; font-weight: 600; }
.period { font-family: 'IBM Plex Mono', monospace; font-size: 7.6pt; color: #545b64; white-space: nowrap; }
.role { font-family: 'Fraunces', serif; font-style: italic; color: #2a3138; margin: 1px 0 4px; font-size: 10pt; }
.loc { color: #545b64; }
.intro { color: #2a3138; margin-bottom: 3px; }
.note { color: #545b64; font-size: 9pt; margin-top: 3px; }
ul { padding-left: 15px; }
li { margin-top: 2.5px; color: #2a3138; }
li::marker { color: #0f6e78; }
.tech-org { font-weight: 600; margin-bottom: 3px; }
.edu { list-style: none; padding: 0; }
.edu li { margin-bottom: 6px; }
.edu-head { display: flex; justify-content: space-between; align-items: baseline; }
.deg { font-weight: 600; }
.det { color: #545b64; font-size: 9.2pt; }
</style></head><body>
<div class="head">
  <h1>${esc(r.name)}</h1>
  <p class="title">${esc(r.title)}</p>
  <p class="subtitle">${esc(r.subtitle)}</p>
  <p class="contacts">${contacts}</p>
</div>
<div class="sec"><div class="sec-h">Summary</div><p class="summary">${esc(r.summary)}</p></div>
<div class="sec"><div class="sec-h">Experience</div>${experience}</div>
<div class="sec"><div class="sec-h">${esc(r.technical.heading)}</div><p class="tech-org">${esc(r.technical.org)}</p><p class="summary">${esc(r.technical.body)}</p></div>
<div class="sec"><div class="sec-h">Education</div><ul class="edu">${education}</ul></div>
</body></html>`;

const tmpHtml = 'scripts/.resume.html';
writeFileSync(tmpHtml, html);

execFileSync(CHROME, [
  '--headless',
  '--disable-gpu',
  '--no-pdf-header-footer',
  '--print-to-pdf=public/resume.pdf',
  `file://${process.cwd()}/${tmpHtml}`,
], { stdio: 'inherit' });

console.log('✓ public/resume.pdf generated');
