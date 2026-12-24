# Kontena Desk: working rules

@AGENTS.md

- **Every change to the app updates the Help.** When a feature is added, changed or removed (a page, button, form, setting, rule or error message), update or add the matching guide in `help/<category>/<slug>.md` in the same pull request, and add it to the FAQ or glossary when people are likely to ask. Use the exact labels from the screen.
- **New app pages need three things:** a guide in `help/`, an entry in `PAGE_GUIDES` in `src/lib/help-pages.ts` (so the ? icon opens the right guide), and a sidebar item in `src/lib/nav.ts` if people should reach it from the menu. `npm run help:check` fails when a page has no guide.
- **New first-time tasks** go into the Getting started checklist (`STEPS` in `src/lib/onboarding.ts`). Keep the step count in `tests/help-check.ts` and in `help/getting-started/getting-started-checklist.md` in step with it.
- **Who may see what.** New pages go into the role lists in `src/lib/auth/permissions.ts`. Every server action re-checks access on the server; hiding a button is not security. Update the role tables in `help/help/cannot-see-something.md` and `help/getting-started/roles-and-access.md`.
- **New AI Advisor data tools** (`src/lib/ai/tools.ts`) must belong to one app page (`path`), never return phone numbers, emails, tax or licence numbers, and be added to `TOOL_LABELS`.
- **Secrets:** never commit passwords, keys or tokens. `.env` stays out of git; `.env.example` holds placeholders only. Never put secrets in Activity Log entries.
- **Money** is whole Tanzanian shillings (`Int`). **Dates** are shown in Dar es Salaam time.
- **Database changes** need a migration in `prisma/migrations/`. Deploys run migrations automatically.
- English only: the team works in English, including help guides and pull request text. Write pull requests in simple, plain English and say what was tested and what was not.
- Before opening a pull request run: `npm run typecheck`, `npm run lint`, `npm test`, `npm run help:check` and `npm run build`.
