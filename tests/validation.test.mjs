import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { readIssue, renderHtml, renderMarkdown, validateIssue } from '../scripts/lib/newsletter.mjs';

const schema = JSON.parse(await readFile(new URL('../schemas/newsletter-issue.schema.json', import.meta.url)));
const ajv = new Ajv2020({ allErrors: true, strictTypes: false });
addFormats(ajv);
const schemaValid = ajv.compile(schema);
const edu = await readIssue(new URL('../examples/edu-example.json', import.meta.url));
const material = await readIssue(new URL('../examples/material-example.json', import.meta.url));

for (const [name, issue] of [['edu', edu], ['material', material]]) {
  test(`${name}: Beispiel besteht beide Prüfungen`, () => {
    assert.equal(schemaValid(issue), true, JSON.stringify(schemaValid.errors));
    assert.deepEqual(validateIssue(issue), []);
  });
}

const cases = [
  ['kein Objekt', edu, () => null],
  ['entries kein Array', edu, (x) => { x.entries = {}; }],
  ['Eintrag null', edu, (x) => { x.entries = [null]; }],
  ['unbekanntes Feld', edu, (x) => { x.entries[0].extra = true; }],
  ['ungültiges Datum', edu, (x) => { x.publicationDate = '2026-02-30'; }],
  ['ungültiges Beitragsdatum', edu, (x) => { x.entries[0].publishedAt = '2025-02-29'; }],
  ['Titel zu lang', edu, (x) => { x.title = 'a'.repeat(301); }],
  ['zu viele Einträge', edu, (x) => { x.entries = Array(51).fill(x.entries[0]); }],
  ['falsche Sektion', edu, (x) => { x.entries[0].section = 'oer'; }],
  ['Tag kein Text', edu, (x) => { x.entries[0].tags = [1]; }],
  ['doppelte Tags', edu, (x) => { x.entries[0].tags = ['tag', 'tag']; }],
  ['Ghost-Tags kein Array', edu, (x) => { x.ghostTags = 'tag'; }],
  ['ungültiges Bild', edu, (x) => { x.entries[0].image = { url: 'http://example.org/a', alt: 1 }; }],
  ['ungültige URL', edu, (x) => { x.entries[0].url = 'https://'; }],
  ['Material fehlt', material, (x) => { delete x.entries[0].material; }],
  ['Material null', material, (x) => { x.entries[0].material = null; }],
  ['Fach kein Text', material, (x) => { x.entries[0].material.subjects = [null]; }],
  ['ungültiger Zugang', material, (x) => { x.entries[0].material.access = 'maybe'; }],
  ['optionales Material im Edu-Profil ungültig', edu, (x) => { x.entries[0].material = {}; }],
];
for (const [name, base, mutate] of cases) {
  test(`Schema und Laufzeit verwerfen: ${name}`, async () => {
    let issue = structuredClone(base);
    issue = mutate(issue) ?? issue;
    if (name === 'kein Objekt') issue = null;
    assert.equal(schemaValid(issue), false);
    assert.ok(validateIssue(issue).length > 0);
    await assert.rejects(() => renderHtml(issue), /Ausgabe ist ungültig/);
    assert.throws(() => renderMarkdown(issue), /Ausgabe ist ungültig/);
  });
}

test('zusätzliche fachliche Regeln verwerfen Dubletten und leere Texte', () => {
  const issue = structuredClone(edu);
  issue.title = '   ';
  issue.entries.push(structuredClone(issue.entries[0]));
  assert.equal(schemaValid(issue), true);
  const errors = validateIssue(issue);
  assert.ok(errors.some((error) => error.includes('sichtbare Zeichen')));
  assert.ok(errors.some((error) => error.includes('doppelt')));
});

test('gültige optionale Felder und Schalttag werden akzeptiert', () => {
  const issue = structuredClone(edu);
  issue.publicationDate = '2024-02-29';
  issue.entries[0].image = { url: 'https://example.org/bild.png', alt: 'Bild', caption: '' };
  assert.equal(schemaValid(issue), true, JSON.stringify(schemaValid.errors));
  assert.deepEqual(validateIssue(issue), []);
});
