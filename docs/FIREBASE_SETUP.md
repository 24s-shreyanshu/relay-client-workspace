# Enable Google and phone sign-in for ScopeGivi

The account workspace dashboard works with existing ScopeGivi usernames and passwords. Google and phone sign-in are implemented but remain hidden until all four Firebase environment variables below are configured. Real Google consent and SMS delivery must be tested after setup.

## Set up Firebase

1. Open https://console.firebase.google.com/ using the Google account that should own ScopeGivi's authentication service. Create a Firebase project or choose an existing one. Google Analytics is optional for this integration.
2. In Project settings > General > Your apps, register a Web app. Firebase Hosting is not required because ScopeGivi is hosted on Vercel.
3. Open Authentication > Get started. Under Sign-in method, enable Google, choose the requested support email, and save.
4. Enable Phone under Sign-in method if you want SMS sign-in. Real verification SMS requires the pay-as-you-go Blaze plan. Review the charges yourself before connecting billing. Google sign-in can be enabled first without activating SMS billing.
5. Under Authentication > Settings > Authorized domains, add `relay-client-workspace.vercel.app`. Add any future production custom domain as well. Keep the Firebase `authDomain` in the app configuration. Do not replace it with ScopeGivi's domain.
6. For phone sign-in, configure an SMS region policy allowing the countries you intend to serve. New projects allow no SMS regions by default. Configure test phone numbers for initial verification without sending real messages. Do not publish fictional test numbers or codes in production UI.
7. Return to Project settings > General > Your apps > SDK setup and configuration. Choose Config and copy the public web app configuration. ScopeGivi needs `apiKey`, `authDomain`, `projectId`, and `appId`. These values are public client configuration. A service-account private key is not needed.

## Configure Vercel

In the existing ScopeGivi project, add these environment variables to Production. Use separate Firebase configuration for preview or local environments if needed.

| Vercel variable | Firebase public web configuration field |
| --- | --- |
| `FIREBASE_API_KEY` | `apiKey` |
| `FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `FIREBASE_PROJECT_ID` | `projectId` |
| `FIREBASE_APP_ID` | `appId` |

Redeploy after changing environment variables. The Google buttons then appear on account and role sign-in pages, and Connect Google appears inside the workspace dashboard. To activate phone buttons too, enable the Phone provider in Firebase, configure billing and SMS regions, and set `FIREBASE_PHONE_ENABLED=true` in Vercel before redeploying. This separate switch keeps SMS sign-in hidden until it is ready.

## Keep existing workspaces

- Existing developers should first sign in at `/workspaces` with their original ScopeGivi username and password. Choose Connect Google or Connect phone inside that account. This attaches the new sign-in method to its existing projects.
- Mediators can create a ScopeGivi account and choose Join workspace once for each project, entering the original project ID and password. Future sign-ins restore those memberships across browsers and devices.
- If a mediator has an active project session in the same browser, creating or signing into their ScopeGivi account also saves that current workspace.
- Starting with Google or phone creates a new personal account if that verified identity has never been connected. ScopeGivi does not merge accounts by a matching name or email. An identity already attached to a different account cannot be silently moved.
- Workspace cards show current authorized memberships. Changing a project password removes saved mediator access as well as active project sessions. Mediators must join again using the new password.

## Verify before announcing social sign-in

1. Sign into the original developer account, connect Google, sign out, then use Continue with Google. Confirm the same projects appear.
2. In another browser, sign into a mediator account and join two projects. Sign out and back in. Confirm both appear with mediator access and that table layout changes are blocked.
3. Connect a phone with Firebase's test-number feature first. Confirm incorrect and expired codes fail. After billing and SMS regions are ready, test a real number and review usage in Firebase.
4. Confirm a changed project password removes the project from a mediator's saved list and rejects further edits until they rejoin.

## Official references

- Google sign-in https://firebase.google.com/docs/auth/web/google-signin
- Phone sign-in and SMS region policy https://firebase.google.com/docs/auth/web/phone-auth
- SMS billing and limits https://firebase.google.com/docs/auth/limits
- Firebase project web configuration https://firebase.google.com/docs/web/setup
