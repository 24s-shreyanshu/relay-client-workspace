// Loaded only by isolated tests via Node's --import flag. Production never imports this file.
import { decodeJwt } from 'jose';
const jwk = JSON.parse(process.env.IDENTITY_TEST_PUBLIC_JWK || 'null');
if (!jwk || process.env.FIREBASE_PROJECT_ID !== 'scopegivi-test') throw new Error('Missing isolated provider fixture.');
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input);
  if (url.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')) return new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'Content-Type': 'application/json' } });
  if (url.startsWith('https://identitytoolkit.googleapis.com/v1/accounts:lookup')) {
    const claims = decodeJwt(JSON.parse(init.body).idToken);
    return new Response(JSON.stringify({ users: [{ localId: claims.sub, validSince: '0' }] }), { headers: { 'Content-Type': 'application/json' } });
  }
  return originalFetch(input, init);
};
