// Guessing where a broken path should go: the live page with the same last
// segment, else the one sharing a model code ("pl-501", "is-2000f"), else the
// one whose slug starts the old one ("om-oss" for "om-oss-og-vare-..."), else
// the one whose slug reads most alike, else where the nearest parent went:
// still live, redirected or itself given a suggestion.
// Slugs are compared word by word, each word matched to its likeliest
// counterpart, so "tapemaskiner" finds "kartonglukker-og-tapemaskin" though
// the other words differ, and whole, with the hyphens dropped, since a word
// is often joined in one slug and hyphenated in another ("brukt-utstyr",
// "bruktutstyr"); the better of the two counts. Words compare by trigram overlap (as Postgres'
// pg_trgm counts it), with trigrams many slugs share ("maskiner" in half a
// catalogue) counting less. Scores are nudged by the numbers in a slug, since "deck-40" and "deck-50" differ by
// little text but mean different things. Pure, so it can be tested.

export type Confidence = 'exact' | 'strong' | 'fuzzy';

export interface Suggestion {
  /** Where to send the broken path. */
  to: string;
  /** The page's title, to show beside it. */
  title: string | null;
  confidence: Confidence;
}

export interface Candidate {
  path: string;
  title: string | null;
}

/** At or above this, a fuzzy match is close enough to apply in bulk. */
const STRONG = 0.9;
/** Below this, no suggestion. */
const FUZZY = 0.4;
/** Slugs whose trigram sets differ in size more than this never match. */
const SIZE_RATIO = 0.3;

/** The last segment of a path, or '' for the root. */
export function lastSegment(path: string): string {
  const parts = path.split('/').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
}

export function trigrams(text: string): Set<string> {
  const grams = new Set<string>();
  for (const word of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (!word) continue;
    const padded = `  ${word} `;
    for (let i = 0; i <= padded.length - 3; i++) grams.add(padded.slice(i, i + 3));
  }
  return grams;
}

/** Trigram overlap, each trigram counting `weight(gram)`. */
export function similarity(
  a: Set<string>,
  b: Set<string>,
  weight: (gram: string) => number = () => 1
): number {
  if (a.size === 0 || b.size === 0) return 0;
  if (Math.min(a.size, b.size) / Math.max(a.size, b.size) < SIZE_RATIO) return 0;
  let shared = 0;
  let total = 0;
  for (const gram of a) {
    total += weight(gram);
    if (b.has(gram)) shared += weight(gram);
  }
  for (const gram of b) if (!a.has(gram)) total += weight(gram);
  return total ? shared / total : 0;
}

/** The words of a slug that hold a digit, whole: "2000f" and "2000c" differ. */
function numbers(text: string): Set<string> {
  return new Set(text.split(/[^\p{L}\p{N}]+/u).filter((word) => /\d/.test(word)));
}

/**
 * Model codes in a slug: a short letter prefix joined to a number, as in
 * "pl-501", "is-2000f" or "x200", written without the hyphen.
 */
export function modelCodes(segment: string): Set<string> {
  const codes = new Set<string>();
  for (const match of segment.matchAll(/(?:^|-)([a-z]{1,4})-?(\d+[a-z]{0,2})(?=-|$)/g)) {
    codes.add(match[1] + match[2]);
  }
  return codes;
}

/** How the numbers in two slugs agree: above 1 when all match, below when they differ. */
export function numberAffinity(input: Set<string>, candidate: Set<string>): number {
  if (input.size === 0) return 1;
  let matched = 0;
  for (const n of input) if (candidate.has(n)) matched++;
  const extra = candidate.size - matched;
  if (extra > 0) return matched === 0 ? 0.5 : 0.8;
  if (matched === input.size) return 1.15;
  return 0.9;
}

interface Word {
  length: number;
  grams: Set<string>;
}

function wordsOf(segment: string): Word[] {
  return segment
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => ({ length: word.length, grams: trigrams(word) }));
}

/** How much of `from`, by length, has a likely counterpart in `to`. */
function coverage(from: Word[], to: Word[], weight: (gram: string) => number): number {
  let covered = 0;
  let total = 0;
  for (const word of from) {
    total += word.length;
    covered +=
      word.length * Math.max(0, ...to.map((other) => similarity(word.grams, other.grams, weight)));
  }
  return total ? covered / total : 0;
}

/** How alike two slugs read, word by word, both ways. */
function wordSimilarity(a: Word[], b: Word[], weight: (gram: string) => number): number {
  return (coverage(a, b, weight) + coverage(b, a, weight)) / 2;
}

/** A slug's trigrams with its words run together. */
function joinedGrams(segment: string): Set<string> {
  return trigrams(segment.replace(/[^\p{L}\p{N}]+/gu, ''));
}

interface Prepared extends Candidate {
  segment: string;
  words: Word[];
  joined: Set<string>;
  grams: Set<string>;
  nums: Set<string>;
  codes: Set<string>;
}

/** Where a path went that isn't live: its redirect, or its own suggestion. */
export type Moved = Map<string, { to: string; title: string | null }>;

export interface Candidates {
  items: Prepared[];
  /** Live paths, for finding a parent still there. */
  paths: Map<string, Prepared>;
  /** Paths that went elsewhere, for a parent that did. Add to it as suggestions are made. */
  moved: Moved;
  /** How much a trigram says: less the more slugs share it. */
  weight: (gram: string) => number;
}

/** Candidates made ready for many lookups, with where gone paths went. */
export function prepareCandidates(candidates: Candidate[], moved: Moved = new Map()): Candidates {
  const items = candidates
    .filter((candidate) => lastSegment(candidate.path))
    .map((candidate) => {
      const segment = lastSegment(candidate.path).toLowerCase();
      return {
        ...candidate,
        segment,
        words: wordsOf(segment),
        joined: joinedGrams(segment),
        grams: trigrams(segment),
        nums: numbers(segment),
        codes: modelCodes(segment)
      };
    });
  const shared = new Map<string, number>();
  for (const item of items) {
    for (const gram of item.grams) shared.set(gram, (shared.get(gram) ?? 0) + 1);
  }
  return {
    items,
    paths: new Map(items.map((item) => [item.path, item])),
    moved,
    weight: (gram) => Math.log(1 + items.length / (1 + (shared.get(gram) ?? 0)))
  };
}

/**
 * Where the parent nearest `path` is now: live, or where it went. At least
 * two segments deep: one segment is a whole section.
 */
function nearestParent(
  path: string,
  candidates: Candidates
): { to: string; title: string | null } | null {
  const parts = path.split('/').filter(Boolean);
  for (let depth = parts.length - 1; depth >= 2; depth--) {
    const parent = `/${parts.slice(0, depth).join('/')}`;
    const found = candidates.paths.get(parent);
    if (found) return { to: found.path, title: found.title };
    const went = candidates.moved.get(parent);
    if (went) return went;
  }
  return null;
}

/** Of the paths sharing the most leading segments with `path`, the first. */
function closest(path: string, matches: Prepared[]): Prepared {
  const parts = path.split('/');
  const shared = (other: string) => {
    const theirs = other.split('/');
    let n = 0;
    while (n < parts.length && parts[n] === theirs[n]) n++;
    return n;
  };
  return matches.reduce((best, c) => (shared(c.path) > shared(best.path) ? c : best));
}

/** Where `path` most likely belongs, or null when nothing is close. */
export function suggest(path: string, candidates: Candidates): Suggestion | null {
  const segment = lastSegment(path).toLowerCase();
  if (!segment) return null;
  const { weight } = candidates;
  const others = candidates.items.filter((c) => c.path !== path);

  const exact = others.filter((c) => c.segment === segment);
  if (exact.length) {
    const best = closest(path, exact);
    return { to: best.path, title: best.title, confidence: 'exact' };
  }

  const words = wordsOf(segment);
  const joined = joinedGrams(segment);
  const codes = modelCodes(segment);
  const alike = (candidate: Prepared) =>
    Math.max(
      wordSimilarity(words, candidate.words, weight),
      similarity(joined, candidate.joined, weight)
    );

  // A page naming the same model is the one, however the words around it
  // changed; one naming another model never is.
  if (codes.size) {
    const sharing = others
      .map((candidate) => ({
        candidate,
        shared: [...codes].filter((code) => candidate.codes.has(code)).length,
        prefix: segment.startsWith(`${candidate.segment}-`),
        extra: [...candidate.codes].some((code) => !codes.has(code)),
        score: alike(candidate)
      }))
      .filter((match) => match.shared > 0)
      .sort((a, b) => b.shared - a.shared || +b.prefix - +a.prefix || b.score - a.score);
    if (sharing.length) {
      const [best, next] = sharing;
      // Sure when its slug starts the old one, or it alone names the model
      // and no other: "r1000-r1500" for "r1000-foils" may be another product
      const sure = best.prefix || (!best.extra && (!next || next.shared < best.shared));
      return {
        to: best.candidate.path,
        title: best.candidate.title,
        confidence: sure ? 'strong' : 'fuzzy'
      };
    }
  }

  // A live page whose whole slug starts the old one, the longest; short
  // slugs ("om", "no") start too much to mean anything
  const starting = others
    .filter((c) => c.segment.length >= 6 && segment.startsWith(`${c.segment}-`))
    .sort((a, b) => b.segment.length - a.segment.length)[0];
  if (starting) return { to: starting.path, title: starting.title, confidence: 'strong' };

  const nums = numbers(segment);
  let best: { candidate: Prepared; score: number } | null = null;
  for (const candidate of others) {
    if (codes.size && candidate.codes.size) continue;
    const base = alike(candidate);
    if (base < FUZZY) continue;
    const score = base * numberAffinity(nums, candidate.nums);
    if (score < FUZZY) continue;
    if (!best || score > best.score) best = { candidate, score };
  }
  if (!best) {
    const parent = nearestParent(path, candidates);
    return parent ? { ...parent, confidence: 'fuzzy' } : null;
  }
  return {
    to: best.candidate.path,
    title: best.candidate.title,
    confidence: best.score >= STRONG ? 'strong' : 'fuzzy'
  };
}
