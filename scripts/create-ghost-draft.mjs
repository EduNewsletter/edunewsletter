#!/usr/bin/env node
import { readIssue } from './lib/newsletter.mjs';
import { createGhostDraft } from './lib/ghost.mjs';

const file = process.argv[2];
if (!file) {
  console.error('Verwendung: node scripts/create-ghost-draft.mjs <issue.json>');
  process.exit(2);
}
try {
  const issue = await readIssue(file);
  const created = await createGhostDraft(issue, {
    baseUrl: process.env.GHOST_ADMIN_API_URL,
    key: process.env.GHOST_ADMIN_API_KEY,
  });
  console.log(JSON.stringify(created, null, 2));
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
