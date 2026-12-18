// raskroy.py ning JS nusxasi (2026-11-29), PDF siz: detallar, otxod, kesish chizmasi, sklad rejasi. Qoidalar — raskroy.py da.
import { ValueErr, pyRepr, nolmi, fmtF, get, has, maxOf, minBy, pyFloat, pyInt, pyItems, pyRoundInt, pyRound, pyS, pySum, pyValues, req, sorted } from "./py.js";
import { HisobXato, PVX_MALUMOT, TERMO_MALUMOT, asl_profil, hisobla, kesish_profili, kesish_turkumi, rangsiz_profil, seriyalarYuklandi } from "./hisob.js";
import { _birlashtir } from "./zakaz.js";

export const HIVICH = 650;
export const HIVICH_PROFIL = new Map(["LII", "L114", "7051", "7052", "7053", "7054", "7055", "7056", "7057", "7058", "0701", "0703", "0701-2", "0703-2", "0702-2",
  "183", "181", "182", "105", "104", "185", "198", "109"].map((p) => [p, 600]));

export function hivich(profil) { tayyor(); return HIVICH_PROFIL.get(asl_profil(profil)) ?? HIVICH; }
export const ARRA = 0.4;
export const QOLDIQ_CHEGARA = 10;
export const AYLANTIRISH = new Map([["181", 7.6], ["185", 11], ["198", 11]]);
export const AYLANTIRISH_BELGI = "◣";
export const QIYA_AYIRMA = { 182: 5.95, 183: 4.25 };
export const CHEGARASIZ = new Set(["A701", "7058"]);
export const TOGRI_KESIM = new Set(["LII", "L114", "M702", "A701", "H702", "7053", "7058", "0701", "0703", "0701-2", "0703-2", "0702-2",
  "182", "109", "181□", "185□", "198□", "G24", "G32", "G24-R", "G32-R", "105", "104"]);
export const SKLAD_NOMI = {
  F702: "Kosa F702", F703: "Kosa F703", M702: "O'rta M702", V702: "Qanot V702",
  V707: "Balkon o'rta V707", V708: "Balkon qanot V708", A701: "Shtulp A701", LII: "Lambri II PVX", L114: "Lambri 114 alyumin", H702: "Lapsha lam",
};
export const TARTIB = ["F702", "F703", "V702", "V707", "V708", "M702", "A701", "H702", "LII", "L114", "G24", "G24-R", "G32", "G32-R",
  "7051", "7052", "7054", "7055", "7053", "7058", "7056", "7057", "0701", "0703", "0701-2", "0703-2", "0702-2",
  "183", "181", "185", "198", "182", "181□", "185□", "198□", "109", "105", "104"];
const tartibi = (p) => (TARTIB.includes(p) ? TARTIB.indexOf(p) : 99);

export const _b = (x) => pyRoundInt(pyFloat(x) * 100);
export const _k = (x) => fmtF(x / 100, 2).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");

export const SHTAPIK_ZAPAS = 0.4;
const _shtapikmi = (p) => String(p).startsWith("G") || String(p) === "105" || String(p) === "104";
// Hamma seriya shtapigi (yangi PVX va Termo shtapigi tayyor() da qoʻshiladi) — yangi hivich tanlovi uchun
export const SHTAPIK = new Set(["G24", "G24-R", "G32", "G32-R", "105", "104", "7056", "7057"]);

export function _zapas(d) {
  if (_shtapikmi(d.profil)) return { ...d, uzunlik: pyRound(d.uzunlik + SHTAPIK_ZAPAS, 2) };
  const k = kesish_profili(d);
  return k !== d.profil ? { ...d, profil: k } : d;
}

// Counter = Map<butun, soni> (Python tartibi saqlanadi)
const cadd = (m, k, n) => m.set(k, (m.get(k) || 0) + n);
const csum = (m) => { let s = 0; for (const v of m.values()) s += v; return s; };
const cpos = (m) => new Map([...m].filter(([, n]) => n > 0));
const celements = (m) => { const a = []; for (const [d, n] of m) for (let i = 0; i < n; i++) a.push(d); return a; };
class AssertionError extends Error { constructor(m) { super(m); this.name = "AssertionError"; } }
// Counter repr: most_common tartibi (soni kamayishi, teng boʻlsa qoʻshilish tartibi)
const counterRepr = (m) => (m.size ? `Counter({${sorted([...m], (x) => -x[1]).map(([d, n]) => `${pyS(d)}: ${pyS(n)}`).join(", ")}})` : "Counter()");
const csub = (m, t) => { for (const [d, n] of t) m.set(d, (m.get(d) || 0) - n); };

export function detallarni_yig(zakaz) {
  const umumiy = get(zakaz, "umumiy", {});
  const royxat = [], jami = new Map();
  (get(zakaz, "konstruksiyalar") || []).forEach((el, i) => {
    const nom = get(el, "nom") || `K${i + 1}`;
    const soni = get(el, "soni", 1);
    const k = _birlashtir(umumiy, Object.fromEntries(Object.entries(el).filter(([a]) => a !== "nom" && a !== "soni")));
    let n;
    try { n = hisobla(k); } catch (e) {
      if (e instanceof HisobXato || e.name === "KeyError") throw new HisobXato(`${nom}: ${e.message}`);
      throw e;
    }
    const detallar = n.profillar.map(_zapas);
    royxat.push({ nom, soni, L: req(k, "L"), H: req(k, "H"), detallar });
    for (const d of detallar) {
      if (!jami.has(d.profil)) jami.set(d.profil, new Map());
      cadd(jami.get(d.profil), _b(d.uzunlik), d.soni * soni);
    }
  });
  if (!royxat.length) throw new HisobXato("Zakazda konstruksiya yoʻq");
  return [royxat, jami];
}

function _sklad_nom(nom) {
  nom = pyS(nom).trim();
  if (nom.toLowerCase() === "kosa 702 oq") return "Kosa F702";
  return nom.toLowerCase().endsWith(" 306g") ? nom.slice(0, -5).trim() : nom;
}

export const ALD_SKLAD_PREFIKS = "ALD|";

function _ald_sklad(nom) {
  nom = pyS(nom);
  if (!nom.startsWith(ALD_SKLAD_PREFIKS)) return null;
  const n = nom.slice(ALD_SKLAD_PREFIKS.length).split("/")[0].toLowerCase().split(/\s+/).filter(Boolean).join(" ");
  const bosh = (...a) => a.some((x) => n.startsWith(x));
  if (n === "kosa" || bosh("kosa ##", "kosa #>")) return ["183", n.includes("#>")];
  if (n === "qanot") return ["181", false];
  if (bosh("balkon oʻrta", "balkon o'rta", "balkon o‘rta", "balkon orta", "balkon urta")) return ["185", false];
  if (n === "balkon qanot") return ["198", false];
  if (bosh("oʻrta", "o'rta", "o‘rta", "orta")) return ["182", n.includes("#>")];
  return null;
}

function _soni(x) {
  try { return pyInt(pyFloat(pyS(x).replace(/,/g, "."))); } catch (e) { if (e instanceof ValueErr) return null; throw e; }
}
const _qator = (q) => { q = [...q]; while (q.length < 4) q.push(""); return q; };

function _ald_sklad_bolaklari(qatorlar, profil, rang) {
  const bolak = [], izoh = [];
  for (let q of qatorlar) {
    q = _qator(q);
    const t = _ald_sklad(q[0]);
    if (!t || t[0] !== profil || pyS(q[1]).trim().toLowerCase() !== rang.trim().toLowerCase()) continue;
    const nom = pyS(q[0]).slice(ALD_SKLAD_PREFIKS.length).trim();
    const soni = _soni(q[2]);
    if (soni === null) continue;
    const matn = pyS(q[3]).replace(/,/g, ".").trim();
    if (!matn) { izoh.push(`${nom} (${pyS(q[1])}) × ${soni}: oʻlchami yozilmagan, olinmadi`); continue; }
    let sm = pyFloat(matn) * 100;
    if (sm > hivich(profil)) { izoh.push(`${nom} (${pyS(q[1])}) × ${soni}: ${matn} m hivichdan uzun, xato boʻlishi mumkin, olinmadi`); continue; }
    if (t[1]) sm -= req(QIYA_AYIRMA, profil);
    if (sm > 0) for (let i = 0; i < soni; i++) bolak.push(_b(sm));
  }
  return [bolak.sort((a, b) => a - b), izoh];
}

export function togri_sklad_bolaklari(qatorlar, profil, rang, asl_kerak = null) {
  const asl = asl_profil(profil);
  let [bolak, izoh] = sklad_bolaklari(qatorlar, asl, rang);
  if (asl_kerak && csum(asl_kerak)) {
    const r = profil_rejasi(asl, asl_kerak, bolak);
    const qoldi = new Map();
    for (const b of bolak) cadd(qoldi, b, 1);
    for (const k of r.kartalar) if (k.manba === "SKLAD") qoldi.set(k.L, (qoldi.get(k.L) || 0) - k.soni);
    bolak = celements(qoldi).sort((a, b) => a - b);
  }
  const q = _b(AYLANTIRISH.get(asl) ?? 0);
  return [bolak.filter((b) => b - q > 0).map((b) => b - q), izoh];
}

export function sklad_bolaklari(qatorlar, profil, rang) {
  if (["183", "181", "182", "185", "198"].includes(profil)) return _ald_sklad_bolaklari(qatorlar, profil, rang);
  const nom = get(SKLAD_NOMI, profil);
  const bolak = [], izoh = [];
  if (nom === null) return [bolak, izoh];
  for (let q of qatorlar) {
    q = _qator(q);
    if (_sklad_nom(q[0]) !== nom || pyS(q[1]).trim().toLowerCase() !== rang.trim().toLowerCase()) continue;
    const soni = _soni(q[2]);
    if (soni === null) continue;
    const matn = pyS(q[3]).replace(/,/g, ".").trim();
    if (!matn) { izoh.push(`${nom} (${pyS(q[1])}) × ${soni}: oʻlchami yozilmagan, olinmadi`); continue; }
    const metr = pyFloat(matn);
    if (metr * 100 > HIVICH) { izoh.push(`${nom} (${pyS(q[1])}) × ${soni}: ${matn} m hivichdan uzun, xato boʻlishi mumkin, olinmadi`); continue; }
    for (let i = 0; i < soni; i++) bolak.push(_b(metr * 100));
  }
  return [bolak.sort((a, b) => a - b), izoh];
}

const _aylantirish = (profil) => AYLANTIRISH.get(profil) ?? null;
const _vazn = (d, profil) => { const o = _aylantirish(profil); return o ? d - _b(o) : d + _b(ARRA); };
const _sigim = (L, profil) => { const o = _aylantirish(profil); return o ? L - _b(o) : L; };

export const TOLIQ_CHEGARA = 200000;

function _eng_toliq(qolgan, profil, L) {
  const sigim = _sigim(L, profil);
  const turlar = sorted([...qolgan].filter(([, n]) => n > 0).map(([d, n]) => [d, _vazn(d, profil), n]), (t) => -t[1]);
  let engYuk = 0, engT = new Map(), tugun = 0;
  const tanlov = new Map();
  function izla(i, yuk) {
    if (yuk > engYuk) { engYuk = yuk; engT = new Map(tanlov); }
    tugun++;
    if (i === turlar.length || tugun > TOLIQ_CHEGARA || engYuk === sigim) return;
    const [d, v, n] = turlar[i];
    for (let s = Math.min(n, Math.floor((sigim - yuk) / v)); s >= 0; s--) {
      if (s) tanlov.set(d, s); else tanlov.delete(d);
      izla(i + 1, yuk + s * v);
    }
    tanlov.delete(d);
  }
  izla(0, 0);
  return engT;
}

function _ffd(qolgan, profil, L) {
  const bins = [];
  for (const d of [...qolgan.keys()].sort((a, b) => b - a)) {
    for (let x = 0; x < qolgan.get(d); x++) {
      const v = _vazn(d, profil);
      const b = bins.find((b) => b.yuk + v <= _sigim(L, profil));
      if (b) { b.yuk += v; cadd(b.t, d, 1); } else bins.push({ yuk: v, t: new Map([[d, 1]]) });
    }
  }
  return bins.map((b) => b.t);
}

export const ANIQ_CHEGARA = 10000;

function _aniq(qolgan, profil, L, k, chegara = ANIQ_CHEGARA) {
  const sigim = _sigim(L, profil);
  const detal = celements(qolgan).sort((a, b) => b - a);
  const bins = Array.from({ length: k }, () => ({ yuk: 0, t: new Map() }));
  let tugun = 0;
  function joyla(i) {
    if (i === detal.length) return true;
    tugun++;
    if (tugun > chegara) return false;
    const d = detal[i], v = _vazn(d, profil);
    const korilgan = new Set();
    for (const b of bins) {
      if (korilgan.has(b.yuk) || b.yuk + v > sigim) continue;
      korilgan.add(b.yuk);
      b.yuk += v;
      cadd(b.t, d, 1);
      if (joyla(i + 1)) return true;
      b.yuk -= v;
      b.t.set(d, b.t.get(d) - 1);
      if (!b.t.get(d)) b.t.delete(d);
    }
    return false;
  }
  return joyla(0) ? bins.filter((b) => b.t.size).map((b) => b.t) : null;
}

function _yangi_variantlar(qolgan, profil) {
  const L = hivich(profil) * 100;
  const katta = [...qolgan].filter(([d, n]) => n > 0 && _vazn(d, profil) > _sigim(L, profil)).map(([d]) => d);
  if (katta.length) throw new HisobXato(`${profil}: ${_k(maxOf(katta))} sm detal ${_k(L)} sm hivichga sigʻmaydi (arra ${_k(_b(ARRA))} sm bilan)`);
  const greedy = [];
  let q2 = new Map(qolgan);
  while (csum(q2)) {
    const t = _eng_toliq(q2, profil, L);
    csub(q2, t);
    q2 = cpos(q2);
    greedy.push(t);
  }
  const variantlar = [greedy, _ffd(qolgan, profil, L)];
  let yuk = 0;
  for (const [d, n] of qolgan) yuk += _vazn(d, profil) * n;
  const past = Math.ceil(yuk / _sigim(L, profil));
  const yuqori = Math.min(...variantlar.map((v) => v.length));
  for (let k = past; k < yuqori; k++) {
    const topildi = _aniq(qolgan, profil, L, k);
    if (topildi && topildi.length) { variantlar.push(topildi); break; }
  }
  return variantlar;
}

export const OTXOD_CHEGARA = {
  A701: 190, V702: 60, F702: 70, F703: 70, V707: 65, V708: 65,
  G24: 40, "G24-R": 180, M702: 100, H702: 220,
  G32: 60, "G32-R": 180,
  7051: 70, 7052: 45, 7053: 65, 7056: 36, 7057: 36, "0701": 25, "0703": 25, "0701-2": 25, "0703-2": 25, "0702-2": 25,
  7054: 65, 7055: 65, 7058: 200,
  LII: 59, L114: 59,
  183: 70, 181: 60, 182: 100, 105: 40, 104: 40, 185: 65, 198: 65,
  109: 280,
  "181□": 60, "185□": 65, "198□": 65,
};
export const STRAXOVKA = 0.03;

const _OTXOD_KESH = new Map();

export const OTXOD_USULLARI = {
  chegara: "Chegara boʻyicha otxod",
  metrlik: "Metrlik (otxodsiz)",
  butun: "Butun hivich",
  sklad_metr: "Sklad bilan: sklad boʻlagi detal metrida",
  sklad_tekin: "Sklad bilan: sklad boʻlagi tekin",
};
export const STANDART_USUL = "chegara";

const nusxa = (o) => ({ ...o, qoldiqlar: [...o.qoldiqlar], variant: o.variant.map((t) => new Map(t)) });

export function otxod_hisobi(profil, kerak, usul = "chegara") {
  const kalit = JSON.stringify([profil, usul, _aylantirish(profil), [...kerak].filter(([, n]) => n > 0).sort((a, b) => a[0] - b[0] || a[1] - b[1])]);
  if (!_OTXOD_KESH.has(kalit)) {
    if (_OTXOD_KESH.size > 300) _OTXOD_KESH.clear();
    _OTXOD_KESH.set(kalit, _otxod_hisobi(profil, kerak, usul));
  }
  return nusxa(_OTXOD_KESH.get(kalit));
}

const chegarasi = (p) => (has(OTXOD_CHEGARA, p) ? OTXOD_CHEGARA[p] : null);

function _yangi_sarf(profil, v) {
  const L = hivich(profil) * 100;
  const chegara = chegarasi(profil);
  const chegara_b = chegara === null ? L : _b(chegara);
  let s = 0;
  for (const t of v) { const q = _qoldiq(L, t, profil); s += q >= chegara_b ? L - q : L; }
  return s;
}

// Sex varagʻi va diller roʻyxati uchun yangi hivichlar varianti — ikkalasi shu bitta qoidadan (foydalanuvchi, 2026-12-18).
// Shtapik: eng kam hivich, teng boʻlsa kam sarf. Boshqa profil: eng kam sarf, teng boʻlsa kam hivich (narxdagi otxod bilan bir xil).
function _yangi_tanla(qolgan, profil) {
  const v = _yangi_variantlar(qolgan, profil);
  if (SHTAPIK.has(asl_profil(profil))) return minBy(v, (x) => [x.length, _yangi_sarf(profil, x)]);
  return minBy(v, (x) => [_yangi_sarf(profil, x), x.length]);
}

function _otxod_hisobi(profil, kerak, usul = "chegara") {
  tayyor();
  const qolgan = cpos(kerak);
  const eng_uzun = maxOf([...qolgan.keys()]);
  if (eng_uzun > hivich(profil) * 100) throw new HisobXato(`${profil}: ${_k(eng_uzun)} sm detal hivichdan uzun`);
  const chegara = chegarasi(profil);
  const L = hivich(profil) * 100;
  const sarf = (v) => (usul === "butun" ? v.length * L : _yangi_sarf(profil, v));
  const tartib = usul === "butun" ? (v) => [v.length, _yangi_sarf(profil, v)] : (v) => [sarf(v), v.length];
  const eng = minBy(_yangi_variantlar(qolgan, profil), tartib);
  let ishlatilgan = 0;
  for (const [d, n] of qolgan) ishlatilgan += d * n;
  return {
    profil, hivich: eng.length, ishlatilgan, sarf: sarf(eng),
    qoldiqlar: eng.map((t) => _qoldiq(L, t, profil)).sort((a, b) => a - b),
    chegara_yoq: chegara === null, variant: eng,
  };
}

export function sklad_otxod_hisobi(profil, kerak, sklad_bolak, usul) {
  const r = profil_rejasi(profil, kerak, sklad_bolak);
  const L = hivich(profil) * 100;
  let sarf = 0, sklad_detal = 0;
  const yangi = [];
  for (const k of r.kartalar) {
    let detal = 0;
    for (const [d, n] of k.t) detal += d * n;
    detal *= k.soni;
    if (k.manba === "SKLAD") { sklad_detal += detal; if (usul === "sklad_metr") sarf += detal; }
    else for (let i = 0; i < k.soni; i++) yangi.push(k.t);
  }
  sarf += _yangi_sarf(profil, yangi);
  let ishlatilgan = 0;
  for (const [d, n] of kerak) if (n > 0) ishlatilgan += d * n;
  return {
    profil, hivich: r.yangi_soni,
    sklad_bolak: pySum(r.kartalar.filter((k) => k.manba === "SKLAD").map((k) => k.soni)),
    sklad_m: sklad_detal / 10000, ishlatilgan, sarf,
    qoldiqlar: yangi.map((t) => _qoldiq(L, t, profil)).sort((a, b) => a - b),
    chegara_yoq: chegarasi(profil) === null,
  };
}

const gkey = (p, tk) => JSON.stringify([p, tk]);

export function kesish_chizmasi(zakaz) {
  tayyor();
  const faol = (get(zakaz, "konstruksiyalar") || []).filter((k) => !nolmi(get(k, "soni", 1)));
  const [royxat] = detallarni_yig({ ...zakaz, konstruksiyalar: faol });
  const u = get(zakaz, "umumiy") || {};
  const jami = new Map();
  royxat.forEach((k, i) => {
    const el = faol[i];
    const [sr, turkum] = _konstruksiya_rangi(get(u, "tanlov") || {}, el);
    for (const d of k.detallar) {
      const g = [d.profil, kesish_turkumi(d.profil, turkum, sr)];
      const kk = gkey(...g);
      if (!jami.has(kk)) jami.set(kk, [g, new Map()]);
      cadd(jami.get(kk)[1], _b(d.uzunlik), d.soni * k.soni);
      (k._turkum ||= {})[d.profil] = g[1];
    }
  });
  const turkumlar = new Map();
  for (const [[p, tk]] of jami.values()) { if (!turkumlar.has(p)) turkumlar.set(p, new Set()); turkumlar.get(p).add(tk); }
  const profillar = [];
  for (const [[p, tk], kerak] of sorted([...jami.values()], (x) => [tartibi(x[0][0]), pyS(x[0][1])])) {
    const egalari = new Map();
    royxat.forEach((k, i) => {
      for (const d of k.detallar) {
        if (d.profil === p && k._turkum[p] === tk) {
          const b = _b(d.uzunlik);
          if (!egalari.has(b)) egalari.set(b, []);
          const n = d.soni * k.soni;
          if (!Number.isInteger(n) || !Number.isInteger(k.soni) && typeof k.soni !== "boolean") throw new TypeError("can't multiply sequence by non-int of type 'float'");
          for (let x = 0; x < n; x++) egalari.get(b).push(i);
        }
      }
    });
    const alohida = turkumlar.get(p).size > 1;
    const o = otxod_hisobi(p, kerak);
    const L = hivich(p) * 100;
    const variant = SHTAPIK.has(asl_profil(p)) ? _yangi_tanla(cpos(kerak), p) : o.variant;
    let hivichlar = [];
    for (const t of variant) {
      const bolaklar = [];
      for (const d of [...t.keys()].sort((a, b) => b - a)) {
        for (let x = 0; x < t.get(d); x++) bolaklar.push({ uzunlik: d / 100, k: egalari.get(d).pop() });
      }
      hivichlar.push({ bolaklar, qoldiq: pyRound(_qoldiq(L, t, p) / 100, 2) });
    }
    hivichlar = sorted(hivichlar, (h) => h.qoldiq);
    profillar.push({
      profil: p, nom: toliq_nom(p), kesim: _kesim_matni(p, royxat),
      hivich_sm: hivich(p), ...(alohida ? { rang: tk } : {}),
      hivichlar, kesimlar: csum(kerak),
      samaradorlik: pyRound(o.ishlatilgan / (hivichlar.length * L) * 100, 1),
      qoldiq_sm: pyRound(pySum(hivichlar.map((h) => h.qoldiq)), 2),
      otxod_chegara: chegarasi(p),
    });
  }
  return { konstruksiyalar: royxat.map((k) => ({ nom: k.nom, soni: k.soni })), profillar };
}

function _qoldiq(L, t, profil) {
  let s = 0;
  for (const [d, n] of t) s += _vazn(d, profil) * n;
  return L - s;
}

export function profil_rejasi(profil, kerak, sklad = [], sex = false) {
  let qolgan = new Map(kerak);
  const kartalar = [], ishlatilmagan = [];
  for (const L of [...sklad].sort((a, b) => a - b)) {
    const t = csum(qolgan) ? _eng_toliq(qolgan, profil, L) : new Map();
    if (!t.size) { ishlatilmagan.push([L, "sigʻadigan detal yoʻq"]); continue; }
    const q = _qoldiq(L, t, profil);
    if (q > _b(QOLDIQ_CHEGARA) && !CHEGARASIZ.has(profil)) { ishlatilmagan.push([L, `qoldiq ${_k(q)} sm chiqadi, 10 dan katta`]); continue; }
    csub(qolgan, t);
    kartalar.push({ manba: "SKLAD", L, t, qoldiq: q });
  }
  qolgan = cpos(qolgan);
  if (qolgan.size && maxOf([...qolgan.keys()]) > hivich(profil) * 100) throw new HisobXato(`${profil}: ${_k(maxOf([...qolgan.keys()]))} sm detal hivichdan uzun`);
  const yangi = qolgan.size ? (sex ? _yangi_tanla(qolgan, profil) : minBy(_yangi_variantlar(qolgan, profil), (v) => v.length)) : [];
  const HL = hivich(profil) * 100;
  for (const t of yangi) kartalar.push({ manba: "YANGI", L: HL, t, qoldiq: _qoldiq(HL, t, profil) });
  const kesilgan = new Map();
  for (const k of kartalar) for (const [d, n] of k.t) cadd(kesilgan, d, n);
  for (const d of new Set([...kesilgan.keys(), ...kerak.keys()])) {
    if ((kesilgan.get(d) || 0) !== (kerak.get(d) || 0)) throw new AssertionError(`(${pyRepr(profil)}, ${counterRepr(kesilgan)}, ${counterRepr(kerak)})`);
  }
  let yuk = 0;
  for (const [d, n] of qolgan) yuk += _vazn(d, profil) * n;
  return {
    profil, kartalar: _birlashtir_karta(kartalar), yangi_soni: yangi.length,
    pastki_chegara: yuk ? Math.ceil(yuk / _sigim(HL, profil)) : 0, ishlatilmagan,
  };
}

function _birlashtir_karta(kartalar) {
  const guruh = new Map();
  for (const k of kartalar) {
    const kalit = JSON.stringify([k.manba, k.L, [...k.t].sort((a, b) => b[0] - a[0] || b[1] - a[1])]);
    if (!guruh.has(kalit)) guruh.set(kalit, { ...k, soni: 0 });
    guruh.get(kalit).soni += 1;
  }
  return sorted([...guruh.values()], (k) => [k.manba !== "SKLAD" ? 1 : 0, k.manba === "SKLAD" ? k.L : k.qoldiq]);
}

export const SKLAD_TURKUM = { oq: "Oq", "306g": "Svetnoy (kraska)", anod: "Anod" };

export const rang_turkumi = (sklad_rangi) => get(SKLAD_TURKUM, sklad_rangi.trim().toLowerCase(), "Laminatsiya");

export function sklad_rangini_aniqla(rang, zakaz_rangi = null) {
  let r = rang.trim();
  const teskari = Object.fromEntries(Object.entries(SKLAD_TURKUM).map(([k, v]) => [v.toLowerCase(), k]));
  teskari.svetnoy = "306g";
  if (has(teskari, r.toLowerCase())) r = teskari[r.toLowerCase()];
  else if (r.toLowerCase() === "laminatsiya") throw new HisobXato("Laminatsiyaning qaysi rangi? Sklad rangini yozing (z/d, d/m, sh/d, grey, alux …)");
  if (zakaz_rangi && zakaz_rangi !== rang_turkumi(r)) throw new HisobXato(`Sklad rangi ${r} — ${rang_turkumi(r)}, zakaz esa ${pyS(zakaz_rangi)}`);
  return r;
}

// Kasr soni (1,5 — faqat qoʻlda yozilgan JSON da; ilova butun son beradi): Python da Counter qiymati float boʻlib,
// range() TypeError beradi — shu xato
function _butunSoni(royxat) {
  if (royxat.some((k) => typeof k.soni === "number" && !Number.isInteger(k.soni))) throw new TypeError("'float' object cannot be interpreted as an integer");
}

export function toliq_reja(zakaz, sklad_qatorlari, rang) {
  rang = sklad_rangini_aniqla(rang, get(get(get(zakaz, "umumiy", {}), "tanlov", {}), "rang"));
  const [royxat, jami] = detallarni_yig(zakaz);
  _butunSoni(royxat);
  const rejalar = [], izohlar = [];
  for (const p of sorted([...jami.keys()], tartibi)) {
    let bolak;
    if (p !== asl_profil(p)) [bolak] = togri_sklad_bolaklari(sklad_qatorlari, p, rang, jami.get(asl_profil(p)) ?? null);
    else { let izoh; [bolak, izoh] = sklad_bolaklari(sklad_qatorlari, p, rang); izohlar.push(...izoh); }
    rejalar.push(profil_rejasi(p, jami.get(p), bolak, true));
  }
  return { rang, konstruksiyalar: royxat, rejalar, izohlar };
}

export function sklad_ranglari(qatorlar) {
  const ranglar = [];
  for (const q of qatorlar) {
    if (q.length < 3 || ["", "Profil nomi", "BKT 70"].includes(pyS(q[0]).trim())) continue;
    const r = pyS(q[1]).trim();
    if (r && !ranglar.includes(r)) ranglar.push(r);
  }
  return ranglar;
}

export const TURKUM_RANG = { Oq: "oq", "Svetnoy (kraska)": "306g", Anod: "anod" };

export function _konstruksiya_rangi(umumiy_tanlov, k) {
  const t = { ...umumiy_tanlov, ...(get(k, "tanlov") || {}) };
  const turkum = get(t, "rang") || "Laminatsiya";
  let r = get(t, "rang_nomi");
  if (!r || rang_turkumi(r) !== turkum) r = get(TURKUM_RANG, turkum);
  return [r, turkum];
}

export function rang_guruhlari(zakaz) {
  const u = get(get(zakaz, "umumiy") || {}, "tanlov") || {};
  const guruh = new Map();
  (get(zakaz, "konstruksiyalar") || []).forEach((k, i) => {
    if (nolmi(get(k, "soni", 1))) return;
    const [r, turkum] = _konstruksiya_rangi(u, k);
    const kk = JSON.stringify([r, turkum]);
    if (!guruh.has(kk)) guruh.set(kk, [r, turkum, []]);
    guruh.get(kk)[2].push(get(k, "nom") || `K${i + 1}`);
  });
  return [...guruh.values()].map(([rang, turkum, konstruksiyalar]) => ({ rang, turkum, konstruksiyalar }));
}

const tengRang = (a, b) => a[0] === b[0] && a[1] === b[1];

export function sklad_rejasi(zakaz, sklad_qatorlari, rang, guruh = null) {
  tayyor();
  const hammasi = (get(zakaz, "konstruksiyalar") || []).filter((k) => !nolmi(get(k, "soni", 1)));
  let faolK = hammasi;
  let umumiy = get(zakaz, "umumiy") || {};
  if (guruh !== null) {
    const kalit = [get(guruh, "rang"), get(guruh, "turkum")];
    faolK = faolK.filter((k) => tengRang(_konstruksiya_rangi(get(umumiy, "tanlov") || {}, k), kalit));
    umumiy = { ...umumiy, tanlov: { ...(get(umumiy, "tanlov") || {}), rang: kalit[1] } };
  }
  const hamma_faol = { ...zakaz, konstruksiyalar: hammasi };
  const faol = { ...zakaz, umumiy, konstruksiyalar: faolK };
  const reja = toliq_reja(faol, sklad_qatorlari, rang);
  let metall_konstr = reja.konstruksiyalar;
  const metall_izoh = [];
  if (guruh !== null) {
    const kalit = [get(guruh, "rang"), get(guruh, "turkum")];
    let jami_h;
    try { [metall_konstr, jami_h] = detallarni_yig(hamma_faol); } catch (e) {
      if (!(e instanceof HisobXato)) throw e;
      jami_h = null;
      if (reja.rejalar.some((r) => rangsiz_profil(r.profil))) metall_izoh.push(`Metall faqat shu rang uchun — boshqa konstruksiyada xato (${e.message})`);
    }
    if (jami_h !== null) {
      const egasi = new Map();
      metall_konstr.forEach((k, i) => {
        const el = hamma_faol.konstruksiyalar[i];
        for (const d of k.detallar) {
          if (rangsiz_profil(d.profil) && !egasi.has(d.profil))
            egasi.set(d.profil, _konstruksiya_rangi(get(get(zakaz, "umumiy", {}), "tanlov") || {}, el));
        }
      });
      const kasr = metall_konstr.filter((k) => typeof k.soni === "number" && !Number.isInteger(k.soni));
      if ([...jami_h.keys()].some((p) => rangsiz_profil(p) && tengRang(egasi.get(p), kalit) && kasr.some((k) => k.detallar.some((d) => d.profil === p)))) _butunSoni(kasr);
      const boshqa = reja.rejalar.filter((r) => !rangsiz_profil(r.profil));
      const metall = [];
      for (const p of jami_h.keys()) {
        if (!rangsiz_profil(p)) continue;
        if (tengRang(egasi.get(p), kalit)) metall.push(profil_rejasi(p, jami_h.get(p), sklad_bolaklari(sklad_qatorlari, p, reja.rang)[0], true));
        else if (reja.rejalar.some((r) => r.profil === p)) metall_izoh.push(`${toliq_nom(p)} — hamma ranglar uchun birga, "${pyS(egasi.get(p)[0] || egasi.get(p)[1])}" rejasida`);
      }
      reja.rejalar = sorted([...boshqa, ...metall], (r) => tartibi(r.profil));
    }
  }
  const rejalar = [];
  for (const r of reja.rejalar) {
    const p = r.profil;
    const kons = rangsiz_profil(p) ? metall_konstr : reja.konstruksiyalar;
    const kartalar = r.kartalar.map((k) => ({
      manba: k.manba, L: k.L / 100, soni: k.soni, qoldiq: pyRound(k.qoldiq / 100, 2),
      bolaklar: [...k.t].sort((a, b) => b[0] - a[0] || b[1] - a[1]).map(([d, n]) => [d / 100, n]),
    }));
    let jami_detal = 0;
    for (const k of r.kartalar) for (const n of k.t.values()) jami_detal += n * k.soni;
    rejalar.push({
      profil: p, nom: toliq_nom(p), fayl: fayl_nomi(p), kesim: _kesim_matni(p, kons), hivich_sm: hivich(p),
      ...(rangsiz_profil(p) ? { hamma_rang: true } : {}),
      togri: TOGRI_KESIM.has(p), kartalar, yangi_soni: r.yangi_soni,
      sklad_soni: pySum(r.kartalar.filter((k) => k.manba === "SKLAD").map((k) => k.soni)),
      jami_detal,
      ishlatilmagan: r.ishlatilmagan.map(([L, s]) => [L / 100, s]),
      konstruksiyalar: kons.filter((k) => k.detallar.some((d) => d.profil === p)).map((k) => ({
        nom: k.nom, L: k.L, H: k.H, soni: k.soni,
        detallar: k.detallar.filter((d) => d.profil === p).map((d) => ({ nomi: d.nomi, uzunlik: _b(d.uzunlik) / 100, soni: d.soni * k.soni })),
      })),
    });
  }
  return { rang: reja.rang, hivich_sm: HIVICH, rejalar, izohlar: reja.izohlar, metall_izoh };
}

function _burchak_matni(konstruksiyalar, profil) {
  const qatorlar = [];
  for (const k of konstruksiyalar) {
    for (const d of k.detallar) {
      if (d.profil === profil && truthyStr(get(d, "burchak"))) {
        const q = `${_k(_b(d.uzunlik))} sm — ${pyS(d.burchak)}`;
        if (!qatorlar.includes(q)) qatorlar.push(q);
      }
    }
  }
  return qatorlar.length ? ` · DIQQAT: qiya kesim: ${qatorlar.join("; ")}` : "";
}
const truthyStr = (x) => !!x;

export const _kesim_matni = (profil, konstruksiyalar = []) => _kesim_asosi(profil) + _burchak_matni(konstruksiyalar, profil);

export function _kesim_asosi(profil) {
  tayyor();
  if (_shtapikmi(profil)) return `□ Toʻgʻri (90°) · Arra ${_k(_b(ARRA))} sm · DIQQAT: har shtapik +${_k(_b(SHTAPIK_ZAPAS))} sm uzun kesilgan, joyida aniq oʻlchab kaltalang`;
  if (_aylantirish(profil)) return `45°, aylantirib: birinchidan keyin har detal ${_k(_b(AYLANTIRISH.get(profil)))} sm kam oladi · qoldiq uchi qiya (${AYLANTIRISH_BELGI})`;
  if (TOGRI_KESIM.has(profil)) return `□ Toʻgʻri (90°) · Arra ${_k(_b(ARRA))} sm`;
  return `45°, aylantirilmaydi · Arra ${_k(_b(ARRA))} sm`;
}

export const PROFIL_NOMI = {
  F702: "Kosa (Sredniy)", F703: "Kosa Shirokaya", V707: "Balkon Urta", V708: "Balkon Kanot",
  M702: "Urta", V702: "Kanot", G24: "Shtapik", "G24-R": "Shtapik", G32: "Shtapik", "G32-R": "Shtapik",
  A701: "Shtulp", H702: "Lapsha", A703: "90-Gradus", H701: "Usilitel", LII: "Lambri II PVX", L114: "Lambri 114 alyumin",
  7051: "Kosa", 7052: "Kanat", 7053: "Urta", 7056: "Shtapik", 7057: "Shtapik",
  7054: "Balkon Urta", 7055: "Balkon Kanot", 7058: "Shtulp (Adaptor)",
  "0701": "Armatura Kosa-Qanot", "0703": "Armatura Urta",
  "0701-2": "Armatura Kosa-Qanot 2 mm", "0703-2": "Armatura Urta 2 mm", "0702-2": "Armatura Balkon Qanot 2 mm",
  183: "Kosa", 181: "Qanot", 182: "Urta", 105: "Shtapik P", 104: "Shtapik O", 185: "Balkon Urta", 198: "Balkon Qanot",
  109: "Chift Quloq",
  "181□": "Qanot (impost, 90°)", "185□": "Balkon Urta (impost, 90°)", "198□": "Balkon Qanot (impost, 90°)",
};

// Yangi PVX va Termo seriyalar (seriyalar.json yuklangach bir marta): raskroy.py modul oxiridagi sikllar
let _tayyor = false;
function tayyor() {
  if (_tayyor || !seriyalarYuklandi()) return;
  _tayyor = true;
  const qoy = (p, ch, nom) => {
    OTXOD_CHEGARA[p] = ch;
    if (!TARTIB.includes(p)) TARTIB.push(p);
    if (!has(PROFIL_NOMI, p)) PROFIL_NOMI[p] = nom;
  };
  for (const s of PVX_MALUMOT.values()) {
    const metall = new Set(pyValues(get(s, "metall") || {}));
    const shtapik = new Set([...pyValues(req(s, "shtapik")), ...(get(s, "yakka") ? [req(get(s, "yakka"), "shtapik")] : [])]);
    for (const x of shtapik) SHTAPIK.add(x);
    const kisqa = get(s, "kisqa") || {};
    for (const [p, ch] of [[s.kosa, 70], [s.qanot, 45], [s.urta, 65], ...[...shtapik].map((x) => [x, 36]), ...[...metall].map((x) => [x, 25])]) {
      HIVICH_PROFIL.set(p, 600);
      qoy(p, ch, get(kisqa, p, p));
    }
    TOGRI_KESIM.add(s.urta);
    for (const m of metall) TOGRI_KESIM.add(m);
    const t = get(s, "toliq");
    if (truthyStr(t) && Object.keys(t).length) {
      const em = new Set(pyValues(t.eshik_metall));
      for (const [p, ch] of [...pyItems(t.otxod), ...[...em].map((x) => [x, 25])]) {
        HIVICH_PROFIL.set(p, 600);
        qoy(p, ch, get(kisqa, p, p));
      }
      TOGRI_KESIM.add(t.shtulp);
      for (const m of em) TOGRI_KESIM.add(m);
      CHEGARASIZ.add(t.shtulp);
    }
  }
  for (const s of TERMO_MALUMOT.values()) {
    const shtapik = new Set(pyValues(req(s, "shtapik")));
    for (const x of shtapik) SHTAPIK.add(x);
    const kisqa = get(s, "kisqa") || {};
    for (const [p, ch] of [[s.kosa, 70], [s.qanot, 60], [s.urta, 100], ...[...shtapik].map((x) => [x, 40])]) qoy(p, ch, get(kisqa, p, p));
    TOGRI_KESIM.add(s.urta);
    for (const x of shtapik) TOGRI_KESIM.add(x);
  }
}
export const raskroyTayyor = () => { tayyor(); return _tayyor; };

export function toliq_nom(profil) {
  tayyor();
  const nom = get(PROFIL_NOMI, profil);
  return nom ? `${nom} ${asl_profil(profil)}` : profil;
}

export function fayl_nomi(profil) {
  const toza = [...toliq_nom(profil)].map((ch) => (/[\p{L}\p{N}]/u.test(ch) || ch === "-" ? ch : " ")).join("");
  return toza.split(/\s+/).filter(Boolean).join("_");
}
