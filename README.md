# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Li0z-e/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Li0z-e/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads a sealed snapshot of every protocol DefiLlama tracks, works out which ones still record no token and are not a wrapped or staked product of one that trades, ranks them by what their launch would be worth, and hands in a web dashboard with the board, a detail view for each protocol and the steps to farm it. Built for the make.fun bounty **"Build the best token launch radar"** ($1,325, deadline 2026-12-14 18:00 Beijing time). See the bounty: https://make.fun/bounty/token-radar-01

## The model — radar-2

Implied value = **launch value × growth × maturity × token rate**. All of it is computed from the snapshot at run time; no protocol name is special-cased.

- **Size curve.** The 128 protocols recording both a TVL and a market cap are the traded peers. A log-log fit, `log10(market cap) = 3.0247 + 0.5223 × log10(TVL)`, gives the launch value at a given size, blended (geometric mean) with the protocol's category median mcap/TVL, shrunk toward the global median (×0.2138).
- **Growth.** The 7-day TVL change, clamped to −60…+120%, at half weight.
- **Maturity.** Rises from ×0.6 to ×1.0 over the first 1,095 days a protocol has run.
- **Token rate.** The share of protocols that old recording a token, read off the snapshot: 26% under 180 days, about 40% at 6–24 months, 64% at 2–4 years, 80% past 4 years. It is a rate from the snapshot's own record, never a prediction that a token will launch.

## Held-out tests (run on the same snapshot, shown on the dashboard)

- **Random 70/30 split** (89 fit, 39 predicted cold): median error **88%**, fit R² 0.2439.
- **Walk-forward** (fit on protocols listed before 2024, 44; tested on those listed after, 51): median error **86%**, fit R² 0.3018.
- TVL alone explains only about a fifth of log market cap (full-fit R² 0.1939), so the board is a ranking signal with a wide range, not a price forecast — the odds and the fitted value sit beside every row for that reason.

## Coverage — all 758 protocols accounted for

- **178 ranked**: the whole 40-protocol watchlist plus 138 early pre-token protocols below the $50M floor.
- **416 live-token protocols set aside** (top 24 shown as the market's own values, never mixed into the ranking).
- **164 pre-token protocols not ranked**: 42 exchanges, 11 versioned names, 91 wrapped, staked or bridged products, 20 above the floor but left off the watchlist (the house's rule leaves them out — for example a parent protocol, a field the snapshot does not carry — so this board does not rank them either), 0 below the early cut by TVL.

The watchlist is a floor, never a ceiling. "Records no token" means the snapshot records none — it is not proof a token does not exist.

## Files

- `main.ts` — the program the grader runs (Node 22, standard library only). Reads the sealed snapshot at `/input/snapshot.json`, writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/`, and writes `dossier.json` with `buildDossier` from `vendor/makefun-board.ts`.
- `lib/model.ts` — the model: fitted size curve, held-out tests, launch odds, farm plans.
- `dashboard/` — a static page (index.html, app.css, app.js), no network. Board, per-protocol detail view, filters, live-token view.
- `screenshots/` — three real renders: the board, a protocol detail view, a filtered view.
- `board.json` is written by `main.ts` at run time (178 rows, each with an implied value and a 6-step costed farm plan).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

Then open `out/dashboard/index.html` in a browser. No network, no install step.
