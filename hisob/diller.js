// diller.py ning JS nusxasi (2026-11-29): dillerga roʻyxat va oyna roʻyxati. Qoidalar — diller.py da.
import { PyDict, fmtF, get, has, nolmi, pyFloat, pyRound, pyS, pySum, req, sorted } from "./py.js";
import { ALDOKS_PROFILLARI, ENGELBERG_PROFILLARI, PVX_PROFIL, TERMO_MALUMOT, TERMO_PROFIL, asl_profil, oyna_kalit, oyna_qalinligi, oyna_tarkibi } from "./hisob.js";
import { rang_guruhlari, sklad_rejasi } from "./raskroy.js";
import { tannarx } from "./tannarx.js";

export const DILLER_NOMI = {
  "4,2×45 YHB": "(C) Samarez 4.2 x 45 YHB (250) (12sht) (Uz)",
  "4,8×60 YSB": "(A) Samarez 4.8 x 60 YSB (200) (12sht) (Uz)",
  "Rezina EPDM (Champ 01.18.30)": "Rezina EPDM (Champ 01.18.30) (15kg)",
  "Zamok Dver (3147) (Otvetka) (Tr)": "Zamok Dver (3147) (Otvetka) (Tr)",
  "TERMO Zamok Dvernoy GIESSE": "TERMO Zamok Dvernoy Giesse+Otvetka 85/35 (Tr)",
  "Serdtsevina 101 mm (DWG)": "Serdtsevina 101 mm (DWG) (Tr)",
  "Ruchka Dver (1076.92.28) (Qora)": "Ruchka Dver (1076.92.28) (Qora) (Tr)",
  "(A8060) 2SK TERMO Petlya (Uz)": "(A8060) 2SK TERMO Petlya (9005) (Uz)",
  "(A8060) 2SK TERMO Petlya (Tr)": "(A8060) 2SK TERMO Petlya (9005) (Tr)",
  "(A9211.3) 2SK TERMO Petlya (Tr)": "(A9211.3) 2SK TERMO Petlya (9005) (Tr)",
  "(A6004) Ruchka CREMONE": "(A6004) Ruchka CREMONE (9005) (Tr)",
  "(A6401.1) Ruchka Konnektor": "(A6401.1) Ruchka Konnektor (Tr)",
  "(A2010.2) Poliamid Tij (Qora)": "(A2010.2) Poliamid Tij (Qora) (Tr)",
  "A4514.23": "(A4514.23) Ruchag Shtulpovogo Shpingaleta (Tr)",
  "Stublina 1177": "Ruchka Dver (1177.85.28) (Oq) (Tr)",
  "Stublina 1177 (Uz)": "Ruchka Dver (1177.85.28) (2894) (Uz)",
  "Komfort dver ruchka": "Ruchka Dvernaya COMFORT (1076.92.28) (9005) (Uz)",
  "A3520.32": "(A3520.32) Zapor Povorotnogo Okna Na Rolikax (Tr)",
  "Termo Zatsep (4207)": "(A4207.1) Zapor Povorotnogo Okna Na Rolikax (Tr)",
  "A4202": "(A4202.1) Otvetnaya Planka Zamok (Tr)",
  "BKT70 EPD001": "Rezina Krishka EPDM001 (BKT 70) (Uz)",
  "Takos Regulirovichniy (32mm)": "Takos Regulirovichniy (32mm) (Tr)",
  "CT 203": "Takos PVH (10sht) (Uz)",
  "01.553": "TERMO Soed. Ugl. 19mm (01.553) (Tr)",
  "263 W02": "BKT 70 Soed. W 02 (1=26.3) (Uz)",
  "108 W02": "BKT 70 Soed. W 02 (1=10.8) (Uz)",
  "263 W03": "BKT 70 Soed. W 03 (1=26.3) (Uz)",
  "108 W03": "BKT 70 Soed. W 03 (1=10.8) (Uz)",
  "184 W02": "BKT 70 Soed. W 02 (1=18.4) (Uz)",
  "078 W02": "BKT 70 Soed. W 02 (1=7.8) (Uz)",
  "184 M535": "BKT 78 Soed. (M11535-18.4mm) (Uz)",
  "078 M535": "BKT 78 Soed. (M11535-7.8mm) (Uz)",
  "A10-001": "BKT 70 Soed. List (A10-001)(Uz)",
  "A10-002": "BKT 70 Soed. List (A10-002)(Uz)",
  "A10-003": "BKT 70 Soed. List (A10-003)(Uz)",
  "236 J01": "BKT 70 Soed. Impost (J01-23.6mm)(Uz)",
  "236 J05": "BKT 70 Soed. Impost (J05-23.6mm)(Uz)",
  "(A6011.10) Ruchka COMFORT Okon Dv. Otk": "(A6011.10) Ruchka COMFORT Okon Dv. Otk (9005) (Tr)",
  "(A3420F.1) Dv. Otk 160kg": "(A3420F.1) Dv. Otk 160kg (9005) (Tr)",
  "(A3400.21) Nojnitsa Sredniy": "(A3400.21) Nojnitsa Sredniy (Tr)",
  "(A3400.22) Nojnitsa Dlinniy": "(A3400.22) Nojnitsa Dlinniy (Tr)",
  "(A1501.5) Chit-Chit": "(A1501.5) Chit-Chit (Qora) (Tr)",
  "(A1115.1) Ogranichitel": "(A1115.1) Ogranichitel (Tr)",
  "(A1115.2) Ogranichitel": "(A1115.2) Ogranichitel (Tr)",
};

export const LAM_NOM = { F702: "Kosa", F703: "Kosa Shirokiya", V707: "Balkon Urta", V708: "Balkon Kanot", M702: "Urta",
  V702: "Kanot", A701: "Shtulp", G24: "Shtapik", "G24-R": "Shtapik", G32: "Shtapik", "G32-R": "Shtapik", H702: "Lapsha" };
export const TERMO_NOM = { ...LAM_NOM, V708: "Balkon Qanot", V702: "Qanot" };
export const DILLER_RANGI = { grey: "Anthrazit Grey LL", "z/d": "Zol Dub", "d/m": "Dub Mokko", "sh/d": "Sheffal Dub LL",
  alux: "Alyuks LL", "306g": "SW306G", oq: "Oq" };
export const REZINA_KG_M = { "A01-002": 0.064, "A01-003": 0.036, "EPDM Rezina Ю": 0.046, "A01-005": 0.180,
  "EPDM 5025": 0.050, "EPDM 5108": 0.092, "Rezina EPDM (Champ 01.18.30)": 0.040 };
const REZINALAR_ASOS = ["A01-005", "A01-003", "A01-002", "EPDM Rezina Ю", "EPDM 5108", "EPDM 5025",
  "Rezina EPDM (Champ 01.18.30)", "Rezina Profil P (Bosma) (Qishki)"];
let _rezinalar = null;
export function REZINALAR() {
  if (!_rezinalar) {
    const t = new Set();
    for (const s of TERMO_MALUMOT.values()) for (const x of get(s, "rezina") || []) if (get(x, "sotuv") === "kg") t.add(x.nom);
    _rezinalar = [...REZINALAR_ASOS, ...sorted([...t].filter((x) => !REZINALAR_ASOS.includes(x)))];
  }
  return _rezinalar;
}
export const ESLATMA = { "3,9×19 YHBM": "Samorez 3,9×19", "4,8×19 YSBM": "Samorez 4,8×19", "Zaklepka 4×12": "Zaklepka 4×12",
  "3,9×16 YSBM": "Samorez 3,9×16 (IDEAL YHB)", "Lapsha samorez soʻm": "Samorez (lapsha)", "Medved samorez soʻm": "Medved samorez (montaj)",
  K188: "Kley K188 (Saudal)", "MK 01": "Pena" };
export const TASHLANADI = new Set(["Oyna", "Arka", "Profil", "Profil otxod"]);

export const _son = (x) => fmtF(x, 2).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");

export const ENG_LAM_RANGI = { grey: "7011-Anthrazit Grey", alux: "7011-Alyuks", "sh/d": "7011-Sheffal Dub", "z/d": "Zol Dub", "d/m": "Dub Mokko" };
export const ENG_OQ_NOM = { 7051: "7000 ENG Kosa (Oq) (N)", 7052: "7000 ENG Kanot (Oq) (N)", 7053: "7000 ENG Urta (Oq) (N)",
  7054: "7000 ENG Balkon Urta (Oq) (N)", 7055: "7000 ENG Balkon Kanot (Oq) (N)",
  7058: "7000 ENG Adaptor Bez Imposta (Shtulp) (Oq) (N)",
  7056: "7000 ENG Shtapik Dv. Steklo (Oq) (24mm) (N)", 7057: "7000 ENG Shtapik Tr. Steklo (Oq) (32mm) (N)" };
export const ENG_LAM_NOM = { 7051: "Kosa", 7052: "Kanot", 7053: "Urta", 7054: "Balkon Urta", 7055: "Balkon Kanot",
  7058: "Adaptor Bez Impost (Shtulp)", 7056: "Shtapik (TPV) (24mm)", 7057: "Shtapik (TPV) (32mm)" };
export const ENG_METALL_NOM = { "0702-2": "Metall Vst. BALKON QANOT 7000 (2mm)", "0701": "Metall Vst. KOSA QANOT 7000 (1.5mm)", "0701-2": "Metall Vst. KOSA QANOT 7000 (2mm)",
  "0703": "Metall Vst. URTA 7000 (1.5mm)", "0703-2": "Metall Vst. URTA 7000 (2mm)" };

export function eng_profil_nomi(profil, rang) {
  if (has(ENG_METALL_NOM, profil)) return ENG_METALL_NOM[profil];
  if ((rang === null || rang === "oq") && has(ENG_OQ_NOM, profil)) return ENG_OQ_NOM[profil];
  const r = get(ENG_LAM_RANGI, rang || "", "rangi?");
  const ll = r.startsWith("7011") ? "LAM LL" : "LAM";
  return `ENG 7000 (${r}) ${get(ENG_LAM_NOM, profil, profil)} ${ll} (N)`;
}

export function pvx_profil_nomi(profil, rang) {
  const s = PVX_PROFIL.get(profil);
  const oq = get(get(s, "nom_oq", {}), profil);
  if (rang === null || rang === "oq" || !has(get(s, "nom_lam", {}), profil)) return oq || profil;
  if ((get(s, "lam_yoq") || []).includes(rang)) return `${oq || profil} — ${pyS(rang)} rangi AKFA da yoʻq`;
  const aniq = get(get(get(s, "nom_lam_rang") || {}, profil, {}), rang || "");
  if (aniq) return aniq;
  const r = get({ ...ENG_LAM_RANGI, ...(get(s, "lam_rangi") || {}) }, rang || "", "rangi?");
  return s.nom_lam[profil].replace(/\{r\}/g, r).replace(/\{ll\}/g, r.startsWith("7011") ? "LAM LL" : "LAM");
}

export function termo_profil_nomi(profil, rang) {
  if (!rang) return `${profil} — rangi?`;
  const nom = get(get(get(TERMO_PROFIL.get(profil), "nom") || {}, profil, {}), rang);
  return nom || `${profil} — ${pyS(rang)} rangi AKFA da yoʻq`;
}

const _LAMBRI_ALUX = "TRIO 6000 (Alyuks-Oq) Lambri New LAM LL (N)";
export const LAMBRI_114_NOM = { oq: "114 Lambri (Oq) (Adt)", "306g": "(A) Lambri (114) (SW306G)", "z/d": "(A) Lambri (114) (V Zol Dub)",
  "d/m": "(A) Lambri (114) (V Dub Mokko)", grey: "(A) Lambri (114) (7011)", alux: "(A) Lambri (114) (7011)",
  anod: "(A) Lambri (114) (15020)" };
export const LAMBRI_NOM = { oq: "Lambri II (N)", grey: _LAMBRI_ALUX, alux: _LAMBRI_ALUX, "306g": _LAMBRI_ALUX, anod: _LAMBRI_ALUX,
  "sh/d": "TRIO 6000 (Sheffal Dub-Oq) Lambri LAM LL (N)",
  "z/d": "TRIO 6000 (Zol Dub-Oq) Lambri LAM (N)", "d/m": "TRIO 6000 (Dub Mokko-Oq) Lambri LAM (N)" };

export const ALD_NOM = { 183: "Kosa", 181: "Qanot", 182: "Urta", 105: "Shtapik P", 104: "Shtapik O", 185: "Balkon Urta", 198: "Balkon Qanot", 109: "Chift Quloq" };
export const ALD_NEO_KOD = { 183: "F0022", 181: "V0022", 182: "M0022", 105: "G0001", 185: "V0008", 198: "V0007" };
export const ALD_N_NOM = { 185: "Balkon Urta New", 198: "Balkon Qanot New", 109: "Chift Quloq New" };
export const ALD_LAM_NOM = { 198: "Balkon Kanot", 109: "Chift (Uzkiy)" };
export const ALD_TURLARI = ["ADT", "N", "NEO"];
export const ALD_LAM_RANGI = { grey: "7011-Anthrazit Grey LL", alux: "7011-Alyuks LL", "sh/d": "7011-Sheffal Dub LL", "d/m": "8017-Dub Mokko", "z/d": "8001-Zol Dub" };
export const ALD_NEO_RANGI = { "z/d": "V Zol Dub", "d/m": "V Dub Mokko", "306g": "SW306G" };

export function ald_profil_nomi(profil, rang, tur = "ADT") {
  const nom = get(ALD_NOM, profil, profil);
  const neo = `(A) NEO ADC50 ${get(ALD_NEO_KOD, profil, profil)} ${nom}`;
  if (rang === null || rang === "oq") {
    if (tur === "NEO") return `${neo} (Oq)`;
    if (tur === "N") return `${profil} ${get(ALD_N_NOM, profil, nom)} (Oq) (R) (N)`;
    return `${profil} ${nom} (Oq) (Adt)`;
  }
  if (tur === "NEO") {
    const r = get(ALD_NEO_RANGI, rang) || `${get(ALD_LAM_RANGI, rang, "rangi?")}) (zakaz`;
    return `${neo} (${r})`;
  }
  if (rang === "306g") return `(A) ${nom} (SW306G)`;
  return `LAM (${get(ALD_LAM_RANGI, rang, "rangi?")}) ${get(ALD_LAM_NOM, profil, nom)} Alum`;
}

export function profil_nomi(profil, rang, ald_tur = "ADT") {
  profil = asl_profil(profil);
  const kod = profil.replace(/-/g, "");
  if (ALDOKS_PROFILLARI.has(profil)) return ald_profil_nomi(profil, rang, ald_tur);
  if (ENGELBERG_PROFILLARI.has(profil)) return eng_profil_nomi(profil, rang);
  if (PVX_PROFIL.has(profil)) return pvx_profil_nomi(profil, rang);
  if (TERMO_PROFIL.has(profil)) return termo_profil_nomi(profil, rang);
  if (profil === "L114") return rang ? get(LAMBRI_114_NOM, rang, `114 Lambri — ${pyS(rang)} rangi AKFA da yoʻq`) : "114 Lambri — rangi?";
  if (profil === "LII") return get(LAMBRI_NOM, rang || "", "Lambri II (N) — rangi?");
  if (["oq", "306g", "anod"].includes(rang)) {
    const r = get(DILLER_RANGI, rang, "anod rangi?");
    return `TERMO BKT 70 ${kod} ${get(TERMO_NOM, profil, "")} (${r}) (6.5m)`.replaceAll("  ", " ");
  }
  const r = get(DILLER_RANGI, rang || "", "rangi?");
  return `T LAM (${r}) ${get(LAM_NOM, profil, "")} BKT 70 ${kod} (6.5m)`.replaceAll("  ", " ");
}

function _profil_qatorlari(zakaz, sklad) {
  const qatorlar = [];
  let izohlar = [];
  const ald_tur = get(get(get(zakaz, "umumiy") || {}, "tanlov") || {}, "ald_tur") || "ADT";
  const metall = new Set();
  for (const g of rang_guruhlari(zakaz)) {
    const rang = g.rang;
    if (rang === null || rang === undefined) izohlar.push(`Laminatsiya rangi tanlanmagan (${g.konstruksiyalar.join(", ")}): nomda rang yoʻq`);
    const reja = sklad_rejasi(zakaz, sklad || [], rang || "grey", g);
    for (const r of reja.rejalar) {
      if (r.hamma_rang) {
        if (metall.has(r.profil)) continue;
        metall.add(r.profil);
      }
      if (r.yangi_soni) {
        const nomi = profil_nomi(r.profil, rang ?? null, ald_tur);
        const bor = qatorlar.find((q) => q.nomi === nomi);
        if (bor) { bor.soni += r.yangi_soni; bor.sklad += r.sklad_soni; }
        else qatorlar.push({ nomi, soni: r.yangi_soni, birlik: "hivich", sklad: r.sklad_soni });
      }
    }
    izohlar = izohlar.concat(reja.izohlar || []);
  }
  return [qatorlar, izohlar];
}

const yuqori = (x) => Math.ceil(x - 1e-9);

export function diller_royxati(zakaz, narxlar = null, sklad = null) {
  const t = tannarx(zakaz, narxlar, get(narxlar || {}, "kurs") || 1);
  const [qatorlar, izohlar] = _profil_qatorlari(zakaz, sklad);
  const eslatma = new Map(), rezina = [];
  for (const m of t.materiallar) {
    const { bolim, artikul: art, birlik } = m;
    let jami = m.jami;
    if (TASHLANADI.has(bolim) || !jami) continue;
    if (bolim === "Podokonnik" || has(ESLATMA, art)) {
      const nom = get(ESLATMA, art) || (art.startsWith("Krishka") ? "Podokonnik qopqogʻi" : art.replaceAll(" | ", ", "));
      if (birlik === "dona") jami = yuqori(jami);
      eslatma.set(nom, (eslatma.get(nom) || 0) + jami);
      eslatma.set(nom + "\0", birlik);
      continue;
    }
    if (REZINALAR().includes(art)) {
      const kg = get(REZINA_KG_M, art);
      if (kg) {
        qatorlar.push({ nomi: art, soni: pyRound(jami * kg, 2), birlik: "kg" });
        rezina.push({ nomi: art, kg: pyRound(jami * kg, 2), metr: pyRound(jami, 1) });
      } else qatorlar.push({ nomi: art, soni: pyRound(jami, 2), birlik: "m", izoh: "kg — 1 metr vazni kiritilmagan" });
      continue;
    }
    qatorlar.push({ nomi: get(DILLER_NOMI, art, art), soni: yuqori(jami), birlik: birlik === "m" ? "m" : birlik });
  }
  const eslatmalar = [...eslatma].filter(([nom]) => !nom.endsWith("\0")).map(([nom, v]) => `${nom} — ${_son(v)} ${eslatma.get(nom + "\0")}`);
  return { qatorlar, eslatmalar, izohlar, rezina, rezina_jami: pyRound(pySum(rezina.map((r) => r.kg)), 2) };
}

export const PACHKA_M = { "Rezina Profil P (Bosma) (Qishki)": 100 };

export function diller_jadvali(zakaz, narxlar = null, sklad = null) {
  const d = diller_royxati(zakaz, narxlar, sklad);
  const metr = Object.fromEntries(d.rezina.map((r) => [r.nomi, r.metr]));
  const qatorlar = [];
  for (let q of d.qatorlar) {
    q = Object.fromEntries(Object.entries(q).filter(([k]) => ["nomi", "soni", "birlik", "izoh"].includes(k)));
    const nomi = q.nomi;
    if (has(PACHKA_M, nomi) && q.birlik === "m") {
      const m = q.soni;
      q = { nomi, soni: yuqori(m / PACHKA_M[nomi]), birlik: "pachka", izoh: `${_son(pyRound(m, 1))} m kerak` };
    } else if (has(metr, nomi) && q.birlik === "kg") q.izoh = `${_son(metr[nomi])} m`;
    qatorlar.push(q);
  }
  for (const e of d.eslatmalar) {
    const i = e.lastIndexOf(" — ");
    const nom = e.slice(0, i), qiymat = e.slice(i + 3);
    const j = qiymat.indexOf(" ");
    const son = qiymat.slice(0, j), birlik = qiymat.slice(j + 1);
    qatorlar.push({ nomi: nom, soni: pyFloat(son.replace(/,/g, ".")), birlik });
  }
  const birlashgan = [];
  for (const q of qatorlar) {
    const bor = birlashgan.find((b) => b.nomi === q.nomi && b.birlik === q.birlik);
    if (bor && !bor.izoh && !q.izoh) bor.soni = pyRound(bor.soni + q.soni, 2);
    else birlashgan.push(q);
  }
  return { qatorlar: birlashgan, izohlar: d.izohlar };
}

export const OYNA_TEPAGA = 0.2;

export function oyna_yaxlit(x) {
  const tepa = Math.ceil(x * 2 - 1e-9) / 2;
  if (tepa - x <= OYNA_TEPAGA + 1e-9) return tepa;
  return Math.floor(x * 2 + 1e-9) / 2;
}

export function oyna_royxati(zakaz, narxlar = null) {
  const t = tannarx(zakaz, narxlar, get(narxlar || {}, "kurs") || 1);
  const faol = (get(zakaz, "konstruksiyalar") || []).filter((k) => !nolmi(get(k, "soni", 1)));
  const umumiy = get(zakaz, "umumiy") || {};
  const guruh = new PyDict();
  for (const o of t.oynalar) {
    const k = t.konstruksiyalar[o.i];
    const tur = oyna_kalit(get(o, "tur") || "");
    const tar = oyna_tarkibi(tur);  // yangi yozuv (2026-11-30): qalinlik — tarkib jami
    const qal = tar ? tar.jami.toNumber() : oyna_qalinligi(faol[o.i], umumiy);
    const en = o.en, boy = o.boy;  // hisob oʻzi yaxlitlaydi (2026-12-25), qayta yaxlitlanmaydi
    const kalit = [tur, qal, en, boy];
    const g = guruh.setdefault(kalit, { tur: kalit[0], qalinlik: qal, en, boy, soni: 0, konstruksiyalar: [] });
    g.soni += o.soni * k.soni;
    if (!g.konstruksiyalar.includes(k.nom)) g.konstruksiyalar.push(k.nom);
  }
  const royxat = sorted(guruh.values(), (g) => [g.tur, g.qalinlik, -g.boy, -g.en]);
  for (const g of royxat) g.m2 = pyRound(g.en * g.boy * g.soni / 10000, 3);
  return royxat;
}

export function oyna_guruhlari(royxat) {
  const guruh = new PyDict();
  for (const g of royxat) guruh.setdefault([req(g, "qalinlik"), req(g, "tur")], []).push(g);
  const natija = [];
  for (const [[qal, tur], q0] of sorted(guruh.items(), (x) => [x[0][0], x[0][1]])) {
    const q = sorted(q0, (g) => [-g.en, -g.boy]);
    natija.push({ tur, qalinlik: qal, qatorlar: q, soni: pySum(q.map((g) => g.soni)), m2: pyRound(pySum(q.map((g) => g.m2)), 3) });
  }
  return { guruhlar: natija, soni: pySum(natija.map((g) => g.soni)), m2: pyRound(pySum(natija.map((g) => g.m2)), 3) };
}
