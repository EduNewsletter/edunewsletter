import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateIssue } from '../scripts/lib/newsletter.mjs';
import { issueContentHash } from '../scripts/lib/automation-release.mjs';
import release from '../scripts/n8n/atomic-release.cjs';

const issue = JSON.parse(await readFile(new URL('../examples/edu-example.json', import.meta.url)));
const hash = issueContentHash(issue);
const social = { linkedin: 'Test', bluesky: 'Test', mastodon: 'Test' };
const version = { newsletterNo: 1, versionNo: 1, status: 'released', contentHash: hash, editorialContentHash: 'b'.repeat(64), publishingIssue: issue, title: issue.title, introduction: issue.intro, items: issue.entries.map((entry, index) => ({ uuid: `test-${index}`, sectionId: 'im-fokus', position: index, status: 'approved', title: entry.title, url: entry.url, editorialSummary: entry.summary })), social };
const request = { newsletterNo: 1, expectedRevision: 1, version };

function fakeDatabase() {
  const state = { issue: { newsletterNo: 1, revision: 1, currentVersionNo: 1, status: 'draft', title: issue.title, introduction: issue.intro, publishingIssue: issue, social: { ...social, status: 'synced', contentHash: version.editorialContentHash } }, version: null, ended: false, writes: 0 };
  const issues = { findOne: async () => state.issue, updateOne: async () => { state.writes++; return { matchedCount: 1 }; } };
  const versions = { indexes: async () => [{ key: { newsletterNo: 1, versionNo: 1 }, unique: true }], findOne: async () => state.version, insertOne: async (value) => { state.writes++; state.version = value; } };
  const db = { collection: (name) => name === 'Newsletter-Issues' ? issues : versions };
  const client = { startSession: () => ({ withTransaction: async (fn) => fn(), endSession: async () => { state.ended = true; } }) };
  return { db, client, state, versions };
}
function run(fixture, overrides = {}) { return release.atomicRelease({ ...fixture, request, validateIssue, issueContentHash, ...overrides }); }

test('ungültiger Hash wird vor Datenbankzugriff abgewiesen', async () => {
  const fixture = fakeDatabase();
  await assert.rejects(() => run(fixture, { request: { ...request, version: { ...version, contentHash: 'a'.repeat(64) } } }), { code: 'INVALID_RELEASE' });
  assert.equal(fixture.state.writes, 0);
});

test('fehlender eindeutiger Versionsindex verhindert Freigabe', async () => {
  const fixture = fakeDatabase();
  fixture.versions.indexes = async () => [];
  await assert.rejects(() => run(fixture), { code: 'MISSING_VERSION_INDEX' });
  assert.equal(fixture.state.writes, 0);
});

test('veraltete Revision sperrt beide Schreibzugriffe und schließt die Session', async () => {
  const fixture = fakeDatabase();
  fixture.state.issue.revision = 2;
  await assert.rejects(() => run(fixture), { code: 'REVISION_CONFLICT' });
  assert.equal(fixture.state.writes, 0);
  assert.equal(fixture.state.ended, true);
});

test('freigegebener identischer Snapshot wird idempotent wiederverwendet', async () => {
  const fixture = fakeDatabase();
  fixture.state.version = { ...version };
  fixture.state.issue = { ...fixture.state.issue, status: 'released', releasedContentHash: hash };
  const result = await run(fixture);
  assert.equal(result.reused, true);
  assert.equal(fixture.state.writes, 0);
});
