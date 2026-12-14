# Google sign-in for WorkManaGVi

Everyone signs in with Google before choosing Developer or Mediator. Firebase verifies Google identities. Project data and workspace permissions remain in WorkManaGVi's private database.

## Firebase setup

1. In https://console.firebase.google.com/ create or choose the project that should own authentication. Register a Web app. Firebase Hosting is not required.
2. Open Authentication > Get started > Sign-in method. Enable Google, select the requested support email, and save.
3. Under Authentication > Settings > Authorized domains, add `relay-client-workspace.vercel.app` and any future production custom domain.
4. In Project settings > General > Your apps > SDK setup and configuration > Config, copy the public web app values.

## Vercel configuration

Set these Production variables and redeploy.

| Variable | Firebase public configuration field |
| --- | --- |
| FIREBASE_API_KEY | apiKey |
| FIREBASE_AUTH_DOMAIN | authDomain |
| FIREBASE_PROJECT_ID | projectId |
| FIREBASE_APP_ID | appId |

Keep the Firebase authDomain, such as `relay-b6ecc.firebaseapp.com`. A service-account private key is not needed. Phone sign-in is not part of this Google-first flow.

## Existing accounts

Use the Google account previously connected to WorkManaGVi. It opens the same workspaces. A user with an active unlinked legacy account session can upgrade it through Google sign-in. Otherwise, after signing in with Google, choose Recover existing workspaces and enter the previous username and password. Recovery is available only for older accounts without a connected sign-in identity, and it preserves client records.

## Verify

- Signed-out visits to `/workspaces`, `/developer`, and `/mediator` show only Continue with Google.
- Developer and Mediator choices appear after Google verification.
- Developer creates a workspace. Mediator signs into their own Google account, then joins with the project ID and password.
- Signing out and back in restores saved memberships.
- An account cannot access another project's client data simply by choosing a role.

Official documentation https://firebase.google.com/docs/auth/web/google-signin
