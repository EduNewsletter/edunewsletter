'use strict';

// Der Aufrufer stellt einen verbundenen MongoClient, die feste Datenbank und
// die Schema-/Hashprüfung bereit. Alle Datenbankzugriffe nutzen dieselbe Session.
class ReleaseError extends Error {
  constructor(code, message, status = 409) { super(message); this.code = code; this.status = status; }
}

async function atomicRelease({ client, db, request, validateIssue, issueContentHash }) {
  const { newsletterNo, expectedRevision, version } = request ?? {};
  if (!Number.isSafeInteger(newsletterNo) || newsletterNo < 1 || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0
      || !version || typeof version !== 'object' || Array.isArray(version)
      || version.newsletterNo !== newsletterNo || !Number.isSafeInteger(version.versionNo) || version.versionNo < 1
      || version.status !== 'released' || typeof version.contentHash !== 'string' || !/^[a-f0-9]{64}$/.test(version.contentHash)
      || typeof version.editorialContentHash !== 'string' || !/^[a-f0-9]{64}$/.test(version.editorialContentHash)
      || !version.publishingIssue || version.publishingIssue.issueNumber !== newsletterNo
      || validateIssue(version.publishingIssue).length || issueContentHash(version.publishingIssue) !== version.contentHash) {
    throw new ReleaseError('INVALID_RELEASE', 'Release-Snapshot ist ungültig.', 422);
  }
  if (!Array.isArray(version.items) || !version.social || typeof version.social !== 'object' || Array.isArray(version.social)
      || (version.sourceVersionNo != null && (!Number.isSafeInteger(version.sourceVersionNo) || version.sourceVersionNo < 1))
      || ['linkedin', 'bluesky', 'mastodon'].some((key) => typeof version.social[key] !== 'string' || !version.social[key].trim())
      || version.title !== version.publishingIssue.title || version.introduction !== version.publishingIssue.intro
      || version.items.length !== version.publishingIssue.entries.length
      || version.items.some((item) => !item || typeof item !== 'object' || typeof item.uuid !== 'string' || !item.uuid.trim()
        || typeof item.sectionId !== 'string' || !item.sectionId.trim() || !Number.isSafeInteger(item.position) || item.position < 0 || item.status !== 'approved'
        || !version.publishingIssue.entries.some((entry) => entry.url === item.url && entry.title === item.title && entry.summary === item.editorialSummary))
      || new Set(version.items.map((item) => item.uuid)).size !== version.items.length
      || new Set(version.items.map((item) => item.url)).size !== version.items.length) {
    throw new ReleaseError('INVALID_RELEASE', 'Snapshot und Ausgabe stimmen nicht überein.', 422);
  }
  const issues = db.collection('Newsletter-Issues');
  const versions = db.collection('Newsletter-Issue-Versions');
  const indexes = await versions.indexes();
  if (!indexes.some((index) => index.unique === true && Object.keys(index.key).length === 2
      && index.key.newsletterNo === 1 && index.key.versionNo === 1)) {
    throw new ReleaseError('MISSING_VERSION_INDEX', 'Eindeutiger Versionsindex fehlt.', 503);
  }
  const session = client.startSession();
  try {
    return await session.withTransaction(async () => {
      const current = await issues.findOne({ newsletterNo }, { session });
      const existing = await versions.findOne({ newsletterNo, versionNo: version.versionNo }, { session });
      if (existing) {
        if (existing.contentHash === version.contentHash && existing.editorialContentHash === version.editorialContentHash
            && existing.publishingIssue && issueContentHash(existing.publishingIssue) === version.contentHash
            && JSON.stringify(existing.social) === JSON.stringify(version.social)
            && current?.releasedContentHash === version.contentHash
            && ['released', 'processing', 'artifacts_ready', 'active'].includes(current.status)) {
          return { version: existing, reused: true };
        }
        throw new ReleaseError('VERSION_CONFLICT', 'Versionsnummer ist bereits belegt.');
      }
      if (!current || current.status !== 'draft' || (current.revision ?? 0) !== expectedRevision
          || (current.currentVersionNo ?? 1) !== version.versionNo
          || !current.publishingIssue || validateIssue(current.publishingIssue).length
          || issueContentHash(current.publishingIssue) !== version.contentHash
          || current.title !== version.title || current.introduction !== version.introduction
          || current.social?.status !== 'synced' || current.social?.contentHash !== version.editorialContentHash
          || ['linkedin', 'bluesky', 'mastodon'].some((key) => current.social[key] !== version.social[key])) {
        throw new ReleaseError('REVISION_CONFLICT', 'Ausgabe oder Snapshot wurde geändert.');
      }
      const now = new Date();
      const filter = { newsletterNo, status: 'draft', $and: [
        { $or: [{ revision: expectedRevision }, ...(expectedRevision === 0 ? [{ revision: { $exists: false } }] : [])] },
        { $or: [{ currentVersionNo: version.versionNo }, ...(version.versionNo === 1 ? [{ currentVersionNo: { $exists: false } }] : [])] },
      ] };
      const updated = await issues.updateOne(filter, { $set: { status: 'released', releasedContentHash: version.contentHash, versioningMigratedAt: now, updatedAt: now }, $inc: { revision: 1 } }, { session });
      if (updated.matchedCount !== 1) throw new ReleaseError('REVISION_CONFLICT', 'Ausgabe wurde gleichzeitig geändert.');
      const document = {
        newsletterNo, versionNo: version.versionNo, sourceVersionNo: version.sourceVersionNo ?? null,
        status: 'released', contentHash: version.contentHash, editorialContentHash: version.editorialContentHash,
        publishingIssue: version.publishingIssue, title: version.title, introduction: version.introduction,
        items: version.items, social: version.social, artifacts: null, releasedAt: now, activatedAt: null, updatedAt: now,
      };
      await versions.insertOne(document, { session });
      return { version: document, reused: false };
    });
  } catch (error) {
    if (error instanceof ReleaseError) throw error;
    if (error?.code === 11000) throw new ReleaseError('VERSION_CONFLICT', 'Versionsnummer ist bereits belegt.');
    throw new ReleaseError('TRANSACTION_FAILED', 'Atomare Speicherung fehlgeschlagen.', 503);
  } finally { await session.endSession(); }
}

module.exports = { atomicRelease, ReleaseError };
