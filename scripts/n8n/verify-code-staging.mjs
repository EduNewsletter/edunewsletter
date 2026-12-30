#!/usr/bin/env node
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { MongoClient } from 'mongodb';
import { issueContentHash } from '../lib/automation-release.mjs';

const [codeFile, uriFile] = process.argv.slice(2);
if (!codeFile || !uriFile) throw new Error('Verwendung: node scripts/n8n/verify-code-staging.mjs <code.js> <lokale-uri-datei>');
const uri = (await readFile(uriFile, 'utf8')).trim();
const url = new URL(uri);
if (url.protocol !== 'mongodb:' || url.hostname !== '127.0.0.1' || url.username || url.password || !url.port) throw new Error('Nur ein lokales Testreplikat ohne Zugangsdaten ist zulässig.');
const databaseName = `edu_staging_test_${crypto.randomBytes(10).toString('hex')}`;
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
await client.connect();
const db = client.db(databaseName);
const code = await readFile(codeFile, 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const run = new AsyncFunction('$input', '$env', 'require', code);
const require = createRequire(import.meta.url);
const issues = db.collection('Newsletter-Issues');
const versions = db.collection('Newsletter-Issue-Versions');
try {
  await issues.createIndex({ newsletterNo: 1 }, { unique: true });
  await versions.createIndex({ newsletterNo: 1, versionNo: 1 }, { unique: true });
  for (const profile of ['edu', 'material']) {
    await issues.deleteMany({});
    await versions.deleteMany({});
    const issue = JSON.parse(await readFile(new URL(`../../examples/${profile}-example.json`, import.meta.url), 'utf8'));
    const hash = issueContentHash(issue);
    const editorialContentHash = 'b'.repeat(64);
    const social = { linkedin: 'Test LinkedIn', bluesky: 'Test Bluesky', mastodon: 'Test Mastodon' };
    const version = { newsletterNo: issue.issueNumber, versionNo: 1, sourceVersionNo: null, status: 'released', contentHash: hash, editorialContentHash, publishingIssue: issue, title: issue.title, introduction: issue.intro, items: issue.entries.map((entry, index) => ({ uuid: `test-${index}`, sectionId: 'im-fokus', position: index, status: 'approved', title: entry.title, url: entry.url, editorialSummary: entry.summary })), social };
    await issues.insertOne({ newsletterNo: issue.issueNumber, status: 'draft', revision: 1, currentVersionNo: 1, title: issue.title, introduction: issue.intro, publishingIssue: issue, social: { ...social, status: 'synced', contentHash: editorialContentHash } });
    const context = { operation: 'issue.release', requestId: 'staging', expectedRevision: 1, params: { newsletterNo: issue.issueNumber, contentHash: hash, version } };
    const invoke = () => run({ first: () => ({ json: context }) }, { EDU_STAGING_MONGODB_URI: uri, EDU_STAGING_DATABASE_NAME: databaseName }, require);
    const first = (await invoke())[0].json;
    assert.equal(first.ok, true);
    assert.equal(first.data.reused, false);
    assert.equal(first.data.version.contentHash, hash);
    const second = (await invoke())[0].json;
    assert.equal(second.ok, true);
    assert.equal(second.data.reused, true);
    assert.equal(await versions.countDocuments({}), 1);
    assert.equal((await issues.findOne({ newsletterNo: issue.issueNumber })).revision, 2);
    console.log(`${profile}: isolierter Codeknoten mit MongoDB-Transaktion und Replay bestanden.`);
  }
} finally {
  // Ausschließlich die zufällig benannte, für diesen Lauf angelegte Datenbank.
  await db.dropDatabase();
  await client.close();
}
