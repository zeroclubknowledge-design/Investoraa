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
