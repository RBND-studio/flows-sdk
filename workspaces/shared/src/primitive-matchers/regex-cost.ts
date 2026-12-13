/**
 * Upper bound of the backtracking work for a value of length `n`: `c * n^d`.
 */
export interface RegexCost {
  c: number;
  d: number;
}

interface Quantifier {
  min: number;
  max: number;
}

interface Term {
  kind: "literal" | "set" | "group" | "assertion";
  cost: RegexCost;
  source?: string;
  char?: string;
  quantifier?: Quantifier;
}

const ONE: RegexCost = { c: 1, d: 0 };
const LINEAR: RegexCost = { c: 1, d: 1 };

const multiply = (a: RegexCost, b: RegexCost): RegexCost => ({ c: a.c * b.c, d: a.d + b.d });
const add = (a: RegexCost, b: RegexCost): RegexCost => ({ c: a.c + b.c, d: Math.max(a.d, b.d) });
const isOne = (cost: RegexCost): boolean => cost.c === 1 && cost.d === 0;

const QUANTIFIER = /\{(\d+)(,(\d*))?\}/y;
// `(?:`, lookahead and lookbehind assertions, and named groups. Modifiers like `(?i:` change what
// the characters match, so they're refused.
const GROUP_PREFIX = /\?(?:[:=!]|<[=!]|<[^>]*>)/y;
// Escapes longer than one character, like `\x61` for `a`, are one term
const ESCAPE = /\\(?:x[\da-f]{2}|u[\da-f]{4}|c[a-z]|0[0-7]{0,2}|.)/iy;

class SlowPatternError extends Error {}

/**
 * A quantified character followed by a required character it can't match, like `[^/]+/`, can only
 * stop at one place.
 */
const stopsAtNext = (term: Term, next?: Term): boolean => {
  if (term.source === undefined || next?.kind !== "literal" || next.char === undefined)
    return false;
  if (next.quantifier && next.quantifier.min === 0) return false;
  try {
    return !new RegExp(`^(?:${term.source})$`).test(next.char);
  } catch {
    return false;
  }
};

/**
 * Estimates how much a pattern compiled without flags can backtrack, from the number of ways its
 * quantifiers and alternatives can split a value. Returns `null` for patterns whose work grows
 * exponentially: backreferences and quantified groups that themselves contain quantifiers or
 * alternatives. The estimate is an upper bound for the patterns it accepts, not a proof that they
 * run fast.
 */
export const getRegexCost = (pattern: string): RegexCost | null => {
  let i = 0;

  const parseQuantifier = (): Quantifier | undefined => {
    const char = pattern[i];
    let quantifier: Quantifier | undefined;
    if (char === "*") quantifier = { min: 0, max: Infinity };
    else if (char === "+") quantifier = { min: 1, max: Infinity };
    else if (char === "?") quantifier = { min: 0, max: 1 };
    if (quantifier) i++;
    else if (char === "{") {
      QUANTIFIER.lastIndex = i;
      const match = QUANTIFIER.exec(pattern);
      if (!match) return undefined;
      const min = Number(match[1]);
      const max = match[2] === undefined ? min : match[3] ? Number(match[3]) : Infinity;
      quantifier = { min, max };
      i += match[0].length;
    }
    if (quantifier && pattern[i] === "?") i++;
    return quantifier;
  };

  const parseTerm = (): Term => {
    const char = pattern[i] ?? "";
    if (char === "(") {
      i++;
      if (pattern[i] === "?") {
        GROUP_PREFIX.lastIndex = i;
        const prefix = GROUP_PREFIX.exec(pattern);
        if (!prefix) throw new SlowPatternError();
        i += prefix[0].length;
      }
      const inner = parseAlternation(false);
      i++;
      return { kind: "group", cost: inner.cost };
    }
    if (char === "[") {
      const start = i++;
      while (i < pattern.length && pattern[i] !== "]") i += pattern[i] === "\\" ? 2 : 1;
      i++;
      return { kind: "set", cost: ONE, source: pattern.slice(start, i) };
    }
    if (char === "\\") {
      if (/[1-9]/.test(pattern[i + 1] ?? "") || pattern.startsWith("k<", i + 1)) {
        throw new SlowPatternError();
      }
      ESCAPE.lastIndex = i;
      const source = ESCAPE.exec(pattern)?.[0] ?? pattern.slice(i, i + 2);
      i += source.length;
      const escaped = source.slice(1);
      if (/^[a-z0-9]/i.test(escaped)) return { kind: "set", cost: ONE, source };
      return { kind: "literal", cost: ONE, source, char: escaped };
    }
    i++;
    if (char === "^" || char === "$") return { kind: "assertion", cost: ONE, char };
    if (char === ".") return { kind: "set", cost: ONE, source: char };
    return { kind: "literal", cost: ONE, source: char.replace(/[$()*+.?[\\\]^{|}]/, "\\$&"), char };
  };

  /**
   * Cost of a term followed by the `rest` of its sequence: each way the term can split the value
   * runs the rest again. A term that stops at one place runs the rest once, after backtracking over
   * up to `n` positions where nothing else matches. Reaching the last term of the pattern means the
   * match succeeded, so it runs once in total. Each attempt of a count scans up to that many
   * characters, `{999}` included.
   */
  const getTermCost = (
    term: Term,
    next: Term | undefined,
    atPatternEnd: boolean,
    rest: RegexCost,
  ): RegexCost => {
    const { quantifier } = term;
    if (!quantifier) return multiply(term.cost, rest);
    if (quantifier.max === 0) return rest;
    if (!isOne(term.cost)) {
      if (quantifier.max === Infinity) throw new SlowPatternError();
      const repeated = {
        c: term.cost.c ** quantifier.max * (quantifier.max - quantifier.min + 1),
        d: term.cost.d * quantifier.max,
      };
      return multiply(repeated, rest);
    }
    if (quantifier.min === quantifier.max) {
      return quantifier.max === 1 ? rest : add({ c: quantifier.max, d: 0 }, rest);
    }
    if (atPatternEnd) return quantifier.min > 1 ? add({ c: quantifier.min, d: 0 }, rest) : rest;
    if (stopsAtNext(term, next)) {
      return add(quantifier.max === Infinity ? LINEAR : { c: quantifier.max, d: 0 }, rest);
    }
    const splits =
      quantifier.max === Infinity ? LINEAR : { c: quantifier.max - quantifier.min + 1, d: 0 };
    return multiply(splits, rest);
  };

  const parseSequence = (topLevel: boolean): { cost: RegexCost; anchored: boolean } => {
    const terms: Term[] = [];
    while (i < pattern.length && pattern[i] !== "|" && pattern[i] !== ")") {
      const term = parseTerm();
      term.quantifier = parseQuantifier();
      terms.push(term);
    }
    const cost = terms.reduceRight(
      (rest, term, index) =>
        getTermCost(term, terms[index + 1], topLevel && index === terms.length - 1, rest),
      ONE,
    );
    const first = terms[0];
    return {
      cost,
      anchored: first?.kind === "assertion" && first.char === "^" && !first.quantifier,
    };
  };

  const parseAlternation = (topLevel: boolean): { cost: RegexCost; anchored: boolean } => {
    let { cost, anchored } = parseSequence(topLevel);
    while (pattern[i] === "|") {
      i++;
      const branch = parseSequence(topLevel);
      cost = add(cost, branch.cost);
      anchored &&= branch.anchored;
    }
    return { cost, anchored };
  };

  try {
    const { cost, anchored } = parseAlternation(true);
    if (i < pattern.length) return null;
    return anchored ? cost : multiply(cost, LINEAR);
  } catch {
    return null;
  }
};

/**
 * Keeps the worst case of one match to tens of milliseconds. Most page targeting patterns stay far
 * below it.
 */
export const MAX_REGEX_COST = 1_000_000;

// Written as "not at most" so a cost that overflowed to NaN is refused too
export const isRegexTooSlow = (cost: RegexCost | null, value: string): boolean =>
  cost === null || !(cost.c * (value.length + 1) ** cost.d <= MAX_REGEX_COST);

/**
 * Removes a leading `.*` or `.*?` from a pattern. It doesn't change whether `test()` finds a match,
 * since the pattern isn't anchored, but it makes the match and its estimate one degree cheaper.
 */
export const removeLeadingWildcards = (pattern: string): string =>
  pattern.replace(/^(?:\.\*\??)+/, "");
