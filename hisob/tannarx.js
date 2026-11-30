// tannarx.py ning JS nusxasi (2026-11-29): zakaz tannarxi (ilova). Qoidalar — tannarx.py da.
import { PyDict, get, nolmi, pyCmp, pyFloat, pyRound, pyRoundInt, pyS, pySum, req, sorted, kalit as pyKalit } from "./py.js";
import { HisobXato, LAMBRI_ALU, LAMBRI_ALU_YOTIQ, hivich_metr, narx_kaliti, oyna_som, oyna_tarkibi, profil_narxi } from "./hisob.js";
import { ARKA_OYNA, LAPSHA_SAMOREZ, MEDVED_SAMOREZ, narxlarni_oqi } from "./hisobot.js";
import { hisobla_zakaz } from "./zakaz.js";
import { OTXOD_USULLARI, STANDART_USUL, STRAXOVKA, _konstruksiya_rangi } from "./raskroy.js";
import { LAMBRI_114_NOM } from "./diller.js";

export const OYNA_20_ARZON = 5000;

const yoq = (x) => x === null || x === undefined;

function _narx(kalit, narxlar, kurs) {
  const [bolim, artikul, izoh] = kalit;
  if (bolim === "Profil" || bolim === "Profil otxod") {
    const profil = narx_kaliti(artikul);
    const hivich = profil_narxi(narxlar, profil, izoh);
    return yoq(hivich) ? null : hivich / hivich_metr(profil, req(narxlar, "hivich_m"));
  }
  if (bolim === "Oyna" && oyna_tarkibi(artikul)) {
    const som = oyna_som(narxlar, artikul);  // yangi yozuv (2026-11-30): oynalar + paket xizmati
    return som === null ? null : som / kurs;
  }
  if (bolim === "Oyna") {
    const tur = get(get(narxlar, "steklopaket_som", {}), artikul, {});
    let som = get(tur, pyS(izoh));
    if (yoq(som) && pyS(izoh) === "20" && get(tur, "24")) som = tur["24"] - OYNA_20_ARZON;
    return !som ? null : som / kurs;
  }
  if (artikul === "01.553") {
    const komp = get(req(narxlar, "narx"), "Soedinitel Urta 19 ugl");
    return yoq(komp) ? null : komp / 4;
  }
  if ([ARKA_OYNA, LAPSHA_SAMOREZ, MEDVED_SAMOREZ].includes(artikul)) {
    const som = get(req(narxlar, "narx"), artikul);
    return yoq(som) ? null : som / kurs;
  }
  if (artikul === "K188") return req(narxlar, "k188_tuba_narx") / req(narxlar, "k188_tuba_g");
  return get(req(narxlar, "narx"), artikul);
}

// Yolgʻiz otxod keshi: konstruksiya 1 donasi yolgʻiz zakaz boʻlsa (chegara, skladsiz)
const _YOLGIZ_KESH = new Map();
const _KESH_CHEGARA = 500;
export const yolgizKeshTozala = () => _YOLGIZ_KESH.clear();
const tartibli = (x) => (Array.isArray(x) ? x.map(tartibli)
  : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, tartibli(x[k])])) : x);

function _yolgiz_otxod(umumiy, k) {
  const kk = { ...Object.fromEntries(Object.entries(k).filter(([a]) => !["nom", "rang_id", "eslatma"].includes(a))), soni: 1 };
  const kalit = JSON.stringify(tartibli([umumiy, kk]));
  if (!_YOLGIZ_KESH.has(kalit)) {
    if (_YOLGIZ_KESH.size >= _KESH_CHEGARA) _YOLGIZ_KESH.clear();
    const [, , miq] = hisobla_zakaz({ umumiy, konstruksiyalar: [kk] }, "chegara", null);
    const d = new PyDict();
    for (const [q, u] of miq.items()) if (q[0] === "Profil otxod") d.set(q, u[0]);
    _YOLGIZ_KESH.set(kalit, d);
  }
  return _YOLGIZ_KESH.get(kalit);
}

function _lambri_ogoh(zakaz, faol) {
  const u = get(get(zakaz, "umumiy") || {}, "tanlov") || {};
  const ogoh = [];
  faol.forEach((k, i) => {
    const [r] = _konstruksiya_rangi(u, k);
    const j = JSON.stringify(get(k, "bolak") ?? null);
    if (r && !Object.prototype.hasOwnProperty.call(LAMBRI_114_NOM, r) && [LAMBRI_ALU, LAMBRI_ALU_YOTIQ].some((t) => j.includes(`"${t}"`))) {
      ogoh.push(`${get(k, "nom") || `K${i + 1}`}: alyumin lambri 114 ${r} rangida AKFA da yoʻq — narx laminat (7011) boʻyicha; ` +
        "boshqa rang yoki PVX lambri tanlang");
    }
  });
  return ogoh;
}

// Muzlatilgan narx kaliti (2026-11-30): "bolim⇥artikul⇥izoh⇥birlik" (TAB); Profil otxod — Profil narxida (tannarx.py qotgan_kalit)
export function qotgan_kalit(kalit) {
  const [b, a, iz, bir] = kalit, s = (x) => (yoq(x) ? "" : pyS(x));
  return [b === "Profil otxod" ? "Profil" : b, s(a), s(iz), s(bir)].join("\t");
}

export function tannarx(zakaz, narxlar = null, kurs = null, otxod_usuli = null, sklad = null, otxod_bolish = "metr", qotgan = null) {
  otxod_usuli = otxod_usuli || STANDART_USUL;
  const ogoh_usul = [];
  if (otxod_usuli.startsWith("sklad") && !(sklad && sklad.length)) {
    ogoh_usul.push("Sklad yuklanmagan: otxod chegara usulida hisoblandi");
    otxod_usuli = STANDART_USUL;
  }
  narxlar = narxlar || narxlarni_oqi();
  kurs = pyFloat(kurs || get(narxlar, "kurs") || 0);
  if (kurs <= 0) throw new HisobXato("Kurs kiritilmagan");
  const hammasi = get(zakaz, "konstruksiyalar") || [];
  const faol = hammasi.filter((k) => !nolmi(get(k, "soni", 1)));
  if (!faol.length) throw new HisobXato("Hisoblanadigan konstruksiya yoʻq (hammasining soni 0)");
  const [konstruksiyalar, oynalar, miqdorlar, otxod] = hisobla_zakaz({ ...zakaz, konstruksiyalar: faol }, otxod_usuli, sklad);
  if (otxod_bolish !== "metr" && otxod_bolish !== "yolgiz") throw new HisobXato(`Otxod boʻlish usuli notoʻgʻri: ${pyS(otxod_bolish)}`);
  const yol = otxod_bolish === "yolgiz" ? faol.map((k) => _yolgiz_otxod(get(zakaz, "umumiy", {}), k)) : null;
  const n = konstruksiyalar.length;

  const qotgan_narx = {}, qotgan_yoq = [];
  const narx_q = (kalit) => {
    const k = qotgan_kalit(kalit);
    if (qotgan !== null) {
      const v = Object.prototype.hasOwnProperty.call(qotgan, k) ? qotgan[k] : null;
      if (!yoq(v)) { qotgan_narx[k] = v; return v; }
    }
    const v = _narx(kalit, narxlar, kurs);
    if (qotgan !== null) {
      if (!yoq(v)) qotgan_narx[k] = pyRound(v, 6);
      if (Object.keys(qotgan).length) {
        const nom = `${pyS(kalit[1])} ${yoq(kalit[2]) ? "" : pyS(kalit[2])}`.trim();
        if (!qotgan_yoq.includes(nom)) qotgan_yoq.push(nom);
      }
    }
    return v;
  };

  const materiallar = [], bir_dona = new Array(n).fill(0.0), narx_yoq = [];
  for (let [kalit, ustun] of miqdorlar.items()) {
    const narx = narx_q(kalit);
    const jami = pySum(ustun.map((m, i) => m * konstruksiyalar[i].soni));
    if (yoq(narx)) narx_yoq.push(`${pyS(kalit[1])} ${pyS(kalit[2])}`.trim());
    else if (!(yol && kalit[0] === "Profil otxod")) ustun.forEach((m, i) => { bir_dona[i] += m * narx; });
    if (yol && kalit[0] === "Profil otxod") {
      ustun = yol.map((y) => y.get(kalit, 0.0));
      if (!yoq(narx)) ustun.forEach((m, i) => { bir_dona[i] += m * narx; });
    }
    materiallar.push({
      bolim: kalit[0], artikul: kalit[1], izoh: kalit[2], birlik: kalit[3],
      jami: pyRound(jami, 6), narx: yoq(narx) ? null : narx,
      summa: yoq(narx) ? null : pyRound(jami * narx, 6),
      bir_dona: ustun,
    });
  }
  if (yol) {
    const bor = new Set(miqdorlar.keys().map(pyKalit));
    const birlashma = new PyDict();
    for (const y of yol) for (const q of y.keys()) if (!bor.has(pyKalit(q))) birlashma.set(q, true);
    for (const kalit of sorted(birlashma.keys())) {
      const narx = narx_q(kalit);
      const ustun = yol.map((y) => y.get(kalit, 0.0));
      if (!yoq(narx)) ustun.forEach((m, i) => { bir_dona[i] += m * narx; });
      materiallar.push({ bolim: kalit[0], artikul: kalit[1], izoh: kalit[2], birlik: kalit[3],
        jami: 0.0, narx: yoq(narx) ? null : narx, summa: yoq(narx) ? null : 0.0, bir_dona: ustun });
    }
  }
  const royxat = konstruksiyalar.map((k, i) => {
    let dona = bir_dona[i] * (1 + STRAXOVKA);
    if (yol) dona = pyRound(dona, 2);
    return { ...k, bir_dona_usd: pyRound(dona, 2), jami_usd: pyRound(dona * k.soni, 2) };
  });
  const mat = pySum(materiallar.filter((m) => m.summa !== null).map((m) => m.summa));
  const jami_usd = pyRound(mat * (1 + STRAXOVKA), 2);
  return {
    konstruksiyalar: royxat,
    olib_tashlangan: hammasi.filter((k) => nolmi(get(k, "soni", 1))).map((k) => get(k, "nom")),
    oynalar,
    oyna_m2: pyRound(pySum(oynalar.map((o) => o.en * o.boy * o.soni * konstruksiyalar[o.i].soni / 10000)), 3),
    materiallar,
    otxod,
    materiallar_usd: pyRound(mat, 2),
    straxovka_usd: pyRound(mat * STRAXOVKA, 2),
    jami_usd,
    otxod_tuzatma_usd: yol ? pyRound(jami_usd - pySum(royxat.map((k) => k.jami_usd)), 2) : 0.0,
    kurs,
    jami_som: pyRoundInt(mat * (1 + STRAXOVKA) * kurs),
    narx_yoq,
    otxod_usuli,
    otxod_usuli_nomi: OTXOD_USULLARI[otxod_usuli],
    ogohlantirish: [...ogoh_usul, ..._lambri_ogoh(zakaz, faol), ...konstruksiyalar.filter((k) => k.izoh).map((k) => `${k.nom}: ${k.izoh}`),
      ...otxod.filter((o) => o.chegara_yoq).map((o) => `${o.profil}: otxod chegarasi yoʻq`),
      ...otxod.filter((o) => otxod_usuli.startsWith("sklad") && !o.sklad_rang).map((o) => `${o.profil}: rangi belgilanmagan konstruksiya, sklad ishlatilmadi`)],
    ...(qotgan === null ? {} : { qotgan_narx, qotgan_yoq }),
  };
}
