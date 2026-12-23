# Investoraa

AI investor intelligence and fundraising workspace. Discover capital. Connect with investors. Raise smarter.

Built from `Investoraa_Full_Product_PRD.pdf`, `Investoraa_Brand_and_UI_Design_PRD.docx` and the advanced-search layout reference. The icons are the Spyda project's Solar line-duotone set.

## Run

```
npm install
npm run dev        # http://localhost:5180
npm test           # search, filter, sort and parser tests
npm run build      # type-check + production build
```

## Accounts and cloud saving (Supabase)

When `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set, people sign in with email and password. Each business is saved as its own row in the `workspaces` table, and data-room files go to a private `data-room` storage bucket. Row-level security means each person can only read and change their own businesses and files. Without those variables the app runs in local mode and saves to the browser.

One-time setup:
1. In Supabase, open **SQL Editor**, paste `supabase/migrations/0001_workspaces.sql` and run it.
2. In **Authentication → URL Configuration**, set the Site URL to the deployed address (e.g. your Vercel URL), and add `http://localhost:5180` to Redirect URLs. Confirmation and password-reset emails link back there.
3. Locally, put the two values in `.env.local` (git-ignored). On Vercel, add them under **Settings → Environment Variables**, then redeploy.

The anon key is designed to be public: the database rules above are what protect the data.

## Live investor search (Exa)

When the server has `EXA_API_KEY`, signed-in users get a **Live web / Demo data** switch on the Investors tab. A live search sends the keyword and filters to `api/investors/search` (a Vercel function; `npm run dev` runs it too). The function checks the user is signed in, asks Exa for up to 25 investor pages, and extracts each investor's type, location, stages, sectors, cheque range, fund size, thesis, portfolio and any contact email printed on the page. Fields a page doesn't state stay blank. Every record keeps its source URL and retrieval time and is labelled "not verified". Live records work with profiles, smartlists, the pipeline and CSV export, and are saved with the business.

- Live searches run only on Search, Enter or Apply, never per keystroke, because each one costs Exa credits (about 2–4 cents for 25 results at Exa's published prices). Each user is limited to 20 searches per 10 minutes on each server instance.
- Exa's search doesn't provide verified emails or phone numbers. Those need a contact-enrichment provider.
- Setup: add `EXA_API_KEY` to `.env.local` locally, and in Vercel → Settings → Environment Variables. Never use a `VITE_` prefix for it: that would expose it in the browser.

## What works

- **Onboarding**: create a workspace and company profile (2 steps, validated).
- **Multiple businesses**: add more from the switcher at the top of the sidebar. Each business has its own profile, smartlists, saved searches, pipeline, tasks, decks, data rooms and notifications. Switch between them, or delete one in Settings → Data & privacy without touching the others.
- **Advanced search**: Investors / Companies / People tabs. Keyword search (debounced, Enter or the Search button, "exact phrases"). Filter popover with draft state: location, investor type, stage, sector, include/exclude, cheque range, last investment date, portfolio and profile quality. It also has removable chips, sorting, pagination, column visibility, bulk add to smartlist or pipeline, CSV export, exclusions with undo, and saved searches.
- **Profiles**: investor, company and person drawers with provenance. Missing values show as "Not available".
- **Smartlists**: create, edit and delete. Duplicates are prevented. Each entry has a fit reason, notes and a priority. Lists can be exported.
- **Pipeline**: kanban with drag-and-drop and a table view, across the 9 PRD stages. Each opportunity has notes, a next action, history and tasks.
- **Tasks, Notifications, Inbox**: tasks with due dates and priority. Notifications have read/unread states. Inbox has an activity feed and a manual interaction log.
- **Pitch decks**: the standard 12-slide outline is pre-filled from the company profile, and gaps show as highlighted `[Add …]` prompts. You can edit, reorder, duplicate and delete slides. The deck autosaves, has 3 themes and a presenter preview, and exports to PDF through the print dialog.
- **Data rooms**: 7 folders, upload (25 MB limit, executables blocked), drag-drop, rename, move, download and delete.
- **Investoraa AI**: says plainly that no AI provider is connected. It offers a rule-based "request → filters" helper that is labelled as not AI.
- Responsive layouts: desktop, tablet (collapsible icon sidebar) and mobile (nav drawer, full-screen filters).

## Not connected yet (needs decisions / credentials — PRD §29)

| Area | Status |
|---|---|
| Investor data | **Fictional demo dataset** (64 investors, 54 companies, 72 people), labelled "Demo data · unverified" everywhere |
| Auth, team, roles | Workspace is local to this browser; no accounts |
| Persistence | `localStorage` + IndexedDB (files) behind `src/lib/store.ts` — swap for the API/database later |
| AI, email, enrichment, storage, payments | Shown as "Not connected" in Integrations; see `.env.example` |

## Structure

```
src/lib/        types, demo-data, search (filter/sort/parse), store, router, format, files
src/components/ ui primitives, Sidebar, entity (profile drawer, add-to-list, task)
src/pages/      Search, Workspace, Lists, Pipeline, Decks, Rooms, Settings
scripts/build-icons.mjs   regenerates icons from ../Sypda/spyda-client/Font
public/brand/   logo assets cut from the supplied artwork
```

## Motion and visuals

Animated pieces live in `src/motion/`. Heavy libraries load only on the screen that uses them, everything follows the
visitor's reduced-motion setting, and loops stop when off screen.

| Library | Used for |
| --- | --- |
| three.js, React Three Fiber, Theatre.js | Capital network on sign-in and onboarding, and its intro timeline |
| Typed.js (2.x) | Example searches on the sign-in panel |
| Motion | Page changes, sidebar and tab highlights, pipeline cards, toasts, closing dialogs |
| Lenis | Page scrolling |
| Paper.js | Pipeline flow on Overview |
| Matter.js | Sector bubbles on Overview |
| Anime.js | Overview figures |
| p5.js | Pitch-deck cover art |
| Swiper, GSAP | Deck presenter |
| PixiJS | Burst when an investor reaches "Committed / closed" |
| lottie-web | Email-sent and all-tasks-done icons |
| AOS | Reveals on Integrations and Billing |

Kept out on purpose: Barba.js (it swaps server-rendered HTML pages, which would fight React for the page), Typed.js 3
(GPL-3.0) and Theatre.js Studio (AGPL; only its runtime is used).

`npm run demo` starts the app without accounts, saving to the browser only.
