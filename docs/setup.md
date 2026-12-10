# Setup guide

This guide gets EduLaunch running on your own computer. You only need to do the first part once.

[← Back to README](../README.md)

---

## Step 1 · Install the free tools (once)

| Tool | What it is for | Mac | Windows |
|---|---|---|---|
| **Node.js** 26.12.1 or newer | Runs the website and most of the system | `brew install node` | [nodejs.org](https://nodejs.org) |
| **pnpm** | Downloads the project's building blocks | `npm install -g pnpm` | `npm install -g pnpm` |
| **Docker Desktop** | Runs the database and helpers in the background | [docker.com](https://www.docker.com/products/docker-desktop) | Same link (turn on WSL 2 when asked) |
| **Supabase CLI** | Gives you a private copy of the database | `brew install supabase/tap/supabase` | `scoop install supabase` |
| **uv** | Runs the Python part | `curl -LsSf https://astral.sh/uv/install.sh \| sh` | `winget install astral-sh.uv` |

Not sure if you have everything? After downloading the project (Step 2), run `node tools/scripts/bootstrap.mjs --check`. It tells you what is missing and how to install it.

---

## Step 2 · Download and set up the project

**Open Docker Desktop first** and wait until it says it is running. Then, in a terminal:

```bash
git clone <repository-link> edulaunch
cd edulaunch
node tools/scripts/bootstrap.mjs
```

This one command:

1. Checks your tools.
2. Downloads everything the project needs.
3. Starts your private database.
4. Creates your own settings files with new random passwords.
5. Starts the helpers (messages and fast storage).
6. Creates all the database tables.
7. Loads sample universities and programmes so there is something to try. These are made up and every institution is called "Contoh".

The first run takes a few minutes because it downloads a lot. You can run it again at any time. It will not delete your data.

---

## Step 3 · Start EduLaunch

```bash
pnpm dev
```

When the messages stop scrolling, open these in your browser:

| Page | Address | What you will see |
|---|---|---|
| **Website** | http://localhost:3000 | EduLaunch itself |
| **Database viewer** | http://127.0.0.1:54323 | All tables and data (Supabase Studio) |
| **Test inbox** | http://127.0.0.1:54324 | Sign-up and password emails (none are really sent) |
| **Message dashboard** | http://127.0.0.1:15672 | The messages passed between parts. The username and password are in `infra/docker/.env` |

To stop, press **Ctrl + C** in the terminal. To stop the background helpers as well:

```bash
pnpm infra:down
pnpm db:stop
```

### Starting again next time

You do not need the bootstrap again. Open Docker Desktop, wait until it is running, then:

```bash
pnpm db:start     # the database
pnpm infra:up     # the helpers (messages and fast storage)
pnpm dev          # EduLaunch itself; leave this terminal open
```

Pulled new code from a teammate? Run `pnpm install` and `pnpm db:migrate` before `pnpm dev`.

Want Ask AI as well? Open a **second** terminal and run `pnpm ai:start` (see [Ask AI](#ask-ai-optional-free-on-your-own-computer)).

**A one-time download.** The first time it starts, the recommendation service downloads a small language model (about 120 MB, free, from Hugging Face) into `.cache/models` and keeps it there. It compares programme names with what a student studied before (for example "Diploma Sains Komputer"), on your own computer: nothing is sent out. Recommendations work without it too (field matching only); to skip the download, put `EMBEDDINGS=off` in `services/recommendation/.env`.

---

## Ask AI (optional, free, on your own computer)

Ask AI (`/tanya-ai`) answers students' questions from EduLaunch's published programmes and careers. It uses two free
models that run on your computer through llama.cpp; nothing is sent to an AI company.

1. Install llama.cpp once: `brew install llama.cpp` (macOS). Other systems: https://github.com/ggml-org/llama.cpp.
2. In a second terminal: `pnpm ai:start`. The first start downloads about 5 GB (Qwen2.5 7B Instruct and
   EmbeddingGemma 300M) and keeps them. It needs about 6 GB of free memory. Leave this terminal open; Ctrl + C stops
   the models.
3. With `pnpm dev` and `pnpm ai:start` both running: `pnpm ai:index` to read the published catalogue and careers into
   the search index. Run it again after publishing programmes, loading careers, or pulling new Ask AI code.
4. Open http://localhost:3000/ms/tanya-ai.

Ask AI is marked **Beta** on the page: it answers only from EduLaunch's sources, shows them under each answer, and
tells students to check them. Answers take a few seconds up to about 40 seconds on a laptop.

To check its accuracy after a change, run `pnpm ai:eval` (models and database running). It asks fixed questions from
`services/content/eval/ask_cases.json` and prints how many passed and the slowest answer; aim for every case passing
and the slowest under 45 seconds, the gateway's limit.

Without the models the page still works and says the assistant is busy, with links to pages that may help.

## Useful commands

| Command | What it does |
|---|---|
| `pnpm dev` | Start everything, and reload when you save a file |
| `pnpm test` | Run the quick automatic checks (no database needed) |
| `pnpm test:integration` | Run the checks that use your local database (Supabase must be running) |
| `pnpm typecheck` | Look for mistakes in the code without running it |
| `pnpm build` | Prepare everything as it would run online |
| `pnpm doctor` | Check that your tools are installed |
| `pnpm db:migrate` | Add any new database tables or columns your teammates created |
| `pnpm db:seed` | Load the sample universities and programmes, and MASCO careers (safe to run again) |
| `pnpm ai:start` | Start Ask AI's two local models (see above) |
| `pnpm ai:index` | Rebuild Ask AI's search index from the published catalogue |
| `pnpm ai:eval` | Check Ask AI's answers against fixed questions with known answers (`services/content/eval/ask_cases.json`) |
| `pnpm admin:grant <email>` | Make a local account an admin (see below) |
| `pnpm db:seed:demo` | Create the demo super admin again (also part of `pnpm db:seed`) |
| `pnpm email:build` | Rebuild the e-mail designs after changing their text |

Working on one part only? Add `--filter`, for example `pnpm --filter @edulaunch/catalogue-service dev`.

---

## Make your account an admin

1. Create an account on the website (http://localhost:3000/ms/daftar).
2. In a terminal, run this with your own email:

   ```bash
   pnpm admin:grant you@example.com
   ```

3. Log out and log in again. You now land on the admin console.

To make the account a student again: `pnpm admin:grant you@example.com --revoke`.

Only the database can give someone admin rights. Users cannot make themselves admin.

To try the review workflow you need **two** admin accounts: the admin who prepares a draft cannot approve it. Create a second account, run `pnpm admin:grant` for it too, and use it in another browser or a private window.

### Demo super admin (one account for demos)

`pnpm db:seed` also creates a **super admin** on your local Supabase:

| Email | Password |
|---|---|
| `superadmin@edulaunch.test` | `EduLaunch@2026` |

A super admin is still an admin (same pages), but may also **approve their own work**: their own programme, change, requirement draft or institution delete shows **Luluskan** as well as **Tarik balik**, and appears under **Peti tugasan → Untuk saya**. The approval is recorded as theirs, so the history stays honest. Ordinary admins still need a second admin.

- Change the login with `DEMO_ADMIN_EMAIL` and `DEMO_ADMIN_PASSWORD` before running `pnpm db:seed:demo`.
- Make any local account a super admin: `pnpm admin:grant you@example.com --super`.
- The seeder only runs against a local Supabase (127.0.0.1 or localhost) and refuses anything else. Do not create a super admin with a known password on a shared or public server.

---

## Changing the e-mails

The sign-up, password and security e-mails use our own design, in Bahasa Melayu and English. To change their text or look:

1. Edit `tools/scripts/build-email-templates.mjs`.
2. Run `pnpm email:build --preview` and open the files in `supabase/templates/preview/` in your browser.
3. Restart Supabase (`pnpm db:stop`, then `pnpm db:start`) and send yourself an e-mail. It arrives in the test inbox.

---

## Adding or changing a database table

Each part of the system has its own tables.

1. Change the table in `services/<part>/src/infrastructure/db/schema.ts`.
2. Run `pnpm --filter @edulaunch/<part>-service db:generate`. This writes the change as a file in `services/<part>/drizzle/`.
3. Run `pnpm db:migrate` to apply it to your database.
4. Commit the table change **and** the new file together, so your teammates get it too.

The Python part (`services/content`) keeps its changes as plain SQL files in `services/content/migrations/`.

---

## Where things are

```
apps/
  web/              The website
  gateway/          The "front door": checks sign-in and sends requests to the right part
services/
  catalogue/        Programmes, streams, entry requirements, careers
  profile/          Student results, interests, saved programmes, plans
  recommendation/   Eligibility checks, ranking and offer chances
  engagement/       Support requests and notifications
  content/          Watches official websites (Python)
packages/           Code shared by several parts
supabase/           Database settings
infra/docker/       Background helpers for your computer
tools/scripts/      The setup scripts
docs/               All documents and designs (not code)
```

Inside each part, the code is sorted the same way:

| Folder | What it holds |
|---|---|
| `domain/` | The rules, for example "another admin must approve a change". No database here. |
| `application/` | The steps for each action, for example "save a programme". |
| `infrastructure/` | Talking to the database and to other parts. |
| `presentation/` | The web addresses (endpoints) the part answers. |

---

## Something is not working?

| What you see | What to do |
|---|---|
| `Supabase is not running` | Open Docker Desktop, then run `pnpm db:start` |
| `port is already allocated` or `EADDRINUSE` | Another program is using that address. Close it, or stop the old `pnpm dev` |
| `Invalid environment variables` | Run `pnpm env:setup` (the database must be running) |
| Sign-in to the database fails after resetting it | Run `pnpm env:setup`, then `pnpm db:migrate` |
| Ask AI always says it is busy | Start the models in another terminal with `pnpm ai:start` and wait until both lines say `listening` |
| Ask AI says it found nothing for every question | Build the index: `pnpm ai:index` (with `pnpm dev` and `pnpm ai:start` running) |
| Red errors in VS Code but the terminal is fine | Press Cmd/Ctrl + Shift + P → **TypeScript: Restart TS Server** |
| Anything else | Run `node tools/scripts/bootstrap.mjs` again. It fixes most problems. |

---

## Keeping things safe

- **Never share or commit** files named `.env` or `.env.local`. They hold your passwords, and each computer makes its own.
- Secret keys never go into the website code. The browser only gets the public key.
- Only the "front door" can be reached from outside. The other parts only accept requests that come through it.
