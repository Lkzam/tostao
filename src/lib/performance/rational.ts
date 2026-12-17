/**
 * Fração exata com BigInt. A TWR é um produto de razões entre saldos em
 * centavos: manter a fração evita arredondar antes da exibição, como no
 * motor original em Python (fractions.Fraction).
 */
const ZERO = BigInt(0),
  ONE = BigInt(1);
const abs = (value: bigint) => (value < ZERO ? -value : value);

function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

const SCALE = BigInt(10) ** BigInt(18);

export class Q {
  readonly n: bigint;
  readonly d: bigint;

  constructor(numerator: bigint | number, denominator: bigint | number = ONE) {
    let n = BigInt(numerator),
      d = BigInt(denominator);
    if (d === ZERO) throw new RangeError("Denominador zero.");
    if (d < ZERO) {
      n = -n;
      d = -d;
    }
    const divisor = gcd(n, d) || ONE;
    this.n = n / divisor;
    this.d = d / divisor;
  }

  static readonly ZERO = new Q(ZERO);
  static readonly ONE = new Q(ONE);

  add(other: Q | number) {
    const o = Q.of(other);
    return new Q(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(other: Q | number) {
    const o = Q.of(other);
    return new Q(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(other: Q | number) {
    const o = Q.of(other);
    return new Q(this.n * o.n, this.d * o.d);
  }
  div(other: Q | number) {
    const o = Q.of(other);
    return new Q(this.n * o.d, this.d * o.n);
  }
  cmp(other: Q | number) {
    const o = Q.of(other),
      left = this.n * o.d,
      right = o.n * this.d;
    return left === right ? 0 : left < right ? -1 : 1;
  }
  eq(other: Q | number) {
    return this.cmp(other) === 0;
  }
  isZero() {
    return this.n === ZERO;
  }
  /** Converte sem estourar quando numerador e denominador são enormes. */
  toNumber() {
    return Number((this.n * SCALE) / this.d) / Number(SCALE);
  }
  toString() {
    return this.d === ONE ? `${this.n}` : `${this.n}/${this.d}`;
  }

  static of(value: Q | number) {
    if (value instanceof Q) return value;
    if (!Number.isInteger(value))
      throw new TypeError("Use inteiros ou frações exatas.");
    return new Q(BigInt(value));
  }
}
