import crypto from 'node:crypto';
import { ghostDraftPayload, renderHtml } from './newsletter.mjs';

export function ghostEndpoint(baseUrl) {
  let url;
  try { url = new URL(baseUrl); } catch { throw new Error('Ungültige Ghost-URL.'); }
  if (url.origin !== 'https://edunewsletter.de' || url.username || url.password
      || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Ghost-URL muss https://edunewsletter.de ohne weitere Bestandteile sein.');
  }
  return new URL('/ghost/api/admin/posts/?source=html', url);
}

function createToken(key) {
  if (typeof key !== 'string' || !/^[a-f0-9]{24}:[a-f0-9]{64}$/i.test(key)) {
    throw new Error('GHOST_ADMIN_API_KEY hat ein ungültiges Format.');
  }
  const [id, secret] = key.split(':');
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: 'HS256', kid: id, typ: 'JWT' })}.${encode({ iat: now, exp: now + 300, aud: '/admin/' })}`;
  return `${unsigned}.${crypto.createHmac('sha256', Buffer.from(secret, 'hex')).update(unsigned).digest('base64url')}`;
}

export async function createGhostDraft(issue, { baseUrl, key, fetchImpl = fetch }) {
  const endpoint = ghostEndpoint(baseUrl);
  const token = createToken(key);
  const html = await renderHtml(issue);
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST', redirect: 'manual',
      headers: { Authorization: `Ghost ${token}`, 'Content-Type': 'application/json', 'Accept-Version': 'v6.0' },
      body: JSON.stringify({ posts: [ghostDraftPayload(issue, html)] }),
    });
  } catch {
    throw new Error('Ghost-Anfrage fehlgeschlagen; Ergebnis ist möglicherweise unklar.');
  }
  if (!response.ok) throw new Error(`Ghost-Anfrage fehlgeschlagen (HTTP ${response.status}).`);
  let result;
  try { result = await response.json(); } catch { throw new Error('Ghost-Antwort ist kein gültiges JSON.'); }
  const post = result?.posts?.[0];
  if (typeof post?.id !== 'string' || !/^[a-zA-Z0-9-]{1,128}$/.test(post.id) || post.status !== 'draft') {
    throw new Error('Ghost-Antwort bestätigt keinen gültigen Entwurf.');
  }
  return { id: post.id, status: post.status };
}

export async function assertGhostDraftUnchanged(id, issue, { baseUrl, key, fetchImpl = fetch }) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,128}$/.test(id)) throw new Error('Ungültige Ghost-Entwurfs-ID.');
  const endpoint = ghostEndpoint(baseUrl);
  endpoint.pathname = `/ghost/api/admin/posts/${id}/`;
  endpoint.search = '?formats=html&include=tags';
  const token = createToken(key);
  const expected = ghostDraftPayload(issue, await renderHtml(issue));
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'GET', redirect: 'manual',
      headers: { Authorization: `Ghost ${token}`, 'Accept-Version': 'v6.0' },
    });
  } catch { throw new Error('Ghost-Entwurf konnte nicht überprüft werden.'); }
  if (!response.ok) throw new Error('Ghost-Entwurf konnte nicht überprüft werden.');
  let post;
  try { post = (await response.json())?.posts?.[0]; } catch { throw new Error('Ghost-Entwurf konnte nicht überprüft werden.'); }
  const tags = Array.isArray(post?.tags) ? post.tags.map((tag) => tag?.name) : [];
  const matchingTags = tags.length === expected.tags.length && expected.tags.every((tag) => tags.includes(tag));
  if (post?.id !== id || post.status !== 'draft' || post.title !== expected.title
      || post.html !== expected.html || post.email_subject !== expected.email_subject
      || post.custom_excerpt !== expected.custom_excerpt || post.email_only !== false
      || (expected.slug !== undefined && post.slug !== expected.slug) || !matchingTags) {
    throw new Error('Ghost-Entwurf weicht ab oder kann nicht vollständig geprüft werden; manueller Abgleich erforderlich.');
  }
}
