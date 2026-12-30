import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm, readdir, readFile } from 'node:fs/promises';
import { readIssue, renderHtml, ghostDraftPayload } from '../scripts/lib/newsletter.mjs';
import { canonicalJson, issueContentHash, validateAutomationReleaseJob } from '../scripts/lib/automation-release.mjs';
import { assertGhostDraftUnchanged, createGhostDraft, ghostEndpoint } from '../scripts/lib/ghost.mjs';
import { createReleaseDraft } from '../scripts/lib/release-draft.mjs';

const issue = await readIssue(new URL('../examples/edu-example.json', import.meta.url));
const material = await readIssue(new URL('../examples/material-example.json', import.meta.url));
const key = `${'a'.repeat(24)}:${'b'.repeat(64)}`;
const config = { baseUrl: 'https://edunewsletter.de', key };
function makeJob(value = issue) {
  const contentHash = issueContentHash(value);
  return { schemaVersion: 1, jobId: 'test-job-123', action: 'create_release_artifacts', newsletterNo: value.issueNumber,
    versionNo: 1, contentHash, idempotencyKey: `${value.issueNumber}:1:create_release_artifacts:${contentHash}`,
    callbackToken: 'x'.repeat(32), payload: { issue: value, version: { newsletterNo: value.issueNumber, versionNo: 1, contentHash } } };
}
function success() { return new Response(JSON.stringify({ posts: [{ id: 'draft-1', status: 'draft' }] }), { status: 201 }); }

test('Hash ist unabhängig von Objekt-Reihenfolge und abhängig vom Inhalt und der Array-Reihenfolge', () => {
  assert.equal(canonicalJson({ z: [2, 1], a: { y: 'ä', b: true } }), '{"a":{"b":true,"y":"ä"},"z":[2,1]}');
  assert.equal(issueContentHash({ b: 2, a: 1 }), '43258cff783fe7036d8a43033f830adfc60ec037382473548ac742b888292777');
  assert.equal(issueContentHash({ b: 2, a: 1 }), issueContentHash({ a: 1, b: 2 }));
  assert.notEqual(issueContentHash({ a: [1, 2] }), issueContentHash({ a: [2, 1] }));
  const job = makeJob();
  assert.deepEqual(validateAutomationReleaseJob(job), []);
  assert.ok(validateAutomationReleaseJob({ ...job, contentHash: job.contentHash.toUpperCase() }).length > 0);
  job.payload.issue = { ...issue, title: 'Geänderter Titel' };
  assert.ok(validateAutomationReleaseJob(job).some((error) => error.includes('payload.issue')));
});

test('Ghost akzeptiert nur die kanonische HTTPS-Origin', () => {
  for (const url of ['http://edunewsletter.de', 'https://edunewsletter.de:444', 'https://user' + '@' + 'edunewsletter.de', 'https://edunewsletter.de/path', 'https://example.org']) {
    assert.throws(() => ghostEndpoint(url));
  }
  assert.equal(ghostEndpoint(config.baseUrl).origin, config.baseUrl);
});

for (const value of [issue, material]) test(`${value.newsletter}: Ghost-Anfrage ist auf Entwurf begrenzt`, async () => {
  let calls = 0;
  const result = await createGhostDraft(value, { ...config, fetchImpl: async (url, options) => {
    calls++;
    assert.equal(url.href, 'https://edunewsletter.de/ghost/api/admin/posts/?source=html');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'manual');
    const post = JSON.parse(options.body).posts[0];
    assert.equal(post.status, 'draft');
    assert.equal(post.email_only, false);
    assert.equal(post.email_subject, value.subject);
    assert.ok(post.tags.includes(`#newsletter-${value.newsletter}`));
    return success();
  } });
  assert.deepEqual(result, { id: 'draft-1', status: 'draft' });
  assert.equal(calls, 1);
});

test('Ghost-Fehler und ungültige Antworten geben keine Serverdaten oder Schlüssel aus', async () => {
  for (const response of [new Response(key, { status: 500 }), new Response(key, { status: 200 }), new Response(JSON.stringify({ posts: [{ id: '1', status: 'published' }] }), { status: 200 }), new Response(null, { status: 302 })]) {
    await assert.rejects(() => createGhostDraft(issue, { ...config, fetchImpl: async () => response }), (error) => !error.message.includes(key));
  }
  await assert.rejects(() => createGhostDraft(issue, { ...config, fetchImpl: async () => { throw new Error(key); } }), (error) => !error.message.includes(key));
});

test('persistente Wiederholung, parallele Aufrufe und unklare Ergebnisse', async () => {
  const stateDir = await mkdtemp(path.join(os.tmpdir(), 'newsletter-release-'));
  try {
    let calls = 0;
    let unblock;
    let started;
    const ready = new Promise((resolve) => { started = resolve; });
    const wait = new Promise((resolve) => { unblock = resolve; });
    const expected = ghostDraftPayload(issue, await renderHtml(issue));
    const fetchImpl = async (url, options) => {
      if (options.method === 'GET') return new Response(JSON.stringify({ posts: [{ ...expected, id: 'draft-1', tags: expected.tags.map((name) => ({ name })) }] }));
      calls++; started(); await wait; return success();
    };
    const job = makeJob();
    const first = createReleaseDraft(job, { ...config, stateDir, fetchImpl });
    await ready;
    await assert.rejects(() => createReleaseDraft(job, { ...config, stateDir, fetchImpl }), /Abgleich/);
    unblock();
    assert.equal((await first).reused, false);
    assert.equal((await createReleaseDraft(job, { ...config, stateDir, fetchImpl })).reused, true);
    const nextVersion = { ...job, versionNo: 2, idempotencyKey: `${job.newsletterNo}:2:create_release_artifacts:${job.contentHash}`, payload: { ...job.payload, version: { ...job.payload.version, versionNo: 2 } } };
    assert.equal((await createReleaseDraft(nextVersion, { ...config, stateDir, fetchImpl })).reused, true);
    assert.equal(calls, 1);
    const changed = makeJob({ ...issue, title: 'Neuer Titel' });
    await createReleaseDraft(changed, { ...config, stateDir, fetchImpl: async () => { calls++; return success(); } });
    assert.equal(calls, 2);
    const failed = makeJob(material);
    await assert.rejects(() => createReleaseDraft(failed, { ...config, stateDir, fetchImpl: async () => { calls++; throw new Error('timeout'); } }));
    await assert.rejects(() => createReleaseDraft(failed, { ...config, stateDir, fetchImpl }), /Abgleich/);
    assert.equal(calls, 3);
    for (const entry of await readdir(stateDir)) {
      for (const file of await readdir(path.join(stateDir, entry))) {
        const contents = await readFile(path.join(stateDir, entry, file), 'utf8');
        assert.ok(!contents.includes(key));
        assert.ok(!contents.includes(job.callbackToken));
      }
    }
  } finally { await rm(stateDir, { recursive: true, force: true }); }
});

test('Wiederverwendung prüft den aktuellen Ghost-Stand und schlägt bei Abweichung fehl', async () => {
  const expected = ghostDraftPayload(issue, await renderHtml(issue));
  const post = { ...expected, id: 'draft-1', tags: expected.tags.map((name) => ({ name })) };
  const read = (value) => async (url, options) => {
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'manual');
    assert.equal(url.pathname, '/ghost/api/admin/posts/draft-1/');
    return new Response(JSON.stringify({ posts: [value] }));
  };
  await assertGhostDraftUnchanged('draft-1', issue, { ...config, fetchImpl: read(post) });
  for (const change of [{ status: 'published' }, { html: 'Geändert' }, { title: 'Geändert' }, { email_subject: 'Geändert' }, { tags: [] }]) {
    await assert.rejects(() => assertGhostDraftUnchanged('draft-1', issue, { ...config, fetchImpl: read({ ...post, ...change }) }), /Abgleich/);
  }
  await assert.rejects(() => assertGhostDraftUnchanged('draft-1', issue, { ...config, fetchImpl: async () => new Response('', { status: 404 }) }), /überprüft/);
});
