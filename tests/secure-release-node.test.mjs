import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';

let directory;
let node;
before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'edu-node-test-'));
  const packageDir = join(directory, 'package');
  execFileSync(process.execPath, ['scripts/n8n/build-secure-node.mjs', packageDir], { cwd: resolve('.'), stdio: 'pipe' });
  await symlink(resolve('node_modules'), join(packageDir, 'node_modules'), 'dir');
  const require = createRequire(import.meta.url);
  node = new (require(join(packageDir, 'EduAtomicRelease.node.js')).EduAtomicRelease)();
});
after(async () => { if (directory) await rm(directory, { recursive: true, force: true }); });

test('Knoten verlangt n8n MongoDB-Credential und lehnt nicht unterstützte TLS-Dateien ab', async () => {
  let credentialType;
  const context = { getInputData: () => [], getCredentials: async (name) => { credentialType = name; return { configurationType: 'connectionString', connectionString: 'mongodb://127.0.0.1:27017/', database: 'test', ca: 'test' }; } };
  await assert.rejects(() => node.execute.call(context), /ohne separate TLS-Dateien/);
  assert.equal(credentialType, 'mongoDb');
});

test('Treiberfehler geben keine Connection-String-Geheimnisse aus', async () => {
  const uri = ['mongodb://', 'user', ':', 'secret', '@', '127.0.0.1:27017/?unknownOption=true'].join('');
  const context = { getInputData: () => [], getCredentials: async () => ({ configurationType: 'connectionString', connectionString: uri, database: 'test' }) };
  await assert.rejects(() => node.execute.call(context), (error) => {
    assert.equal(error.message, 'MongoDB-Verbindung für die atomare Speicherung fehlgeschlagen.');
    assert.doesNotMatch(error.message, /secret|user|unknownOption/);
    return true;
  });
});
