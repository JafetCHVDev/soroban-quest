# Contributing to Soroban Quest

Thanks for contributing to Soroban Quest. This guide explains how to set up the project, how missions are structured, and how to submit PRs that match project conventions.

## Getting Started

### Prerequisites

- Node.js 18+
- npm
- Git

### Fork and Clone

1. Fork the repository on GitHub.
2. Clone your fork:

```bash
git clone https://github.com/<your-username>/soroban-quest.git
cd soroban-quest
```

3. Add the upstream remote:

```bash
git remote add upstream https://github.com/JafetCHVDev/soroban-quest.git
```

### Install and Run

```bash
npm install
npm run dev
```

Open `http://localhost:5173/`.

## Project Structure

Top-level app code lives in `src/`.

- `src/pages/`: route-level pages (Home, MissionMap, MissionDetail, Profile, Journal, Campaigns, SkillTree, Leaderboard, Achievements, Shop, NotFound).
- `src/components/`: shared UI components (Navbar, Footer, ErrorBoundary, ConfirmationDialog, etc.).
- `src/systems/`: gameplay logic, validation, persistence, and mission loading.
- `src/data/`: content definitions (all missions and campaigns).
- `src/i18n/`: internationalization (locales and language bridge).

### System Files

- `src/systems/gameEngine.js`: XP, gold, level progression, mission completion, attempt tracking, and badge awards.
- `src/systems/storage.js`: localStorage load/save plus progress export/import/reset.
- `src/systems/codeValidator.js`: check runner and individual validation check implementations.
- `src/systems/securityLinter.js`: advisory security heuristics (non-blocking notes and Monaco warnings).
- `src/systems/testRunner.js`: orchestrates syntax, structure, and mission checks with progressive output.
- `src/systems/missionLoader.js`: mission retrieval, chapter grouping, unlock logic, and next/previous mission helpers.
- `src/systems/activityLogger.js`: persistent activity journal for user history.

## Adding a New Mission

Add new missions in `src/data/missions.js` inside the exported `missions` array.

### Mission Object Schema

Missions use an i18n-aware structure. Language-neutral fields sit at the top level, while localizable fields live under `i18n[locale]`:

```js
7
  id: 'unique-id',                     // URL-safe unique identifier (used in /mission:mssionId)
  chapter: 1,                          // Chapter number used in map grouping (1-6)
  order: 1,                            // Sequential order used for unlock flow
  difficulty: 'beginner',              // beginner | intermediate | advanced
  xpReward: 100,                       // XP awarded on first completion
  i18n: {
    en: {
      title: 'Mission Title',
      story: '# Markdown story content',
      learningGoal: 'One-line outcome',
      hints: ['Hint 1', 'Hint 2'],
    },
    es: {
      title: 'Título de la Misión',
      story: '# Contenido de la historia en markdown',
      learningGoal: 'Resultado de una línea',
      hints: ['Pista 1', 'Pista 2'],
    },
  },
  template: '// Starter code...',      // Initial code loaded into Monaco editor
  solution: '// Reference solution...',// Revealable reference solution
  checks: [                            // Validation checks run by codeValidator
    { type: 'has_function', name: 'hello', params: ['env', 'to'] }
  ],
  conceptsIntroduced: [                // Tags shown on mission cards and skill tree
    'Env',
    'storage'
  ]
}
```

Alternatively, missions can be authored in Markdown format with YAML frontmatter. See `src/data/missions/hello-soroban.md` for an example, and `src/systems/missionParser.js` for the parser.

### Authoring Notes

- Keep `id` stable after merge; it is used in progress state.
- Keep `order` contiguous so unlock logic remains linear.
- Ensure `template` is solvable and `solution` passes all checks.
- Write `story` in Markdown; code blocks should use fenced syntax (for example, `rust`).
- Include both `en` and `es` translations in the `i18n` block.
- Prefer checks that validate learning goals directly (function signatures, types, storage patterns, auth patterns).

### Mission Authoring CLI

Use the scaffold command to create a reviewable draft instead of adding a raw object directly to `src/data/missions.js`:

```bash
npm run mission:new
```

The prompts create `src/data/missions/authored/<id>.json` with locale-key references, a matching Markdown story stub, and matching `missions.<id>` entries in both `src/i18n/locales/en.json` and `src/i18n/locales/es.json`. The prompts can also be automated in scripts with flags such as `--id=storage-basics --chapter=2 --order=4 --difficulty=beginner --xp=150 --title="Storage Basics" --es-title="Conceptos de almacenamiento"`.

Edit the generated JSON and locale entries, then validate all mission data before opening a pull request. Authored JSON missions are discovered automatically by the application:

```bash
npm run mission:validate
```

Validation checks mission fields, localized content and locale-key resolution, check types and their required properties, duplicate IDs/orders, campaign-to-mission references, and every JSON file in `src/data/missions/authored/`. CI runs the same command.

## Adding a New Language

Korean (`ko`) is the reference: search the repository for `ko` to see each of these changes. Use a two-letter code such as `ko`.

### 1. Register the language

| File | What to change |
|---|---|
| `src/i18n/languageBridge.ts` | Add the code to `SUPPORTED_LANGS`. The `SupportedLang` type, the language selector and browser detection use this list. |
| `src/i18n/index.tsx` | Import the new locale file and add it to `LOCALES`. |
| `src/i18n/locales/en.json` | Add the language's own name under `languages` (for example `"ko": "한국어"`). |
| `src/App.tsx` | Add the code to the list in `needsMissionLocale`, so its missions are downloaded. |
| `src/systems/missionLoader.js` | Add the code to `localeLoaders` and `authoredLocaleModules`. |
| `src/pages/Campaigns.tsx` | Add the date locale to `localeMap` (for example `ko: "ko-KR"`), used on certificates. |
| `src/i18n/i18n.css` | Only if the language needs its own text rules. Korean needs `word-break: keep-all`, so that words are not split between lines. |
| `scripts/mission-schema.mjs` | Add the code to `TRANSLATION_LOCALES`, so its coverage is reported. |
| `scripts/mission-data.mjs` | Add the code to the list in `loadMissionLocales`. |
| `scripts/create-mission.mjs` | Add the code to `localeContent` and to the list of locales that are written. |

A code with a region, such as `zh-CN`, also needs changes in `detectBrowserLanguage` (`src/i18n/index.tsx`), which only compares the part before the hyphen, and in `normalizeMissionLanguage` (`src/systems/missionLoader.js`).

### 2. Translate the content

| File | Content |
|---|---|
| `src/i18n/locales/<code>.json` (new) | Every UI text, with exactly the keys of `en.json`. Achievement and badge names and descriptions are under `badges`. |
| `src/data/missions/i18n/<code>.js` (new) | `title`, `story`, `learningGoal` and `hints` of every mission in `missions.js`. |
| `src/data/missions/authored/i18n/<code>/<id>.json` (new) | The same fields for every mission in `src/data/missions/authored/`, if there are any. |
| `src/data/campaigns.js` | `title`, `description` and `lore` of every campaign, under `i18n.<code>`. |
| `src/data/theoryQuests.ts` | Optional. Theory quests without a translation are shown in English. |

- Do not translate code blocks, Rust identifiers, Soroban SDK names or `{{placeholders}}`.
- In Markdown, a closing `*` or `**` right after a quotation mark, period or bracket only works if a space or punctuation follows it. Languages that attach particles to words, such as Korean, need a space there.

### 3. Add tests

| File | What to change |
|---|---|
| `src/i18n/__tests__/languageBridge.test.ts` | Add the code to the expected list of languages. |
| `src/systems/__tests__/achievements.test.js` | Add the locale to the achievement translation check. |
| `src/i18n/__tests__/<language>-localization.test.jsx` (new) | Copy `korean-localization.test.jsx`: key parity, selection, detection, missions and campaigns. |

### 4. Check it

```bash
npm run mission:validate   # The new language must be complete in the coverage report
npm test
npm run lint
npm run typecheck
npm run build
```

CI also fails if a file in `dist/assets` is larger than 204,800 bytes. UI texts other than English share the `ui-locales` chunk defined in `vite.config.ts`, and each language's missions get their own chunk.

Finally, choose the language in the app and look at the missions, campaigns and achievements pages.

## Validation Check Types Reference

Based on `src/systems/codeValidator.js`. Every listed type currently exists in code.

| Type | Required Fields | Example |
||---|---|---|
| `contains_pattern` | `pattern` (`function` optional) | `{ type: 'contains_pattern', pattern: 'env.storage()' }`, `{ type: 'contains_pattern', function: 'set_fee', pattern: 'require_auth()' }` |
| `has_function` | `name` (`params` optional) | `{ type: 'has_function', name: 'transfer', params: ['env', 'from', 'to', 'amount'] }` |
| `returns_type` | `function`, `returnType` | `{ type: 'returns_type', function: 'hello', returnType: 'Vec<Symbol>' }` |
| `has_attribute` | `attribute` | `{ type: 'has_attribute', attribute: 'contractimpl' }` |
| `uses_type` | `typeName` | `{ type: 'uses_type', typeName: 'Address' }` |
| `storage_operation` | `operation` (`get` \\| `set` \\| `has` \\| `remove`) | `{ type: 'storage_operation', operation: 'set' }` |
| `no_pattern` | `pattern` | `{ type: 'no_pattern', pattern: 'unwrap()' }` |
| `has_struct` | `name` | `{ type: 'has_struct', name: 'Guardian' }` |
| `balanced_braces` | _(none)_ | `{ type: 'balanced_braces' }` |
| `has_import` | `module` | `{ type: 'has_import', module: 'soroban_sdk' }` |

Notes:
- `has_attribute` expects the attribute token (for example `contract` or `contractimpl`), not the full `#[...]` wrapper.
- `returns_type` uses the key `function` in this codebase (not `functionName`).
- `has_import` uses the key `module` in this codebase (not `importPath`).
- `contains_pattern` ignores comments, so `// TODO: call require_auth()` in a template does not satisfy it. It also ignores the contents of string and char literals, unless the pattern itself contains a quote. With `function`, the pattern must appear inside the body of every function with that name (declarations without a body are skipped).

## Development Commands

```bash
npm run dev              # Start local dev server (Vite)
npm run test             # Run unit/system tests (Vitest)
npm run test:e2e         # Run end-to-end tests (Playwright)
npm run test:visual      # Run visual regression tests
npm run lint             # Lint all files (ESLint)
npm run lint:fix         # Auto-fix lint issues
npm run build            # Build for production
npm run preview          # Preview production build locally
```

## Visual Regression Snapshots

Visual regression coverage lives in `e2e/visual-regression.spec.ts` and uses a matrix of viewport and theme combinations. The suite relies on seeded fixture data under `fixtures/` so pages render deterministically, with frozen time and masked dynamic elements such as confetti.

### Update snapshots locally

```bash
npm run test:visual:update
```

This regenerates the Playwright baselines under `e2e/snapshots/`.

### Update snapshots in CI

A manual workflow run is available from the GitHub Actions UI. Open the `E2E & Visual Regression Tests` workflow, choose the `Update Baseline Snapshots` job, and enable `update_snapshots` to create a PR with refreshed baselines.

## Claiming an Issue

Work in this repository starts from the issue queue, not from a branch. Before writing any code, find an issue you want to work on and get assigned to it.

### Finding an Issue

Browse the open issues on GitHub and pick one that interests you. Every issue is labeled with a difficulty level:

- `easy`: small, self-contained changes with clear scope. Good first contribution.
- `medium`: more involved changes that touch multiple files or require familiarity with the codebase.
- `hard`: large or delicate changes that need deeper understanding of the game engine, validator, or build pipeline.
If you are new to the project, start with an `easy` issue.

### Getting Assigned

1. Comment on the issue asking to be assigned.
2. Wait for a maintainer to actually assign you. Commenting is a request, not an assignment.
3. Once the issue shows you as the assignee, start work and open your PR.

A proposal from a non-assignee author will not be reviewed in depth. The assignee check is part of the review process, so if you are not the assignee on the linked issue, your PR may be skipped over.

### Review Bar

Before opening a PR, make sure it meets this bar:

- The implementation fully satisfies the issue's Acceptance Criteria.
- All CI checks pass.
- The PR has no merge conflicts with `main`.

## Development Workflow

1. Sync your branch with upstream `main`.
2. Create a branch for your change.
3. Implement and test locally.
4. Open a pull request to this repository.

Example sync flow:

```bash
git fetch upstream
git checkout main
git merge upstream/main
git checkout -b feat/my-change
```

## PR Guidelines

- Branch naming:
  - `feat/mission-name`
  - `fix/description`
  - `docs/description`
- Commit messages: use Conventional Commits (for example, `feat: add mission 8 checks`).
- Every PR must pass the CI pipeline before review.
- Every PR must be tested locally before opening:
  - all pages load (`/`, `/missions`, `/mission/:id`, `/profile`, `/campaigns`, `/shop`, etc.)
  - mission validation still works
  - production build succeeds (`npm run build`)

## Pre-Submission Checklist

Before submitting your PR:

1. Read your changes end-to-end for clarity and consistency.
2. If you touched checks, confirm each check type/field matches `src/systems/codeValidator.js`.
3. If you added or edited a mission, compare against existing entries in `src/data/missions.js`.
4. Preview Markdown rendering on GitHub to verify formatting.
5. Confirm your changes are sufficient for a new contributor to follow without extra context.

## Useful Links

- Project overview: `README.md`
- Missions data: `src/data/missions.js`
- Campaigns data: `src/data/campaigns.js`
- Validator: `src/systems/codeValidator.js`
- Test orchestration: `src/systems/testRunner.js`
- Future roadmap: `FUTURM.md`
- Live demo: https://soroban-quest.vercel.app/
