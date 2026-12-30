#!/usr/bin/env node
import fs from 'node:fs/promises';
import { createReleaseDraft } from './lib/release-draft.mjs';

const file = process.argv[2];
if (!file) {
  console.error('Verwendung: node scripts/create-release-draft.mjs <release-job.json>');
  process.exit(2);
}
try {
  let job;
  try { job = JSON.parse(await fs.readFile(file, 'utf8')); }
  catch { throw new Error('Release-Job kann nicht gelesen werden oder ist kein gültiges JSON.'); }
  const draft = await createReleaseDraft(job, {
    stateDir: process.env.RELEASE_STATE_DIR,
    baseUrl: process.env.GHOST_ADMIN_API_URL,
    key: process.env.GHOST_ADMIN_API_KEY,
  });
  console.log(JSON.stringify(draft));
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
