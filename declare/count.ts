/**
 * A number a frame declaration is sized by, worked out against the source it
 * declares a frame for.
 *
 * A declaration may write a count as a number, as the name of a value the source
 * declares, or as arithmetic over both, so a frame sized by `POPULATION * 32`
 * follows the source when the source's population changes and a rung that
 * reduces it needs no declaration of its own. The language is the four
 * operations, whole numbers, names and brackets, and nothing else: it is read by
 * the grammar below rather than handed to the JavaScript evaluator, so a
 * declaration is data and can never run code.
 */

/** A count in a frame declaration: a number written out, or a name the source
 * declares with `const` or `override`, or `+ - * /` and brackets over those, such
 * as `'FIELD * FIELD * CHANNELS * 4'`. Division has to come out whole, since a
 * count rounded silently is a buffer one record short with nothing to say so.
 *
 * Every count comes to a whole number of one or more. Zero is refused rather than
 * read as "none", because a buffer of no bytes, a pass of no corners or a dispatch
 * of no groups is work a declaration leaves out, and an accidental zero is
 * otherwise a frame that draws nothing and reports nothing. */
export type DeclaredCount = number | string;

/** One piece of a written count: a number, a name, or one of the six symbols. */
type Token = { kind: 'number'; value: number } | { kind: 'name'; name: string } | { kind: 'symbol'; symbol: string };

function tokensOf(written: string, refuse: (why: string) => never): Token[] {
  const tokens: Token[] = [];
  const piece = /\s*(?:(\d+)|([A-Za-z_]\w*)|([-+*/()]))/y;
  let at = 0;
  while (at < written.length) {
    if (/^\s*$/.test(written.slice(at))) break;
    piece.lastIndex = at;
    const match = piece.exec(written);
    if (!match) refuse(`cannot be read past "${written.slice(at).trim()}"`);
    if (match[1] !== undefined) tokens.push({ kind: 'number', value: Number(match[1]) });
    else if (match[2] !== undefined) tokens.push({ kind: 'name', name: match[2] });
    else tokens.push({ kind: 'symbol', symbol: match[3] as string });
    at = piece.lastIndex;
  }
  return tokens;
}

/**
 * The whole number a count comes to. `valueOf` answers a name and throws its own
 * sentence for a name it cannot answer, and `what` is the part of the frame being
 * sized, which is what every refusal here names.
 */
export function countOf(id: string, what: string, count: DeclaredCount, valueOf: (name: string) => number): number {
  const refuse = (why: string): never => {
    throw new Error(`the frame for "${id}" sizes ${what} by "${count}", which ${why}`);
  };
  if (typeof count === 'number') {
    if (!Number.isSafeInteger(count) || count < 1) refuse('is no whole number of one or more');
    return count;
  }
  // A literal or a value past the safe range, or with a fraction, is refused before
  // any arithmetic, since a float rounding on the way to a whole result would hide it.
  const whole = (value: number, said: string): number => {
    if (!Number.isSafeInteger(value)) refuse(`${said} ${value}, which is no whole number`);
    return value;
  };
  const tokens = tokensOf(count, refuse);
  let next = 0;
  const peek = () => tokens[next];
  const takes = (symbol: string) => {
    const token = peek();
    if (token?.kind === 'symbol' && token.symbol === symbol) {
      next++;
      return true;
    }
    return false;
  };

  // Precedence climbing: a sum of products of factors.
  const factor = (): number => {
    const token = tokens[next++];
    if (token === undefined) return refuse('ends where a number or a name was wanted');
    if (token.kind === 'number') return whole(token.value, 'reads');
    if (token.kind === 'name') return whole(valueOf(token.name), `reads "${token.name}" as`);
    if (token.symbol === '(') {
      const inside = sum();
      if (!takes(')')) refuse('opens a bracket it never closes');
      return inside;
    }
    return refuse(`has a "${token.symbol}" where a number or a name was wanted`);
  };
  const product = (): number => {
    let value = factor();
    for (;;) {
      if (takes('*')) value *= factor();
      else if (takes('/')) {
        const by = factor();
        if (by === 0 || value % by !== 0) refuse(`divides ${value} by ${by}, which leaves no whole number`);
        value /= by;
      } else return value;
    }
  };
  const sum = (): number => {
    let value = product();
    for (;;) {
      if (takes('+')) value += product();
      else if (takes('-')) value -= product();
      else return value;
    }
  };

  const value = sum();
  const left = peek();
  if (left !== undefined) refuse(`has "${left.kind === 'symbol' ? left.symbol : left.kind === 'name' ? left.name : left.value}" left over once read`);
  if (!Number.isSafeInteger(value) || value < 1) refuse(`comes to ${value}, which is no whole number of one or more`);
  return value;
}
