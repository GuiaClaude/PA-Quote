# MY LIFE JOURNAL

**Listen. Inquire. Faith. Experience.**
A Guided Journey to Growing Deeper in Your Christian Faith, by GuiaDigitals.

A mobile-first Christian journal and Bible study app that installs like an app and works without internet: a complete Bible library, a notebook for typing and handwriting, SOAP devotionals, a 30-day reading plan, prayer tracking, Scripture memory, gratitude, weekly and monthly reflections, and an optional AI study helper.

- [Try it in two minutes](#try-it-in-two-minutes)
- [Put it online](#put-it-online)
- [Bible translations and licences](#bible-translations-and-licences)
- [Optional features](#optional-features)
- [How it is built](#how-it-is-built)
- [Tests](#tests)
- [Known limits](#known-limits)

## Try it in two minutes

You need Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no settings, the app runs in **device-only mode**: everything works except accounts, sync, reminders and the AI helper, and all writing stays in that browser. When accounts are connected later, people are offered to move that writing into their account.

To develop with accounts, install Docker, then:

```bash
npx supabase start
npx supabase status -o env
```

Copy `.env.example` to `.env.local` and fill in the URL and publishable key it prints. Test e-mails arrive at http://127.0.0.1:54324.

## Put it online

### 1. Database (Supabase)

1. Create a project at supabase.com and note its URL, publishable key and secret key.
2. Apply the database migrations in `supabase/migrations`:

   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```

   This creates every table, access rule and index, private file storage, the eight translations, and the 30-day plan.
3. Authentication > URL Configuration: set **Site URL** to your address, for example `https://journal.example.com`, and add `https://journal.example.com/**` to **Redirect URLs**. Without this, password links open the wrong address.
4. Authentication > Emails: connect your own SMTP sender. Supabase's built-in sender is only for testing and allows a few messages an hour. Keep "Confirm e-mail" on.
5. Optional: Authentication > Providers > Google, then set `NEXT_PUBLIC_GOOGLE_SIGN_IN=true`.

### 2. The app (Vercel)

1. Import the GitHub repository as a **new** Vercel project.
2. Set **Root Directory** to `my-life-journal`. The other app in this repository keeps its own project and is not affected.
3. Add the environment variables from `.env.example`. The two `NEXT_PUBLIC_SUPABASE_…` values are enough to launch.
4. Deploy. `NEXT_PUBLIC_…` values are built into the app, so redeploy after changing one.

### 3. Make yourself the owner

Create your account in the app, then run this once in Supabase > SQL Editor:

```sql
insert into admin_users (user_id)
select id from auth.users where email = 'you@example.com';
```

**Admin** then appears in the menu. There you manage translations, reading plans, and AI settings. It never shows anyone's writing.

### Environment variables

| Name | Needed for | Secret |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Accounts and sync | No |
| `NEXT_PUBLIC_GOOGLE_SIGN_IN` | Showing "Continue with Google" | No |
| `SUPABASE_SECRET_KEY` | Reminder job only | **Yes** |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Reminders | No |
| `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET` | Reminders | **Yes** |
| `API_BIBLE_KEY`, `API_BIBLE_BASE_URL` | NIV, NKJV and others through API.Bible | **Yes** |
| `ESV_API_KEY`, `NLT_API_KEY` | ESV, NLT | **Yes** |
| `ANTHROPIC_API_KEY`, `COMPANION_MODEL` | My Faith Companion | **Yes** |

## Bible translations and licences

| Translation | Status | What is needed |
| --- | --- | --- |
| BSB, WEB, ASV | Included, public domain | Nothing |
| KJV | Included, public domain outside the UK | In the **United Kingdom** the KJV is under Crown rights. Turn it off in Admin or obtain permission before offering the app there. |
| NIV, NKJV | Requires an authorized connection | Publisher permission through [API.Bible](https://scripture.api.bible) |
| ESV | Requires an authorized connection | A key and permission from [Crossway](https://api.esv.org) |
| NLT | Requires an authorized connection | A key and permission from [Tyndale](https://api.nlt.to) |

The app never shows a translation that is not authorized. It is listed as requiring a connection and cannot be opened.

**To add a licensed translation**

1. Apply to the provider and get written permission for *your* use. Free tiers are often limited to non-commercial apps, so ask again before you charge for anything.
2. Set the key as an environment variable and redeploy.
3. Admin > Translations: confirm the licence, enter the Bible ID (API.Bible only), check the copyright notice, set the copying limit and comparison rule from your agreement, and turn it on.

Licensed text is fetched by the server, one chapter at a time, is never stored in the database, the service worker or the AI, and always shows its notice. API.Bible's fair-use display reports are sent.

> The three provider connections were written from the providers' published formats and tested with sample responses, not with live keys. Read a few chapters and run a search in each translation before you announce it.

The bundled texts are complete: `npm run bible:build` rebuilds them from their sources and fails if any of the 1,189 chapters or their verses is missing. Raise `BIBLE_CACHE` in `src/lib/bible/offline.ts` if you change them.

## Optional features

### My Faith Companion

Set `ANTHROPIC_API_KEY`. The person must agree before first use, answers are labelled as AI, and quoted verses are checked against the BSB and KJV.

- **You pay for each question.** The default limit is 30 per person per day (Admin > App settings). Also set a spending limit in the Anthropic Console.
- The default model, Claude Opus 5.6, requires 30-day data retention at Anthropic. The privacy page says so. If you change `COMPANION_MODEL`, check that the page is still true.
- If a safety check stops an answer by mistake, the request is retried on another Claude model (`fallbacks` in `src/lib/server/companion.ts`).
- Journals, prayers and notes are never sent.

### Reminders

Set the VAPID keys, `SUPABASE_SECRET_KEY` and `CRON_SECRET`, then call the job every 15 minutes. Vercel's free plan runs scheduled jobs only once a day, so let Supabase do it. In the SQL Editor:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('YOUR_CRON_SECRET', 'journal_cron');
select cron.schedule('journal-reminders', '*/15 * * * *', $$
  select net.http_get(
    url := 'https://journal.example.com/api/cron/reminders',
    headers := jsonb_build_object('Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'journal_cron')),
    timeout_milliseconds := 60000);
$$);
```

Each person gets at most one message a day, at their own time, and it never contains their writing or mentions missed days. On iPhone and iPad the app must first be added to the home screen.

### Premium, later

Nothing is gated. The `subscriptions` table (writable only by the server), `reading_plans.premium` and the `premium_features` setting are ready for a payment provider.

## How it is built

Next.js (App Router), TypeScript, Tailwind CSS, Supabase, Dexie (IndexedDB), TipTap, perfect-freehand, react-pdf.

```
src/app/            pages and API routes (every page is static, so it can open offline)
src/components/     screens' building blocks: bible/, editor/, entry/, shell/
src/lib/bible/      books, references, search, translations
src/lib/content/    journal templates, the 30-day plan, daily verses
src/lib/db/         local database, sync, merging
src/lib/export/     PDF and data export
src/lib/server/     Bible providers, AI helper (server only)
supabase/           migrations and local settings
public/bible/       the public-domain texts
tests/              unit, database and browser tests
```

**Writing is saved on the device first**, then synced. Every row has a revision number, and the server refuses a change based on an old one. The app then merges: different fields and different sections of a page are combined, and if the same section changed on two devices, both versions are kept, the older as a separate page marked as a copy. Nothing is silently overwritten.

**Privacy** is enforced in the database: row-level security limits every personal table and file to its owner, and `tests/db` tries to break in.

**To add a journal template**, add an entry to `src/lib/content/templates.ts` and its kind to the `journal_entries` check constraint in a new migration.

## Tests

```bash
npm run typecheck
```

```bash
npm test
```

The next two need the local Supabase stack and a filled-in `.env.local`:

```bash
npm run test:db
```

```bash
npm run build && npm run test:e2e
```

The browser tests cover phone, tablet and desktop sizes: accounts and recovery, the reading plan, typing and drawing, Bible navigation and search, prayer, memory, PDF, two-device sync, offline use, installability, admin, and automated accessibility checks (WCAG 2.2 AA rules).

## Known limits

- Writing is encrypted in transit and at rest by the hosting provider, but not end to end: whoever runs the database could technically read it.
- Handwriting cannot be searched. It is not converted to text.
- PDFs support Latin, Greek, Cyrillic and Vietnamese letters, and emoji. Chinese, Japanese, Korean, Arabic and Hebrew need another font in `src/lib/export/pdf.tsx`.
- Attachments up to 20 MB. HEIC photos can be kept and downloaded but have no preview in most browsers.
- Account deletion clears the live database at once. Provider backups expire on their own schedule.
