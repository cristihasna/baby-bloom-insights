# Baby log

A dashboard for a baby's sleeps, feeds, diapers and weight. Each day is one row of a knitted blanket, newest on top. Built with [Svelte 5](https://svelte.dev) and [Vite](https://vite.dev). It signs in with AWS Cognito and reads the logs from an API.

## Run it

Needs Node 24.

```sh
cp .env.example .env.local   # then fill in the values
npm install
npm run dev                  # http://localhost:5173
```

The port is fixed because the sign-in redirect has to match it. `.devcontainer/` has a ready-made environment.

| Command | What it does |
|---|---|
| `npm run check` | Type checks TypeScript and Svelte files |
| `npm run lint` | Lints |
| `npm test` | Runs the unit tests |
| `npm run build` | Builds into `dist/` |

## Deploy

The site is on GitHub Pages. A push to `main` deploys `main`.

To deploy another branch: **Actions > Deploy to GitHub Pages > Run workflow**, pick the branch, run. Type checks and tests must pass first.

To roll back, do the same and pick `main`. There is one live site, so the last deploy wins, and any push to `main` replaces a branch deploy. Browsers can keep the old version for about 10 minutes.

A branch must be allowed under **Settings > Environments > github-pages > Deployment branches and tags**. The `VITE_*` values are variables of that environment.

## Where things are

| Folder | Contents |
|---|---|
| `src/domain` | Turns API data into days, nights and statistics. Plain functions with tests |
| `src/knit` | Canvas drawing: the blanket (`fabric.ts`), stitches and charts. No Svelte |
| `src/state` | Session, settings, loaded logs, range and selected day |
| `src/features` | Svelte components. `dashboard/chart-specs.ts` defines every chart |
| `src/lib` | API client and Cognito sign-in |

Rules worth knowing before changing something:

- **Times are the wall-clock times in the log.** They never pass through `Date`, so the viewer's time zone can't shift them. A day is a day number and a moment is minutes.
- **The API lists a sleep once, under the day it starts.** `day-model.ts` splits it at midnight for drawing.
- **The night is found from the sleeps**, using the night hours in Settings as a hint. See `findNight` in `night.ts`.
- **A night logged as one block counts as "wake-ups not logged", not zero**, because the log can't tell which it was. `hasWakings` in `night.ts` is the only place that decides this.
- **Unknown is `null`, never 0.** Averages skip it and the page shows a dash.
- **Averages, comparisons and records of daily totals use finished days only.**
- **Today is never shown**, because its data is incomplete. Every range ends yesterday (`yesterday` in `dashboard.svelte.ts`). Today's logs are still loaded, because last night ends in them.

This repository is public. Test data in `src/test/fixtures.ts` is invented, so keep real logs out.
