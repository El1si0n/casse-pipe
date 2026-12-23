/**
 * Rôle : Fonctions mathématiques au bit près identiques sur tous les navigateurs (portage de fdlibm), dont dépend une partie simulée sur plusieurs machines.
 * Exports : sq, hypot, exp, log, log10, pow, sin, cos, atan2.
 * Dépendances : aucune. Seuls + - * / et Math.sqrt, abs, floor… sont garantis par la norme ; Math.pow, sin, hypot… ne le sont pas.
 */

const F64 = new Float64Array(1);
const U32 = new Uint32Array(F64.buffer);
// Rang du mot de poids fort selon la machine
F64[0] = 1;
const HI = U32[1] === 0x3ff00000 ? 1 : 0;
const LO = 1 - HI;

function highWord(x) {
  F64[0] = x;
  return U32[HI] | 0;
}

function withHighWord(x, hi) {
  F64[0] = x;
  U32[HI] = hi;
  return F64[0];
}

function dropLowWord(x) {
  F64[0] = x;
  U32[LO] = 0;
  return F64[0];
}

// y × 2^k, en deux temps près des bornes pour rester exact
function scale2(y, k) {
  if (k > 1023) return y * 2 * withHighWord(1, (k - 1 + 1023) << 20);
  if (k < -1021) return y * withHighWord(1, (k + 1000 + 1023) << 20) * 9.33263618503218878990e-302;
  return y * withHighWord(1, (k + 1023) << 20);
}

export function sq(x) {
  return x * x;
}

/** Longueur du vecteur (x, y), par somme compensée. */
export function hypot(x, y) {
  const a = Math.abs(x);
  const b = Math.abs(y);
  const max = a > b ? a : b;
  if (max === 0) return 0;
  const p = (a / max) * (a / max);
  const q = (b / max) * (b / max);
  const lost = p - p;
  const add = q - lost;
  return Math.sqrt(p + add) * max;
}

const LN2_HI = 6.93147180369123816490e-01;
const LN2_LO = 1.90821492927058770002e-10;
const INV_LN2 = 1.44269504088896338700;
const P1 = 1.66666666666666019037e-01;
const P2 = -2.77777777770155933842e-03;
const P3 = 6.61375632143793436117e-05;
const P4 = -1.65339022054652515390e-06;
const P5 = 4.13813679705723846039e-08;

export function exp(x) {
  if (x !== x) return x;
  if (x > 709.782712893384) return Infinity;
  if (x < -745.1332191019411) return 0;
  const a = Math.abs(x);
  let hi = 0;
  let lo = 0;
  let k = 0;
  let r = x;
  if (a > 0.34657359027997264) {
    if (a < 1.0397207708399179) {
      if (x === 1) return 2.718281828459045;
      k = x < 0 ? -1 : 1;
    } else {
      k = Math.trunc(INV_LN2 * x + (x < 0 ? -0.5 : 0.5));
    }
    hi = x - k * LN2_HI;
    lo = k * LN2_LO;
    r = hi - lo;
  } else if (a < 3.725290298461914e-9) {
    return 1 + x;
  }
  const t = r * r;
  const c = r - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (k === 0) return 1 - ((r * c) / (c - 2) - r);
  return scale2(1 - (lo - (r * c) / (2 - c) - hi), k);
}

const LG1 = 6.666666666666735130e-01;
const LG2 = 3.999999999940941908e-01;
const LG3 = 2.857142874366239149e-01;
const LG4 = 2.222219843214978396e-01;
const LG5 = 1.818357216161805012e-01;
const LG6 = 1.531383769920937332e-01;
const LG7 = 1.479819860511658591e-01;

export function log(x) {
  if (x === 0) return -Infinity;
  if (!(x > 0)) return NaN;
  if (x === Infinity) return x;
  let k = 0;
  let v = x;
  if (v < 2.2250738585072014e-308) {
    k = -54;
    v *= 18014398509481984;
  }
  let hx = highWord(v);
  k += (hx >> 20) - 1023;
  hx &= 0xfffff;
  const up = (hx + 0x95f64) & 0x100000;
  const f = withHighWord(v, hx | (up ^ 0x3ff00000)) - 1;
  k += up >> 20;
  if ((0xfffff & (2 + hx)) < 3) {
    if (f === 0) return k === 0 ? 0 : k * LN2_HI + k * LN2_LO;
    const R = f * f * (0.5 - 0.33333333333333333 * f);
    return k === 0 ? f - R : k * LN2_HI - (R - k * LN2_LO - f);
  }
  const s = f / (2 + f);
  const z = s * s;
  const w = z * z;
  const R = z * (LG1 + w * (LG3 + w * (LG5 + w * LG7))) + w * (LG2 + w * (LG4 + w * LG6));
  if (((hx - 0x6147a) | (0x6b851 - hx)) > 0) {
    const half = 0.5 * f * f;
    return k === 0 ? f - (half - s * (half + R)) : k * LN2_HI - (half - (s * (half + R) + k * LN2_LO) - f);
  }
  return k === 0 ? f - s * (f - R) : k * LN2_HI - (s * (f - R) - k * LN2_LO - f);
}

export function log10(x) {
  if (!(x > 0) || x === Infinity) return log(x);
  if (x === 1) return 0;
  let k = 0;
  let v = x;
  if (v < 2.2250738585072014e-308) {
    k = -54;
    v *= 18014398509481984;
  }
  const hx = highWord(v);
  k += (hx >> 20) - 1023;
  const i = k < 0 ? 1 : 0;
  const y = k + i;
  const z = y * 3.69423907715893078616e-13 + 4.34294481903251816668e-01 * log(withHighWord(v, (hx & 0xfffff) | ((0x3ff - i) << 20)));
  return z + y * 3.01029995663611771306e-01;
}

const L1 = 5.99999999999994648725e-01;
const L2 = 4.28571428578550184252e-01;
const L3 = 3.33333329818377432918e-01;
const L4 = 2.72728123808534006489e-01;
const L5 = 2.30660745775561754067e-01;
const L6 = 2.06975017800338417784e-01;
const CP = 9.61796693925975554329e-01;
const CP_H = 9.61796700954437255859e-01;
const CP_L = -7.02846165095275826516e-09;

/** x puissance y, pour x positif ou nul et y fini (seul usage du jeu). */
export function pow(x, y) {
  if (y === 0 || x === 1) return 1;
  if (x === 0) return y > 0 ? 0 : Infinity;
  if (y === 1) return x;
  if (y === 2) return x * x;
  if (y === 0.5) return Math.sqrt(x);
  if (!(x > 0) || x === Infinity || Math.abs(y) > 1e6) return NaN;

  // log2(x) en deux morceaux t1 + t2
  let n = 0;
  let ax = x;
  if (ax < 2.2250738585072014e-308) {
    ax *= 9007199254740992;
    n = -53;
  }
  let ix = highWord(ax);
  n += (ix >> 20) - 0x3ff;
  const j = ix & 0xfffff;
  ix = j | 0x3ff00000;
  let bp = 1;
  let dpH = 0;
  let dpL = 0;
  let half = 0;
  if (j > 0x3988e && j < 0xbb67a) {
    bp = 1.5;
    dpH = 5.84962487220764160156e-01;
    dpL = 1.35003920212974897128e-08;
    half = 0x40000;
  } else if (j >= 0xbb67a) {
    n += 1;
    ix -= 0x100000;
  }
  ax = withHighWord(ax, ix);
  let u = ax - bp;
  let v = 1 / (ax + bp);
  const ss = u * v;
  const sH = dropLowWord(ss);
  let tH = withHighWord(0, ((ix >> 1) | 0x20000000) + 0x80000 + half);
  let tL = ax - (tH - bp);
  const sL = v * (u - sH * tH - sH * tL);
  let s2 = ss * ss;
  let r = s2 * s2 * (L1 + s2 * (L2 + s2 * (L3 + s2 * (L4 + s2 * (L5 + s2 * L6)))));
  r += sL * (sH + ss);
  s2 = sH * sH;
  tH = dropLowWord(3 + s2 + r);
  tL = r - (tH - 3 - s2);
  u = sH * tH;
  v = sL * tH + tL * ss;
  let pH = dropLowWord(u + v);
  let pL = v - (pH - u);
  const zH = CP_H * pH;
  const zL = CP_L * pH + pL * CP + dpL;
  const t1 = dropLowWord(zH + zL + dpH + n);
  const t2 = zL - (t1 - n - dpH - zH);

  // 2^(y × (t1 + t2))
  const y1 = dropLowWord(y);
  pL = (y - y1) * t1 + y * t2;
  pH = y1 * t1;
  let z = pL + pH;
  if (z >= 1024) return Infinity;
  if (z <= -1075) return 0;
  let k = 0;
  if (Math.abs(z) > 0.5) {
    k = Math.trunc(z + (z < 0 ? -0.5 : 0.5));
    pH -= k;
  }
  const t = dropLowWord(pL + pH);
  u = t * 6.93147182464599609375e-01;
  v = (pL - (t - pH)) * 6.93147180559945286227e-01 + t * -1.90465429995776804525e-09;
  z = u + v;
  const w = v - (z - u);
  const zz = z * z;
  const c = z - zz * (P1 + zz * (P2 + zz * (P3 + zz * (P4 + zz * P5))));
  return scale2(1 - ((z * c) / (c - 2) - (w + z * w) - z), k);
}

function sinKernel(x, y) {
  const z = x * x;
  const v = z * x;
  const r = 8.33333333332248946124e-03 + z * (-1.98412698298579493134e-04
    + z * (2.75573137070700676789e-06 + z * (-2.50507602534068634195e-08 + z * 1.58969099521155010221e-10)));
  return x - (z * (0.5 * y - v * r) - y - v * -1.66666666666666324348e-01);
}

function cosKernel(x, y) {
  const z = x * x;
  const r = z * (4.16666666666666019037e-02 + z * (-1.38888888888741095749e-03 + z * (2.48015872894767294178e-05
    + z * (-2.75573143513906633035e-07 + z * (2.08757232129817482790e-09 + z * -1.13596475577881948265e-11)))));
  const half = 0.5 * z;
  const w = 1 - half;
  return w + (1 - w - half + (z * r - x * y));
}

// Angle ramené entre -π/4 et π/4 (reste en REM, correction en REM_LOW) ; renvoie le quadrant. Exact pour |x| < un million
let REM = 0;
let REM_LOW = 0;
function quadrantOf(x) {
  if (Math.abs(x) <= 0.7853981633974483) {
    REM = x;
    REM_LOW = 0;
    return 0;
  }
  const n = Math.floor(x * 6.36619772367581382433e-01 + 0.5);
  const r0 = x - n * 1.57079632673412561417;
  // Deuxième et troisième morceaux de π/2 : la soustraction ne perd aucun chiffre utile
  const w2 = n * 6.07710050630396597660e-11;
  const r1 = r0 - w2;
  const w3 = n * 2.02226624879595063154e-21 - (r0 - r1 - w2);
  REM = r1 - w3;
  REM_LOW = r1 - REM - w3;
  return n & 3;
}

export function sin(x) {
  const q = quadrantOf(x);
  const v = q & 1 ? cosKernel(REM, REM_LOW) : sinKernel(REM, REM_LOW);
  return q & 2 ? -v : v;
}

export function cos(x) {
  const q = quadrantOf(x);
  const v = q & 1 ? sinKernel(REM, REM_LOW) : cosKernel(REM, REM_LOW);
  return q === 1 || q === 2 ? -v : v;
}

const AT = [
  3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01,
  9.09088713343650656196e-02, -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02,
  4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02,
];
const ATAN_HI = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800];
const ATAN_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];

// Arc tangente d'un nombre positif
function atanPositive(x) {
  if (x >= 73786976294838206464) return ATAN_HI[3] + ATAN_LO[3];
  let id = -1;
  let v = x;
  if (x >= 0.4375) {
    if (x < 0.6875) {
      id = 0;
      v = (2 * x - 1) / (2 + x);
    } else if (x < 1.1875) {
      id = 1;
      v = (x - 1) / (x + 1);
    } else if (x < 2.4375) {
      id = 2;
      v = (x - 1.5) / (1 + 1.5 * x);
    } else {
      id = 3;
      v = -1 / x;
    }
  } else if (x < 1.862645149230957e-9) {
    return x;
  }
  const z = v * v;
  const w = z * z;
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
  return id < 0 ? v - v * (s1 + s2) : ATAN_HI[id] - (v * (s1 + s2) - ATAN_LO[id] - v);
}

export function atan2(y, x) {
  if (x !== x || y !== y) return NaN;
  if (y === 0) return x > 0 || Object.is(x, 0) ? y : Object.is(y, -0) ? -Math.PI : Math.PI;
  if (x === 0) return y < 0 ? -Math.PI / 2 : Math.PI / 2;
  const a = atanPositive(Math.abs(y / x));
  if (x > 0) return y < 0 ? -a : a;
  const b = a - 1.2246467991473531772e-16;
  return y < 0 ? b - Math.PI : Math.PI - b;
}
