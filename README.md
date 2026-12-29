# Vehitra

[Open Vehitra](https://vehitra.vercel.app) · [iPhone](#iphone-ios) · [Android](#android) · [APK availability](#does-cicd-build-an-android-apk) · [Local setup](#local-setup) · [Deploy to Vercel](#deploy-to-vercel) · [Tests](#tests)

Vehitra is an installable vehicle tracker for individuals and families. Track mileage, renewals and maintenance across a shared garage. Choose **Explore a sample garage** on the live site to try it without an account. Sample changes reset when you leave.

<img src="docs/chromium-login.png" alt="Vehitra sign-in and sample garage" width="300"> <img src="docs/chromium-garage.png" alt="Garage with two vehicles and insurance reminders" width="300">

- Keep vehicle details, odometer readings, document renewals and service history together.
- Track service deadlines by date, kilometres or whichever comes first.
- Invite family members as viewers or editors. Invitations appear in the app.
- Save changes offline and sync when the app reconnects.

## Install Vehitra on your phone

Vehitra is a Progressive Web App (PWA). Install it directly from [vehitra.vercel.app](https://vehitra.vercel.app) while connected to the internet. If you opened the link inside a messaging app, open it in Safari or Chrome first.

### iPhone (iOS)

1. Open [Vehitra](https://vehitra.vercel.app) in **Safari**.
2. Tap **Share** (the square with an up arrow). If it is hidden, open the **Page Menu** and choose **Share**.
3. Scroll to **Add to Home Screen**. If missing, tap **Edit Actions** at the bottom and add it.
4. Turn on **Open as Web App** if offered. Keep the name **Vehitra** and tap **Add**.
5. Launch **Vehitra** from your Home Screen and choose **Continue with Google**.

[Apple's illustrated Safari instructions](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios)

### Android

1. Open [Vehitra](https://vehitra.vercel.app) in **Chrome**.
2. Tap the **⋮** menu beside the address bar.
3. Choose **Install and create shortcut → Install**. Other Chrome versions may show **Install app** or **Add to Home screen → Install**.
4. Confirm installation, then open **Vehitra** from your Home screen or app drawer and choose **Continue with Google**.

If Chrome only offers **Create shortcut**, you can still use that shortcut to open the site in your browser. [Google's Android installation instructions](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en)

### Does CI/CD build an Android APK?

**No.** The [GitHub Actions checks](.github/workflows/checks.yml) build the Next.js web app and test it in Chromium and WebKit. The optional [release workflow](.github/workflows/release.yml) deploys the web app to Vercel. Neither workflow builds, signs or publishes an Android APK or App Bundle (AAB). There is no APK to download from GitHub Releases. Use the [Chrome installation steps](#android) above.

### First launch and offline use

Wait for your garage to load online before going offline. Changes marked **pending** are saved on this device. Reopen Vehitra when connected and wait for the pending count to clear, or choose **Settings → Sync now**. [Read about offline storage and conflicts](#install-and-use-offline).

## Local setup

The app uses Next.js App Router, React, TypeScript, Tailwind CSS, Zod, Drizzle, node-postgres and Neon Auth (managed Better Auth). Dates use Asia/Colombo, distances use kilometres, and costs are optional amounts in LKR.

You need Git, Node.js 22, npm, a [Neon project](https://console.neon.tech/) and a [Google Cloud project](https://console.cloud.google.com/). Use your own development database and authentication settings.

### 1. Install dependencies

```sh
git clone https://github.com/adLahiru/Vehitra.git
cd Vehitra
node --version
npm ci
cp .env.example .env.local
```

If you use nvm, run `nvm install` and `nvm use` in the project directory before installing dependencies.

### 2. Configure Neon and environment variables

Create a development branch in Neon. Enable Neon Auth on that branch before migrating. The migration references the managed `neon_auth."user"` table. From the branch's connection dialog, copy the pooled and direct connection strings. From Auth, copy the full Auth base URL, including the database and `/auth` path.

Fill in [.env.example](.env.example)'s keys in **.env.local**.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Pooled PostgreSQL URL for the app server |
| `DATABASE_URL_UNPOOLED` | Direct PostgreSQL URL for migrations on the same branch |
| `NEON_AUTH_BASE_URL` | Full Neon Auth URL for that branch |
| `NEON_AUTH_COOKIE_SECRET` | A stable random secret, generated once per environment |
| `NEXT_PUBLIC_APP_NAME` | Optional display name, defaults to Vehitra |

Generate the cookie secret locally and copy the output into the file.

```sh
openssl rand -hex 32
```

Keep credentials out of Git. Only the display name is public. Neon manages the Better Auth schema and Google credentials. No self-hosted Better Auth secret is needed.

### 3. Configure Google sign-in

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), configure the consent screen and create a **Web application** client. If the app is in testing, add your Google account as a test user.
2. Add `http://localhost:3027` as an **Authorized JavaScript origin**. Add `http://localhost:3000` too if you use the default Next.js port.
3. Under **Authorized redirect URIs**, paste your exact Neon Auth base URL followed by `/callback/google`. For example, a base URL of `https://example.neonauth.example/neondb/auth` gives `https://example.neonauth.example/neondb/auth/callback/google`. Replace the example with the URL Neon displays.
4. In Neon Auth on the same branch, configure the Google provider with the Google Client ID and Client Secret. Allow your localhost origin under trusted domains or enable localhost access.
5. For Google-only access, disable other login methods in Neon Auth. The garage requires a verified email address.

### 4. Migrate and start

Confirm both database URLs point to development before running these commands.

```sh
npm run migrate
npm run dev -- --port 3027
```

Visit [localhost:3027](http://localhost:3027). The [health endpoint](http://localhost:3027/api/health) should return `{"postgres":"ok"}`. Sign in, add a vehicle and reload to check persistence.

For the installable production build, stop the development server and run the following.

```sh
npm run build
npm start -- --hostname localhost --port 3027
```

## Deploy to Vercel

1. Create a separate production Neon branch with Auth enabled. Repeat the provider setup with the production callback. Use a distinct production cookie secret.
2. From the project root, sign in and link your own Vercel project. Choose the Next.js preset and Node.js 22.

   ```sh
   npx vercel login
   npx vercel link
   ```

3. In **Vercel → Project → Settings → Environment Variables**, add the production values of `DATABASE_URL`, `NEON_AUTH_BASE_URL` and `NEON_AUTH_COOKIE_SECRET` for Production. Optionally set `NEXT_PUBLIC_APP_NAME`. Use sensitive storage for private values.
4. Run `npm run migrate` from a trusted environment with the production `DATABASE_URL_UNPOOLED` exported. An exported variable takes precedence over .env.local. Unset it afterwards to avoid applying future migrations to production.
5. Run `npx vercel deploy --prod`. Copy the stable HTTPS origin from the deployment's **Domains** section. Add it to **Neon Auth trusted domains** and **Google authorized JavaScript origins**. Keep the Google redirect URI pointed at Neon's callback.
6. Check the home page, `/manifest.webmanifest` and `/api/health`. Complete Google sign-in and verify that signing out returns you to the public page.

The hosted instance uses [https://vehitra.vercel.app](https://vehitra.vercel.app). Use your own domain for a separate deployment. The included [vercel.json](vercel.json) targets Singapore for server functions and disables automatic Git deployments.

### Optional GitHub Actions releases

Pull requests and pushes to main run [checks](.github/workflows/checks.yml) with isolated PostgreSQL and a local signed-out Auth fixture. The [release workflow](.github/workflows/release.yml) waits for those checks. Deployment is opt-in so a fresh fork can run tests without hosting credentials.

- Create separate GitHub environments named `production` and `preview`. Restrict production to main and protect deployment secrets with environment approvals. Use a separate development branch and credentials for previews.
- In each environment, set `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `NEON_AUTH_BASE_URL` and `NEON_AUTH_COOKIE_SECRET`. Match the corresponding Vercel environment. For protected deployments add `VERCEL_AUTOMATION_BYPASS_SECRET`.
- Set repository variable `PRODUCTION_ENABLED` to `true` for main releases. Set `PREVIEW_ENABLED` to `true` for trusted same-repository pull requests. Fork PRs skip deployment.
- Require checks on main and review workflow and SQL changes. Production releases serialize, build, migrate, deploy and smoke-test the resulting URL. A separate workflow runs dependency audits weekly and on dependency changes.

### Migrations and recovery

Add new numbered SQL files under [migrations](migrations). Applied filenames are recorded inside a transaction under an advisory lock. Keep changes compatible with the previous release. Test on a separate branch first.

If a release fails, use Vercel's Instant Rollback to restore the last known-good deployment. Verify the health endpoint, Google login and a vehicle read. Preserve compatible schema additions and reconcile changes with a reviewed forward migration. For suspected data loss, restore to a separate Neon branch and validate before switching traffic. Never reset a production database.

## Install and use offline

For mobile installation, see [iPhone](#iphone-ios) or [Android](#android). On desktop, use Chrome's install option. Use HTTPS outside localhost.

After the first online load, Vehitra keeps a per-account snapshot and pending edits in browser local storage. The service worker caches the public shell and static assets. The API and OAuth requests bypass the cache.

Leave the app open or reopen it when online to sync. Changes replay in order. If the server version changed, copy pending edits before discarding the queue and reapplying them against fresh data. Sharing and vehicle deletion require a connection. Reminders appear in the app only.

Use a trusted browser profile. Other people with access to that profile may see the local copy. Sign out after syncing to clear it. Clearing browser data can erase pending edits. Revoking access blocks server requests but cannot remotely erase offline copies.

## Tests

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

For integration tests, create an empty, disposable **local** PostgreSQL database. Use a separate shell and set both URLs so local environment files cannot supply production migration credentials. Replace the sample local connection as needed. Never run the test Auth fixture on Neon.

```sh
export DATABASE_URL=postgres://postgres:ci@localhost:5432/vehitra_test
export DATABASE_URL_UNPOOLED="$DATABASE_URL"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/auth.sql
npm run migrate
npm run integration
```

With the built server running at localhost port 3027, run the browser checks in another terminal.

```sh
npx playwright install chromium webkit
npm run e2e
```

The browser suite checks mobile layouts, service logging, renewal history and signed-out protection. The offline test simulates an authenticated API, reloads and counts replayed writes. On physical devices, also check Google sign-in, installed relaunch, offline entry and reconnect, sign-out and the update prompt. When changing the offline shell, bump the cache version in both public/sw.js and app/page.tsx.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Google reports `redirect_uri_mismatch` | Compare the full callback in Neon with the Google client's redirect URI, including the database path and trailing slash. |
| Neon rejects the return domain | Add the exact app origin with scheme and port to the correct branch's trusted domains. |
| Migration cannot find the Auth user table | Enable Neon Auth and verify the direct connection points at the same branch and database. |
| Health endpoint returns 503 | Verify the pooled URL and migration status. Redeploy after changing Vercel variables. |
| Changes are pending | Reconnect, sign in with the same account and use Settings → Sync now. Review any conflicts. |
