// Guessing where a broken path should go: the live page with the same last
// segment, else the one sharing a model code ("pl-501", "is-2000f"), else the
// one whose slug reads most alike. Similarity is trigram overlap (as Postgres'
// pg_trgm counts it), nudged by the numbers in a slug, since "deck-40" and
// "deck-50" differ by little text but mean different things. Pure, so it can
// be tested.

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

export function similarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  if (Math.min(a.size, b.size) / Math.max(a.size, b.size) < SIZE_RATIO) return 0;
  let shared = 0;
  for (const gram of a) if (b.has(gram)) shared++;
  return shared / (a.size + b.size - shared);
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

interface Prepared extends Candidate {
  segment: string;
  grams: Set<string>;
  nums: Set<string>;
  codes: Set<string>;
}

/** Candidates made ready for many lookups. */
export function prepareCandidates(candidates: Candidate[]): Prepared[] {
  return candidates
    .filter((candidate) => lastSegment(candidate.path))
    .map((candidate) => {
      const segment = lastSegment(candidate.path).toLowerCase();
      return {
        ...candidate,
        segment,
        grams: trigrams(segment),
        nums: numbers(segment),
        codes: modelCodes(segment)
      };
    });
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
export function suggest(path: string, candidates: Prepared[]): Suggestion | null {
  const segment = lastSegment(path).toLowerCase();
  if (!segment) return null;
  const others = candidates.filter((c) => c.path !== path);

  const exact = others.filter((c) => c.segment === segment);
  if (exact.length) {
    const best = closest(path, exact);
    return { to: best.path, title: best.title, confidence: 'exact' };
  }

  const grams = trigrams(segment);
  const codes = modelCodes(segment);

  // A page naming the same model is the one, however the words around it
  // changed; one naming another model never is.
  if (codes.size) {
    const sharing = others
      .map((candidate) => ({
        candidate,
        shared: [...codes].filter((code) => candidate.codes.has(code)).length,
        prefix: segment.startsWith(`${candidate.segment}-`),
        score: similarity(grams, candidate.grams)
      }))
      .filter((match) => match.shared > 0)
      .sort((a, b) => b.shared - a.shared || +b.prefix - +a.prefix || b.score - a.score);
    if (sharing.length) {
      const [best, next] = sharing;
      const sure = best.prefix || !next || next.shared < best.shared;
      return {
        to: best.candidate.path,
        title: best.candidate.title,
        confidence: sure ? 'strong' : 'fuzzy'
      };
    }
  }

  const nums = numbers(segment);
  let best: { candidate: Prepared; score: number } | null = null;
  for (const candidate of others) {
    if (codes.size && candidate.codes.size) continue;
    const base = similarity(grams, candidate.grams);
    if (base < FUZZY) continue;
    const score = base * numberAffinity(nums, candidate.nums);
    if (score < FUZZY) continue;
    if (!best || score > best.score) best = { candidate, score };
  }
  if (!best) return null;
  return {
    to: best.candidate.path,
    title: best.candidate.title,
    confidence: best.score >= STRONG ? 'strong' : 'fuzzy'
  };
}
