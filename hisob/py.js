// Python moslik yordamchilari: Decimal (CPython _pydecimal qoidalari bilan), float yaxlitlash va formatlash.
// Maqsad — hisob.py va boshqalarning JS nusxasi Python bilan sentigacha (matn ham) bir xil natija bersin.
// Decimal: koeffitsiyent BigInt + daraja (exp), kontekst: 28 xona, ROUND_HALF_EVEN (Python standarti).

const PREC = 28;
const TEN = 10n;
const pow10 = (n) => TEN ** BigInt(n);
const absBig = (x) => (x < 0n ? -x : x);
const digits = (x) => (x === 0n ? 1 : absBig(x).toString().length);

export const ROUND_HALF_UP = "HALF_UP";
export const ROUND_HALF_EVEN = "HALF_EVEN";
export const ROUND_DOWN = "DOWN";
export const ROUND_UP = "UP";
export const ROUND_CEILING = "CEILING";
export const ROUND_FLOOR = "FLOOR";

// q = a / b (b > 0) ni yaxlitlash; a ishorali
function divRound(a, b, mode) {
  const neg = a < 0n;
  const A = absBig(a);
  let q = A / b;
  const r = A % b;
  if (r !== 0n) {
    const twice = r * 2n;
    let up;
    switch (mode) {
      case ROUND_HALF_UP: up = twice >= b; break;
      case ROUND_HALF_EVEN: up = twice > b || (twice === b && q % 2n === 1n); break;
      case ROUND_DOWN: up = false; break;
      case ROUND_UP: up = true; break;
      case ROUND_CEILING: up = !neg; break;
      case ROUND_FLOOR: up = neg; break;
      default: throw new Error("rounding " + mode);
    }
    if (up) q += 1n;
  }
  return neg ? -q : q;
}

export class Decimal {
  // c — BigInt koeffitsiyent (ishora bilan), e — daraja; neg0 — manfiy nol (faqat matn uchun)
  constructor(c, e, neg0 = false) { this.c = c; this.e = e; this.n0 = neg0 && c === 0n; }

  static from(x) {
    if (x instanceof Decimal) return x;
    if (typeof x === "bigint") return new Decimal(x, 0);
    if (typeof x === "number") {
      if (Number.isInteger(x)) return new Decimal(BigInt(x), 0);  // Python int
      return Decimal.parse(pyStr(x));                              // Decimal(str(float))
    }
    if (typeof x === "boolean") return new Decimal(x ? 1n : 0n, 0);
    if (typeof x === "string") return Decimal.parse(x);
    throw new TypeError(`conversion from ${typeof x} to Decimal is not supported`);
  }

  static parse(s) {
    const m = /^\s*([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?\s*$/.exec(String(s));
    if (!m || (m[2] === "" && (m[3] === undefined || m[3] === ""))) throw new DecimalXato(`[<class 'decimal.ConversionSyntax'>]`);
    const butun = m[2] || "", kasr = m[3] || "";
    let c = BigInt((butun + kasr) || "0");
    const neg = m[1] === "-";
    if (neg) c = -c;
    return new Decimal(c, -kasr.length + (m[4] ? Number(m[4]) : 0), neg);
  }

  get isZero() { return this.c === 0n; }
  get sign() { return this.c < 0n || this.n0 ? 1 : 0; }

  // _fix: 28 xonaga yaxlitlash
  _fix() {
    const d = digits(this.c);
    if (d <= PREC) return this;
    const shift = d - PREC;
    let c = divRound(this.c, pow10(shift), ROUND_HALF_EVEN);
    let e = this.e + shift;
    if (digits(c) > PREC) { c /= TEN; e += 1; }
    return new Decimal(c, e);
  }

  add(o) {
    o = Decimal.from(o);
    const exp = Math.min(this.e, o.e);
    if (this.isZero && o.isZero) {
      const neg = this.sign === 1 && o.sign === 1;
      return new Decimal(0n, exp, neg);
    }
    if (this.isZero) return o._rescale(Math.max(exp, o.e - PREC - 1))._fix();
    if (o.isZero) return this._rescale(Math.max(exp, this.e - PREC - 1))._fix();
    const a = this.c * pow10(this.e - exp), b = o.c * pow10(o.e - exp);
    return new Decimal(a + b, exp)._fix();
  }
  sub(o) { return this.add(Decimal.from(o).neg()); }
  neg() { return new Decimal(-this.c, this.e, this.c === 0n ? !this.n0 : false); }
  abs() { return new Decimal(absBig(this.c), this.e); }

  mul(o) {
    o = Decimal.from(o);
    const neg = (this.sign ^ o.sign) === 1;
    return new Decimal(this.c * o.c, this.e + o.e, neg)._fix();
  }

  div(o) {
    o = Decimal.from(o);
    if (o.isZero) throw new DecimalXato(this.isZero ? "[<class 'decimal.DivisionUndefined'>]" : "[<class 'decimal.DivisionByZero'>]");
    const sign = this.sign ^ o.sign;
    if (this.isZero) return new Decimal(0n, this.e - o.e, sign === 1);
    const a = absBig(this.c), b = absBig(o.c);
    const shift = digits(b) - digits(a) + PREC + 1;
    let exp = this.e - o.e - shift;
    let coeff, rem;
    if (shift >= 0) { const n = a * pow10(shift); coeff = n / b; rem = n % b; }
    else { const d = b * pow10(-shift); coeff = a / d; rem = a % d; }
    if (rem !== 0n) {
      if (coeff % 5n === 0n) coeff += 1n;
    } else {
      const ideal = this.e - o.e;
      while (exp < ideal && coeff % TEN === 0n) { coeff /= TEN; exp += 1; }
    }
    return new Decimal(sign ? -coeff : coeff, exp)._fix();
  }

  // _rescale: darajani oʻzgartirish (yaxlitlab)
  _rescale(exp, mode = ROUND_HALF_EVEN) {
    if (this.isZero) return new Decimal(0n, exp, this.n0);
    if (exp <= this.e) return new Decimal(this.c * pow10(this.e - exp), exp);
    return new Decimal(divRound(this.c, pow10(exp - this.e), mode), exp, this.c < 0n);
  }

  quantize(q, mode = ROUND_HALF_EVEN) {
    q = Decimal.from(q);
    const r = this._rescale(q.e, mode);
    if (digits(r.c) > PREC) throw new DecimalXato("[<class 'decimal.InvalidOperation'>]");
    return r;
  }

  cmp(o) {
    if (typeof o === "number" && !Number.isInteger(o)) {
      // Decimal va float solishtirish — float aniq qiymati bilan
      return this.cmp(exactDecimal(o));
    }
    o = Decimal.from(o);
    const exp = Math.min(this.e, o.e);
    const a = this.c * pow10(this.e - exp), b = o.c * pow10(o.e - exp);
    return a < b ? -1 : a > b ? 1 : 0;
  }
  eq(o) { return this.cmp(o) === 0; }
  lt(o) { return this.cmp(o) < 0; }
  le(o) { return this.cmp(o) <= 0; }
  gt(o) { return this.cmp(o) > 0; }
  ge(o) { return this.cmp(o) >= 0; }

  // int(Decimal) — nolga qarab kesish
  toInt() {
    if (this.e >= 0) return Number(this.c * pow10(this.e));
    return Number(this.c / pow10(-this.e));
  }
  toBigInt() { return this.e >= 0 ? this.c * pow10(this.e) : this.c / pow10(-this.e); }
  // float(Decimal) — eng yaqin double
  toNumber() { return Number(this.toString()); }
  valueOf() { throw new TypeError("Decimal: arifmetikani .add/.mul bilan bajaring"); }

  // normallashgan kalit (Map uchun: Python da Decimal("1.50") == Decimal("1.5"), hash bir xil)
  key() {
    if (this.c === 0n) return "0";
    let c = this.c, e = this.e;
    while (c % TEN === 0n) { c /= TEN; e += 1; }
    return `${c}e${e}`;
  }

  // str(Decimal) — Python __str__ (to-sci-string)
  toString() {
    const neg = this.sign === 1;
    const ds = absBig(this.c).toString();
    const e = this.e;
    const leftdigits = e + ds.length;
    let dotplace;
    if (e <= 0 && leftdigits > -6) dotplace = leftdigits;
    else dotplace = 1;
    let intpart, fracpart;
    if (dotplace <= 0) { intpart = "0"; fracpart = "." + "0".repeat(-dotplace) + ds; }
    else if (dotplace >= ds.length) { intpart = ds + "0".repeat(dotplace - ds.length); fracpart = ""; }
    else { intpart = ds.slice(0, dotplace); fracpart = "." + ds.slice(dotplace); }
    let exp = "";
    if (leftdigits !== dotplace) {
      const x = leftdigits - dotplace;
      exp = "E" + (x >= 0 ? "+" : "-") + Math.abs(x);
    }
    return (neg ? "-" : "") + intpart + fracpart + exp;
  }
  toJSON() { return this.toNumber(); }
}

export class DecimalXato extends Error {}

export const D = (x) => Decimal.from(x);
// Decimal(str(float)) — qiymat float boʻlsa (butun boʻlsa ham: 150.0 → "150.0")
export const Df = (x) => (x instanceof Decimal ? x : Decimal.parse(pyStr(x)));
export const isDec = (x) => x instanceof Decimal;

// ---------- float ----------

// float ning aniq oʻnli qiymati (double = m × 2^k, chekli oʻnli kasr)
export function exactDecimal(x) {
  if (!Number.isFinite(x)) throw new Error("float " + x);
  if (Object.is(x, -0)) return new Decimal(0n, 0, true);
  if (Number.isInteger(x) && Math.abs(x) < 2 ** 53) return new Decimal(BigInt(x), 0);
  const buf = new DataView(new ArrayBuffer(8));
  buf.setFloat64(0, x);
  const hi = buf.getUint32(0), lo = buf.getUint32(4);
  const neg = hi >>> 31 === 1;
  const ex = (hi >>> 20) & 0x7ff;
  let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let k;
  if (ex === 0) k = -1074; else { mant |= 1n << 52n; k = ex - 1075; }
  if (mant === 0n) return new Decimal(0n, 0, neg);
  let c, e;
  if (k >= 0) { c = mant << BigInt(k); e = 0; }
  else { c = mant * 5n ** BigInt(-k); e = k; }  // mant / 2^-k = mant * 5^-k / 10^-k
  // ortiqcha nollar
  while (e < 0 && c % TEN === 0n) { c /= TEN; e += 1; }
  return new Decimal(neg ? -c : c, e);
}

// Python round(float, n) — aniq qiymatni HALF_EVEN, keyin eng yaqin float
export function pyRound(x, n = 0) {
  if (x instanceof Decimal) return n == null ? x.quantize(D(1)).toInt() : x.quantize(new Decimal(1n, -n));
  if (Number.isInteger(x) && n >= 0) return x;
  if (!Number.isFinite(x)) return x;
  const d = exactDecimal(x)._rescale(-n, ROUND_HALF_EVEN);
  const r = Number(d.toString());
  return r === 0 && (x < 0 || Object.is(x, -0)) ? -0 : r;
}
// round(x) — butun (int)
export function pyRoundInt(x) {
  if (x instanceof Decimal) return x.quantize(D(1)).toInt();
  return Number(exactDecimal(x)._rescale(0, ROUND_HALF_EVEN).toBigInt());
}

// repr(float) — Python koʻrinishi: 150.0, 0.1, 1e-05, 1e+16
export function pyStr(x) {
  if (typeof x !== "number") return String(x);
  if (Number.isNaN(x)) return "nan";
  if (x === Infinity) return "inf";
  if (x === -Infinity) return "-inf";
  if (x === 0) return Object.is(x, -0) ? "-0.0" : "0.0";
  const t = x.toExponential();  // eng qisqa raqamlar
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(t);
  const neg = m[1], ds = m[2] + (m[3] || ""), exp = Number(m[4]);
  if (exp >= -4 && exp < 16) {
    const point = exp + 1;
    let s;
    if (point <= 0) s = "0." + "0".repeat(-point) + ds;
    else if (point >= ds.length) s = ds + "0".repeat(point - ds.length) + ".0";
    else s = ds.slice(0, point) + "." + ds.slice(point);
    return neg + s;
  }
  const mant = ds.length > 1 ? ds[0] + "." + ds.slice(1) : ds;
  return `${neg}${mant}e${exp < 0 ? "-" : "+"}${String(Math.abs(exp)).padStart(2, "0")}`;
}
// int yoki float — Python str()
export function pyNumStr(x, isFloat) {
  if (x instanceof Decimal) return x.toString();
  if (typeof x === "boolean") return x ? "True" : "False";
  if (x == null) return "None";
  if (typeof x === "number") return isFloat || !Number.isInteger(x) ? pyStr(x) : String(x);
  return String(x);
}

// f"{x:.Nf}" — float yoki Decimal
export function fmtF(x, n) {
  const d = x instanceof Decimal ? x : exactDecimal(x);
  const r = d._rescale(-n, ROUND_HALF_EVEN);
  let s = r.toFixedStr(n);
  return s;
}
Decimal.prototype.toFixedStr = function (n) {
  const neg = this.sign === 1;
  let c = absBig(this.c), e = this.e;
  if (e > -n) { c *= pow10(e + n); e = -n; }
  let ds = c.toString();
  if (n > 0) {
    ds = ds.padStart(n + 1, "0");
    ds = ds.slice(0, ds.length - n) + "." + ds.slice(ds.length - n);
  }
  return (neg ? "-" : "") + ds;
};

// format(x, "g") — 6 muhim raqam, ortiqcha nollarsiz (float)
export function fmtG(x, p = 6) {
  if (x === 0) return Object.is(x, -0) ? "-0" : "0";
  const d = exactDecimal(x);
  const neg = d.sign === 1;
  const a = d.abs();
  // daraja: birinchi muhim raqam
  let ds = a.c.toString();
  let exp = a.e + ds.length - 1;
  let r = a._rescale(exp - p + 1, ROUND_HALF_EVEN);
  ds = r.c.toString();
  if (ds.length > p) { exp += 1; r = a._rescale(exp - p + 1, ROUND_HALF_EVEN); ds = r.c.toString(); }
  let s;
  if (exp >= -4 && exp < p) {
    s = r.toFixedStr(Math.max(0, p - 1 - exp));
    if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  } else {
    let mant = ds[0] + (ds.length > 1 ? "." + ds.slice(1) : "");
    if (mant.includes(".")) mant = mant.replace(/0+$/, "").replace(/\.$/, "");
    s = `${mant}e${exp < 0 ? "-" : "+"}${String(Math.abs(exp)).padStart(2, "0")}`;
  }
  return (neg ? "-" : "") + s;
}

// math.ceil / math.floor (float yoki Decimal) → int
export function ceil(x) {
  if (x instanceof Decimal) return Number(x._rescale(0, ROUND_CEILING).toBigInt());
  return Math.ceil(x);
}
export function floor(x) {
  if (x instanceof Decimal) return Number(x._rescale(0, ROUND_FLOOR).toBigInt());
  return Math.floor(x);
}

// Python % (float) — ishora boʻluvchidan
export const pyMod = (a, b) => { const r = a % b; return r !== 0 && (r < 0) !== (b < 0) ? r + b : r; };
export const pyFloorDiv = (a, b) => Math.floor(a / b);

// sum(…) — CPython 3.12 builtin_sum: int lar aniq, float lar Neumaier kompensatsiyasi bilan, Decimal — oddiy qoʻshish
export function pySum(arr, start = 0) {
  const it = [...arr];
  if (start instanceof Decimal || it.some((x) => typeof x !== "number")) {
    let res = start;
    for (const x of it) res = add(res, x);
    return res;
  }
  // faqat sonlar: JS da 150 va 150.0 farqlanmaydi — hammasi float deb (butun sonlarda natija baribir aniq)
  let f = start, c = 0;
  for (const x of it) {
    const t = f + x;
    if (Math.abs(f) >= Math.abs(x)) c += (f - t) + x; else c += (x - t) + f;
    f = t;
  }
  return c && Number.isFinite(c) ? f + c : f;
}

// Aralash (int/Decimal) arifmetika: int + Decimal → Decimal; float + Decimal — Python TypeError
function isF(x) { return typeof x === "number" && !Number.isInteger(x); }
export function add(a, b) {
  if (a instanceof Decimal || b instanceof Decimal) {
    if (isF(a) || isF(b)) throw new TypeError("unsupported operand type(s) for +: 'float' and 'decimal.Decimal'");
    return (a instanceof Decimal ? a : D(a)).add(b);
  }
  return a + b;
}
export function sub(a, b) {
  if (a instanceof Decimal || b instanceof Decimal) {
    if (isF(a) || isF(b)) throw new TypeError("unsupported operand type(s) for -: 'float' and 'decimal.Decimal'");
    return (a instanceof Decimal ? a : D(a)).sub(b);
  }
  return a - b;
}
export function mul(a, b) {
  if (a instanceof Decimal || b instanceof Decimal) {
    if (isF(a) || isF(b)) throw new TypeError("unsupported operand type(s) for *: 'float' and 'decimal.Decimal'");
    return (a instanceof Decimal ? a : D(a)).mul(b);
  }
  return a * b;
}
export function div(a, b) {
  if (a instanceof Decimal || b instanceof Decimal) {
    if (isF(a) || isF(b)) throw new TypeError("unsupported operand type(s) for /: 'float' and 'decimal.Decimal'");
    return (a instanceof Decimal ? a : D(a)).div(b);
  }
  if (b === 0) throw new ZeroDivisionError("division by zero");
  return a / b;
}
export function cmp(a, b) {
  if (a instanceof Decimal) return a.cmp(b);
  if (b instanceof Decimal) return -b.cmp(a);
  return a < b ? -1 : a > b ? 1 : 0;
}
export const lt = (a, b) => cmp(a, b) < 0;
export const le = (a, b) => cmp(a, b) <= 0;
export const gt = (a, b) => cmp(a, b) > 0;
export const ge = (a, b) => cmp(a, b) >= 0;
export const eq = (a, b) => cmp(a, b) === 0;
export const truthy = (x) => (x instanceof Decimal ? !x.isZero : Array.isArray(x) ? x.length > 0
  : x instanceof Map || x instanceof Set ? x.size > 0 : x && typeof x === "object" ? Object.keys(x).length > 0 : !!x);
export const fl = (x) => (x instanceof Decimal ? x.toNumber() : typeof x === "string" ? Number(x) : x);
export const neg = (x) => (x instanceof Decimal ? x.neg() : -x);
export const min = (...a) => a.reduce((m, x) => (lt(x, m) ? x : m));
export const max = (...a) => a.reduce((m, x) => (gt(x, m) ? x : m));

export class ZeroDivisionError extends Error {}

// ---------- Python kalitli lugʻat (tuple kalit, Decimal qiymat teng boʻlsa bir kalit) ----------
export function kalit(x) {
  if (x instanceof Decimal) return "d" + x.key();
  if (typeof x === "number") return Number.isInteger(x) ? "d" + D(x).key() : "f" + x;
  if (Array.isArray(x)) return "[" + x.map(kalit).join(",") + "]";
  if (x === null || x === undefined) return "N";
  if (typeof x === "boolean") return x ? "d1e0" : "d0";  // True == 1
  return "s" + String(x);
}
export class PyDict {
  constructor() { this.m = new Map(); }
  get(k, def) { const e = this.m.get(kalit(k)); return e ? e[1] : def; }
  has(k) { return this.m.has(kalit(k)); }
  set(k, v) { const s = kalit(k); const e = this.m.get(s); if (e) e[1] = v; else this.m.set(s, [k, v]); }
  delete(k) { this.m.delete(kalit(k)); }
  setdefault(k, v) { const s = kalit(k); const e = this.m.get(s); if (e) return e[1]; this.m.set(s, [k, v]); return v; }
  get size() { return this.m.size; }
  keys() { return [...this.m.values()].map((e) => e[0]); }
  values() { return [...this.m.values()].map((e) => e[1]); }
  items() { return [...this.m.values()].map((e) => [e[0], e[1]]); }
  [Symbol.iterator]() { return this.keys()[Symbol.iterator](); }
}

// Python tuple/list solishtirish (sorted uchun)
export function pyCmp(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const c = pyCmp(a[i], b[i]);
      if (c) return c;
    }
    return a.length - b.length < 0 ? -1 : a.length > b.length ? 1 : 0;
  }
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;  // kod nuqtasi boʻyicha
  if (a == null || b == null) {
    if (a == null && b == null) return 0;
    throw new TypeError("'<' not supported between instances of 'NoneType'");
  }
  if (typeof a === "string" || typeof b === "string") throw new TypeError("'<' not supported between str and number");
  return cmp(a, b);
}
// sorted(arr, key, reverse) — barqaror
export function sorted(arr, key = (x) => x, reverse = false) {
  const t = [...arr].map((x, i) => [key(x), i, x]);
  t.sort((p, q) => { const c = pyCmp(p[0], q[0]); return c ? (reverse ? -c : c) : p[1] - q[1]; });
  return t.map((p) => p[2]);
}

// Python str kod nuqtasi boʻyicha solishtirish JS dagi UTF-16 dan farq qiladi (faqat BMP dan tashqarida) — matnlar BMP da

// math
export const degrees = (r) => r * (180 / Math.PI);
export class ValueErr extends Error { constructor(m) { super(m); this.name = "ValueError"; } }
// math.asin / math.sqrt — Python kabi chegaradan tashqarida ValueError
export function asin(x) { if (Number.isNaN(x) || x > 1 || x < -1) throw new ValueErr("math domain error"); return Math.asin(x); }
export function sqrt(x) { if (Number.isNaN(x) || x < 0) throw new ValueErr("math domain error"); return Math.sqrt(x); }

// ---------- Python repr / KeyError ----------
export function pyRepr(x) {
  if (x instanceof Decimal) return `Decimal('${x}')`;
  if (typeof x === "string") return x.includes("'") && !x.includes('"') ? `"${x}"` : "'" + x.split("\\").join("\\\\").split("'").join("\'") + "'";
  if (typeof x === "number") return pyNumStr(x);
  if (x == null) return "None";
  if (typeof x === "boolean") return x ? "True" : "False";
  if (Array.isArray(x)) return x.length === 1 ? `(${pyRepr(x[0])},)` : `(${x.map(pyRepr).join(", ")})`;
  return String(x);
}
export class KeyErr extends Error {
  constructor(k) { super(pyRepr(k)); this.name = "KeyError"; }
}
// d[k] — yoʻq boʻlsa KeyError (Python kabi)
export function req(o, k) {
  if (o instanceof Map) { if (!o.has(k)) throw new KeyErr(k); return o.get(k); }
  if (o instanceof PyDict) { if (!o.has(k)) throw new KeyErr(k); return o.get(k); }
  if (o == null || typeof o !== "object") throw new TypeError(`'${o === null ? "NoneType" : typeof o}' object is not subscriptable`);
  if (!Object.prototype.hasOwnProperty.call(o, k)) throw new KeyErr(k);
  return o[k];
}
// d.get(k, def) — kalit bor boʻlsa (qiymati null boʻlsa ham) qiymat
export function get(o, k, def = null) {
  if (o instanceof Map) return o.has(k) ? o.get(k) : def;
  if (o instanceof PyDict) return o.has(k) ? o.get(k) : def;
  if (o == null) throw new TypeError("'NoneType' object has no attribute 'get'");
  return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : def;
}
export const has = (o, k) => (o instanceof Map || o instanceof PyDict ? o.has(k) : o != null && Object.prototype.hasOwnProperty.call(o, k));

// Kalit tartibi saqlanadigan obyekt (raqamli kalitlar JS da oʻsish tartibiga oʻtadi — Python dict tartibi __tartib da)
export function pyObj(entries) {
  const o = {};
  for (const [k, v] of entries) o[k] = v;
  Object.defineProperty(o, "__tartib", { value: entries.map((e) => String(e[0])), enumerable: false });
  return o;
}
export function pyKeys(o) {
  if (o instanceof Map) return [...o.keys()];
  if (o instanceof PyDict) return o.keys();
  if (o && o.__tartib) return o.__tartib.filter((k) => Object.prototype.hasOwnProperty.call(o, k));
  return Object.keys(o);
}
export const pyItems = (o) => (o instanceof Map ? [...o.entries()] : o instanceof PyDict ? o.items() : pyKeys(o).map((k) => [k, o[k]]));
export const pyValues = (o) => pyItems(o).map((e) => e[1]);
export const mapObj = (m) => pyObj([...m.entries()]);

// json.loads — Python kabi kalit tartibini saqlaydi (raqamli kalitli obyektlarda __tartib)
export function jsonLoads(matn) {
  const tartiblar = [];
  const o = JSON.parse(matn, function (k, v) { return v; });
  // JSON.parse tartibni yoʻqotadi: qayta oʻqib, raqamli kalitli obyektlarga tartib yoziladi
  if (/"\d+"\s*:/.test(matn)) tartibQoy(o, matn);
  return o;
}
function tartibQoy(o, matn) {
  // oddiy tokenizer: obyekt kalitlarini tartib bilan yigʻadi
  let i = 0;
  const ws = () => { while (i < matn.length && " \t\n\r".includes(matn[i])) i++; };
  const str = () => { let j = i + 1; let s = ""; while (matn[j] !== '"') { if (matn[j] === "\\") { s += matn.slice(j, j + 2); j += 2; } else s += matn[j++]; } i = j + 1; return JSON.parse('"' + s + '"'); };
  function qiymat(v) {
    ws();
    const c = matn[i];
    if (c === "{") {
      i++; const keys = []; ws();
      if (matn[i] === "}") { i++; return; }
      for (;;) {
        ws(); const k = str(); ws(); i++; // :
        keys.push(k);
        qiymat(v ? v[k] : undefined);
        ws();
        if (matn[i] === ",") { i++; continue; }
        i++; break;
      }
      if (v && typeof v === "object" && keys.some((k) => /^\d+$/.test(k)))
        Object.defineProperty(v, "__tartib", { value: keys, enumerable: false, configurable: true });
    } else if (c === "[") {
      i++; ws(); let n = 0;
      if (matn[i] === "]") { i++; return; }
      for (;;) { qiymat(v ? v[n++] : undefined); ws(); if (matn[i] === ",") { i++; continue; } i++; break; }
    } else if (c === '"') str();
    else { while (i < matn.length && !",}] \t\n\r".includes(matn[i])) i++; }
  }
  qiymat(o);
}

// int(x) — Python kabi: son → nolga qarab kesish; matn → faqat butun son yozuvi, aks holda ValueError
export function pyInt(x) {
  if (x instanceof Decimal) return x.toInt();
  if (typeof x === "boolean") return x ? 1 : 0;
  if (typeof x === "number") { if (!Number.isFinite(x)) throw new ValueErr("cannot convert float NaN to integer"); return Math.trunc(x); }
  if (typeof x === "string" && /^\s*[+-]?\d+(_\d+)*\s*$/.test(x)) return parseInt(x.replace(/_/g, ""), 10);
  throw new ValueErr(`invalid literal for int() with base 10: ${pyRepr(String(x))}`);
}
// str.title() (oddiy lotin soʻzlar uchun)
export const pyTitle = (x) => x.toLowerCase().replace(/(^|[^a-zA-Zʻʼ'])([a-z])/g, (m, a, b) => a + b.toUpperCase());
// float(matn) — Python kabi: boʻshliq, _ (raqamlar orasida), e-daraja, inf/nan; aks holda ValueError
export function pyFloat(x) {
  if (typeof x === "number") return x;
  if (x instanceof Decimal) return x.toNumber();
  if (typeof x === "boolean") return x ? 1 : 0;
  // Unicode raqamlar (٣, ३ …) → ASCII, Python kabi
  const s = String(x).trim().replace(/\p{Nd}/gu, (ch) => {
    let cp = ch.codePointAt(0), bosh = cp;
    while (/\p{Nd}/u.test(String.fromCodePoint(bosh - 1))) bosh--;
    return String((cp - bosh) % 10);
  });
  const r = /^[+-]?(?:(?:\d(?:_?\d)*)?\.?\d(?:_?\d)*|\d(?:_?\d)*\.)(?:[eE][+-]?\d(?:_?\d)*)?$/;
  if (r.test(s)) return Number(s.replace(/_/g, ""));
  const m = /^([+-]?)(inf|infinity|nan)$/i.exec(s);
  if (m) return m[2].toLowerCase() === "nan" ? NaN : m[1] === "-" ? -Infinity : Infinity;
  throw new ValueErr(`could not convert string to float: ${pyRepr(String(x))}`);
}
// str(x) — JSON dan kelgan qiymat uchun (butun son — int)
export const pyS = (x) => (x === null || x === undefined ? "None" : x === true ? "True" : x === false ? "False"
  : typeof x === "number" ? (Number.isInteger(x) ? String(x) : pyStr(x)) : x instanceof Decimal ? x.toString() : String(x));
// min(arr, key) — teng boʻlsa birinchisi
export function minBy(arr, key) {
  if (!arr.length) throw new ValueErr("min() iterable argument is empty");
  let m = arr[0], mk = key(m);
  for (const x of arr.slice(1)) { const k = key(x); if (pyCmp(k, mk) < 0) { m = x; mk = k; } }
  return m;
}
export function maxOf(arr) {
  if (!arr.length) throw new ValueErr("max() iterable argument is empty");
  return arr.reduce((m, x) => (pyCmp(x, m) > 0 ? x : m));
}
// soni == 0 (Python: False == 0 ham)
export const nolmi = (x) => x === 0 || x === false;
