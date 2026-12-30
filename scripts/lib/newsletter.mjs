import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const PROFILES = {
  edu: {
    label: 'EduNewsletter',
    internalTag: '#newsletter-edu',
    sections: [
      ['news', 'News und Entwicklungen'],
      ['studies', 'Fachartikel und Studien'],
      ['blogs', 'Blogs und Praxisimpulse'],
      ['short', 'Kurz notiert'],
    ],
    cta: 'Originalbeitrag lesen',
  },
  material: {
    label: 'MaterialNewsletter',
    internalTag: '#newsletter-material',
    sections: [
      ['teaching-material', 'Unterrichtsmaterialien'],
      ['oer', 'Open Educational Resources'],
      ['tools', 'Digitale Werkzeuge'],
      ['collections', 'Materialsammlungen'],
    ],
    cta: 'Material öffnen',
  },
};

// Das Schema ist die verbindliche Quelle für strukturelle Regeln.
const schema = JSON.parse(readFileSync(path.join(ROOT, 'schemas', 'newsletter-issue.schema.json'), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strictTypes: false });
addFormats(ajv);
const validateSchema = ajv.compile(schema);

export async function readIssue(file) {
  const source = await fs.readFile(file, 'utf8');
  try {
    return JSON.parse(source);
  } catch (error) {
    throw new Error(`Ungültiges JSON in ${file}: ${error.message}`);
  }
}

export function validateIssue(issue) {
  const valid = validateSchema(issue);
  const errors = valid ? [] : validateSchema.errors.map((error) => {
    const location = error.instancePath || 'issue';
    const detail = error.params.missingProperty
      ? ` (${error.params.missingProperty})`
      : error.params.additionalProperty ? ` (${error.params.additionalProperty})` : '';
    return `${location}: ${error.message}${detail}`;
  });

  // Ergänzende fachliche Regeln, die nicht Teil des JSON-Schemas sind.
  const nonBlank = (value, location, minimum = 1) => {
    if (typeof value === 'string' && [...value.trim()].length < minimum) {
      errors.push(`${location} muss mindestens ${minimum} sichtbare Zeichen enthalten.`);
    }
  };
  if (!issue || typeof issue !== 'object' || Array.isArray(issue)) return errors;
  for (const field of ['title', 'subject', 'intro', 'closing']) nonBlank(issue[field], `issue.${field}`);
  if (Array.isArray(issue.ghostTags)) issue.ghostTags.forEach((value, i) => nonBlank(value, `ghostTags[${i}]`));
  if (!Array.isArray(issue.entries)) return errors;
  const seenUrls = new Set();
  for (const [index, entry] of issue.entries.entries()) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const location = `entries[${index}]`;
    for (const field of ['title', 'source']) nonBlank(entry[field], `${location}.${field}`);
    nonBlank(entry.summary, `${location}.summary`, 30);
    nonBlank(entry.relevance, `${location}.relevance`, 10);
    if (Array.isArray(entry.tags)) entry.tags.forEach((value, i) => nonBlank(value, `${location}.tags[${i}]`));
    if (typeof entry.url === 'string') {
      if (seenUrls.has(entry.url)) errors.push(`${location}.url ist innerhalb der Ausgabe doppelt.`);
      seenUrls.add(entry.url);
    }
    if (entry.image && typeof entry.image === 'object') nonBlank(entry.image.alt, `${location}.image.alt`);
    if (entry.material && typeof entry.material === 'object') {
      for (const field of ['materialType', 'license']) nonBlank(entry.material[field], `${location}.material.${field}`);
      for (const field of ['subjects', 'gradeLevels']) {
        if (Array.isArray(entry.material[field])) {
          entry.material[field].forEach((value, i) => nonBlank(value, `${location}.material.${field}[${i}]`));
        }
      }
    }
  }
  return errors;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeMarkdown(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replace(/[\\`*_{}\[\]()#+.!|~-]/g, '\\$&')
    .replace(/[\r\n]+/g, ' ');
}

function markdownUrl(value) {
  return value.replace(/[()<>\\\s]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}

function materialMeta(material) {
  const accessLabels = {
    free: 'Kostenlos',
    paid: 'Kostenpflichtig',
    freemium: 'Freemium',
    unknown: 'Unbekannt',
  };
  return `<ul>
<li><strong>Fach:</strong> ${escapeHtml(material.subjects.join(', '))}</li>
<li><strong>Stufe:</strong> ${escapeHtml(material.gradeLevels.join(', '))}</li>
<li><strong>Materialtyp:</strong> ${escapeHtml(material.materialType)}</li>
<li><strong>Lizenz:</strong> ${escapeHtml(material.license)}</li>
<li><strong>Zugang:</strong> ${accessLabels[material.access]}${material.loginRequired ? ', Anmeldung erforderlich' : ', keine Anmeldung erforderlich'}</li>
</ul>`;
}

function renderEntryHtml(entry, profile) {
  const image = entry.image
    ? `<figure><img src="${escapeHtml(entry.image.url)}" alt="${escapeHtml(entry.image.alt)}">${entry.image.caption ? `<figcaption>${escapeHtml(entry.image.caption)}</figcaption>` : ''}</figure>\n`
    : '';
  const meta = entry.material ? `${materialMeta(entry.material)}\n` : '';
  return `<h3>${escapeHtml(entry.publishedAt)} – <a href="${escapeHtml(entry.url)}">${escapeHtml(entry.title)}</a> – ${escapeHtml(entry.source)}</h3>
${image}<p>${escapeHtml(entry.summary)}</p>
<p><strong>Relevanz:</strong> ${escapeHtml(entry.relevance)}</p>
${meta}<p><a href="${escapeHtml(entry.url)}">${profile.cta}</a></p>`;
}

function renderSponsorHtml() {
  return `<pre>+--------------------------------+
| Sponsor                        |
| Hier könnte deine Nachricht    |
| stehen.                        |
+--------------------------------+</pre>`;
}

export async function renderHtml(issue) {
  const errors = validateIssue(issue);
  if (errors.length > 0) throw new Error(`Ausgabe ist ungültig:\n- ${errors.join('\n- ')}`);

  const profile = PROFILES[issue.newsletter];
  const sections = profile.sections
    .map(([key, title]) => {
      const entries = issue.entries
        .filter((entry) => entry.section === key)
        .toSorted((left, right) => right.publishedAt.localeCompare(left.publishedAt)
          || left.title.localeCompare(right.title, 'de'));
      if (entries.length === 0) return '';
      return `<h2>${escapeHtml(title)}</h2>\n${entries.map((entry) => renderEntryHtml(entry, profile)).join('\n<hr>\n')}`;
    })
    .filter(Boolean)
    .join('\n<hr>\n');

  const template = await fs.readFile(path.join(ROOT, 'templates', `${issue.newsletter}-newsletter.html`), 'utf8');
  const replacements = {
    INTRO: escapeHtml(issue.intro),
    SECTIONS: sections,
    SPONSOR: renderSponsorHtml(),
    CLOSING: escapeHtml(issue.closing),
  };
  return template.replace(/\{\{(INTRO|SECTIONS|SPONSOR|CLOSING)\}\}/g, (_, key) => replacements[key]).trim();
}

function materialMetaMarkdown(material) {
  const accessLabels = {
    free: 'Kostenlos',
    paid: 'Kostenpflichtig',
    freemium: 'Freemium',
    unknown: 'Unbekannt',
  };
  return [
    `- **Fach:** ${material.subjects.map(escapeMarkdown).join(', ')}`,
    `- **Stufe:** ${material.gradeLevels.map(escapeMarkdown).join(', ')}`,
    `- **Materialtyp:** ${escapeMarkdown(material.materialType)}`,
    `- **Lizenz:** ${escapeMarkdown(material.license)}`,
    `- **Zugang:** ${accessLabels[material.access]}${material.loginRequired ? ', Anmeldung erforderlich' : ', keine Anmeldung erforderlich'}`,
  ].join('\n');
}

export function renderMarkdown(issue) {
  const errors = validateIssue(issue);
  if (errors.length > 0) throw new Error(`Ausgabe ist ungültig:\n- ${errors.join('\n- ')}`);
  const profile = PROFILES[issue.newsletter];
  const body = profile.sections
    .map(([key, title]) => {
      const entries = issue.entries
        .filter((entry) => entry.section === key)
        .toSorted((left, right) => right.publishedAt.localeCompare(left.publishedAt)
          || left.title.localeCompare(right.title, 'de'));
      if (entries.length === 0) return '';
      const rendered = entries.map((entry) => {
        const meta = entry.material ? `\n${materialMetaMarkdown(entry.material)}\n` : '';
        const image = entry.image
          ? `![${escapeMarkdown(entry.image.alt)}](${markdownUrl(entry.image.url)})\n${entry.image.caption ? `\n${escapeMarkdown(entry.image.caption)}\n` : ''}\n`
          : '';
        return `### ${entry.publishedAt} – [${escapeMarkdown(entry.title)}](${markdownUrl(entry.url)}) – ${escapeMarkdown(entry.source)}\n\n${image}${escapeMarkdown(entry.summary)}\n\n**Relevanz:** ${escapeMarkdown(entry.relevance)}\n${meta}\n[${profile.cta}](${markdownUrl(entry.url)})\n`;
      }).join('\n---\n\n');
      return `## ${title}\n\n${rendered}`;
    })
    .filter(Boolean)
    .join('\n\n---\n\n');

  const notice = issue.newsletter === 'material'
    ? '\nLizenz-, Kosten- und Zugangsinformationen wurden zum Zeitpunkt der redaktionellen Prüfung erfasst. Maßgeblich sind die Angaben der jeweiligen Originalquelle.\n'
    : '';
  return `# ${escapeMarkdown(issue.title)}\n\n${escapeMarkdown(issue.intro)}\n\n${body}\n\n---\n\n\`\`\`text\n+--------------------------------+\n| Sponsor                        |\n| Hier könnte deine Nachricht    |\n| stehen.                        |\n+--------------------------------+\n\`\`\`\n\n${escapeMarkdown(issue.closing)}\n\n---\n\n## Weitere Informationen\n\n- [Feedback geben](https://github.com/EduNewsletter/edunewsletter/issues)\n- [Quellenliste](https://edunewsletter.de/quellen/)\n- [Unsere Arbeitsweise und der Einsatz von KI](https://edunewsletter.de/konzept-transparenz/)\n${notice}`;
}

export function ghostDraftPayload(issue, html) {
  const profile = PROFILES[issue.newsletter];
  const tags = [...new Set([profile.internalTag, ...(issue.ghostTags ?? [])])];
  return {
    title: issue.title,
    email_subject: issue.subject,
    slug: issue.slug,
    html,
    status: 'draft',
    custom_excerpt: issue.intro.slice(0, 300),
    tags,
    email_only: false,
  };
}

export { PROFILES, ROOT };
