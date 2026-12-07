// Token Radar's model, version radar-2: one sealed snapshot in, one ranked board out.
//
// The board ranks pre-token protocols by expected launch value. Everything is
// derived from the snapshot's own figures — no protocol name is ever
// special-cased, and no list of names is kept by hand.
//
// How the value is built (all of it computed from the snapshot at run time):
//   1. Size curve. The 128 protocols that record both a TVL and a market cap
//      are the traded peers. A log-log fit, log10(mcap) = a + b*log10(tvl),
//      gives the size curve: what a token is worth at a given size. The
//      starter's flat 0.25 multiple is replaced by this fitted curve.
//   2. Category multiple. Each category's median mcap/TVL among the peers,
//      shrunk toward the global median (8 pseudo-observations), so a thin
//      category does not swing the value. The launch value is the geometric
//      mean of the curve's prediction and the category prediction.
//   3. Growth and maturity. The starter's terms, kept: growth is the 7-day
//      TVL change clamped to [-60, +120]% at half weight; maturity rises from
//      0.6 to 1.0 over the first 1,095 days a protocol has run.
//   4. Launch odds. The share of protocols in the same age bucket that
//      record a token (computed from the snapshot: 26% under 180 days,
//      about 40% at 180-730 days, 64% at 2-4 years, 80% past 4 years).
//      It is a rate from the snapshot's own record, stated as such on the
//      board — never a prediction that a token will launch.
//   implied = launch value x growth x maturity x odds, rounded, at least $1.
//   The board is ranked by implied value, so rank 1 is the highest expected
//   launch value on the board.
//
// How the model was tested (computed at run time, shown on the dashboard):
//   - Random split: the peers are shuffled with a fixed seed, 70% fit the
//     curve, 30% are predicted cold. Median absolute percentage error.
//   - Walk-forward: the curve is fit on peers listed before 2024-01-01 and
//     tested on peers listed after. Same error measure.
//   TVL alone explains only about a fifth of log market cap (R-squared near
//   0.2), so the board shows the fitted value and the odds beside it, and the
//   dashboard says the range is wide: the value is a ranking signal, not a
//   price forecast.
//
// Coverage. The board carries the whole 40-protocol watchlist plus every
// rankable pre-token protocol below the floor the early cap allows (160 at
// most; this snapshot holds 138, so the board is 178 rows). The dashboard
// accounts for all 758 protocols: the ranked rows, the live-token protocols
// set aside (the top 24 shown as the market's own values, never mixed into
// the ranking), and the pre-token protocols not ranked, with the reason each
// group is out (exchange, versioned name, wrapped/staked/bridged product,
// or below the early cut by TVL).

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-2';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Growth and maturity terms, kept from the starter's stated model. */
export const GROWTH_WEIGHT = 0.5;
export const GROWTH_FLOOR = -60;
export const GROWTH_CAP = 120;
export const MATURITY_FLOOR = 0.6;
export const MATURITY_RANGE = 0.4;
export const MATURITY_DAYS = 1095;
export const UNKNOWN_AGE_DAYS = 365;

/** Pseudo-observations pulling a thin category's median multiple toward the global one. */
export const CATEGORY_SHRINK = 8;

/** Age buckets for the launch-odds rate: [from days, to days). */
export const ODDS_BUCKETS: Array<[number, number]> = [
  [0, 180],
  [180, 365],
  [365, 730],
  [730, 1460],
  [1460, Number.POSITIVE_INFINITY],
];

/** One held-out test of the size curve. */
export interface CurveTest {
  name: string;
  train_n: number;
  test_n: number;
  train_r2: number;
  test_median_ape: number;
  test_mean_ape: number;
}

/** The fitted size curve and the tests run on it. */
export interface CurveFit {
  peers_n: number;
  intercept: number;
  slope: number;
  r2: number;
  residual_std_log10: number;
  median_multiple: number;
  random_split: CurveTest;
  walk_forward: CurveTest;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  on_watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  launch_value_usd: number;
  odds: number;
  farm_cost_usd: number;
  model: {
    fitted_multiple: number;
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    odds: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, farm plan included. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  on_watchlist: boolean;
  implied_value_usd: number;
  launch_value_usd: number;
  odds: number;
  farm_cost_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** How the 758 protocols are accounted for. */
export interface Coverage {
  total: number;
  ranked: number;
  watchlist: number;
  early: number;
  live_total: number;
  live_shown: number;
  pre_token_not_ranked: number;
  not_ranked_cex: number;
  not_ranked_versioned: number;
  not_ranked_excluded: number;
  not_ranked_above_floor: number;
  not_ranked_below_cut: number;
}

/** Everything the dashboard needs: the board, the live set, the model and its tests. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  curve: CurveFit;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  coverage: Coverage;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Ordinary least squares on log10(TVL) -> log10(market cap). */
function olsLogLog(peers: SnapshotProtocol[]): { a: number; b: number; r2: number; residStd: number } {
  const xs = peers.map((p) => Math.log10(p.tvl_usd));
  const ys = peers.map((p) => Math.log10(p.mcap_usd!));
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const b = sxx === 0 ? 0 : sxy / sxx;
  const a = my - b * mx;
  let ss = 0;
  let st = 0;
  for (let i = 0; i < n; i++) {
    const pred = a + b * xs[i]!;
    ss += (ys[i]! - pred) * (ys[i]! - pred);
    st += (ys[i]! - my) * (ys[i]! - my);
  }
  return { a, b, r2: st === 0 ? 0 : 1 - ss / st, residStd: Math.sqrt(ss / Math.max(1, n - 2)) };
}

/** Median absolute percentage error of a fitted curve on a test set. */
function apeStats(fit: { a: number; b: number }, test: SnapshotProtocol[]): { median: number; mean: number } {
  const errs = test
    .map((p) => {
      const pred = Math.pow(10, fit.a + fit.b * Math.log10(p.tvl_usd));
      return Math.abs(pred - p.mcap_usd!) / p.mcap_usd!;
    })
    .sort((x, y) => x - y);
  return { median: median(errs), mean: errs.reduce((s, v) => s + v, 0) / errs.length };
}

/** A deterministic shuffle: a fixed-seed LCG, so the same snapshot always splits the same way. */
function seededShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let h = seed >>> 0;
  const next = (): number => {
    h = (h * 1103515245 + 12345) % 2147483648;
    return h / 2147483648;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** The traded peers: protocols recording both a TVL and a market cap. */
export function tradedPeers(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
}

/** Fit the size curve on the peers and run both held-out tests. */
export function fitCurve(snapshot: Snapshot): CurveFit {
  const peers = tradedPeers(snapshot);
  const full = olsLogLog(peers);
  const globalMultiple = median(peers.map((p) => p.mcap_usd! / p.tvl_usd));

  const shuffled = seededShuffle(peers, 20261114);
  const cut = Math.floor(shuffled.length * 0.7);
  const train = shuffled.slice(0, cut);
  const test = shuffled.slice(cut);
  const trainFit = olsLogLog(train);
  const randomApe = apeStats(trainFit, test);
  const randomSplit: CurveTest = {
    name: 'random 70/30 split',
    train_n: train.length,
    test_n: test.length,
    train_r2: round4(trainFit.r2),
    test_median_ape: round4(randomApe.median),
    test_mean_ape: round4(randomApe.mean),
  };

  const oldPeers = peers.filter((p) => p.listed_at !== null && p.listed_at < '2024-01-01');
  const newPeers = peers.filter((p) => p.listed_at !== null && p.listed_at >= '2024-01-01');
  const wfFit = olsLogLog(oldPeers);
  const wfApe = apeStats(wfFit, newPeers);
  const walkForward: CurveTest = {
    name: 'walk-forward (listed before 2024 vs after)',
    train_n: oldPeers.length,
    test_n: newPeers.length,
    train_r2: round4(wfFit.r2),
    test_median_ape: round4(wfApe.median),
    test_mean_ape: round4(wfApe.mean),
  };

  return {
    peers_n: peers.length,
    intercept: round4(full.a),
    slope: round4(full.b),
    r2: round4(full.r2),
    residual_std_log10: round4(full.residStd),
    median_multiple: round4(globalMultiple),
    random_split: randomSplit,
    walk_forward: walkForward,
  };
}

/** Each category's median mcap/TVL, shrunk toward the global median. */
export function categoryMultiples(snapshot: Snapshot): { global: number; byCategory: Map<string, number> } {
  const peers = tradedPeers(snapshot);
  const global = median(peers.map((p) => p.mcap_usd! / p.tvl_usd));
  const byCat = new Map<string, number[]>();
  for (const p of peers) {
    const key = p.category ?? '(no category)';
    const list = byCat.get(key) ?? [];
    list.push(p.mcap_usd! / p.tvl_usd);
    byCat.set(key, list);
  }
  const out = new Map<string, number>();
  for (const [key, values] of byCat) {
    const med = median(values);
    out.set(key, (values.length * med + CATEGORY_SHRINK * global) / (values.length + CATEGORY_SHRINK));
  }
  return { global, byCategory: out };
}

/** The launch-odds rate per age bucket: the share of protocols that old recording a token. */
export function oddsByAge(snapshot: Snapshot): { buckets: Array<{ from: number; to: number | null; rate: number }>; overall: number } {
  const hasToken = (p: SnapshotProtocol): boolean => p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null;
  const overall = snapshot.protocols.filter(hasToken).length / snapshot.protocols.length;
  const buckets = ODDS_BUCKETS.map(([from, to]) => {
    const inBucket = snapshot.protocols.filter((p) => {
      const age = ageDays(snapshot.as_of, p.listed_at);
      return age !== null && age >= from && age < to;
    });
    const rate = inBucket.length === 0 ? overall : inBucket.filter(hasToken).length / inBucket.length;
    return { from, to: Number.isFinite(to) ? to : null, rate: round4(rate) };
  });
  return { buckets, overall: round4(overall) };
}

/** The odds for one protocol's age: its bucket's rate, or the overall rate when its age is unknown. */
function oddsFor(age: number | null, odds: ReturnType<typeof oddsByAge>): number {
  if (age === null) return odds.overall;
  for (const bucket of odds.buckets) {
    if (age >= bucket.from && (bucket.to === null || age < bucket.to)) return bucket.rate;
  }
  return odds.overall;
}

/** Whether a protocol is a wrapped, staked or bridged product of a token
 *  that already trades, by the watchlist rule: an excluded category, a
 *  versioned name, a whole word wrapped/staked/staking, or an exchange's
 *  name at the start. Such a protocol is not a launch still to come. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

export function isExcludedProduct(p: SnapshotProtocol): boolean {
  return (
    EXCLUDED_CATEGORIES.has(p.category ?? '') ||
    VERSIONED.test(p.name) ||
    WRAPPED_WORD.test(p.name) ||
    EXCHANGE_PREFIX.test(p.name)
  );
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token and not a
 *  wrapped, staked or bridged product of a token that already trades. This
 *  is stricter than the starter, which only kept out exchanges and versioned
 *  names: the brief asks for protocols that are not a wrapped or staked
 *  product of one that trades, and the watchlist's own rule is that test. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !isExcludedProduct(p);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The fitted curve's predicted market cap for a TVL, and the multiple it implies. */
export function curvePrediction(tvlUsd: number, fit: CurveFit): { value: number; multiple: number } {
  const value = Math.pow(10, fit.intercept + fit.slope * Math.log10(tvlUsd));
  return { value, multiple: value / tvlUsd };
}

/** The three multipliers and the implied value one protocol gets. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  fit: CurveFit,
  catMultiples: Map<string, number>,
  globalMultiple: number,
  odds: ReturnType<typeof oddsByAge>,
): {
  launch: number;
  implied: number;
  odds: number;
  fittedMultiple: number;
  categoryMultiple: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const curve = curvePrediction(protocol.tvl_usd, fit);
  const catMultiple = catMultiples.get(protocol.category ?? '(no category)') ?? globalMultiple;
  const catPred = protocol.tvl_usd * catMultiple;
  // Geometric mean of the two predictions: the curve and the category's own record.
  const launch = Math.sqrt(Math.max(1, curve.value) * Math.max(1, catPred));
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(GROWTH_CAP, Math.max(GROWTH_FLOOR, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * GROWTH_WEIGHT;
  const ageForModel = age ?? UNKNOWN_AGE_DAYS;
  const maturityMult =
    MATURITY_FLOOR + (Math.min(Math.max(ageForModel, 0), MATURITY_DAYS) / MATURITY_DAYS) * MATURITY_RANGE;
  const oddsValue = oddsFor(age, odds);
  const implied = Math.max(1, Math.round(launch * growthMult * maturityMult * oddsValue));
  return {
    launch: Math.round(launch),
    implied,
    odds: oddsValue,
    fittedMultiple: round4(curve.multiple),
    categoryMultiple: round4(catMultiple),
    growthPct,
    growthMult: round4(growthMult),
    maturityMult: round4(maturityMult),
    age,
  };
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time.
 * The plan is derived from the protocol's own record (category, chains, TVL,
 * age), never from a hand-written list of names. The gas is costed: setup gas
 * plus about $2 a week over the hold, so the total outlay is stated, and the
 * capital is locked in the position, not spent.
 */
export function farmSteps(
  p: SnapshotProtocol,
  age: number | null,
  implied: number,
  oddsValue: number,
): { steps: FarmStep[]; costUsd: number } {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const setupGas = capital >= 150 ? 8 : 4;
  const weeklyGas = 2;
  const weeks = Math.ceil(hold / 7);
  const totalGas = setupGas + weeklyGas * weeks + 3;
  const action = actionFor(p, capital, chain);
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital locked in the position and about $${setupGas} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: `about $${weeklyGas} of gas a week, $${weeklyGas * weeks} over the hold`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot. The board's implied value here is $${implied.toLocaleString('en-US')} at a ${Math.round(oddsValue * 100)}% token rate; your share of any allocation depends on how many farmers split it, so farm only capital you can leave for ${hold} days.`,
      cost: `the $${capital} stays locked, about $${totalGas} of gas in all`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
  return { steps, costUsd: totalGas };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot): { board: BoardRow[]; fit: CurveFit; coverage: Coverage } {
  const fit = fitCurve(snapshot);
  const { global, byCategory } = categoryMultiples(snapshot);
  const odds = oddsByAge(snapshot);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug on it is ranked.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, by TVL, capped.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, fit, byCategory, global, odds);
    return { p, v };
  });
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const board = scored.map((s, i) => {
    const { steps, costUsd } = farmSteps(s.p, s.v.age, s.v.implied, s.v.odds);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      on_watchlist: snapshot.watchlist.includes(s.p.slug),
      age_days: s.v.age,
      implied_value_usd: s.v.implied,
      launch_value_usd: s.v.launch,
      odds: s.v.odds,
      farm_cost_usd: costUsd,
      model: {
        fitted_multiple: s.v.fittedMultiple,
        category_multiple: s.v.categoryMultiple,
        growth_pct: s.v.growthPct,
        growth_multiplier: s.v.growthMult,
        maturity_multiplier: s.v.maturityMult,
        odds: s.v.odds,
        age_days: s.v.age,
      },
      farm_steps: steps.map(stepText),
    };
  });

  // Coverage: every one of the 758 protocols accounted for. The not-ranked
  // pre-token protocols are split into disjoint buckets, in this order:
  // exchanges, versioned names, other wrapped/staked/bridged products, then
  // protocols above the floor the watchlist leaves out (the house's rule
  // leaves them out — for example a parent protocol, a field the snapshot
  // does not carry — so this board does not rank them either), then
  // rankable protocols below the early cut by TVL.
  const rankedSlugs = new Set(board.map((r) => r.slug));
  const notRanked = snapshot.protocols.filter((p) => !rankedSlugs.has(p.slug));
  const live = notRanked.filter((p) => !isPreToken(p));
  const preNotRanked = notRanked.filter((p) => isPreToken(p));
  const bucket = (p: SnapshotProtocol): 'cex' | 'versioned' | 'excluded' | 'above_floor' | 'below_cut' => {
    if (p.category === 'CEX') return 'cex';
    if (VERSIONED.test(p.name)) return 'versioned';
    if (isExcludedProduct(p)) return 'excluded';
    if (p.tvl_usd >= snapshot.floor_usd) return 'above_floor';
    return 'below_cut';
  };
  const coverage: Coverage = {
    total: snapshot.protocols.length,
    ranked: board.length,
    watchlist: snapshot.watchlist.length,
    early: early.length,
    live_total: live.length,
    live_shown: Math.min(LIVE_ROWS, live.length),
    pre_token_not_ranked: preNotRanked.length,
    not_ranked_cex: preNotRanked.filter((p) => bucket(p) === 'cex').length,
    not_ranked_versioned: preNotRanked.filter((p) => bucket(p) === 'versioned').length,
    not_ranked_excluded: preNotRanked.filter((p) => bucket(p) === 'excluded').length,
    not_ranked_above_floor: preNotRanked.filter((p) => bucket(p) === 'above_floor').length,
    not_ranked_below_cut: preNotRanked.filter((p) => bucket(p) === 'below_cut').length,
  };
  return { board, fit, coverage };
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, farm plan included. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    on_watchlist: row.on_watchlist,
    implied_value_usd: row.implied_value_usd,
    launch_value_usd: row.launch_value_usd,
    odds: row.odds,
    farm_cost_usd: row.farm_cost_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const { board, fit, coverage } = buildBoard(snapshot);
  const live = liveRows(snapshot);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    curve: fit,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: coverage.early,
    live_size: live.length,
    coverage,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
