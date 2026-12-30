'use strict';

const { MongoClient } = require('mongodb');
const { createHash } = require('node:crypto');
const { atomicRelease, ReleaseError } = require('./atomic-release.cjs');
const { publishingValidationErrors } = require('./publishing-validation.cjs');

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
const issueContentHash = (issue) => createHash('sha256').update(canonical(issue), 'utf8').digest('hex');

class EduAtomicRelease {
  description = {
    displayName: 'EduNewsletter Atomic Release', name: 'eduAtomicRelease', group: ['transform'],
    version: 1, description: 'Store a validated release and version in one MongoDB transaction',
    defaults: { name: 'EduNewsletter Atomic Release' }, inputs: ['main'], outputs: ['main'],
    credentials: [{ name: 'mongoDb', required: true }], properties: [],
  };

  async execute() {
    const items = this.getInputData();
    const credentials = await this.getCredentials('mongoDb');
    // Restrict the initial implementation to a URI credential. Separate TLS
    // certificates in n8n credentials require the native node's TLS handling.
    if (credentials.configurationType !== 'connectionString' || typeof credentials.connectionString !== 'string'
        || !/^mongodb(?:\+srv)?:\/\//i.test(credentials.connectionString)
        || typeof credentials.database !== 'string' || !credentials.database.trim()
        || credentials.tls || credentials.ca || credentials.cert || credentials.key || credentials.passphrase) {
      throw new Error('MongoDB-Credential benötigt eine Connection-String-Konfiguration ohne separate TLS-Dateien.');
    }
    let client;
    try {
      client = new MongoClient(credentials.connectionString, { serverSelectionTimeoutMS: 5000 });
      await client.connect();
      const output = [];
      for (const [index, item] of items.entries()) {
        const context = item.json ?? {};
        const params = context.params ?? {};
        const requestId = typeof context.requestId === 'string' ? context.requestId : '';
        try {
          if (context.operation !== 'issue.release' || params.contentHash !== params.version?.contentHash) throw new ReleaseError('INVALID_RELEASE', 'Release-Anfrage ist ungültig.', 422);
          const result = await atomicRelease({ client, db: client.db(credentials.database.trim()), request: { newsletterNo: params.newsletterNo, expectedRevision: context.expectedRevision, version: params.version }, validateIssue: publishingValidationErrors, issueContentHash });
          output.push({ json: { ok: true, requestId, data: { version: result.version, reused: result.reused } }, pairedItem: { item: index } });
        } catch (error) {
          const known = error instanceof ReleaseError;
          output.push({ json: { ok: false, requestId, error: { code: known ? error.code : 'TRANSACTION_FAILED', message: known ? error.message : 'Atomare Speicherung fehlgeschlagen.', retryable: false, status: known ? error.status : 503 } }, pairedItem: { item: index } });
        }
      }
      return [output];
    } catch {
      // Never pass driver exceptions or connection strings into execution data.
      throw new Error('MongoDB-Verbindung für die atomare Speicherung fehlgeschlagen.');
    } finally { if (client) await client.close(); }
  }
}
module.exports = { EduAtomicRelease };
