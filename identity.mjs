import { createRemoteJWKSet, jwtVerify } from 'jose';

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));

export function identityConfig() {
  const { FIREBASE_API_KEY: apiKey, FIREBASE_AUTH_DOMAIN: authDomain, FIREBASE_PROJECT_ID: projectId, FIREBASE_APP_ID: appId } = process.env;
  if (!apiKey || !authDomain || !projectId || !appId) return { enabled: false };
  return { enabled: true, providers: { google: true, phone: process.env.FIREBASE_PHONE_ENABLED === 'true' }, firebase: { apiKey, authDomain, projectId, appId } };
}

export async function verifyIdentity(idToken) {
  const config = identityConfig();
  if (!config.enabled) throw Object.assign(new Error('Google and phone sign-in are not available yet.'), { status: 503 });
  if (typeof idToken !== 'string' || idToken.length > 10000) throw new Error('Invalid identity token');
  const { payload } = await jwtVerify(idToken, googleKeys, {
    issuer: 'https://securetoken.google.com/' + config.firebase.projectId,
    audience: config.firebase.projectId,
    algorithms: ['RS256'],
    requiredClaims: ['exp', 'iat', 'auth_time', 'sub'],
    maxTokenAge: '1h',
    clockTolerance: 30,
  });
  const now = Date.now() / 1000;
  if (!payload.sub || payload.sub.length > 128 || !Number.isFinite(payload.auth_time)
    || payload.auth_time > now + 30 || now - payload.auth_time > 300) throw new Error('A recent sign-in is required');
  const provider = payload.firebase?.sign_in_provider;
  if (provider !== 'google.com' && provider !== 'phone') throw new Error('Unsupported identity provider');
  if (provider === 'phone' && !config.providers.phone) throw new Error('Phone sign-in is not enabled');
  if (provider === 'google.com' && (payload.email_verified !== true || typeof payload.email !== 'string')) throw new Error('A verified Google account is required');
  if (provider === 'phone' && !/^\+[1-9]\d{6,14}$/.test(payload.phone_number || '')) throw new Error('A verified phone number is required');
  // Check that the Firebase account and token are still active, including revocations.
  const response = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(config.firebase.apiKey), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken }), signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Identity could not be verified');
  const record = (await response.json()).users?.find(user => user.localId === payload.sub);
  if (!record || record.disabled || Number(record.validSince || 0) > payload.auth_time) throw new Error('Identity is no longer active');
  return {
    subject: config.firebase.projectId + ':' + payload.sub, provider,
    email: payload.email_verified === true ? payload.email : null,
    phone: provider === 'phone' ? payload.phone_number : null,
    name: typeof payload.name === 'string' ? payload.name.slice(0, 100) : null,
  };
}
