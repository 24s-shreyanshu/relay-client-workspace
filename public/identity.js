let clientPromise;

export function prepareIdentity(config) {
  clientPromise ||= Promise.all([
    import('https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js'),
  ]).then(async ([appSdk, sdk]) => {
    const app = appSdk.initializeApp(config);
    const auth = sdk.initializeAuth(app, { persistence: sdk.inMemoryPersistence, popupRedirectResolver: sdk.browserPopupRedirectResolver });
    return { auth, sdk };
  }).catch(error => { clientPromise = null; throw error; });
  return clientPromise;
}

export async function googleSignIn() {
  const { auth, sdk } = await clientPromise;
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await sdk.signInWithPopup(auth, provider);
  try { return await result.user.getIdToken(true); }
  finally { await sdk.signOut(auth); }
}

export async function sendPhoneCode(phone, container) {
  const { auth, sdk } = await clientPromise;
  const verifier = new sdk.RecaptchaVerifier(auth, container, { size: 'normal' });
  try {
    const confirmation = await sdk.signInWithPhoneNumber(auth, phone, verifier);
    return {
      clear: () => verifier.clear(),
      async confirm(code) {
        const result = await confirmation.confirm(code);
        try { return await result.user.getIdToken(true); }
        finally { await sdk.signOut(auth); }
      },
    };
  } catch (error) { verifier.clear(); throw error; }
}

export function identityError(error) {
  const messages = {
    'auth/popup-closed-by-user': 'Google sign-in was closed. You can try again.',
    'auth/popup-blocked': 'Allow pop-ups for WorkManaGVi and try again.',
    'auth/cancelled-popup-request': 'Another sign-in is already open.',
    'auth/invalid-phone-number': 'Enter a valid phone number with its country code.',
    'auth/invalid-verification-code': 'That code is incorrect. Check the SMS and try again.',
    'auth/code-expired': 'That code has expired. Close this window and request a new code.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/quota-exceeded': 'SMS sign-in is temporarily unavailable. Try another sign-in method.',
    'auth/captcha-check-failed': 'Verification failed. Close this window and try again.',
    'auth/network-request-failed': 'Check your connection and try again.',
    'auth/unauthorized-domain': 'This sign-in method is temporarily unavailable.',
    'auth/operation-not-allowed': 'This sign-in method is temporarily unavailable.',
  };
  return messages[error.code] || 'Sign-in could not be completed. Please try again.';
}
