#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import standaloneCode from 'ajv/dist/standalone/index.js';
import { build } from 'esbuild';

const output = process.argv[2];
if (!output) throw new Error('Verwendung: node scripts/n8n/build-staging-code.mjs <ausgabedatei>');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const schema = JSON.parse(await readFile(path.join(root, 'schemas/newsletter-issue.schema.json'), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strictTypes: false, code: { source: true } });
addFormats(ajv);
const source = standaloneCode(ajv, ajv.compile(schema));
const bundle = await build({ stdin: { contents: source, resolveDir: root, sourcefile: 'generated-validator.cjs' }, bundle: true, write: false, format: 'iife', globalName: 'EduPublishingValidate', platform: 'node', target: 'node22', minify: true });
const validator = await readFile(path.join(root, 'scripts/n8n/snapshot-validation.js'), 'utf8');
const core = (await readFile(path.join(root, 'scripts/n8n/atomic-release.cjs'), 'utf8')).replace('module.exports = { atomicRelease, ReleaseError };', '');
const adapter = String.raw`
const { MongoClient } = require('mongodb');
const { createHash } = require('crypto');
const context = $input.first().json;
const params = context.params ?? {};
const requestId = typeof context.requestId === 'string' ? context.requestId : 'staging';
const uri = $env.EDU_STAGING_MONGODB_URI;
const databaseName = $env.EDU_STAGING_DATABASE_NAME;
if (context.operation !== 'issue.release' || typeof uri !== 'string' || !/^mongodb:\/\/127\.0\.0\.1:\d+\//.test(uri) || typeof databaseName !== 'string' || !/^edu_staging_test_[a-f0-9]{20}$/.test(databaseName)) {
  throw new Error('Nur isoliertes lokales Staging ist zulässig.');
}
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  return JSON.stringify(value);
}
const issueContentHash = (issue) => createHash('sha256').update(canonical(issue), 'utf8').digest('hex');
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
try {
  if (params.contentHash !== params.version?.contentHash) throw new ReleaseError('INVALID_RELEASE', 'Hashes stimmen nicht überein.', 422);
  await client.connect();
  const result = await atomicRelease({ client, db: client.db(databaseName), request: { newsletterNo: params.newsletterNo, expectedRevision: context.expectedRevision, version: params.version }, validateIssue: publishingValidationErrors, issueContentHash });
  return [{ json: { ok: true, requestId, data: { version: result.version, reused: result.reused } } }];
} catch (error) {
  const known = error instanceof ReleaseError;
  return [{ json: { ok: false, requestId, error: { code: known ? error.code : 'STAGING_ERROR', message: known ? error.message : 'Staging-Transaktion fehlgeschlagen.', retryable: false, status: known ? error.status : 503 } } }];
} finally { await client.close(); }
`;
await writeFile(output, `${bundle.outputFiles[0].text}\n${validator}\n${core}\n${adapter}`, { mode: 0o600 });
console.log('Staging-Codeknoten erzeugt.');
