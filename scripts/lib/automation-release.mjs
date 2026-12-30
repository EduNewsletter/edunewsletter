import { validateIssue } from './newsletter.mjs';
import { createHash } from 'node:crypto';

const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const JOB_ID_PATTERN = /^[A-Za-z0-9-]{8,200}$/;

// Kanonisierung für JSON-Daten: Schlüssel rekursiv nach UTF-16-Codeeinheiten sortieren.
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function issueContentHash(issue) {
  return createHash('sha256').update(canonicalJson(issue), 'utf8').digest('hex');
}

export function validateAutomationReleaseJob(job) {
  const errors = [];
  const newsletterNo = job?.newsletterNo;
  const versionNo = job?.versionNo;
  const contentHash = job?.contentHash;
  const expectedIdempotencyKey =
    `${newsletterNo}:${versionNo}:create_release_artifacts:${contentHash}`;

  if (job?.schemaVersion !== 1) errors.push('schemaVersion muss 1 sein.');
  if (!JOB_ID_PATTERN.test(String(job?.jobId ?? ''))) errors.push('jobId ist ungültig.');
  if (job?.action !== 'create_release_artifacts') {
    errors.push('action muss create_release_artifacts sein.');
  }
  if (!Number.isInteger(newsletterNo) || newsletterNo < 1) {
    errors.push('newsletterNo muss eine positive Ganzzahl sein.');
  }
  if (!Number.isInteger(versionNo) || versionNo < 1) {
    errors.push('versionNo muss eine positive Ganzzahl sein.');
  }
  if (typeof contentHash !== 'string' || !SHA256_PATTERN.test(contentHash)) errors.push('contentHash muss ein kleingeschriebener SHA-256-Hash sein.');
  if (job?.idempotencyKey !== expectedIdempotencyKey) {
    errors.push('idempotencyKey stimmt nicht mit der Jobidentität überein.');
  }
  if (typeof job?.callbackToken !== 'string'
    || job.callbackToken.length < 32
    || job.callbackToken.length > 500) {
    errors.push('callbackToken ist ungültig.');
  }

  const issue = job?.payload?.issue;
  const version = job?.payload?.version;
  if (!issue || typeof issue !== 'object' || Array.isArray(issue)) {
    errors.push('payload.issue fehlt.');
  } else {
    const issueErrors = validateIssue(issue);
    errors.push(...issueErrors.map((error) => `payload.issue: ${error}`));
    if (issueErrors.length === 0 && issueContentHash(issue) !== contentHash) {
      errors.push('contentHash stimmt nicht mit payload.issue überein.');
    }
    if (issue.issueNumber !== newsletterNo) {
      errors.push('payload.issue.issueNumber stimmt nicht mit newsletterNo überein.');
    }
  }

  if (!version || typeof version !== 'object' || Array.isArray(version)) {
    errors.push('payload.version fehlt.');
  } else {
    if (version.newsletterNo !== newsletterNo) {
      errors.push('payload.version.newsletterNo stimmt nicht mit newsletterNo überein.');
    }
    if (version.versionNo !== versionNo) {
      errors.push('payload.version.versionNo stimmt nicht mit versionNo überein.');
    }
    if (version.contentHash !== contentHash) {
      errors.push('payload.version.contentHash stimmt nicht mit contentHash überein.');
    }
  }

  return errors;
}
