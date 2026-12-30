#!/usr/bin/env node
import crypto from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MongoClient } from 'mongodb';
import { issueContentHash } from '../lib/automation-release.mjs';

const [uriFile, codeFile, outputDir] = process.argv.slice(2);
if (!uriFile || !codeFile || !outputDir) throw new Error('Verwendung: node scripts/n8n/prepare-staging.mjs <uri-datei> <code.js> <ausgabeverzeichnis>');
const uri = (await readFile(uriFile, 'utf8')).trim();
const url = new URL(uri);
if (url.protocol !== 'mongodb:' || url.hostname !== '127.0.0.1' || url.username || url.password || !url.port) throw new Error('Nur lokale MongoDB ohne Zugangsdaten zulässig.');
const code = await readFile(codeFile, 'utf8');
const directory = resolve(outputDir);
await mkdir(directory, { recursive: true, mode: 0o700 });
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
await client.connect();
try {
  for (const profile of ['edu', 'material']) {
    const name = `edu_staging_test_${crypto.randomBytes(10).toString('hex')}`;
    const db = client.db(name);
    const issue = JSON.parse(await readFile(new URL(`../../examples/${profile}-example.json`, import.meta.url), 'utf8'));
    const hash = issueContentHash(issue);
    const editorialContentHash = 'b'.repeat(64);
    const social = { linkedin: 'Test LinkedIn', bluesky: 'Test Bluesky', mastodon: 'Test Mastodon' };
    const version = { newsletterNo: issue.issueNumber, versionNo: 1, sourceVersionNo: null, status: 'released', contentHash: hash, editorialContentHash, publishingIssue: issue, title: issue.title, introduction: issue.intro, items: issue.entries.map((entry, index) => ({ uuid: `test-${index}`, sectionId: 'im-fokus', position: index, status: 'approved', title: entry.title, url: entry.url, editorialSummary: entry.summary })), social };
    await db.collection('Newsletter-Issues').createIndex({ newsletterNo: 1 }, { unique: true });
    await db.collection('Newsletter-Issue-Versions').createIndex({ newsletterNo: 1, versionNo: 1 }, { unique: true });
    await db.collection('Newsletter-Issues').insertOne({ newsletterNo: issue.issueNumber, status: 'draft', revision: 1, currentVersionNo: 1, title: issue.title, introduction: issue.intro, publishingIssue: issue, social: { ...social, status: 'synced', contentHash: editorialContentHash } });
    const context = { operation: 'issue.release', requestId: 'staging', expectedRevision: 1, params: { newsletterNo: issue.issueNumber, contentHash: hash, version } };
    const workflow = { id: profile === 'edu' ? 'EduStageEdu00001' : 'EduStageMat00001', name: `EduNewsletter isolated atomic ${profile}`, nodes: [
      { parameters: {}, id: 'trigger', name: 'Start', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: [0, 0] },
      { parameters: { mode: 'runOnceForAllItems', jsCode: `return [{json:${JSON.stringify(context)}}];` }, id: 'fixture', name: 'Testdaten', type: 'n8n-nodes-base.code', typeVersion: 2, position: [220, 0] },
      { parameters: { mode: 'runOnceForAllItems', jsCode: code }, id: 'atomic', name: 'Atomarer Release', type: 'n8n-nodes-base.code', typeVersion: 2, position: [440, 0] },
    ], connections: { Start: { main: [[{ node: 'Testdaten', type: 'main', index: 0 }]] }, Testdaten: { main: [[{ node: 'Atomarer Release', type: 'main', index: 0 }]] } }, settings: { executionOrder: 'v1' }, active: false };
    await writeFile(resolve(directory, `workflow-${profile}.json`), JSON.stringify(workflow), { flag: 'wx', mode: 0o600 });
    await writeFile(resolve(directory, `db-${profile}`), name, { flag: 'wx', mode: 0o600 });
    console.log(`${profile}: isolierte Testdaten und Workflow vorbereitet.`);
  }
} finally { await client.close(); }
