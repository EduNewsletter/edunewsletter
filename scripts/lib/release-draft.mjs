import fs from 'node:fs/promises';
import path from 'node:path';
import { validateAutomationReleaseJob } from './automation-release.mjs';
import { assertGhostDraftUnchanged, createGhostDraft, ghostEndpoint } from './ghost.mjs';

// Ein exklusives Verzeichnis bleibt auch bei Absturz oder unklarem HTTP-Ergebnis bestehen.
export async function createReleaseDraft(job, { stateDir, baseUrl, key, fetchImpl = fetch }) {
  const errors = validateAutomationReleaseJob(job);
  if (errors.length) throw new Error(`Release-Job ist ungültig: ${errors.join(' ')}`);
  ghostEndpoint(baseUrl);
  if (!path.isAbsolute(stateDir || '')) throw new Error('RELEASE_STATE_DIR muss ein absoluter Pfad sein.');
  if (typeof key !== 'string' || !/^[a-f0-9]{24}:[a-f0-9]{64}$/i.test(key)) throw new Error('GHOST_ADMIN_API_KEY hat ein ungültiges Format.');
  const identity = job.contentHash;
  const directory = path.join(stateDir, identity);
  await fs.mkdir(stateDir, { recursive: true, mode: 0o700 });
  try {
    await fs.mkdir(directory, { mode: 0o700 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    let saved;
    try { saved = JSON.parse(await fs.readFile(path.join(directory, 'completed.json'), 'utf8')); }
    catch { /* Nicht abgeschlossene oder beschädigte Zustände bleiben gesperrt. */ }
    if (saved?.contentHash === job.contentHash && typeof saved.id === 'string' && saved.id && saved.status === 'draft') {
      await assertGhostDraftUnchanged(saved.id, job.payload.issue, { baseUrl, key, fetchImpl });
      return { id: saved.id, status: saved.status, reused: true };
    }
    throw new Error('Release bereits in Bearbeitung oder Ergebnis unklar; manueller Abgleich erforderlich.');
  }
  // Jeder Fehler ab hier kann nach einem erfolgreichen Ghost-POST auftreten: kein automatischer Retry.
  const draft = await createGhostDraft(job.payload.issue, { baseUrl, key, fetchImpl });
  const record = JSON.stringify({ contentHash: job.contentHash, ...draft });
  await fs.writeFile(path.join(directory, 'completed.tmp'), record, { mode: 0o600, flag: 'wx' });
  await fs.rename(path.join(directory, 'completed.tmp'), path.join(directory, 'completed.json'));
  return { ...draft, reused: false };
}
