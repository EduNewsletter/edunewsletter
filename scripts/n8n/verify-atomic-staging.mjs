#!/usr/bin/env node
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { MongoClient } from 'mongodb';
import { validateIssue } from '../lib/newsletter.mjs';
import { issueContentHash } from '../lib/automation-release.mjs';
import release from './atomic-release.cjs';

const file = process.argv[2];
if (!file) throw new Error('Verwendung: node scripts/n8n/verify-atomic-staging.mjs <lokale-uri-datei>');
const uri = (await readFile(file, 'utf8')).trim();
const target = new URL(uri);
if (target.protocol !== 'mongodb:' || target.hostname !== '127.0.0.1' || target.username || target.password || !target.port) {
  throw new Error('Der Test akzeptiert ausschließlich ein lokales MongoDB-Replikat ohne Zugangsdaten.');
}
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
await client.connect();
const db = client.db(`edu_staging_test_${crypto.randomBytes(10).toString('hex')}`);
const issues = db.collection('Newsletter-Issues');
const versions = db.collection('Newsletter-Issue-Versions');
const issue = JSON.parse(await readFile(new URL('../../examples/edu-example.json', import.meta.url), 'utf8'));
const hash = issueContentHash(issue);
const editorialHash = 'b'.repeat(64);
const social = { linkedin: 'Test LinkedIn', bluesky: 'Test Bluesky', mastodon: 'Test Mastodon' };
const version = { newsletterNo: 1, versionNo: 1, sourceVersionNo: null, status: 'released', contentHash: hash, editorialContentHash: editorialHash, publishingIssue: issue, title: issue.title, introduction: issue.intro, items: issue.entries.map((entry, index) => ({ uuid: `test-${index}`, sectionId: 'im-fokus', position: index, status: 'approved', title: entry.title, url: entry.url, editorialSummary: entry.summary })), social };
const request = { newsletterNo: 1, expectedRevision: 1, version };
const invoke = (input = request, database = db) => release.atomicRelease({ client, db: database, request: input, validateIssue, issueContentHash });
async function seed() {
  await issues.deleteMany({});
  await versions.deleteMany({});
  await issues.insertOne({ newsletterNo: 1, status: 'draft', revision: 1, currentVersionNo: 1, title: issue.title, introduction: issue.intro, publishingIssue: issue, social: { ...social, status: 'synced', contentHash: editorialHash } });
}
try {
  await issues.createIndex({ newsletterNo: 1 }, { unique: true });
  await versions.createIndex({ newsletterNo: 1, versionNo: 1 }, { unique: true });
  await seed();
  assert.equal((await invoke()).reused, false);
  assert.equal((await invoke()).reused, true);
  assert.equal(await versions.countDocuments({}), 1);
  assert.equal((await issues.findOne({ newsletterNo: 1 })).revision, 2);

  await seed();
  await assert.rejects(() => invoke({ ...request, expectedRevision: 0 }), { code: 'REVISION_CONFLICT' });
  assert.equal(await versions.countDocuments({}), 0);
  assert.equal((await issues.findOne({ newsletterNo: 1 })).status, 'draft');

  await seed();
  const failingDatabase = { collection(name) {
    if (name !== 'Newsletter-Issue-Versions') return issues;
    return { indexes: () => versions.indexes(), findOne: (...args) => versions.findOne(...args), insertOne: async () => { throw new Error('injected failure'); } };
  } };
  await assert.rejects(() => invoke(request, failingDatabase), { code: 'TRANSACTION_FAILED' });
  assert.equal(await versions.countDocuments({}), 0);
  assert.equal((await issues.findOne({ newsletterNo: 1 })).status, 'draft');

  await seed();
  const results = await Promise.allSettled([invoke(), invoke()]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 2);
  assert.equal(await versions.countDocuments({}), 1);
  assert.equal((await issues.findOne({ newsletterNo: 1 })).revision, 2);
  console.log('Isoliertes MongoDB-Staging: Commit, Replay, Konflikt, Rollback und paralleler Aufruf bestanden.');
} finally {
  // Ausschließlich die zufällig benannte, in diesem Lauf neu angelegte Testdatenbank.
  await db.dropDatabase();
  await client.close();
}
