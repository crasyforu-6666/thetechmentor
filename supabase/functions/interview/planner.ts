// Deterministic interview planning (port of backend/app/services/question_planner.py).
// - Category mix 50% technical / 30% scenario / 20% project, by largest remainder (10 -> 5/3/2).
// - The candidate's tier first; when it runs out, nearest tiers fill the gap (one below before one above).
// - Questions this candidate has already seen are used last.
// - Same seed + inputs -> same plan. Categories are interleaved (smooth weighted round-robin).

import { CATEGORIES, TIERS } from "./config.ts";

export type BankItem = { code: string; tier: string; category: string; difficulty: number };

const MIX: Record<string, number> = { technical: 0.5, scenario: 0.3, project: 0.2 };
const catIndex = (c: string) => (CATEGORIES as readonly string[]).indexOf(c);
const tierIndex = (t: string) => (TIERS as readonly string[]).indexOf(t);
const byCode = (a: BankItem, b: BankItem) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);

/** Seeded PRNG: FNV-1a hash of the seed string into mulberry32. */
export function rng(seed: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}

export function categoryCounts(n: number): Record<string, number> {
  if (n < 0) throw new Error("n must be >= 0");
  const raw = Object.fromEntries(CATEGORIES.map((c) => [c, n * MIX[c]]));
  const counts: Record<string, number> = Object.fromEntries(CATEGORIES.map((c) => [c, Math.floor(raw[c] + 1e-9)]));
  const leftover = n - Object.values(counts).reduce((a, b) => a + b, 0);
  const order = [...CATEGORIES].sort((a, b) => (raw[b] - counts[b]) - (raw[a] - counts[a]) || catIndex(a) - catIndex(b));
  for (const c of order.slice(0, leftover)) counts[c] += 1;
  return counts;
}

export function tierSearchOrder(tier: string): string[] {
  const i = tierIndex(tier);
  const order = [tier];
  for (let d = 1; d < TIERS.length; d++) {
    for (const j of [i - d, i + d]) if (j >= 0 && j < TIERS.length) order.push(TIERS[j]);
  }
  return order;
}

function interleave(byCat: Record<string, BankItem[]>): BankItem[] {
  const cats = CATEGORIES.filter((c) => byCat[c]?.length);
  const weights = Object.fromEntries(cats.map((c) => [c, byCat[c].length]));
  const current: Record<string, number> = Object.fromEntries(cats.map((c) => [c, 0]));
  const total = cats.reduce((s, c) => s + weights[c], 0);
  const queues = Object.fromEntries(cats.map((c) => [c, [...byCat[c]]]));
  const out: BankItem[] = [];
  for (let k = 0; k < total; k++) {
    for (const c of cats) current[c] += weights[c];
    let best = cats[0];
    for (const c of cats) if (current[c] > current[best]) best = c; // ties keep the earlier category
    current[best] -= total;
    out.push(queues[best].shift()!);
  }
  return out;
}

export function planInterview(bank: BankItem[], tier: string, n: number, seed: string, seen: Iterable<string> = []): string[] {
  if (tierIndex(tier) < 0) throw new Error(`unknown tier ${tier}`);
  const seenSet = new Set(seen);
  const rand = rng(`${seed}:${tier}:${n}`);
  const tiers = tierSearchOrder(tier);
  const want = categoryCounts(n);

  const chosen: Record<string, BankItem[]> = Object.fromEntries(CATEGORIES.map((c) => [c, []]));
  for (const cat of CATEGORIES) {
    const pool: BankItem[] = [];
    for (const t of tiers) {
      const items = bank.filter((b) => b.tier === t && b.category === cat).sort(byCode);
      shuffle(items, rand);
      // stable: unseen first, shuffled within
      items.sort((a, b) => Number(seenSet.has(a.code)) - Number(seenSet.has(b.code)));
      pool.push(...items);
    }
    chosen[cat] = pool.slice(0, want[cat]);
  }

  // Top up from other categories if one category's bank is short (keeps n when possible).
  const short = n - Object.values(chosen).reduce((s, v) => s + v.length, 0);
  if (short > 0) {
    const taken = new Set(Object.values(chosen).flat().map((b) => b.code));
    const sorted = [...bank].sort(byCode);
    const spare = tiers.flatMap((t) => sorted.filter((b) => b.tier === t && !taken.has(b.code)));
    for (const b of spare.slice(0, short)) chosen[b.category].push(b);
  }

  // Within a category: home tier first, then easier before harder.
  const home = tierIndex(tier);
  for (const cat of CATEGORIES) {
    chosen[cat].sort((a, b) =>
      Math.abs(tierIndex(a.tier) - home) - Math.abs(tierIndex(b.tier) - home) || a.difficulty - b.difficulty || byCode(a, b)
    );
  }
  return interleave(chosen).map((b) => b.code);
}

export function nextTier(tier: string): string | null {
  const i = tierIndex(tier);
  return i >= 0 && i + 1 < TIERS.length ? TIERS[i + 1] : null;
}

/** An unused question one tier up, same category if possible. Deterministic for a given seed. */
export function pickEscalation(bank: BankItem[], category: string, tier: string, exclude: Iterable<string>, seed: string): BankItem | null {
  const excluded = new Set(exclude);
  for (const sameCat of [true, false]) {
    const items = bank
      .filter((b) => b.tier === tier && !excluded.has(b.code) && (b.category === category) === sameCat)
      .sort((a, b) => a.difficulty - b.difficulty || byCode(a, b));
    if (items.length) return items[Math.floor(rng(`${seed}:esc:${tier}:${category}`)() * items.length)];
  }
  return null;
}
