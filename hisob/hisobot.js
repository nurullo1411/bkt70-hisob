// hisobot.py ning JS nusxasi (2026-11-29): rezina, aksessuar, furnitura, tannarx qatorlari. Qoidalar — hisobot.py da.
import { D, Df, Decimal, ROUND_HALF_UP, pySum, pyInt, pyTitle, req, get, has, pyItems, pyValues, truthy } from "./py.js";
import {
  ALDOKS, ARMATURA_SAMOREZ, ENGELBERG, PVX_MALUMOT, TERMO_MALUMOT, REZINA_CHET, REZINA_QANOT, HisobXato, hisobla,
  hivich_metr, narx_kaliti, narx_turkumi, oyna_kalit, oyna_qalinligi, oyna_som, oyna_tarkibi, profil_narxi,
} from "./hisob.js";

const s = (x) => (x instanceof Decimal ? x.toString() : x == null ? "None" : String(x));

export const PETLYA_CHEGARA = 260;
export const K188_BURCHAKKA_G = 7;
export const PENA_METRGA = D("0.1");
export const ASOSIY_PETLYA = "(A8060) 2SK TERMO Petlya (Tr)";
export const ASOSIY_SHPINGALET = "A4514.23";
export const ROM_RUCHKA = "(A6004) Ruchka CREMONE";
export const ROM_KONNEKTOR = "(A6401.1) Ruchka Konnektor";
export const ROM_PETLYA = "(A9211.3) 2SK TERMO Petlya (Tr)";
export const ROM_TIJ = "(A2010.2) Poliamid Tij (Qora)";
export const TIJ_AYIRMA = D(25);
export const DVAYNOY_RUCHKA = "(A6011.10) Ruchka COMFORT Okon Dv. Otk";
export const DVAYNOY_MEXANIZM = "(A3420F.1) Dv. Otk 160kg";
export const NOJNITSA_SREDNIY = "(A3400.21) Nojnitsa Sredniy";
export const NOJNITSA_DLINNIY = "(A3400.22) Nojnitsa Dlinniy";
export const NOJNITSA_CHEGARA = D(65);
export const DVAYNOY_EN_MIN = D(37), DVAYNOY_EN_MAX = D(120);
export const DVAYNOY_BOY_MIN = D(50), DVAYNOY_BOY_MAX = D(270);
export const DVAYNOY_BALAND_BOY = D(220);
export const CHIT_CHIT = "(A1501.5) Chit-Chit";
export const OGRANICHITEL = { kichik: "(A1115.2) Ogranichitel", katta: "(A1115.1) Ogranichitel" };
export const ZATSEP = "Termo Zatsep (4207)";
export const FORTOCHKA_ZATSEP = ZATSEP;
export const FORTOCHKA_PETLYA_EN = D(100);
export const DVAYNOY_PRIJIM = "Dvaynoy uchun Prijiim (zatsepi bilan)";
export const DVAYNOY_PRIJIM_BOY = D(140);
export const RAMA_BURCHAGI = new Map([["F702", ["263 W02", "108 W02"]], ["F703", ["263 W03", "108 W03"]]]);
export const TABAQA_BURCHAGI = new Map([["V702", ["184 W02", "078 W02"]], ["V707", ["184 M535", "078 M535"]], ["V708", ["184 M535", "078 M535"]]]);
export const IMPOST_UGOL = "ugol";
export const SOEDINITEL_SAMOREZ = ARMATURA_SAMOREZ;
export const IMPOST_J = "J01+J05";
export const TIJ_AYIRMA_ESHIK = { "Stublina 1177": D(50), "Stublina 1177 (Uz)": D(50) };
export const PODOKONNIK_ENLARI = [15, 20, 25, 30, 35, 40, 45];
export const PODOKONNIK_ZAPAS = D(15);
export const PODOKONNIK_KRISHKA = "Krishka Podokonnik";
export const ARKA_EGISH = "Arka egish";
export const ARKA_EGISH_PVX = "Arka egish PVX";
export const ARKA_EGISH_SERIYA = { "Termo 70": ARKA_EGISH, "Aldoks": "Arka bukish (Aldoks)" };
export const MEDVED_SAMOREZ = "Medved samorez soʻm";
export const LAPSHA_SAMOREZ = "Lapsha samorez soʻm";
export const ARKA_OYNA = "Arka oyna soʻm";

export const _pul = (x) => x.quantize(D("0.01"), ROUND_HALF_UP);
const minc = (m, k, n) => m.set(k, (m.get(k) || 0) + n);

export class Royxat {
  constructor(narx) { this.narx = narx; this.qatorlar = []; this.narx_yoq = []; this.jami = D(0); }
  _yoz(bolim, nomi, miqdor, birlik, summa, kalit) {
    if (summa === null) { if (!this.narx_yoq.includes(kalit)) this.narx_yoq.push(kalit); }
    else this.jami = this.jami.add(summa);
    this.qatorlar.push({ bolim, nomi, miqdor, birlik, summa });
  }
  qosh(bolim, nomi, miqdor, birlik, kalit = null, komplekt = 1) {
    kalit = kalit || nomi;
    const narx = get(this.narx, kalit);
    const summa = narx === null || narx === undefined ? null : D(miqdor).mul(D(narx)).div(komplekt);
    this._yoz(bolim, nomi, D(miqdor), birlik, summa, kalit);
  }
  summa_bilan(bolim, nomi, miqdor, birlik, summa, kalit) { this._yoz(bolim, nomi, D(miqdor), birlik, summa, kalit); }
}

function _kerak(tanlov, kalit, nomi) {
  const q = get(tanlov, kalit);
  if (q === null || q === undefined || q === "") throw new HisobXato(`${nomi} tanlanmagan`);
  return q;
}

function _profillar(n, rang, narxlar, r, rang_nomi = null) {
  const jami_metr = new Map();
  for (const p of n.profillar) {
    const artikul = narx_kaliti(p.profil);
    jami_metr.set(artikul, (jami_metr.get(artikul) || D(0)).add(Df(p.uzunlik).mul(p.soni).div(100)));
  }
  for (const [artikul, metr] of jami_metr) {
    const turkum = narx_turkumi(narxlar, artikul, rang, rang_nomi);
    const hivich = profil_narxi(narxlar, artikul, turkum);
    const summa = hivich === null || hivich === undefined ? null : metr.mul(D(hivich)).div(D(hivich_metr(artikul, req(narxlar, "hivich_m"))));
    r.summa_bilan("Profil", artikul, metr, "m", summa, `${artikul} (${turkum})`);
  }
}

function _rezina(sn, r) {
  const markaziy = Df(sn.markaziy_rezina).div(100);
  const oyna = Df(sn.oyna_rezinasi).div(100);
  r.qosh("Rezina", "A01-005", markaziy, "m");
  r.qosh("Rezina", "A01-003", markaziy.mul(2), "m");
  r.qosh("Rezina", "A01-002", oyna, "m");
  r.qosh("Rezina", "EPDM Rezina Ю", oyna, "m");
}

const yig = (o) => pySum(pyValues(o));

function _aksessuar(sn, narxlar, r, tanlov = null) {
  tanlov = tanlov || {};
  const burchaklar = new Map();
  for (const [jadval, sanoq] of [[RAMA_BURCHAGI, sn.ramalar], [TABAQA_BURCHAGI, sn.tabaqalar]]) {
    for (const [profil, soni] of pyItems(sanoq)) {
      if (!jadval.has(profil)) throw new HisobXato(`${profil} uchun burchak soedineli katalogdan kiritilmagan`);
      for (const kod of jadval.get(profil)) minc(burchaklar, kod, 4 * soni);
    }
  }
  for (const [kod, soni] of burchaklar) r.qosh("Aksessuar", kod, soni, "dona");
  const seg = get(sn, "segment_ramalar", 0);
  if (seg) {
    r.qosh("Aksessuar", "01.553", 2 * seg, "dona", "Soedinitel Urta 19 ugl", 4);
    r.qosh("Aksessuar", SOEDINITEL_SAMOREZ, 2 * seg * 2, "dona");
  }
  const rama_soni = yig(sn.ramalar), tabaqa_soni = yig(sn.tabaqalar);
  r.qosh("Aksessuar", "A10-001", 4 * rama_soni, "dona");
  if (tabaqa_soni) {
    r.qosh("Aksessuar", "A10-002", 4 * tabaqa_soni, "dona");
    r.qosh("Aksessuar", "A10-003", 4 * tabaqa_soni, "dona");
  }
  const burchak = 4 * (rama_soni + tabaqa_soni);
  const kley_g = D(burchak * K188_BURCHAKKA_G);
  const kley_summa = kley_g.mul(D(req(narxlar, "k188_tuba_narx"))).div(D(req(narxlar, "k188_tuba_g")));
  r.summa_bilan("Aksessuar", "K188 kley", kley_g, "g", kley_summa, "K188");
  if (sn.impost_soni) {
    const tur = get(tanlov, "impost_soedinitel") || IMPOST_UGOL;
    if (tur === IMPOST_UGOL) {
      const soedinitel = 4 * sn.impost_soni;
      r.qosh("Aksessuar", "01.553", soedinitel, "dona", "Soedinitel Urta 19 ugl", 4);
      r.qosh("Aksessuar", SOEDINITEL_SAMOREZ, soedinitel * 2, "dona");
    } else if (tur === IMPOST_J) {
      r.qosh("Aksessuar", "236 J01", 2 * sn.impost_soni, "dona");
      r.qosh("Aksessuar", "236 J05", 2 * sn.impost_soni, "dona");
      r.qosh("Aksessuar", SOEDINITEL_SAMOREZ, 2 * sn.impost_soni * 2, "dona");
    } else throw new HisobXato(`Impost soedineli notoʻgʻri: ${s(tur)} (${IMPOST_UGOL} yoki ${IMPOST_J})`);
  }
  if (sn.tabaqa_oyna_soni) r.qosh("Aksessuar", "Takos Regulirovichniy (32mm)", sn.tabaqa_oyna_soni * 2, "dona");
  if (sn.gluxoy_oyna_soni) r.qosh("Aksessuar", "CT 203", sn.gluxoy_oyna_soni * 2, "dona");
}

export const ENG_SOEDINITEL = "Soedinitel 7000 (150sht) (Uz)";
export const ENG_SOEDINITEL_SAMOREZ = "3,9×25 YHBM";
export const ENG_DRENAJ = { Oq: "Probka Sliva (Oq) (Uz)", Laminatsiya: "Probka Sliva (7016) (Uz)" };

function _eng_aksessuar(sn, k, r, pvx = null) {
  pvx = pvx || {};
  if (sn.impost_soni) {
    const soed = 2 * sn.impost_soni;
    r.qosh("Aksessuar", get(pvx, "soedinitel") || ENG_SOEDINITEL, soed, "dona");
    r.qosh("Aksessuar", ENG_SOEDINITEL_SAMOREZ, soed * 8, "dona");
  }
  if (sn.gluxoy_oyna_soni) r.qosh("Aksessuar", "CT 203", sn.gluxoy_oyna_soni * 2, "dona");
  if (sn.tabaqa_oyna_soni)
    r.qosh("Aksessuar", get(pvx, "takos") || `Takos Regulirovichniy (${s(get(sn, "oyna_turkum") || get(k, "oyna_qalinligi", 24))}mm)`, sn.tabaqa_oyna_soni * 2, "dona");
  const oyna = sn.gluxoy_oyna_soni + sn.tabaqa_oyna_soni + get(sn, "yakka_oyna_soni", 0);
  if (oyna) r.qosh("Aksessuar", get(ENG_DRENAJ, get(get(k, "tanlov") || {}, "rang"), ENG_DRENAJ.Laminatsiya), oyna, "dona");
}

export const ENG_QULOQ = D("2.2");
export const ENG_ISPANILET = {
  fornax: [
    [221, 320, "F 180", 2, 6], [321, 440, "F 280", 2, 7], [441, 640, "F 400", 2, 7], [641, 840, "F 600", 2, 7],
    [841, 1040, "F 800", 2, 8], [1041, 1140, "F 1000", 3, 8], [1141, 1240, "F 1100", 3, 8],
    [1241, 1440, "F 1200", 3, 12], [1441, 1640, "F 1400", 4, 14], [1641, 1840, "F 1600", 4, 12],
    [1841, 2040, "F 1800", 4, 12], [2041, 2200, "F 2000", 4, 12]],
  roto: [
    [251, 540, "R 251-500", 2, 8], [541, 840, "R 501-800", 2, 8], [841, 1140, "R 801-1100", 3, 10],
    [1141, 1440, "R 1101-1400", 3, 12], [1441, 1840, "R 1401-1800", 3, 14], [1841, 2400, "R 1801-2400", 4, 14]],
};
export const ENG_ISPANILET_FORT = {
  fornax: ENG_ISPANILET.fornax.filter(([a]) => a <= 1641).map(([a, b, k, z, sm]) => [a, b, k, k === "F 180" ? 1 : z, sm]),
  roto: ENG_ISPANILET.roto.filter(([a]) => a <= 1441).map(([a, b, k, z, sm]) => [k === "R 251-500" ? 291 : a, b, k, z, k === "R 801-1100" ? 12 : sm]),
};
export const ENG_OGRANICHITEL = { Uz: "Ogranichitel Dlya Fortochki gradus {} sm (Uz)", Kinglong: "Ogranichitel Dlya Fortochki {} (Kin Long)" };

export function eng_ogranichitel(tur, boy_kesish) {
  if (tur === "Kinglong") {
    const b = D(boy_kesish);
    return ENG_OGRANICHITEL[tur].replace("{}", b.le(50) ? 12 : b.le(60) ? 14 : 16);
  }
  const o = D(boy_kesish).sub(D("4.9"));
  const sm = o.lt(25) ? 20 : o.lt(30) ? 25 : o.lt(35) ? 30 : 35;
  return req(ENG_OGRANICHITEL, tur).replace("{}", sm);
}

export const ENG_PRIVOD = [[281, 400, 280], [401, 600, 400], [601, 800, 600], [801, 1000, 800], [1001, 1200, 1000],
  [1201, 1400, 1200], [1401, 1600, 1400], [1601, 1800, 1600], [1801, 2000, 1800], [2001, 2200, 2000]];

export function eng_privod(mm) {
  for (const [dan, gacha, kod] of ENG_PRIVOD) if (mm.le(D(gacha).add(D("0.99")))) return `Povorotniy Privod ${kod}, ${dan}-${gacha} (Uz)`;
  throw new HisobXato(`Povorotniy Privod 2200 mm gacha: ${mm} mm`);
}
export const ENG_ISPANILET_NOMI = { fornax: "Ispanilet Fornax", roto: "Ispanilet Roto" };
export const ENG_ZATSEP = { fornax: "(13) Zatsepka (FORNAX)", roto: "Zatsepka (ROTO)" };
export const ENG_ZATSEP_9 = "Zatsepka (FORNAX)";
export const ENG_RUCHKALAR = ["Ruchka Okon (ROTO LUX) (Oq) (Uz)", "Ruchka Okon (ROTO LUX) (Oq) (Tr)",
  "Ruchka Okon (ROTO LUX) (Bronza) (Tr)", "Ruchka Okon (ROTO LUX) (Tem Kor) (Tr)",
  "Ruchka Okon HOPPE NY (Oq) (Tr)", "Ruchka Okon HOPPE NY (Seriy) (Tr)",
  "Ruchka Okon HOPPE NY (Bronza) (Tr)", "Ruchka Okon HOPPE NY (Tem Kor) (Tr)"];
export const ENG_PETLYA_PROSTOE = "(13) (Prostoe Otkr) Petli Komplekt (FORNAX)";
export const ENG_PETLYA_PROSTOE_9 = "(Prostoe Otkr) Petli Komplekt (FORNAX)";
export const ENG_PETLYA_100_SAMOREZ = 8;
export const ENG_PETLYA_100 = { Oq: "Petlya 100 mm (Oq) (120sht) (Uz)", Laminatsiya: "Petlya 100 mm (Laminant) (Uz)" };
export const ENG_BLOKIRATOR = ["Blokirator Na Rame (ROTO)", "Blokirator Na Stvorke (ROTO)"];
export const ENG_ISPANILET_SAMOREZ = "3,9×25 YHB S";
export const ENG_PROSTOE_SAMOREZ = [11, 4];
export const ENG_OGRANICHITEL_SAMOREZ = 16;
export const ENG_OGRANICHITEL_ALDOKS = { Oq: "Ogranichitel (Oq) (500sht) (Uz)", Laminatsiya: "(9005) Ogranichitel (Uz)" };
export const ENG_OGRANICHITEL_ALDOKS_SAMOREZ = 4;
export const ENG_FRAMUGA_PETLYA = "Komplekt Petel Dlya Framujnoe Okna 13mm (Uz)";
export const ENG_FRAMUGA_PETLYA_9 = "Komplekt Petel Dlya Framujnoe Okna 9mm (Uz)";
export const ENG_FRAMUGA_PETLYA_SAMOREZ = 6;
export const ENG_DV_KOMPLEKT = "(13) KOMPLEKT Dvoy. Otkr (FORNAX)";
export const ENG_DV_ISPANILET = [[885, 1300], [1185, 1600], [1385, 1800], [1585, 2000], [1985, 2400]];
export const ENG_DV_NOJNITSA = [[395, 600], [595, 800], [795, 1000]];
export const ENG_DV_ZAMOK = [[700, 1150], [1150, 1500], [1350, 1800], [1850, 2100]];
export const ENG_DV_ZATSEP = 3;
export const ENG_DV_BLOKIRATOR = "(13) Blokirator Ruchki Na Rame (FORNAX)";
export const ENG_PETLYA_SAMOREZ = "3,9×38 YHB";
export const ENG_DV_PETLYA_SAMOREZ_SONI = 8;
export const ENG_KRISHKA_RANGLARI = ["Oq", "Bronza", "Seriy", "Tem Kor", "Mahagon", "Zol Dub"];

function _oraliq(mm, jadval) {
  for (const [dan, gacha] of jadval) if (mm.ge(dan) && mm.le(gacha)) return `${dan}-${gacha}`;
  return null;
}

export function eng_krishka_rangi(ruchka) {
  for (const rang of ENG_KRISHKA_RANGLARI) if (ruchka.includes(`(${rang})`)) return rang;
  return "Oq";
}

function _eng_dvaynoy(dvaynoylar, ruchka, r, toliq = null) {
  toliq = toliq || {};
  if (!dvaynoylar.length) return 0;
  const isp = new Map(), noj = new Map(), zam = new Map();
  let samorez = 0;
  for (const [en, boy] of dvaynoylar) {
    const b = boy.sub(D("4.9")).mul(10);
    const e = en.sub(D("4.9")).mul(10);
    const i = _oraliq(b, ENG_DV_ISPANILET), n = _oraliq(e, ENG_DV_NOJNITSA), z = _oraliq(b, ENG_DV_ZAMOK);
    if (i === null) throw new HisobXato(`Dvaynoy qoʻyib boʻlmaydi: tabaqa boʻyi ${b} mm — Fornax ispaniletlari 885–2400 mm`);
    if (n === null) throw new HisobXato(`Dvaynoy qoʻyib boʻlmaydi: tabaqa eni ${e} mm — Fornax nojnitsalari 395–1000 mm`);
    if (z === null) throw new HisobXato(`Dvaynoy qoʻyib boʻlmaydi: tabaqa boʻyi ${b} mm — Fornax oʻrta zamogʻi 700–2100 mm`);
    for (const [d, kk] of [[isp, i], [noj, n], [zam, z]]) minc(d, kk, 1);
    samorez += b.le(1225) ? 12 : 14;
  }
  const soni = dvaynoylar.length;
  r.qosh("Furnitura", get(toliq, "dv_komplekt") || ENG_DV_KOMPLEKT, soni, "komplekt");
  for (const [kk, n] of isp) r.qosh("Furnitura", `Ispanilet ${kk} (FORNAX)`, n, "dona");
  for (const [kk, n] of noj) r.qosh("Furnitura", `Komplekt Nojnits Rami I Stvorki ${kk} (FORNAX)`, n, "komplekt");
  for (const [kk, n] of zam) r.qosh("Furnitura", `Zamok Sredniy ${kk} (FORNAX)`, n, "dona");
  r.qosh("Furnitura", `Krishka Petlya (${eng_krishka_rangi(ruchka)}) (FORNAX)`, soni, "dona");
  r.qosh("Furnitura", get(toliq, "dv_blokirator") || ENG_DV_BLOKIRATOR, soni, "dona");
  r.qosh("Furnitura", ENG_PETLYA_SAMOREZ, ENG_DV_PETLYA_SAMOREZ_SONI * soni, "dona");
  return samorez;
}

export const ROTO_DV_ISPANILET = [[621, 800, 12], [801, 1200, 14], [1201, 1600, 14], [1601, 2000, 14], [2001, 2400, 14]];
export const ROTO_DV_ISPANILET_NOM = { 1201: "1200-1600" };
export const ROTO_DV_NOJNITSA = [[290, 410], [411, 600], [601, 800], [801, 1000]];
export const ROTO_DV_PETLYA_NOJ = { 290: "290-410", 411: "411-600", 601: "600-800", 801: "800-1400" };
export const ROTO_DV_KENG = [701, 950];
export const ROTO_DV_ZATSEP = 5;
export const ROTO_DV_DONA = ["Blokirator Na Rame (ROTO)", "Blokirator Na Stvorke (ROTO)", "Verhnyaya Petlya Na Rame (ROTO)",
  "Nijnaya Petlya Na Rame (ROTO)", "Nijnaya Petlya Na Stvorke (ROTO)", "Zamok Sredniy 600 (ROTO)",
  "Uglovaya Peredacha (Zam.Sred) (ROTO)"];
export const ROTO_KRISHKA_QISMLARI = ["Nakladka", "Nij. Rama", "Nij. Stvorka", "Verh. Bol.", "Verh. Mal."];
export const ROTO_KRISHKA_RANG = { Oq: "(01) {} (Oq)", Bronza: "(02) {} (Bronza)", Seriy: "(03) {} (Seriy)",
  Mahagon: "(04) {} (Mahagon)", "Tem Kor": "(04) {} (Mahagon)" };

export function roto_krishkalar(ruchka) {
  const shablon = get(ROTO_KRISHKA_RANG, eng_krishka_rangi(ruchka), ROTO_KRISHKA_RANG.Oq);
  return ROTO_KRISHKA_QISMLARI.map((q) => `NX Krishka Petlya ${shablon.replace("{}", q)} (ROTO)`);
}

function _eng_dvaynoy_roto(dvaynoylar, tomonlar, r, ruchka = "") {
  if (!dvaynoylar.length) return 0;
  let samorez = 0, zatsep = 0, katta = 0;
  dvaynoylar.forEach(([en, boy], i) => {
    const b = boy.sub(D("4.9")).mul(10);
    const e = en.sub(D("4.9")).mul(10);
    const isp = ROTO_DV_ISPANILET.find(([a, g]) => b.ge(a) && b.le(D(g).add(D("0.99")))) || null;
    const noj = ROTO_DV_NOJNITSA.find(([a, g]) => e.ge(a) && e.le(D(g).add(D("0.99")))) || null;
    if (isp === null) throw new HisobXato(`Dvaynoy qoʻyib boʻlmaydi: tabaqa boʻyi ${b} mm — Roto ispaniletlari 621–2400 mm`);
    if (noj === null) throw new HisobXato(`Dvaynoy qoʻyib boʻlmaydi: tabaqa eni ${e} mm — Roto nojnitsalari 290–1000 mm`);
    const [a, g, sam] = isp;
    const oraliq = get(ROTO_DV_ISPANILET_NOM, String(a), `${a}-${g}`);
    r.qosh("Furnitura", `Ispanilet ${oraliq} (ROTO)`, 1, "dona");
    const chap = (i < tomonlar.length ? tomonlar[i] : "chap") !== "ong";
    r.qosh("Furnitura", `Nojnitsi ${noj[0]}-${noj[1]} (ROTO)`, 1, "dona");
    r.qosh("Furnitura", `(13) Petlya Noj ${ROTO_DV_PETLYA_NOJ[noj[0]]} ${chap ? "Leviy" : "Praviy"} (ROTO)`, 1, "dona");
    r.qosh("Furnitura", `Povorotnaya Planka ${chap ? "Levaya" : "Pravaya"} (ROTO)`, 1, "dona");
    samorez += sam;
    zatsep += ROTO_DV_ZATSEP;
    const tayyor = en.sub(D("0.5")).mul(10);
    if (tayyor.ge(ROTO_DV_KENG[0]) && tayyor.le(ROTO_DV_KENG[1])) katta += 1;
  });
  const soni = dvaynoylar.length;
  for (const nom of ROTO_DV_DONA) r.qosh("Furnitura", nom, soni, "dona");
  r.qosh("Furnitura", "Uglovaya Peredacha (ROTO)", 2 * soni, "dona");
  for (const nom of roto_krishkalar(ruchka)) r.qosh("Furnitura", nom, soni, "dona");
  if (katta) {
    r.qosh("Furnitura", "Zamok Sredniy 400 (ROTO)", katta, "dona");
    r.qosh("Furnitura", "Zatsepka Bolshaya (ROTO)", 2 * katta, "dona");
  }
  r.qosh("Furnitura", "Zatsepka (ROTO)", zatsep, "dona");
  r.qosh("Furnitura", ENG_PETLYA_SAMOREZ, ENG_DV_PETLYA_SAMOREZ_SONI * soni, "dona");
  return samorez;
}

export const ENG_ESHIK_ZAMOKLAR = ["fornax", "roto", "gu"];
export const ENG_ESHIK_ZAMOK_NOM = { fornax: "FORNAX", roto: "ROTO", gu: "GU" };
export const ENG_ESHIK_ZAMOK_OLCHAM = [[1840, 1600, 3], [2070, 1800, 3], [2400, 2000, 4]];
export const ENG_ESHIK_ZATSEP = "Zatsepka 7000 (750sht) (Uz)";
export const ENG_ESHIK_RUCHKALAR = ["Ruchka Dvernaya PVH (Oq) (Uz)", "Ruchka Dvernaya PVH (2894) (Uz)",
  "Ruchka Dver (ROTO) (Oq) (Tr)", "Ruchka Dver (ROTO) (Bronza) (Tr)", "Ruchka Dver (ROTO) (Tem Kor) (Tr)"];
export const ENG_ESHIK_PETLYALAR = ["Petlya Dvernaya PVH (Oq) (40sht) (Uz)", "Petlya Dvernaya PVH (2894) (Uz)",
  "Petlya Dvernaya PVH (Zol Dub) (Uz)", "Petlya Dvernaya 3D (Oq) (Uz)", "Petlya Dver JOCKER (17.5mm) (Oq) (Uz)"];
export const ENG_ESHIK_PETLYA_SAMOREZ = ["4,2×45 YHB", 7];
export const ENG_SHPINGALET = "Shpingalet PVH (Oq) (Tr)";
export const ENG_SHTULP_KRISHKA = "Krishka Shtulp Dlya Adap 7000 (Oq) (Uz)";
export const ENG_SHTULP_SAMOREZ = ["4,8×60 YSB", 5];

export function eng_eshik_zamok(boy_kesish, tur) {
  const mm = D(boy_kesish).sub(D("0.5")).mul(10);
  for (const [gacha, olcham, zatsep] of ENG_ESHIK_ZAMOK_OLCHAM) {
    if (mm.le(gacha)) return [`Zamok Dvernoy (${ENG_ESHIK_ZAMOK_NOM[tur]}) ${olcham} (Tr)`, zatsep];
  }
  throw new HisobXato(`Eshik zamogʻi 2400 mm gacha: qanot ${mm} mm`);
}

function _eng_eshik(sn, tanlov, r, qoida_yoq, toliq = null) {
  toliq = toliq || {};
  const eshiklar = get(sn, "eshiklar") || [];
  if (!eshiklar.length) return 0;
  const qanotlar = (get(sn, "eshik_qanotlari", []) || []).map(([e, b]) => [Df(e), Df(b)]);
  r.qosh("Furnitura", get(tanlov, "eng_eshik_ruchka") || ENG_ESHIK_RUCHKALAR[0], eshiklar.length, "dona");
  const zamok = get(tanlov, "eng_eshik_zamok") || "fornax";
  if (!ENG_ESHIK_ZAMOKLAR.includes(zamok)) throw new HisobXato(`Eshik zamogʻi faqat ${ENG_ESHIK_ZAMOKLAR.join(", ")}: ${s(zamok)}`);
  let samorez = 0, zatsep = 0, j = 0;
  const kel = () => { if (j >= qanotlar.length) throw new Error("StopIteration"); return qanotlar[j++]; };
  for (const e of eshiklar) {
    const [, boy] = kel();
    for (let x = 0; x < e - 1; x++) kel();
    const [nom, z] = eng_eshik_zamok(boy, zamok);
    zatsep += z;
    r.qosh("Furnitura", nom, 1, "dona");
    samorez += 12;
  }
  r.qosh("Furnitura", get(toliq, "eshik_zatsep") || ENG_ESHIK_ZATSEP, zatsep, "dona");
  const petlya = pySum(qanotlar.map(([e, b]) => {
    const bb = b.sub(D("0.5")), ee = e.sub(D("0.5"));
    return bb.ge(200) && bb.le(235) && ee.ge(70) && ee.le(105) ? 4 : 3;
  }));
  r.qosh("Furnitura", get(tanlov, "eng_eshik_petlya") || ENG_ESHIK_PETLYALAR[0], petlya, "dona");
  r.qosh("Furnitura", ENG_ESHIK_PETLYA_SAMOREZ[0], ENG_ESHIK_PETLYA_SAMOREZ[1] * petlya, "dona");
  const passiv = eshiklar.filter((e) => e === 2).length;
  if (passiv) {
    r.qosh("Furnitura", ENG_SHPINGALET, 2 * passiv, "dona");
    samorez += 4 * passiv;
    r.qosh("Aksessuar", get(toliq, "shtulp_krishka") || ENG_SHTULP_KRISHKA, 2 * passiv, "dona");
    r.qosh("Aksessuar", ENG_SHTULP_SAMOREZ[0], ENG_SHTULP_SAMOREZ[1] * passiv, "dona");
  }
  return samorez;
}

export function eng_ispanilet(boy_kesish, mexanizm, jadval = null) {
  const mm = D(boy_kesish).sub(D("0.5")).sub(D(2).mul(ENG_QULOQ)).mul(10);
  for (const [dan, gacha, kod, zatsep, samorez] of req(jadval || ENG_ISPANILET, mexanizm)) {
    if (mm.ge(dan) && mm.le(D(gacha).add(D("0.99")))) return [kod, zatsep, samorez];
  }
  throw new HisobXato(`${pyTitle(mexanizm)} ispaniletiga mos oʻlcham yoʻq: tabaqa ${s(boy_kesish)} sm (${mm} mm)`);
}

function _eng_furnitura(sn, tanlov, r, pvx = null) {
  const boylar = (get(sn, "rom_tabaqa_boylari", []) || []).map((b) => Df(b));
  const fortochkalar = (get(sn, "fortochkalar", []) || []).map((f) => Df(f[0]));
  const fort_boylar = (get(sn, "fortochkalar", []) || []).map((f) => Df(f[1]));
  const dvaynoylar = (get(sn, "dvaynoylar", []) || []).map(([e, b]) => [Df(e), Df(b)]);
  if (!boylar.length && !fortochkalar.length && !dvaynoylar.length) return 0;
  const mexanizm = truthy(pvx) ? "fornax" : get(tanlov, "eng_mexanizm") || "fornax";
  if (!has(ENG_ISPANILET, mexanizm)) throw new HisobXato(`Mexanizm faqat fornax yoki roto: ${s(mexanizm)}`);
  const petlya = get(tanlov, "eng_petlya") || "prostoe";
  if (petlya !== "prostoe" && petlya !== "100") throw new HisobXato(`Petlya faqat prostoe yoki 100: ${s(petlya)}`);
  const soni = boylar.length;
  const ruchka = get(tanlov, "eng_ruchka") || ENG_RUCHKALAR[0];
  r.qosh("Furnitura", ruchka, soni + fortochkalar.length + dvaynoylar.length, "dona");
  const f9 = truthy(pvx) && s(get(pvx, "fornax")) === "9";
  let samorez = mexanizm === "fornax" ? _eng_dvaynoy(dvaynoylar, ruchka, r, get(pvx || {}, "toliq"))
    : _eng_dvaynoy_roto(dvaynoylar, get(sn, "dvaynoy_tomonlari") || [], r, ruchka);
  if (!soni) { /* */ } else if (petlya === "prostoe") {
    r.qosh("Furnitura", f9 ? ENG_PETLYA_PROSTOE_9 : ENG_PETLYA_PROSTOE, soni, "komplekt");
    samorez += ENG_PROSTOE_SAMOREZ[1] * soni;
    const framuj = boylar.filter((b) => b.gt(100)).length;
    if (framuj) r.qosh("Furnitura", f9 ? ENG_FRAMUGA_PETLYA_9 : ENG_FRAMUGA_PETLYA, framuj, "komplekt");
    r.qosh("Furnitura", ENG_PETLYA_SAMOREZ, ENG_PROSTOE_SAMOREZ[0] * soni + ENG_FRAMUGA_PETLYA_SAMOREZ * framuj, "dona");
  } else {
    const p100 = pySum(boylar.map((b) => (b.gt(100) ? 3 : 2)));
    r.qosh("Furnitura", get(ENG_PETLYA_100, get(tanlov, "rang"), ENG_PETLYA_100.Laminatsiya), p100, "dona");
    r.qosh("Furnitura", ENG_PETLYA_SAMOREZ, ENG_PETLYA_100_SAMOREZ * p100, "dona");
  }
  if (fortochkalar.length) {
    let fp = get(tanlov, "eng_fortochka_petlya") || "ogranichitel";
    if (fp === "komplekt") fp = "ogranichitel";
    const og = get(tanlov, "eng_ogranichitel") || "Uz";
    if ((fp !== "ogranichitel" && fp !== "100") || !has(ENG_OGRANICHITEL, og)) throw new HisobXato(`Fortochka petlyasi notoʻgʻri: ${s(fp)} / ${s(og)}`);
    if (fp === "100") {
      r.qosh("Furnitura", get(ENG_OGRANICHITEL_ALDOKS, get(tanlov, "rang"), ENG_OGRANICHITEL_ALDOKS.Laminatsiya), fortochkalar.length, "dona");
      samorez += ENG_OGRANICHITEL_ALDOKS_SAMOREZ * fortochkalar.length;
    } else {
      for (const b of fort_boylar) r.qosh("Furnitura", eng_ogranichitel(og, b), 1, "dona");
      samorez += ENG_OGRANICHITEL_SAMOREZ * fort_boylar.length;
    }
    if (fp === "100") {
      r.qosh("Furnitura", get(ENG_PETLYA_100, get(tanlov, "rang"), ENG_PETLYA_100.Laminatsiya), 2 * fortochkalar.length, "dona");
      r.qosh("Furnitura", ENG_PETLYA_SAMOREZ, ENG_PETLYA_100_SAMOREZ * 2 * fortochkalar.length, "dona");
    }
  }
  const isp = new Map();
  let zatsep = 0;
  for (const [o, jadval] of [...boylar.map((b) => [b, null]), ...fortochkalar.map((e) => [e, ENG_ISPANILET_FORT])]) {
    const [kod, z, sam] = eng_ispanilet(o, mexanizm, jadval);
    const nom = mexanizm === "fornax" ? eng_privod(D(o).sub(D("4.9")).mul(10)) : `${ENG_ISPANILET_NOMI[mexanizm]} ${kod}`;
    minc(isp, nom, 1);
    zatsep += z;
    samorez += sam;
  }
  for (const [nom, n] of isp) r.qosh("Furnitura", nom, n, "dona");
  if (mexanizm === "fornax") zatsep += ENG_DV_ZATSEP * dvaynoylar.length;
  if (zatsep) r.qosh("Furnitura", f9 ? ENG_ZATSEP_9 : ENG_ZATSEP[mexanizm], zatsep, "dona");
  return samorez;
}

function _termo_rezina(sn, r, ser) {
  const jami = new Map([["EPDM Rezina Ю", Df(sn.oyna_rezinasi)]]);
  for (const x of get(ser, "rezina") || []) {
    const asos = Df(req(x, "joy") === "qanot" ? sn.markaziy_rezina : sn.oyna_rezinasi);
    jami.set(x.nom, (jami.get(x.nom) || D(0)).add(asos.mul(D(req(x, "koef")))));
  }
  for (const [nom, sm] of jami) if (!sm.isZero) r.qosh("Rezina", nom, sm.div(100), "m");
}

function _termo_aksessuar(sn, narxlar, r, ser) {
  const rama = yig(sn.ramalar), tabaqa = yig(sn.tabaqalar);
  const sanoq = { rama, rama_burchak: 4 * rama, qanot: tabaqa, qanot_burchak: 4 * tabaqa };
  const jami = new Map();
  for (const x of get(ser, "soedinitel") || []) minc(jami, x.nom, req(sanoq, req(x, "har")) * x.soni);
  for (const [nom, soni] of jami) if (soni) r.qosh("Aksessuar", nom, soni, "dona");
  r.qosh("Aksessuar", "A10-001", 4 * rama, "dona");
  if (tabaqa) {
    r.qosh("Aksessuar", "A10-002", 4 * tabaqa, "dona");
    r.qosh("Aksessuar", "A10-003", 4 * tabaqa, "dona");
  }
  const burchak = 4 * (rama + tabaqa);
  const kley_g = D(burchak * K188_BURCHAKKA_G);
  r.summa_bilan("Aksessuar", "K188 kley", kley_g, "g", kley_g.mul(D(req(narxlar, "k188_tuba_narx"))).div(D(req(narxlar, "k188_tuba_g"))), "K188");
  if (sn.impost_soni) {
    const soedinitel = 4 * sn.impost_soni;
    r.qosh("Aksessuar", "01.553", soedinitel, "dona", "Soedinitel Urta 19 ugl", 4);
    r.qosh("Aksessuar", SOEDINITEL_SAMOREZ, soedinitel * 2, "dona");
  }
  if (sn.tabaqa_oyna_soni) r.qosh("Aksessuar", "Takos Regulirovichniy (24mm)", sn.tabaqa_oyna_soni * 2, "dona");
  if (sn.gluxoy_oyna_soni) r.qosh("Aksessuar", "CT 203", sn.gluxoy_oyna_soni * 2, "dona");
}

const dmin = (arr) => arr.reduce((m, x) => (x.lt(m) ? x : m));

function _rom_furnitura(sn, tanlov, r) {
  const boylar = (get(sn, "rom_tabaqa_boylari", []) || []).map((b) => Df(b));
  if (!boylar.length) return;
  const soni = boylar.length;
  r.qosh("Furnitura", get(tanlov, "rom_ruchka", ROM_RUCHKA), soni, "dona");
  r.qosh("Furnitura", ROM_KONNEKTOR, soni, "dona");
  r.qosh("Furnitura", ZATSEP, pySum(boylar.map((b) => (b.gt(150) && b.le(210) ? 3 : 2))), "dona");
  r.qosh("Furnitura", ROM_PETLYA, pySum(boylar.map((b) => (b.ge(90) ? 3 : 2))), "dona");
  if (boylar.some((b) => b.le(TIJ_AYIRMA))) throw new HisobXato(`Rom tabaqasi juda past, poliamid tij sigʻmaydi: ${dmin(boylar)} sm`);
  r.qosh("Furnitura", ROM_TIJ, pySum(boylar.map((b) => b.sub(TIJ_AYIRMA))).div(100), "m");
}

function _fortochka_furnitura(sn, tanlov, r) {
  const f = (get(sn, "fortochkalar", []) || []).map(([e, b, ru]) => [Df(e), Df(b), truthy(ru)]);
  if (!f.length) return;
  r.qosh("Furnitura", ROM_PETLYA, pySum(f.map(([e]) => (e.gt(FORTOCHKA_PETLYA_EN) ? 3 : 2))), "dona");
  for (const kalit of ["kichik", "katta"]) {
    const n = f.filter(([, b]) => b.le(60) === (kalit === "kichik")).length;
    if (n) r.qosh("Furnitura", OGRANICHITEL[kalit], n, "dona");
  }
  const ruchkali = f.filter(([, , ru]) => ru).length;
  if (f.length - ruchkali) r.qosh("Furnitura", CHIT_CHIT, f.length - ruchkali, "dona");
  if (ruchkali) {
    r.qosh("Furnitura", get(tanlov, "rom_ruchka", ROM_RUCHKA), ruchkali, "dona");
    r.qosh("Furnitura", ROM_KONNEKTOR, ruchkali, "dona");
    r.qosh("Furnitura", FORTOCHKA_ZATSEP, ruchkali * 2, "dona");
    const enlar = f.filter(([, , ru]) => ru).map(([e]) => e);
    if (enlar.some((e) => e.le(TIJ_AYIRMA))) throw new HisobXato(`Fortochka juda tor, poliamid tij sigʻmaydi: ${dmin(enlar)} sm`);
    r.qosh("Furnitura", ROM_TIJ, pySum(enlar.map((e) => e.sub(TIJ_AYIRMA))).div(100), "m");
  }
}

function _dvaynoy_furnitura(sn, r) {
  const tabaqalar = (get(sn, "dvaynoylar", []) || []).map(([e, b]) => [Df(e), Df(b)]);
  if (!tabaqalar.length) return;
  for (const [en, boy] of tabaqalar) {
    if (en.lt(DVAYNOY_EN_MIN)) throw new HisobXato(`Dvaynoy qoʻyib boʻlmaydi: tabaqa eni ${en} sm — Master furniturasida eng kalta nojnitsa ${DVAYNOY_EN_MIN} sm dan`);
    if (en.gt(DVAYNOY_EN_MAX)) throw new HisobXato(`Dvaynoy qoʻyib boʻlmaydi: tabaqa eni ${en} sm — ${DVAYNOY_EN_MAX} sm dan keng tabaqaga Master qoʻshimcha detal (3420F.31 + 3400.35) talab qiladi, dasturda yoʻq`);
    if (boy.lt(DVAYNOY_BOY_MIN)) throw new HisobXato(`Dvaynoy qoʻyib boʻlmaydi: tabaqa boʻyi ${boy} sm — Master jadvali ${DVAYNOY_BOY_MIN} sm dan boshlanadi`);
    if (boy.gt(DVAYNOY_BOY_MAX)) throw new HisobXato(`Dvaynoy qoʻyib boʻlmaydi: tabaqa boʻyi ${boy} sm — Master jadvali ${DVAYNOY_BOY_MAX} sm gacha`);
  }
  const soni = tabaqalar.length;
  r.qosh("Furnitura", DVAYNOY_RUCHKA, soni, "dona");
  r.qosh("Furnitura", DVAYNOY_MEXANIZM, soni, "dona");
  const sredniy = tabaqalar.filter(([en]) => en.le(NOJNITSA_CHEGARA)).length;
  if (sredniy) r.qosh("Furnitura", NOJNITSA_SREDNIY, sredniy, "dona");
  if (soni - sredniy) r.qosh("Furnitura", NOJNITSA_DLINNIY, soni - sredniy, "dona");
  const prijim = tabaqalar.filter(([, b]) => b.gt(DVAYNOY_PRIJIM_BOY)).length;
  if (prijim) r.qosh("Furnitura", DVAYNOY_PRIJIM, prijim, "dona");
  const baland = tabaqalar.filter(([, b]) => b.gt(DVAYNOY_BALAND_BOY)).length;
  r.qosh("Furnitura", ZATSEP, tabaqalar.length * 3 + prijim + baland, "dona");
  let tij = D(0);
  for (const [en, boy] of tabaqalar) {
    if (en.le(TIJ_AYIRMA)) throw new HisobXato(`Dvaynoy tabaqa juda tor, poliamid tij sigʻmaydi: ${en} sm`);
    tij = tij.add(boy.sub(10).add(en.sub(TIJ_AYIRMA)));
    if (boy.gt(DVAYNOY_PRIJIM_BOY)) tij = tij.add(boy.sub(10).div(2));
    if (boy.gt(DVAYNOY_BALAND_BOY)) tij = tij.add(boy.div(2).sub(40));
  }
  r.qosh("Furnitura", ROM_TIJ, tij.div(100), "m");
}

export function tabaqa_petlya(seriya, tur, en, boy) {
  en = Df(en); boy = Df(boy);
  if (seriya === ALDOKS.nomi) {
    if (tur === "eshik") return _ald_eshik_petlya(boy);
    if (tur === "rom") return _ald_petlya(boy);
    if (tur === "fortochka") return _ald_petlya(en);
    return null;
  }
  if (seriya === ENGELBERG.nomi || PVX_MALUMOT.has(seriya)) {
    if (tur === "eshik") {
      const bb = boy.sub(D("0.5")), ee = en.sub(D("0.5"));
      return bb.ge(200) && bb.le(235) && ee.ge(70) && ee.le(105) ? 4 : 3;
    }
    return null;
  }
  if (tur === "eshik") return boy.gt(PETLYA_CHEGARA) ? 4 : 3;
  if (tur === "rom") return boy.ge(90) ? 3 : 2;
  if (tur === "fortochka") return en.gt(FORTOCHKA_PETLYA_EN) ? 3 : 2;
  return null;
}

function _furnitura(sn, tanlov, r) {
  const eshiklar = sn.eshiklar;
  if (!eshiklar.length) return;
  const soni = eshiklar.length;
  r.qosh("Furnitura", _kerak(tanlov, "ruchka", "Ruchka"), soni, "dona");
  r.qosh("Furnitura", _kerak(tanlov, "zamok", "Zamok"), soni, "dona");
  if (!truthy(get(tanlov, "yangi_akfa_zamok"))) {
    r.qosh("Furnitura", "Serdtsevina 101 mm (DWG)", soni, "dona");
    r.qosh("Furnitura", ZATSEP, soni * 2, "dona");
  }
  const petlya = get(tanlov, "petlya", ASOSIY_PETLYA);
  const petlya_soni = pySum(sn.tabaqa_boylari.map((b) => (b > PETLYA_CHEGARA ? 4 : 3)));
  r.qosh("Furnitura", petlya, petlya_soni, "dona");
  const passiv = eshiklar.filter((e) => e === 2).length;
  if (passiv) {
    r.qosh("Furnitura", "BKT70 EPD001", passiv, "juft");
    r.qosh("Furnitura", "A4202", passiv * 2, "dona");
    r.qosh("Furnitura", get(tanlov, "shpingalet", ASOSIY_SHPINGALET), passiv * 2, "dona");
  }
  const boylar = sn.tabaqa_boylari;
  let j = 0;
  const kel = () => { if (j >= boylar.length) throw new Error("StopIteration"); return boylar[j++]; };
  const ayirma = get(TIJ_AYIRMA_ESHIK, req(tanlov, "ruchka"), TIJ_AYIRMA);
  let tij = D(0);
  for (const e of eshiklar) {
    const boy = Df(kel());
    for (let x = 0; x < e - 1; x++) kel();
    tij = tij.add(boy.sub(ayirma));
  }
  r.qosh("Furnitura", ROM_TIJ, tij.div(100), "m");
}

// ---------- Aldoks ----------
export const ALD_REZINA_YU = "EPDM Rezina Ю";
export const ALD_REZINA_QISHKI = "Rezina Profil P (Bosma) (Qishki)";
export const ALD_REZINA_BOSMA = "Rezina EPDM (Champ 01.18.30)";
export const ALD_CHOVUSH = "Soedinitel Chovush (4sm) (300sht) (Uz)";
export const ALD_BURCHAK_SAMOREZ = 8;
export const ALD_BOLSHOY = "Soedinitel (Bolshoy) (15sht) (Uz)";
export const ALD_IMPOST_SAMOREZ = 7;
export const ALD_RUCHKA = { Oq: "Ruchka DELFIN (Oq) (120sht) (Uz)", "*": "(9005) Ruchka DELFIN (Uz)" };
export const ALD_PETLYA = "Petlya Aldoks (Oq) (Uz)";
export const ALD_PETLYA_SAMOREZ = ["4,8×19 YSBM", 4];
export const ALD_TIJ = "640/639 Tij (Komplekt) (Oq) (Adt)";
export const ALD_TIJ_HIVICH = D(6);
export const ALD_ZAKLEPKA = ["Zaklepka 4×12", 3];
export const ALD_ZATSEP = { Oq: "Otvetniy Plast. (Oq) (200sht) (Uz)", "*": "Otvetniy Plast. (9005) (200sht) (Uz)" };
export const ALD_ZATSEP_SAMOREZ = ["3,9×19 YHBM", 4];
export const ALD_PETLYA_CHEGARA = D(200);
export const ALD_OGRANICHITEL = { Oq: "Ogranichitel (Oq) (500sht) (Uz)", 9005: "(9005) Ogranichitel (Uz)", SW306G: "(SW306G) Ogranichitel (Uz)" };
export const ALD_CHIT = { Oq: "Chit-Chit (Oq) (500sht) (Uz)", 9005: "(9005) Chit-Chit (Uz)", SW306G: "(SW306G) Chit-Chit (New) (Uz)" };

function _ald_petlya(tomon) { return Df(tomon).le(ALD_PETLYA_CHEGARA) ? 2 : 3; }
export const ALD_TUR = {
  Aldoks: { chovush: ALD_CHOVUSH, bolshoy: ALD_BOLSHOY, tij: ALD_TIJ, balkon_chovush: "190 Balkon Chovush (Nekr) (Adt) Metr", balkon: ["185", "198"] },
};
export const ALD_ESHIK_ZAMOKLAR = ["Zamok S Tsilindrom 153/23/35 (Tr)", "Zamok S Tsilindrom 153/23/25 (Tr)",
  "Zamok S Tsilindrom 153/23/35 Rolik (DWG) (Tr)", "Zamok S Tsilindrom 153/23/25 Rolik (DWG) (Tr)"];
export const ALD_ESHIK_RUCHKALAR = ["Comfort 1077", "Stublina 1177", "Hi-Tech", "Fornax"];
export const ALD_RUCHKA_NOMI = {
  "Comfort 1077": { Oq: "Ruchka Dvernaya COMFORT (1077.85.28) (Oq) (Uz)", 9005: "Ruchka Dvernaya COMFORT (1077.85.28) (9005) (Uz)",
    SW306G: "Ruchka Dvernaya COMFORT (1077.85.28) (SW306G) (Uz)" },
  "Stublina 1177": { Oq: "Ruchka Dver (1177.85.28) (Oq) (Uz)", SW306G: "Ruchka Dver (1177.85.28) (SW306G) (Uz)" },
  "Hi-Tech": { Oq: "Ruchka Dvernaya Hi-Tech (28mm) (Oq) (Uz)" },
  Fornax: { Oq: "Ruchka Dvernaya FORNAX (Oq) (Tr)" },
};
export const ALD_OTVETKA = { Oq: "Otvetka 153 (Oq) (500sht) (Uz)", 9005: "(9005) Otvetka 153 (Uz)", SW306G: "(SW306G) Otvetka 153 (Uz)" };
export const ALD_ESHIK_PETLYALAR = ["rom", "dvernaya"];
export const ALD_DVERNAYA = { Oq: "Petlya Dvernaya Alyumin. (Oq) (Uz)", 9005: "(9005) Petlya Dvernaya Alyumin (Uz)", SW306G: "(SW306G) Petlya Dvernaya Alyumin (Uz)" };
export const ALD_SHPINGALET = { Oq: "Shpingalet ALD (Oq) (300sht) (Uz)", 9005: "(9005) Shpingalet ALD (Uz)", SW306G: "(SW306G) Shpingalet ALD (Uz)" };
export const ALD_ESHIK_PETLYA_CHEGARA = D(255);

function _ald_eshik_petlya(boy) { return Df(boy).le(ALD_ESHIK_PETLYA_CHEGARA) ? 3 : 4; }
export const ALD_BALKON_CHOVUSH = "190 Balkon Chovush (Nekr) (Adt) Metr";

function _ald_rang(rang) { return get({ Oq: "Oq", Laminatsiya: "9005" }, rang, "SW306G"); }

function _ald_eshik(sn, tanlov, rang, r) {
  const eshiklar = get(sn, "eshiklar") || [];
  if (!eshiklar.length) return;
  const qanotlar = (get(sn, "eshik_qanotlari", []) || []).map(([e, b]) => [Df(e), Df(b)]);
  const rk = _ald_rang(rang);
  const zamok = get(tanlov, "ald_eshik_zamok") || ALD_ESHIK_ZAMOKLAR[get(tanlov, "eshik_tur") === "yengil" ? 1 : 0];
  if (!ALD_ESHIK_ZAMOKLAR.includes(zamok)) throw new HisobXato(`Aldoks eshik zamogʻi notoʻgʻri: ${s(zamok)}`);
  const ruchka = get(tanlov, "ald_eshik_ruchka") || ALD_ESHIK_RUCHKALAR[0];
  if (!has(ALD_RUCHKA_NOMI, ruchka)) throw new HisobXato(`Aldoks eshik ruchkasi notoʻgʻri: ${s(ruchka)}`);
  const n = eshiklar.length;
  const nomlar = ALD_RUCHKA_NOMI[ruchka];
  r.qosh("Furnitura", get(nomlar, rk) || nomlar.Oq, n, "dona");
  r.qosh("Furnitura", zamok, n, "dona");
  r.qosh("Furnitura", ALD_OTVETKA[rk], n, "dona");
  let samorez = 2 * n;
  r.qosh("Furnitura", "Zaklepka 4×12", 6 * n, "dona");
  const petlya_tur = get(tanlov, "ald_eshik_petlya") || "rom";
  if (!ALD_ESHIK_PETLYALAR.includes(petlya_tur)) throw new HisobXato(`Aldoks eshik petlyasi faqat rom yoki dvernaya: ${s(petlya_tur)}`);
  const petlya = pySum(qanotlar.map(([, b]) => _ald_eshik_petlya(b)));
  const pr = petlya_tur === "rom" ? "Oq" : rk;
  r.qosh("Furnitura", petlya_tur === "rom" ? ALD_PETLYA : ALD_DVERNAYA[pr], petlya, "dona");
  r.qosh("Furnitura", ALD_PETLYA_SAMOREZ[0], petlya * ALD_PETLYA_SAMOREZ[1], "dona");
  const passiv = eshiklar.filter((e) => e === 2).length;
  if (passiv) {
    r.qosh("Furnitura", ALD_SHPINGALET[pr], 2 * passiv, "dona");
    samorez += 6 * passiv;
    r.qosh("Aksessuar", "4,8×60 YSB", 3 * passiv, "dona");
  }
  r.qosh("Furnitura", "3,9×19 YHBM", samorez, "dona");
}

function _ald_hisobot(sn, rang, r, tanlov = null, seriya = "Aldoks") {
  const t = ALD_TUR[seriya];
  const fort = get(sn, "fortochkalar") || [];
  const qanot = [...(get(sn, "rom_qanotlari") || []), ...(get(sn, "eshik_qanotlari") || []), ...fort.map(([e, b]) => [e, b])];
  const perimetr = pySum(qanot.map(([e, b]) => D(2).mul(Df(e).add(Df(b)))), D(0)).div(100);
  const oyna = Df(sn.oyna_rezinasi).div(100);
  const yu = oyna.sub(Df(get(sn, "oyna_rezinasi_yu_yoq", 0)).div(100));  // 10 mm bir qavatli oynaga Ю yoʻq (2026-11-30)
  if (!yu.isZero || !get(sn, "oyna_rezinasi_yu_yoq")) r.qosh("Rezina", ALD_REZINA_YU, yu, "m");  // eski natija: oynasiz ham 0 m qator
  r.qosh("Rezina", ALD_REZINA_QISHKI, oyna, "m");
  if (!perimetr.isZero) r.qosh("Rezina", ALD_REZINA_BOSMA, perimetr.mul(2), "m");
  const balkon = 4 * pySum(pyItems(sn.tabaqalar).filter(([p]) => t.balkon.includes(p)).map(([, v]) => v));
  if (balkon) r.qosh("Aksessuar", t.balkon_chovush, D(balkon).mul(D("4.2")).div(100), "m");
  let burchak = 4 * (yig(sn.ramalar) + pySum(pyItems(sn.tabaqalar).filter(([p]) => !t.balkon.includes(p)).map(([, v]) => v)));
  burchak += 2 * get(sn, "segment_ramalar", 0);
  let samorez = (burchak + balkon) * ALD_BURCHAK_SAMOREZ;
  r.qosh("Aksessuar", t.chovush, burchak, "dona");
  if (sn.impost_soni || get(sn, "impost_uchi")) {
    const uch = 2 * sn.impost_soni + get(sn, "impost_uchi", 0);
    r.qosh("Aksessuar", t.bolshoy, uch, "dona");
    samorez += uch * ALD_IMPOST_SAMOREZ;
  }
  r.qosh("Aksessuar", ARMATURA_SAMOREZ, samorez, "dona");
  if (sn.gluxoy_oyna_soni) r.qosh("Aksessuar", "CT 203", sn.gluxoy_oyna_soni * 2, "dona");
  _ald_eshik(sn, tanlov || {}, rang, r);
  const qanotlar = get(sn, "rom_qanotlari") || [];
  const rk = rang === "Oq" ? "Oq" : "*";
  const fr = _ald_rang(rang);
  const ruchkali = fort.filter(([, , ru]) => truthy(ru)).map(([e, b]) => [e, b]);
  const chit = fort.length - ruchkali.length;
  if (fort.length) {
    r.qosh("Furnitura", ALD_OGRANICHITEL[fr], fort.length, "dona");
    if (chit) r.qosh("Furnitura", ALD_CHIT[fr], chit, "dona");
  }
  const samorez_19 = (fort.length + chit) * ALD_ZATSEP_SAMOREZ[1];
  if (!qanotlar.length && !fort.length) return;
  const petlya = pySum(qanotlar.map(([, b]) => _ald_petlya(b))) + pySum(fort.map(([e]) => _ald_petlya(e)));
  r.qosh("Furnitura", ALD_PETLYA, petlya, "dona");
  r.qosh("Furnitura", ALD_PETLYA_SAMOREZ[0], petlya * ALD_PETLYA_SAMOREZ[1], "dona");
  const soni = qanotlar.length + ruchkali.length;
  if (!soni) { r.qosh("Furnitura", ALD_ZATSEP_SAMOREZ[0], samorez_19, "dona"); return; }
  r.qosh("Furnitura", ALD_RUCHKA[rk], soni, "dona");
  const tij = pySum(qanotlar.map(([, b]) => Df(b).sub(TIJ_AYIRMA)), D(0)).add(pySum(ruchkali.map(([e]) => Df(e).sub(TIJ_AYIRMA)), D(0))).div(100);
  r.qosh("Furnitura", t.tij, tij, "m");
  r.qosh("Furnitura", ALD_ZAKLEPKA[0], soni * ALD_ZAKLEPKA[1], "dona");
  r.qosh("Furnitura", ALD_ZATSEP[rk], soni * 2, "dona");
  r.qosh("Furnitura", ALD_ZATSEP_SAMOREZ[0], samorez_19 + soni * 2 * ALD_ZATSEP_SAMOREZ[1], "dona");
}

function _eshik_bor(b) {
  if (!b || typeof b !== "object" || Array.isArray(b)) return false;
  return get(b, "tur") === "eshik" || (get(b, "bolaklar") || []).some((x) => _eshik_bor(x));
}

export function hisobot(k, narxlar) {
  const tanlov = get(k, "tanlov", {});
  const rang = _kerak(tanlov, "rang", "Rang");
  const oyna_turi = _kerak(tanlov, "oyna_turi", "Oyna turi");
  const kurs = D(_kerak(tanlov, "kurs", "Kurs"));
  const n = hisobla(k);
  const sn = n.sanoq;
  const r = new Royxat(req(narxlar, "narx"));

  _profillar(n, rang, narxlar, r, get(tanlov, "rang_nomi"));
  if (has(ALD_TUR, n.seriya)) _ald_hisobot(sn, rang, r, tanlov, n.seriya);
  else if ((n.seriya ?? "Termo 70") === "Termo 70") {
    _rezina(sn, r);
    _aksessuar(sn, narxlar, r, tanlov);
    _furnitura(sn, tanlov, r);
    _rom_furnitura(sn, tanlov, r);
    _dvaynoy_furnitura(sn, r);
    _fortochka_furnitura(sn, tanlov, r);
  } else if (TERMO_MALUMOT.has(n.seriya)) {
    _rom_furnitura(sn, tanlov, r);
    _termo_rezina(sn, r, TERMO_MALUMOT.get(n.seriya));
    _termo_aksessuar(sn, narxlar, r, TERMO_MALUMOT.get(n.seriya));
  } else {
    const markaziy = Df(sn.markaziy_rezina).div(100);
    if (!markaziy.isZero) r.qosh("Rezina", REZINA_QANOT, markaziy, "m");
    r.qosh("Rezina", REZINA_CHET, markaziy.mul(2).add(Df(sn.oyna_rezinasi).div(100)), "m");
    const pvx = PVX_MALUMOT.get(n.seriya) || null;
    _eng_aksessuar(sn, k, r, pvx);
    const samorez = _eng_furnitura(sn, tanlov, r, pvx) + _eng_eshik(sn, tanlov, r, n.qoida_yoq, get(pvx || {}, "toliq"));
    if (samorez) r.qosh("Furnitura", ENG_ISPANILET_SAMOREZ, samorez, "dona");
  }
  if (get(sn, "armatura_samorez")) r.qosh("Aksessuar", ARMATURA_SAMOREZ, sn.armatura_samorez, "dona");

  const qalinlik = String(get(sn, "oyna_turkum") || oyna_qalinligi(k));
  let turlar = new Map();
  for (const o of n.oynalar) {
    const t = get(o, "tur") || oyna_kalit(oyna_turi);
    turlar.set(t, (turlar.get(t) || D(0)).add(Df(o.en).mul(Df(o.boy)).mul(o.soni).div(10000)));
  }
  if (turlar.size <= 1) turlar = new Map([[turlar.size ? [...turlar.keys()][0] : oyna_kalit(oyna_turi), Df(n.oyna_m2)]]);
  const stek = req(narxlar, "steklopaket_m2");
  for (const [t, m2] of turlar) {
    if (oyna_tarkibi(t)) {  // yangi yozuv (2026-11-30): oynalar + paket xizmati, soʻm / m²
      const som = oyna_som(narxlar, t);
      if (som === null) n.ogohlantirishlar.push(`Oyna narxi yoʻq: ${t} — Oynalar boʻlimida kiriting`);
      r.summa_bilan("Oyna", `Oyna ${t}`, m2, "m²", som === null ? null : m2.mul(D(som)).div(kurs), `Oyna ${t}`);
      r.qatorlar.at(-1).oyna_turi = t;
      continue;
    }
    if (!has(stek, t)) n.ogohlantirishlar.push(`Oyna turi "${s(t)}" narxlar roʻyxatida yoʻq — boshqasini tanlang`);
    const m2_narx = get(get(stek, t, {}), qalinlik);
    r.summa_bilan("Oyna", `Steklopaket ${s(t)} ${qalinlik} mm`, m2, "m²", m2_narx === null || m2_narx === undefined ? null : m2.mul(D(m2_narx)),
      `Steklopaket ${s(t)} ${qalinlik} mm`);
    r.qatorlar.at(-1).oyna_turi = t;
    if (get(sn, "oyna_turkum")) r.qatorlar.at(-1).qalinlik = parseInt(qalinlik, 10);
  }
  if (get(sn, "arka_metr")) {
    const egish = get(ARKA_EGISH_SERIYA, n.seriya ?? "Termo 70", ARKA_EGISH_PVX);
    r.qosh("Arka", egish, Df(sn.arka_metr), "m");
  }
  if (get(sn, "lapsha_samorez")) {
    const dona = D(sn.lapsha_samorez);
    const som = get(r.narx, LAPSHA_SAMOREZ);
    r.summa_bilan("Aksessuar", LAPSHA_SAMOREZ, dona, "dona", som === null || som === undefined ? null : dona.mul(D(som)).div(kurs), LAPSHA_SAMOREZ);
  }
  if (get(sn, "arka_oyna_m2")) {
    const m2 = Df(sn.arka_oyna_m2);
    const som = get(r.narx, ARKA_OYNA);
    r.summa_bilan("Arka", ARKA_OYNA, m2, "m²", som === null || som === undefined ? null : m2.mul(D(som)).div(kurs), ARKA_OYNA);
  }
  const pod = !_eshik_bor(get(k, "bolak")) ? get(tanlov, "podokonnik") : null;
  if (truthy(pod)) {
    if (!PODOKONNIK_ENLARI.includes(pyInt(pod))) throw new HisobXato(`Podokonnik eni ${s(pod)} sm boʻlmaydi: ${PODOKONNIK_ENLARI.join(", ")}`);
    const metr = D(req(k, "L")).add(PODOKONNIK_ZAPAS).div(100);
    r.qosh("Podokonnik", `Podokonnik ${pyInt(pod)} | ${s(rang)}`, metr, "m");
    r.qosh("Podokonnik", PODOKONNIK_KRISHKA, 2, "dona");
  }
  if (truthy(get(tanlov, "montaj"))) {
    r.qosh("Montaj", "MK 01", Df(sn.rama_perimetri).div(100).mul(PENA_METRGA), "ballon");
    if (get(sn, "medved_samorez")) {
      const dona = D(sn.medved_samorez);
      const som = get(r.narx, MEDVED_SAMOREZ);
      r.summa_bilan("Montaj", MEDVED_SAMOREZ, dona, "dona", som === null || som === undefined ? null : dona.mul(D(som)).div(kurs), MEDVED_SAMOREZ);
    }
  }
  return { n, rang, oyna_turi, qalinlik, qatorlar: r.qatorlar, narx_yoq: r.narx_yoq, jami_usd: _pul(r.jami), jami_som: _pul(r.jami.mul(kurs)), L: k.L, H: k.H };
}

// narxlar.json (Python narxlarni_oqi): ilova narxni yuklagach narxlarniQoy chaqiradi
let NARXLAR = null;
export function narxlarniQoy(n) { NARXLAR = n; }
export function narxlarni_oqi() {
  if (!NARXLAR) throw new HisobXato("Narx yuklanmagan");
  return NARXLAR;
}
