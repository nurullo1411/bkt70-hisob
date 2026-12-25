// hisob.py ning JS nusxasi (2026-11-29). Qoidalar va izohlar — hisob.py da; bu fayl qatorma-qator moslik uchun.
// Natija Python bilan sentigacha bir xil boʻlishi test_baza/js_mos/ da tekshiriladi.
import {
  D, Df, Decimal, ROUND_DOWN, ROUND_HALF_UP, pyRound, pyStr, fmtF, fmtG, ceil, pySum, fl, degrees,
  PyDict, asin, sqrt, req, get, has, pyObj, pyItems, pyKeys, pyValues, mapObj, KeyErr, truthy,
} from "./py.js";

export class HisobXato extends Error {
  constructor(m) { super(m); this.name = "HisobXato"; }
}

const s = (x) => (x instanceof Decimal ? x.toString() : x == null ? "None" : typeof x === "number" ? (Number.isInteger(x) ? String(x) : pyStr(x)) : String(x));

export const RAMA_R = new Map([["F702", D("3.8")], ["F703", D("5.8")]]);
export const IMPOST_YARMI = new Map([["M702", D("1.9")]]);
export const QANOT_R = new Map([["V707", D("9.04")]]);  // Balkon oʻrta (foydalanuvchi, 2026-12-25)
export const TABAQA_AYIRMA = new Map([["V702", D("11.1")], ["V707", D(2).mul(QANOT_R.get("V707"))], ["V708", D("17.1")]]);
export const TABAQA_IMPOST_AYIRMA = new Map([["V702", D("11.08")], ["V707", D(2).mul(QANOT_R.get("V707"))], ["V708", D("17.08")]]);
export const ESHIK_PROFILI = { ichkariga: "V708", tashqariga: "V707" };
export const ROM_TABAQA_PROFILI = "V702";
export const SHTAPIK_TURLARI = [24, 32];
export const SHTAPIK_QALINLIGI = D("2.2");
export const LAMINAT_QOSHIMCHA = D("0.08");
export const LAPSHA_PROFILI = "H702";
export const LAPSHA_ENI = D("0.5");
export const ESHIK_MIN_TABAQA = D("65");
export const ARKA_ZAPAS = D("40");

// Engelberg 7000
RAMA_R.set("7051", D("5.4"));
IMPOST_YARMI.set("7053", D("2.15"));  // impost 4,3 (foydalanuvchi, 2026-12-25)
QANOT_R.set("7052", D("6.2"));  // qanot r (foydalanuvchi, 2026-12-25)
TABAQA_AYIRMA.set("7052", D("0.5").add(D(2).mul(QANOT_R.get("7052"))));
TABAQA_IMPOST_AYIRMA.set("7052", D("0.5").add(D(2).mul(QANOT_R.get("7052"))));
for (const p of ["7054", "7055"]) {
  TABAQA_AYIRMA.set(p, D("0.5").add(D(2).mul(D("8.6"))));
  TABAQA_IMPOST_AYIRMA.set(p, D("0.5").add(D(2).mul(D("9.4"))));
}
// Aldoks
RAMA_R.set("183", D("4.25"));
IMPOST_YARMI.set("182", D("2.125"));
IMPOST_YARMI.set("109", D("2.125"));
TABAQA_AYIRMA.set("181", D(2).mul(D("5.95")));
TABAQA_IMPOST_AYIRMA.set("181", D(2).mul(D("5.95")));
export const BALKON_YUZA = D("9.3");
for (const p of ["198", "185"]) {
  TABAQA_AYIRMA.set(p, D(2).mul(BALKON_YUZA));
  TABAQA_IMPOST_AYIRMA.set(p, D(2).mul(BALKON_YUZA));
}
TABAQA_AYIRMA.set("182", D(2).mul(D("5.95")));

// Oyna oʻlchami (foydalanuvchi, 2026-12-25; hisob.py oyna_yaxlit): ichki — 2-kasr kesiladi, eng yaqin 0,5, − boʻshliq.
// Natija [yaxlit, aniq]
export function oyna_yaxlit(ichki, boshliq) {
  const kesilgan = ichki.quantize(D("0.1"), ROUND_DOWN);
  const yarim = kesilgan.mul(2).quantize(D(1), ROUND_HALF_UP).div(2);
  return [yarim.sub(boshliq), ichki.sub(boshliq)];
}

// Seriya (dataclass): pozitsion maydonlar + kalitli
const SERIYA_STANDART = () => ({
  pvx: false, arka_zapas: D(40), eshik_profili: { ichkariga: "V708", tashqariga: "V707" },
  eshik_kosa: D("0.6"), eshik_impost: D("0.6"), eshik_2_qoshimcha: D("0.5"), shtulp: "A701", shtulp_ayirma: D(7),
  tabaqa_qoshimcha_boy: null, gluxoy_oyna: D("1.5"), shtapik_qalinligi: D("2.2"), oyna_standart: 24, faqat_rom: false,
  rang_yoq: [], eshik_en_jami: null, eshik_boy_jami: null, eshik_profili_yengil: null, fortochka_oyna: D("1.5"),
  arka_profilsiz: false, chift: null, shtapik_arka_boshi: true, laminat_yoq: false, faqat_oddiy: false, fornax: "13",
  soedinitel: null, takos: null, guruh: null,
});
export function Seriya(nomi, impost, rom_tabaqa, tabaqa_qoshimcha, tabaqa_oyna, rama_payvand, shtapik_45, shtapik, eshik, kw = {}) {
  // shtapik: {qalinlik (int): profil} — Map (kalitlar raqam)
  const sh = shtapik instanceof Map ? shtapik : new Map(Object.entries(shtapik).map(([k, v]) => [Number(k), v]));
  return Object.freeze({ nomi, impost, rom_tabaqa, tabaqa_qoshimcha, tabaqa_oyna, rama_payvand, shtapik_45, shtapik: sh, eshik,
    ...SERIYA_STANDART(), ...kw });
}

export const TERMO70 = Seriya("Termo 70", "M702", "V702", D("1.1"), D(2), D(0), false, {}, true);
export const ENGELBERG = Seriya("Engelberg 7000", "7053", "7052", D("2.2"), D("1.5"), D("0.5"), true, { 24: "7056", 32: "7057" }, true, {
  pvx: true, arka_zapas: D(20), eshik_profili: { ichkariga: "7055", tashqariga: "7054" },
  eshik_kosa: D("1.3"), eshik_impost: D("1.2"), eshik_2_qoshimcha: D(1), shtulp: "7058", shtulp_ayirma: D("1.7"),
  shtapik_qalinligi: D("2.6"),
});
export const ALDOKS = Seriya("Aldoks", "182", "181", D("1.3"), D(1), D(0), false, { 20: "105" }, true, {
  tabaqa_qoshimcha_boy: D("1.5"), gluxoy_oyna: D(1), shtapik_qalinligi: D("1.7"), oyna_standart: 20,
  faqat_rom: true, rang_yoq: ["Anod"],
  eshik_profili: { ichkariga: "198", tashqariga: "185" }, eshik_en_jami: D("1.3"),
  eshik_profili_yengil: { ichkariga: "181", tashqariga: "182" },
  eshik_boy_jami: D("1.5"), eshik_2_qoshimcha: D("-0.5"), shtulp: "182", shtulp_ayirma: D("1.8"),
  fortochka_oyna: D(1), arka_profilsiz: true, chift: "109",
});
export const SERIYA_RAMA = new Map([["F702", TERMO70], ["F703", TERMO70], ["7051", ENGELBERG], ["183", ALDOKS]]);
export const ALDOKS_PROFILLARI = new Set(["183", "181", "182", "105", "104", "185", "198", "109"]);
export const IMPOST_RAMA = new Map([["M702", "F702"], ["7053", "7051"], ["182", "183"]]);
export const ENGELBERG_PROFILLARI = new Set(["7051", "7052", "7053", "7054", "7055", "7056", "7057", "7058", "0701", "0703", "0701-2", "0703-2", "0702-2"]);
export const ENG_METALL = ["1.5", "2"];
export const ARMATURA = new Map([["7051", ["0701", D(13)]], ["7052", ["0701", D(13)]], ["7053", ["0703", D("0.5")]],
  ["7054", ["0702-2", D(13)]], ["7055", ["0702-2", D(13)]]]);
export const ARMATURA_SAMOREZ = "3,9×16 YSBM";
export const ARMATURA_QADAM = D(35);
export const ARMATURA_KALTA = D(70);
export const REZINA_CHET = "EPDM 5025";
export const REZINA_QANOT = "EPDM 5108";

// ---------- Yangi PVX / Termo seriyalar (seriyalar.json) ----------
export const PVX_SERIYALAR = [];
export const PVX_MALUMOT = new Map();
export const PVX_PROFIL = new Map();
export const TERMO_SERIYALAR = [];
export const TERMO_MALUMOT = new Map();
export const TERMO_PROFIL = new Map();
export const PVX_XATOLAR = [];
// bir qavatli oyna (2026-11-30): seriya → [shtapik, shu qalinlikdan (Decimal|null), boshqa shtapik]; 6000 lar json "yakka" dan
export const YAKKA_OYNA = new Map([["Aldoks", ["104", null, null]]]);
let seriyalarBor = false;

// seriyalar.json matni (jsonLoads bilan oʻqilgan obyekt) — bir marta chaqiriladi
export function seriyalarniYukla(malumot) {
  if (seriyalarBor) return;
  seriyalarBor = true;
  const umumiy = new Map();
  for (const [guruh, bitta] of [["pvx", _pvx_bitta], ["termo", _termo_bitta]]) {
    for (const sr of get(malumot, guruh, []) || []) {
      try {
        bitta(sr, umumiy);
      } catch (e) {
        if (e instanceof HisobXato || !(e instanceof Error)) throw e;
        PVX_XATOLAR.push(`seriyalar.json, ${sr && typeof sr === "object" && !Array.isArray(sr) ? get(sr, "nomi", "?") : "?"}: ${e.name}(${JSON.stringify(e.message)})`);
      }
    }
  }
}
export const seriyalarYuklandi = () => seriyalarBor;

const ob = (o, k) => get(o, k) || {};

function _pvx_bitta(sr, umumiy) {
  const kosa = req(sr, "kosa"), qanot = req(sr, "qanot"), urta = req(sr, "urta");
  const metall = get(sr, "metall") || {};
  const t = get(sr, "toliq");
  let qosh = {};
  let eshik_qanot = [], eshik_metall = {};
  if (t != null) {
    const ep = req(t, "eshik_profili");
    eshik_qanot = [req(ep, "ichkariga"), req(ep, "tashqariga")];
    eshik_metall = req(t, "eshik_metall");
    qosh = {
      eshik_profili: { ichkariga: eshik_qanot[0], tashqariga: eshik_qanot[1] },
      eshik_kosa: D(req(t, "eshik_kosa")), eshik_impost: D(req(t, "eshik_impost")),
      eshik_2_qoshimcha: D(req(t, "eshik_2_qoshimcha")), shtulp: req(t, "shtulp"),
      shtulp_ayirma: D(req(t, "shtulp_ayirma")), arka_zapas: D(req(t, "arka_zapas")),
      shtapik_qalinligi: D(req(t, "shtapik_qalinligi")),
    };
    for (const k of ["eshik_qanot_r", "eshik_metall_ayirma", "eshik_zatsep", "shtulp_krishka", "dv_komplekt", "dv_blokirator", "otxod"]) req(t, k);
    const em = new Set(pyKeys(eshik_metall)), eq = new Set(eshik_qanot);
    const otx = new Set(pyKeys(req(t, "otxod")));
    if (em.size !== eq.size || [...em].some((x) => !eq.has(x)) || ![...eshik_qanot, req(t, "shtulp")].every((x) => otx.has(x)))
      throw new Error(`${req(sr, "nomi")}: eshik_metall yoki otxod da eshik qanoti / shtulp yetishmaydi`);
  }
  const shtapik = new Map(pyItems(req(sr, "shtapik")).map(([q, p]) => [parseInt(q, 10), p]));
  const seriya = Seriya(req(sr, "nomi"), urta, qanot, D(req(sr, "qanot_qoshimcha")), D("1.5"), D("0.5"), true, shtapik, t != null, {
    pvx: true, faqat_rom: t == null, oyna_standart: parseInt(req(sr, "oyna_standart"), 10), laminat_yoq: true, faqat_oddiy: t == null,
    fornax: String(get(sr, "fornax") || "13"), soedinitel: get(sr, "soedinitel"), takos: get(sr, "takos"),
    guruh: get(sr, "guruh"), rang_yoq: [...(get(sr, "rang_yoq") || [])], ...qosh,
  });
  const r = D(req(sr, "r")), yarmi = D(req(sr, "urta_yarmi")), qanot_r = D(req(sr, "qanot_r"));
  if (PVX_MALUMOT.has(sr.nomi) || RAMA_R.has(kosa) || IMPOST_YARMI.has(urta) || TABAQA_AYIRMA.has(qanot))
    throw new Error(`${sr.nomi}: nomi yoki kosa/urta/qanot kodi boshqa seriyada bor`);
  const umumiy_eshik = new Set();
  if (t != null) {
    for (const p of [...eshik_qanot, t.shtulp, ...pyValues(eshik_metall)]) {
      const boshqa = PVX_PROFIL.get(p);
      if (boshqa == null) continue;
      const bt = get(boshqa, "toliq") || {};
      let farq = (p === t.shtulp) !== (p === get(bt, "shtulp"));
      farq = farq || ["eshik_qanot_r", "eshik_metall_ayirma"].some((k) => s(get(bt, k)) !== s(t[k]));
      if (eshik_qanot.includes(p) || p === t.shtulp) {
        farq = farq || ["eshik_metall", "otxod"].some((k) => JSON.stringify(get(get(bt, k) || {}, p)) !== JSON.stringify(get(t[k], p)));
        farq = farq || ["kisqa", "nom_lam_rang"].some((k) => JSON.stringify(get(get(boshqa, k) || {}, p)) !== JSON.stringify(get(get(sr, k) || {}, p)));
        farq = farq || [["lam_yoq", []], ["lam_rangi", {}], ["lam_alohida", []]].some(([k, v]) =>
          JSON.stringify(get(boshqa, k) || v) !== JSON.stringify(get(sr, k) || v));
      }
      if (farq) throw new Error(`${sr.nomi}: ${p} boshqa seriyada boshqacha maʼlumot bilan`);
      umumiy_eshik.add(p);
    }
  }
  if (eshik_qanot.some((p) => TABAQA_AYIRMA.has(p) && !umumiy_eshik.has(p)))
    throw new Error(`${sr.nomi}: eshik qanoti kodi boshqa seriyada bor`);
  const metallKodlar = [...new Set([...pyValues(metall), ...pyValues(eshik_metall)])];
  const yakka = get(sr, "yakka");
  let kodlar = [kosa, qanot, urta, ...pyValues(req(sr, "shtapik")), ...(yakka ? [req(yakka, "shtapik")] : []), ...metallKodlar];
  if (t != null) {
    kodlar = [...kodlar, ...eshik_qanot, t.shtulp];
    for (const p of [...eshik_qanot, t.shtulp]) {
      if (!(get(ob(sr, "nom_oq"), p) && get(ob(sr, "nom_lam"), p) && get(ob(sr, "kisqa"), p))) throw new Error(`${p}: nom_oq, nom_lam yoki kisqa yoʻq`);
    }
  }
  if (new Set(kodlar).size !== kodlar.length) throw new Error(`${sr.nomi}: kodlar takrorlangan`);
  for (const p of kodlar) {
    if (ENGELBERG_PROFILLARI.has(p) || ALDOKS_PROFILLARI.has(p) || RAMA_R.has(p) || TERMO_PROFIL.has(p)) throw new Error(`${p} kodi boshqa seriyada bor`);
    const nom = JSON.stringify([get(ob(sr, "nom_oq"), p), get(ob(sr, "nom_lam"), p)]);
    if (umumiy.has(p) && umumiy.get(p) !== nom) throw new Error(`${p} ikki seriyada har xil nom bilan`);
  }
  for (const p of kodlar) {
    umumiy.set(p, JSON.stringify([get(ob(sr, "nom_oq"), p), get(ob(sr, "nom_lam"), p)]));
    PVX_PROFIL.set(p, sr);
  }
  if (yakka) {
    const q = pyItems(get(yakka, "qalin") || {});
    YAKKA_OYNA.set(sr.nomi, [req(yakka, "shtapik"), q.length ? Df(q[0][0]) : null, q.length ? q[0][1] : null]);
  }
  RAMA_R.set(kosa, r);
  IMPOST_YARMI.set(urta, yarmi);
  TABAQA_AYIRMA.set(qanot, D("0.5").add(D(2).mul(qanot_r)));
  SERIYA_RAMA.set(kosa, seriya);
  IMPOST_RAMA.set(urta, kosa);
  for (const [p, m] of pyItems(metall)) ARMATURA.set(p, [m, p !== urta ? D(13) : D("0.5")]);
  if (t != null) {
    TABAQA_IMPOST_AYIRMA.set(qanot, TABAQA_AYIRMA.get(qanot));
    for (const p of eshik_qanot) {
      TABAQA_AYIRMA.set(p, D("0.5").add(D(2).mul(D(t.eshik_qanot_r))));
      TABAQA_IMPOST_AYIRMA.set(p, TABAQA_AYIRMA.get(p));
    }
    for (const [p, m] of pyItems(eshik_metall)) ARMATURA.set(p, [m, D(t.eshik_metall_ayirma)]);
  }
  PVX_SERIYALAR.push(seriya);
  PVX_MALUMOT.set(sr.nomi, sr);
}

const BAND_KODLAR = new Set(["G24", "G24-R", "G32", "G32-R", "A701", "H702", "V707", "V708", "LII", "L114"]);
export function _band_kod(p) {
  return RAMA_R.has(p) || IMPOST_YARMI.has(p) || TABAQA_AYIRMA.has(p) || ENGELBERG_PROFILLARI.has(p) || ALDOKS_PROFILLARI.has(p)
    || TERMO_PROFIL.has(p) || BAND_KODLAR.has(p);
}

function _termo_bitta(sr, umumiy) {
  const kosa = req(sr, "kosa"), qanot = req(sr, "qanot"), urta = req(sr, "urta");
  const oyna = D(req(sr, "oyna_ayirma"));
  const shtapik = new Map(pyItems(req(sr, "shtapik")).map(([q, p]) => [parseInt(q, 10), p]));
  const seriya = Seriya(req(sr, "nomi"), urta, qanot, D(req(sr, "qanot_qoshimcha")), oyna, D(0), false, shtapik, false, {
    gluxoy_oyna: oyna, fortochka_oyna: oyna, shtapik_qalinligi: D(req(sr, "shtapik_qalinligi")),
    oyna_standart: parseInt(req(sr, "oyna_standart"), 10), faqat_rom: true, faqat_oddiy: true, guruh: get(sr, "guruh") || "Termo",
    rang_yoq: [...(get(sr, "rang_yoq") || [])],
  });
  const r = D(req(sr, "r")), yarmi = D(req(sr, "urta_yarmi")), ayirma = D(req(sr, "qanot_ayirma"));
  if ([r, yarmi, ayirma, oyna, seriya.shtapik_qalinligi].some((x) => x.lt(0))) throw new Error(`${sr.nomi}: manfiy oʻlcham`);
  const kodlar = [kosa, qanot, urta, ...shtapik.values()];
  if (PVX_MALUMOT.has(sr.nomi) || TERMO_MALUMOT.has(sr.nomi) || new Set(kodlar).size !== kodlar.length)
    throw new Error(`${sr.nomi}: nomi boshqa seriyada bor yoki kodlar takrorlangan`);
  for (const p of kodlar) if (_band_kod(p) || PVX_PROFIL.has(p)) throw new Error(`${p} kodi boshqa seriyada bor`);
  for (const p of kodlar) TERMO_PROFIL.set(p, sr);
  RAMA_R.set(kosa, r);
  IMPOST_YARMI.set(urta, yarmi);
  TABAQA_AYIRMA.set(qanot, ayirma);
  SERIYA_RAMA.set(kosa, seriya);
  IMPOST_RAMA.set(urta, kosa);
  TERMO_SERIYALAR.push(seriya);
  TERMO_MALUMOT.set(sr.nomi, sr);
}

// Lambri
export const LAMBRI = "Lambri";
export const LAMBRI_PROFIL = "LII";
export const LAMBRI_ENI = D(10);
export const LAMBRI_AYIRMA = D(1);
export const LAMBRI_ALU = "Lambri alyumin";
export const LAMBRI_ALU_PROFIL = "L114";
export const LAMBRI_ALU_ENI = D(8);
export const LAMBRI_YOTIQ = "Lambri yotiq";
export const LAMBRI_ALU_YOTIQ = "Lambri alyumin yotiq";
export const LAMBRI_TURLARI = new Map([
  [LAMBRI, [LAMBRI_PROFIL, LAMBRI_ENI, "Lambri", false]],
  [LAMBRI_ALU, [LAMBRI_ALU_PROFIL, LAMBRI_ALU_ENI, "Lambri alyumin", false]],
  [LAMBRI_YOTIQ, [LAMBRI_PROFIL, LAMBRI_ENI, "Lambri yotiq", true]],
  [LAMBRI_ALU_YOTIQ, [LAMBRI_ALU_PROFIL, LAMBRI_ALU_ENI, "Lambri alyumin yotiq", true]],
]);
export const HIVICH_6 = new Set([LAMBRI_PROFIL, LAMBRI_ALU_PROFIL]);

export function oyna_qalinligi(k, umumiy = null) {
  umumiy = umumiy || {};
  const q = get(k, "oyna_qalinligi") || get(umumiy, "oyna_qalinligi");
  if (q) return parseInt(q, 10);
  const sr = SERIYA_RAMA.get(get(k, "rama") || get(umumiy, "rama"));
  return sr ? sr.oyna_standart : 24;
}

// Oyna tarkibi (foydalanuvchi, 2026-11-30) — hisob.py dagi bilan bir xil
export const OYNA_QAVAT_CHEGARA = new Map([[2, [D("18.5"), D(25)]], [3, [D(29), D(32)]]]);
export const ALD_YU_YOQ = D(10);

export function _mm(x) {
  let t = x.toString();
  if (t.includes(".")) t = t.replace(/0+$/, "").replace(/\.$/, "");
  return t.replace(".", ",");
}

export function oyna_tarkibi(t) {
  if (typeof t !== "string" || !/^[ \t\n\r\f\v]*[0-9]/.test(t)) return null;
  const qism = t.split("/").map((x) => x.trim());
  if (qism.length % 2 === 0 || qism.length > 5) throw new HisobXato(`Oyna tarkibi notoʻgʻri: ${t} (oyna / butil / oyna)`);
  const oynalar = [], butillar = [];
  qism.forEach((q, i) => {
    if (i % 2 === 0) {
      const m = /^([0-9]+(?:[.,][0-9]+)?)[ \t\n\r\f\v]*(?:mm)?[ \t\n\r\f\v]+([^ \t\n\r\f\v][^]*)$/.exec(q);
      if (!m) throw new HisobXato(`Oyna tarkibi notoʻgʻri: ${t} (oyna: "3,5 Oq")`);
      oynalar.push([D(m[1].replace(",", ".")), m[2].trim()]);
    } else {
      const m = /^([0-9]+(?:[.,][0-9]+)?)[ \t\n\r\f\v]*(?:mm)?$/.exec(q);
      if (!m) throw new HisobXato(`Oyna tarkibi notoʻgʻri: ${t} (butil: "12")`);
      butillar.push(D(m[1].replace(",", ".")));
    }
  });
  if ([...oynalar.map(([o]) => o), ...butillar].some((x) => x.le(0))) throw new HisobXato(`Oyna tarkibi notoʻgʻri: ${t} (qalinlik musbat)`);
  const jami = pySum(oynalar.map(([o]) => o), D(0)).add(pySum(butillar, D(0)));
  const qavat = oynalar.length;
  if (qavat > 1) {
    const [a, b] = OYNA_QAVAT_CHEGARA.get(qavat);
    if (!(a.le(jami) && jami.le(b))) throw new HisobXato(`${qavat} qavatli oyna ${_mm(a)}–${_mm(b)} mm boʻladi: ${t} = ${_mm(jami)} mm`);
  }
  const qatlam = [];
  oynalar.forEach(([mm, tur], i) => {
    if (i) qatlam.push(_mm(butillar[i - 1]));
    qatlam.push(`${_mm(mm)} ${tur}`);
  });
  return { oynalar, butillar, jami, qavat, kalit: qatlam.join(" / ") };
}

export function oyna_kalit(t) {
  const tar = oyna_tarkibi(t);
  return tar ? tar.kalit : t;
}

const _sonmi = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
export function oyna_som(narxlar, t) {
  const tar = oyna_tarkibi(t);
  const on = get(narxlar || {}, "oyna_narx") || {};
  let jami = 0;
  for (const [mm, tur] of tar.oynalar) {
    const v = get(get(get(on, "oyna") || {}, tur) || {}, _mm(mm));
    if (!_sonmi(v)) return null;  // yoʻq yoki son emas — narxsiz
    jami += v;
  }
  if (tar.qavat > 1) {
    const x = get(get(on, "xizmat") || {}, String(tar.qavat));
    if (!_sonmi(x)) return null;
    jami += x;
  }
  return jami;
}

export function hivich_metr(kalit, standart) {
  const k = narx_kaliti(kalit);
  return ["ENG ", "ALD ", "PVX "].some((p) => k.startsWith(p)) || HIVICH_6.has(k.split(" ").at(-1)) ? 6 : standart;
}

export const RANG_SINONIM = { "Svetnoy (kraska)": "Svetnoy", "Svetnoy": "Svetnoy (kraska)" };

export function profil_narxi(narxlar, artikul, rang) {
  const d = get(req(narxlar, "profil_hivich"), artikul, {});
  if (!has(d, rang)) rang = get(RANG_SINONIM, rang, rang);
  return has(d, rang) ? get(d, rang) : get(d, "*");
}

export function rangsiz_profil(artikul) {
  let kod = asl_profil(String(artikul));
  kod = ["PVX ", "ENG ", "TERMO ", "ALD ", "BKT70 "].some((p) => kod.startsWith(p)) ? kod.split(" ").slice(1).join(" ") : kod;
  const metall = new Set([...ARMATURA.values()].map((x) => x[0]));
  return metall.has(kod) || (kod.endsWith("-2") && metall.has(kod.slice(0, -2)));
}

export function kesish_turkumi(artikul, turkum, rang_nomi) {
  return rangsiz_profil(artikul) ? "*" : narx_turkumi(null, artikul, turkum, rang_nomi);
}

export const GREY_TURKUM = "Laminatsiya grey";
export const LAMINAT_RANGLARI = ["grey", "z/d", "d/m", "sh/d", "alux"];

export function laminat_rang_nomi(rang_nomi) {
  const r = pyStrip(String(rang_nomi || "")).toLowerCase();
  return LAMINAT_RANGLARI.includes(r) ? r : null;
}
// Python str.strip() — boʻshliq belgilari
export const pyStrip = (x) => x.replace(/^[\s\u001c-\u001f\u0085]+|[\s\u001c-\u001f\u0085]+$/g, "");

export function narx_turkumi(narxlar, artikul, turkum, rang_nomi) {
  if (turkum !== "Laminatsiya") return turkum;
  rang_nomi = laminat_rang_nomi(rang_nomi);
  const a = String(artikul);
  const kod = asl_profil(a.startsWith("PVX ") ? a.slice(4) : a);
  const sr = PVX_PROFIL.get(kod);
  if (sr && has(get(sr, "nom_lam") || {}, kod) && (get(sr, "lam_alohida") || []).includes(rang_nomi || "grey"))
    return `Laminatsiya ${rang_nomi || "grey"}`;
  return turkum;
}

export const TOGRI_BELGI = "□";
export const TOGRI_IMPOST = new Set(["181", "185", "198"]);

export function kesish_profili(d) {
  const p = req(d, "profil");
  return TOGRI_IMPOST.has(p) && String(get(d, "nomi", "")).startsWith("Impost") ? p + TOGRI_BELGI : p;
}

export function asl_profil(p) {
  return String(p).endsWith(TOGRI_BELGI) ? p.slice(0, -1) : p;
}

export function narx_kaliti(profil) {
  profil = asl_profil(profil);
  if (["BKT70 ", "ENG ", "ALD ", "PVX ", "TERMO "].some((x) => profil.startsWith(x))) return profil;
  if (TERMO_PROFIL.has(profil)) return `TERMO ${profil}`;
  if (PVX_PROFIL.has(profil)) return `PVX ${profil}`;
  if (ALDOKS_PROFILLARI.has(profil)) return `ALD ${profil}`;
  return ENGELBERG_PROFILLARI.has(profil) ? `ENG ${profil}` : `BKT70 ${profil}`;
}

// ---------- Yoy (float) ----------
export class Yoy {
  constructor(cx, en, chuqurlik, y0 = 0.0) {
    this.en = fl(en); this.a = fl(chuqurlik);
    this.R = (this.en * this.en / 4 + this.a * this.a) / (2 * this.a);
    this.cx = fl(cx); this.y0 = fl(y0);
  }
  y(x, ichkari = 0.0) {
    const r = this.R - ichkari;
    const d = fl(x) - this.cx;
    return this.y0 + this.R - sqrt(Math.max(0.0, r * r - d * d));
  }
  chuqurlik(x1, x2) {
    x1 = fl(x1); x2 = fl(x2);
    const eng_baland = this.y(Math.min(Math.max(this.cx, x1), x2));
    return Df(pyRound(Math.max(this.y(x1), this.y(x2)) - eng_baland, 2));
  }
  qiyalik(x, ichkari = 0.0) {
    const r = this.R - fl(ichkari);
    return degrees(asin(Math.min(1.0, Math.abs(fl(x) - this.cx) / r)));
  }
  uch_qiyaligi() {
    return degrees(asin(Math.min(1.0, this.en / 2 / this.R)));
  }
  yarim_en(y, ichkari) {
    const r = this.R - fl(ichkari);
    const d = this.y0 + this.R - fl(y);
    const q = r * r - d * d;
    return q > 0 ? sqrt(q) : null;
  }
}
export function Arka(L, a) { return new Yoy(fl(L) / 2, L, a); }

// ---------- Zona ----------
export class Zona {
  constructor(en, boy, chap, ong, tepa, past, x = D(0), y = D(0), tepa_yoy = null, past_yoy = null) {
    Object.assign(this, { en, boy, chap, ong, tepa, past, x, y, tepa_yoy, past_yoy });
  }
  get ichki_en() { return this.en.sub(this.chap).sub(this.ong); }
  get ichki_boy() { return this.boy.sub(this.tepa).sub(this.past); }
}

const dinc = (d, k, n) => d.set(k, d.get(k, 0) + n);  // PyDict / Map: d[k] = d.get(k, 0) + n
const minc = (m, k, n) => m.set(k, (m.get(k) || 0) + n);
const pos = (x) => (x.gt(0) ? 1 : 0);

const UCH_TURI = {
  "tepa|chap": "chap", "tepa|oʻng": "oʻng", "past|chap": "oʻng", "past|oʻng": "chap",
  "chap|tepa": "oʻng", "chap|past": "chap", "oʻng|tepa": "chap", "oʻng|past": "oʻng",
};

export class Hisob {
  constructor(oyna_qalinligi, vertikal_r = true, lam = D(0), seriya = null, metall = "1.5", oyna_turi = null) {
    this.seriya = seriya || TERMO70;
    if (!ENG_METALL.includes(metall)) throw new HisobXato(`Metall qalinligi notoʻgʻri: ${metall} (1.5 yoki 2)`);
    this.metall = metall;
    this.lam = lam;
    this.eshik_tur = "balkon";
    this.shtapik = this.seriya.shtapik_qalinligi.add(lam);
    const turlar = this.seriya.shtapik.size ? [...this.seriya.shtapik.keys()] : SHTAPIK_TURLARI;
    this.asosiy_oyna = oyna_tarkibi(oyna_turi) ? oyna_turi : null;
    if (this.asosiy_oyna) oyna_qalinligi = this._turkum(oyna_tarkibi(oyna_turi)) ?? Math.min(...turlar);
    if (!(typeof oyna_qalinligi === "number" && turlar.includes(oyna_qalinligi))) {
      throw new HisobXato(`Oyna qalinligi uchun shtapik yoʻq: ${s(oyna_qalinligi)} mm (faqat ${[...turlar].sort((a, b) => a - b).map(String).join(" yoki ")})`);
    }
    this.qalinlik = oyna_qalinligi;
    this.vertikal_r = vertikal_r;
    this.profillar = new PyDict();
    this.oynalar = new PyDict();
    this.oyna_aniq = new PyDict();
    this.teng_tuzat = [D(0), D(0)];
    this.lambrilar = [];
    this.joriy_oyna = null;
    this.belgi = null;
    this.belgilangan = [];
    this.belgilangan_tur = [];
    this.yozuv_belgi = null;
    this.yozuvlar = [];
    this.ogohlantirishlar = [];
    this.qoida_yoq = [];
    this.ramalar = new Map();
    this.rama_perimetri = D(0);
    this.tabaqa_soni = 0;
    this.tabaqalar = new Map();
    this.tabaqa_boylari = [];
    this.rom_tabaqa_boylari = [];
    this.dvaynoylar = [];
    this.rom_qanotlari = [];
    this.dvaynoy_tomonlari = [];
    this.fortochkalar = [];
    this.impost_soni = 0;
    this.impost_uchi = 0;
    this.armatura_samorez = 0;
    this.lapsha_samorez = 0;
    this.medved_samorez = 0;
    this.r = D(0);
    this.eshik_qanotlari = [];
    this.eshiklar = [];
    this.markaziy_rezina = D(0);
    this.oyna_rezinasi = D(0);
    this.tabaqa_oyna_soni = 0;
    this.gluxoy_oyna_soni = 0;
    this.yakka_oyna_soni = 0;
    this.oyna_rezinasi_yu_yoq = D(0);
    this.arka = null;
    this.segment = false;
    this.segment_ramalar = 0;
    this.arka_metr = D(0);
    this.burchaklar = new PyDict();
    this.uchlar = new PyDict();
    this.arka_oyna_m2 = D(0);
  }

  static yoy_chuqurligi(yoy, z) { return yoy ? yoy.chuqurlik(z.x, z.x.add(z.en)) : D(0); }
  yoy_chuqurligi(yoy, z) { return Hisob.yoy_chuqurligi(yoy, z); }

  burchak(nomi, profil, uzunlik, matn) {
    const k = [nomi, profil, uzunlik];
    const eski = this.burchaklar.get(k);
    this.burchaklar.set(k, !eski || eski.split(" | ").includes(matn) ? matn : `${eski} | ${matn}`);
  }

  uch(nomi, profil, uzunlik, kosa, boshi90, oxiri90, boshi, oxiri, soni) {
    let m;
    if (!(boshi90 || oxiri90)) return;
    else if (boshi90 && oxiri90) m = "ikki uchi 90°";
    else m = UCH_TURI[`${kosa}|${oxiri90 ? boshi : oxiri}`];
    const d = this.uchlar.setdefault([nomi, profil, uzunlik], new Map());
    minc(d, m, soni);
  }

  rama_burchaklari() {
    const alfa = degrees(asin(Math.min(1.0, this.arka.en / 2 / this.arka.R)));
    return this.segment ? alfa / 2 : (90 + alfa) / 2;
  }

  static gradus(b) {
    b = pyRound(b, 2);
    if (b === 45 || b === 90 || b === 0) return null;
    return fmtF(b, 2).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",") + "°";
  }
  gradus(b) { return Hisob.gradus(b); }

  burchak_qosh(nomi, profil, uzunlik, uch, b) {
    const m = this.gradus(b);
    if (m) this.burchak(nomi, profil, uzunlik, `${uch} ${m}`);
  }

  _arka_burchak(profil, en, a, yon) {
    const m = this.gradus(this.rama_burchaklari());
    if (!m) return;
    this.burchak(yon[0], profil, yon[1], `${yon[2]} ${m}`);
    this.burchak("Rama arka", profil, en.add(a).add(this.seriya.arka_zapas), `ikki uchi ${m}`);
  }

  egilgan(nomi, profil, en, chuqurlik, egish = true) {
    const uzunlik = en.add(chuqurlik).add(this.seriya.arka_zapas);
    if (egish && this.seriya.arka_profilsiz) {
      this.arka_metr = this.arka_metr.add(uzunlik);
      return;
    }
    this.detal(nomi, profil, uzunlik, 1, false);
    if (egish) this.arka_metr = this.arka_metr.add(uzunlik);
  }

  detal(nomi, profil, uzunlik, soni, armatura = true) {
    if (uzunlik.le(0)) throw new HisobXato(`${nomi} uzunligi musbat emas: ${uzunlik}`);
    const key = [nomi, profil, uzunlik];
    dinc(this.profillar, key, soni);
    if (this.yozuv_belgi !== null) this.yozuvlar.push([this.yozuv_belgi, nomi, uzunlik]);
    if (armatura && ARMATURA.has(profil) && (this.seriya === ENGELBERG || this.seriya.laminat_yoq)) {
      let [arm, ayirma] = ARMATURA.get(profil);
      const u = uzunlik.sub(ayirma);
      if (u.le(0)) throw new HisobXato(`${nomi} juda kalta, armatura sigʻmaydi: ${uzunlik}`);
      if (this.metall === "2" && this.seriya === ENGELBERG && !arm.endsWith("-2")) arm += "-2";
      const akey = [`Armatura (${nomi.toLowerCase()})`, arm, u];
      dinc(this.profillar, akey, soni);
      const bitta = u.lt(ARMATURA_KALTA) ? 2 : ceil(u.div(ARMATURA_QADAM));
      this.armatura_samorez += bitta * soni;
    }
  }

  oyna(joy, ichki_en, ichki_boy, ayirma, arka = D(0), past = D(0), yonlar = 2, geo = null) {
    if (LAMBRI_TURLARI.has(this.joriy_oyna)) return this.lambri(joy, ichki_en, ichki_boy, truthy(arka) ? arka : past);
    let [en, en_a] = oyna_yaxlit(ichki_en.sub(this.teng_tuzat[0]), ayirma);
    let [boy, boy_a] = oyna_yaxlit(ichki_boy.sub(this.teng_tuzat[1]), ayirma);
    en_a = en_a.add(this.teng_tuzat[0]); boy_a = boy_a.add(this.teng_tuzat[1]);
    if (en.le(0) || boy.le(0)) throw new HisobXato(`${joy} oynasi uchun joy yetmaydi: ${en_a} × ${boy_a}`);
    const key = [joy, en, boy, oyna_kalit(this.joriy_oyna)];
    this._oyna_qosh(key, en_a, boy_a);
    const rez = D(2).mul(en).add(D(yonlar).mul(boy)).add(8).add(arka).add(past);
    this.oyna_rezinasi = this.oyna_rezinasi.add(rez);
    if (truthy(arka) || truthy(past)) this.arka_oyna_m2 = this.arka_oyna_m2.add(en.mul(boy).div(10000));
    const tar = this._tarkib();
    if (tar && tar.qavat === 1) {
      this.yakka_oyna_soni += 1;
      if (this.seriya === ALDOKS && tar.jami.ge(ALD_YU_YOQ)) this.oyna_rezinasi_yu_yoq = this.oyna_rezinasi_yu_yoq.add(rez);
    } else if (joy === "Gluxoy") this.gluxoy_oyna_soni += 1;
    else this.tabaqa_oyna_soni += 1;
    const tekis = 2 - pos(arka) - pos(past);
    if (tekis) this.detal("Shtapik gorizontal", this.sht_nomi(), ichki_en, tekis);
    for (const c of [arka, past]) if (truthy(c)) this.egilgan("Shtapik arka", this.sht_nomi(), ichki_en, c, false);
    if (geo && (truthy(arka) || truthy(past)) && yonlar === 2 && !this.segment && this.seriya.shtapik_arka_boshi)
      this._yoy_shtapik(geo, ichki_en, arka, past);
    else if (yonlar) this.detal("Shtapik vertikal", this.sht_nomi(true), ichki_boy.sub(this.sht_ayirma()), yonlar);
  }

  _yoy_shtapik(geo, ichki_en, arka, past) {
    const ust = truthy(arka) ? geo.tepa : null;
    const ost = truthy(past) ? geo.past : null;
    const yarim = this.sht_ayirma().div(2);
    const t = this.shtapik.toNumber();
    let tomonlar = [];
    for (const [x, ichga] of [[geo.x1, t], [geo.x2, -t]]) {
      const xl = fl(x) + ichga;
      const yt = ust ? Df(pyRound(ust[0].y(xl, ust[1] + t), 2)) : geo.y1;
      const yb = ost ? Df(pyRound(ost[0].y(xl, -(ost[1] + t)), 2)) : geo.y2;
      const u = yb.sub(yt).sub(yarim.mul((ust === null ? 1 : 0) + (ost === null ? 1 : 0)));
      const uchlar = [];
      if (ust) uchlar.push(["tepa", this.gradus(_tik_uch(ust[0].qiyalik(xl, ust[1] + t)))]);
      if (ost) uchlar.push(["past", this.gradus(_tik_uch(ost[0].qiyalik(xl, -(ost[1] + t))))]);
      tomonlar.push([u, uchlar.filter(([, m]) => m)]);
    }
    const nom = this.sht_nomi(true);
    const teng = (p, q) => p[0].eq(q[0]) && JSON.stringify(p[1]) === JSON.stringify(q[1]);
    if (teng(tomonlar[0], tomonlar[1])) tomonlar = [[tomonlar[0], 2]];
    else tomonlar = tomonlar.map((tt) => [tt, 1]);
    for (const [[u, uchlar], soni] of tomonlar) {
      if (u.le(0)) continue;
      this.detal("Shtapik vertikal", nom, u, soni);
      if (uchlar.length) this.burchak("Shtapik vertikal", nom, u, uchlar.map(([a, m]) => `${a} uchi ${m}`).join(", "));
    }
    for (const [yoy, c] of [[ust, arka], [ost, past]]) {
      if (!yoy) continue;
      const ich = yoy === ust ? yoy[1] : -yoy[1];
      const uch = (x) => {
        const b = yoy[0].qiyalik(x, ich);
        return b >= 89.99 ? null : this.gradus(90 - b);
      };
      const ms = [uch(geo.x1) || "90°", uch(geo.x2) || "90°"].map((m, i) => [Number(m.slice(0, -1).replace(",", ".")), i, m])
        .sort((p, q) => p[0] - q[0] || p[1] - q[1]).map((p) => p[2]);
      const [m1, m2] = ms.map((m) => (m === "90°" ? null : m));
      if (m1 || m2) {
        const matn = m1 === m2 ? `ikki uchi ${m1}` : `bir uchi ${m1 || "90°"}, ikkinchisi ${m2 || "90°"}`;
        this.burchak("Shtapik arka", this.sht_nomi(), ichki_en.add(c).add(this.seriya.arka_zapas), matn);
      }
    }
  }

  _tarkib() { return oyna_tarkibi(this.joriy_oyna !== null && this.joriy_oyna !== undefined ? this.joriy_oyna : this.asosiy_oyna); }

  _turkum(tar) {
    const turlar = [...(this.seriya.shtapik.size ? [...this.seriya.shtapik.keys()] : SHTAPIK_TURLARI)].sort((a, b) => a - b);
    if (tar.qavat === 1) {
      if (!YAKKA_OYNA.has(this.seriya.nomi)) throw new HisobXato(`${this.seriya.nomi}da bir qavatli oyna yoʻq: ${tar.kalit}`);
      return null;
    }
    if (tar.qavat === 3) {
      if (!turlar.includes(32)) throw new HisobXato(`${this.seriya.nomi}da 3 qavatli oyna yoʻq: ${tar.kalit}`);
      return 32;
    }
    return turlar[0];
  }

  sht_nomi(vertikal = false) {
    let g = this.qalinlik;
    const tar = this._tarkib();
    if (tar) {
      g = this._turkum(tar);
      if (g !== null && g !== this.qalinlik)
        throw new HisobXato(`Boʻlak oynasi (${tar.kalit}) konstruksiya oynasidan boshqa qalinlikda (${g} va ${s(this.qalinlik)} mm shtapik) — bir xil turkumdagi oyna tanlang`);
      if (g === null) {
        const [sht, chegara, qalin] = YAKKA_OYNA.get(this.seriya.nomi);
        return chegara !== null && tar.jami.ge(chegara) ? qalin : sht;
      }
    }
    if (this.seriya.shtapik.size) {
      if (!this.seriya.shtapik.has(g)) throw new KeyErr(g);
      return this.seriya.shtapik.get(g);
    }
    return vertikal && this.vertikal_r ? `G${g}-R` : `G${g}`;
  }

  sht_ayirma() { return this.seriya.shtapik_45 ? D(0) : D(2).mul(this.shtapik); }

  lambri(joy, ichki_en, ichki_boy, yoy = false) {
    if (truthy(yoy)) throw new HisobXato("Arkali boʻlakka lambri hozircha yoʻq");
    const [profil, eni, nom, yotiq] = LAMBRI_TURLARI.get(this.joriy_oyna);
    const en = ichki_en.sub(LAMBRI_AYIRMA), boy = ichki_boy.sub(LAMBRI_AYIRMA);
    if (en.le(0) || boy.le(0)) throw new HisobXato(`${joy} lambrisi uchun joy yetmaydi: ${en} × ${boy}`);
    const soni = ceil((yotiq ? boy : en).div(eni));
    this.detal(`${nom} (${joy.toLowerCase()})`, profil, yotiq ? en : boy, soni);
    this.lambrilar.push([joy, en, boy, soni, this.joriy_oyna]);
  }

  _oyna_qosh(key, en_a, boy_a) {
    dinc(this.oynalar, key, 1);
    const eski = this.oyna_aniq.get(key, null);
    this.oyna_aniq.set(key, eski == null ? [en_a, boy_a]
      : [en_a.lt(eski[0]) ? en_a : eski[0], boy_a.lt(eski[1]) ? boy_a : eski[1]]);
  }

  shakl_oyna(ichki_en, ichki_boy, tekis_gor, tekis_ver, yoylar) {
    if (LAMBRI_TURLARI.has(this.joriy_oyna)) throw new HisobXato("Shakldor (portal) oynaga lambri hozircha yoʻq");
    const [en, en_a] = oyna_yaxlit(ichki_en, D("1.5")), [boy, boy_a] = oyna_yaxlit(ichki_boy, D("1.5"));
    if (en.le(0) || boy.le(0)) throw new HisobXato(`Portal oynasi uchun joy yetmaydi: ${en_a} × ${boy_a}`);
    const key = ["Gluxoy (shakl)", en, boy, oyna_kalit(this.joriy_oyna)];
    this._oyna_qosh(key, en_a, boy_a);
    const tar = this._tarkib();
    if (tar && tar.qavat === 1) this.yakka_oyna_soni += 1;
    else this.gluxoy_oyna_soni += 1;
    this.arka_oyna_m2 = this.arka_oyna_m2.add(en.mul(boy).div(10000));
    let rezina = D(8).add(pySum(yoylar.map(([e, c]) => e.add(c))));
    for (const u of tekis_gor) {
      this.detal("Shtapik gorizontal", this.sht_nomi(), u, 1);
      rezina = rezina.add(u);
    }
    for (const u of tekis_ver) {
      if (u.gt(this.sht_ayirma())) {
        this.detal("Shtapik vertikal", this.sht_nomi(true), u.sub(this.sht_ayirma()), 1);
        rezina = rezina.add(u);
      }
    }
    for (const [e, c] of yoylar) this.egilgan("Shtapik arka", this.sht_nomi(), e, c, false);
    this.oyna_rezinasi = this.oyna_rezinasi.add(rezina);
    if (tar && tar.qavat === 1 && this.seriya === ALDOKS && tar.jami.ge(ALD_YU_YOQ)) this.oyna_rezinasi_yu_yoq = this.oyna_rezinasi_yu_yoq.add(rezina);
  }

  tabaqa(joy, profil, en, boy, { shtulp_yonida = false, rom = false, dvaynoy = false, fortochka = null, arka = D(0), past = D(0),
    ichki_impost = null, geo = null } = {}) {
    if (this.belgi !== null) {
      this.belgilangan.push([this.belgi, joy, en, boy]);
      this.belgilangan_tur.push(fortochka !== null ? "fortochka" : dvaynoy ? "dvaynoy" : rom ? "rom" : "eshik");
    }
    this.tabaqa_soni += 1;
    minc(this.tabaqalar, profil, 1);
    if (fortochka !== null) this.fortochkalar.push([en, boy, fortochka]);
    else if (dvaynoy) this.dvaynoylar.push([en, boy]);
    else {
      (rom ? this.rom_tabaqa_boylari : this.tabaqa_boylari).push(boy);
      if (rom) this.rom_qanotlari.push([en, boy]);
    }
    this.markaziy_rezina = this.markaziy_rezina.add(D(2).mul(en).add(shtulp_yonida ? boy : D(2).mul(boy)).add(arka).add(past));
    const tekis = 2 - pos(arka) - pos(past);
    if (tekis) this.detal("Tabaqa eni", profil, en, tekis);
    for (const c of [arka, past]) if (truthy(c)) this.egilgan("Tabaqa arka", profil, en, c);
    this.detal("Tabaqa boʻyi", profil, boy, 2);
    const ayirma = req(TABAQA_AYIRMA, profil).add(D(2).mul(this.lam));
    const oyna_ayirma = fortochka !== null ? this.seriya.fortochka_oyna : this.seriya.tabaqa_oyna;
    if (truthy(ichki_impost)) {
      if (!TABAQA_IMPOST_AYIRMA.has(profil)) throw new HisobXato(`${profil} qanoti ichiga impost hali yoʻq`);
      const chuqur = TABAQA_AYIRMA.get(profil).sub(TABAQA_IMPOST_AYIRMA.get(profil)).div(2);
      this._tabaqa_ichi(joy, en.sub(ayirma), boy.sub(ayirma), oyna_ayirma, ichki_impost, truthy(arka) ? arka : past,
        chuqur, [true, true, true, true]);
    } else {
      this.oyna(joy, en.sub(ayirma), boy.sub(ayirma), oyna_ayirma, arka, past, 2, _geo_ich(geo, ayirma.div(2), ayirma.div(2)));
    }
  }

  _tabaqa_ichi(joy, ichki_en, ichki_boy, oyna_ayirma, ii, yoy, chuqur = D(0), tabaqada = [true, true, true, true]) {
    if (truthy(yoy)) throw new HisobXato("Arkali tabaqa ichiga impost hozircha yoʻq");
    const vertikal = get(ii, "yonalish") === "vertikal";
    if (!vertikal && get(ii, "yonalish") !== "gorizontal") throw new HisobXato("Tabaqa ichi impost yoʻnalishi vertikal yoki gorizontal boʻlishi kerak");
    let olch = [...(get(ii, "olchamlar") || [])];
    if (olch.length < 2) throw new HisobXato("Tabaqa ichi impostida kamida 2 boʻlak boʻladi");
    const bolaklar = [...(get(ii, "bolaklar") || Array(olch.length).fill(null))];
    if (bolaklar.length !== olch.length) throw new HisobXato("Tabaqa ichi: bolaklar va olchamlar soni bir xil boʻlishi kerak");
    const impost = this.seriya.impost;
    const tana = D(2).mul(req(IMPOST_YARMI, impost).add(this.lam.div(2)));
    const jami = (vertikal ? ichki_en : ichki_boy).sub(tana.mul(olch.length - 1));
    const berilgan = olch.filter((x) => x !== null).map((x) => D(x));
    const boshlar = olch.length - berilgan.length;
    const qolgan = jami.sub(pySum(berilgan, D(0)));
    if (boshlar === 0 && !qolgan.isZero) throw new HisobXato(`Tabaqa ichi boʻlaklari jami ${jami} boʻlishi kerak, ${jami.sub(qolgan)} berilgan`);
    const teng = boshlar ? qolgan.div(boshlar) : D(0);
    olch = olch.map((x) => (x !== null ? D(x) : teng));
    if (olch.some((x) => x.le(0))) throw new HisobXato(`Tabaqa ichiga impost sigʻmaydi: ichki ${ichki_en} × ${ichki_boy}`);
    const n = olch.length - 1;
    const [chap, ong, tepa, past] = tabaqada;
    const uchlar = vertikal ? [tepa, past] : [chap, ong];
    _yozuv(this, has(ii, "_yol") ? ["ii", ii._yol] : null, () => {
      this.detal("Tabaqa ichi impost", impost, (vertikal ? ichki_boy : ichki_en).add(chuqur.mul(uchlar.filter(Boolean).length)), n);
    });
    this.impost_soni += n;
    olch.forEach((x, i) => {
      const bola = bolaklar[i];
      const [en, boy] = vertikal ? [x, ichki_boy] : [ichki_en, x];
      const boshi = i === 0, oxiri = i === n;
      const yon = vertikal ? [chap && boshi, ong && oxiri, tepa, past] : [chap, ong, tepa && boshi, past && oxiri];
      const eski = this.joriy_oyna;
      if (bola && get(bola, "oyna_turi")) this.joriy_oyna = bola.oyna_turi;
      try {
        if (bola && truthy(get(bola, "olchamlar"))) this._tabaqa_ichi(joy, en, boy, oyna_ayirma, bola, yoy, chuqur, yon);
        else this.oyna(joy, en, boy, oyna_ayirma);
      } finally {
        this.joriy_oyna = eski;
      }
    });
  }

  rama(profil, en, boy) {
    this.medved_samorez += medved_soni(en, boy);
    if (this.segment) {
      const a = Df(this.arka.a);
      this.segment_ramalar += 1;
      this.rama_perimetri = this.rama_perimetri.add(en.add(en).add(a));
      this.detal("Rama eni", profil, en, 1);
      this.egilgan("Rama arka", profil, en, a);
      this._arka_burchak(profil, en, a, ["Rama eni", en, "ikki uchi"]);
      return;
    }
    minc(this.ramalar, profil, 1);
    if (this.arka) {
      const a = Df(this.arka.a);
      this.rama_perimetri = this.rama_perimetri.add(en.add(D(2).mul(boy.sub(a))).add(en).add(a));
      const zapas = this.seriya.rama_payvand;
      this.detal("Rama eni", profil, en.add(zapas), 1);
      this.detal("Rama boʻyi", profil, boy.sub(a).add(zapas), 2);
      this.egilgan("Rama arka", profil, en, a);
      this._arka_burchak(profil, en, a, ["Rama boʻyi", boy.sub(a).add(zapas), "tepa uchi"]);
      return;
    }
    this.rama_perimetri = this.rama_perimetri.add(D(2).mul(en.add(boy)));
    const zapas = this.seriya.rama_payvand;
    this.detal("Rama eni", profil, en.add(zapas), 2);
    this.detal("Rama boʻyi", profil, boy.add(zapas), 2);
  }

  eslatma(royxat, matn) { if (!royxat.includes(matn)) royxat.push(matn); }
}

function _tashqari_eshik_bor(b) {
  if (req(b, "tur") === "eshik") return get(b, "ochilish") === "tashqariga";
  return (get(b, "bolaklar", []) || []).some((x) => _tashqari_eshik_bor(x));
}

function _olchamlar(b, jami, ayirmalar) {
  const olchamlar = req(b, "olchamlar");
  if (olchamlar.length !== req(b, "bolaklar").length || olchamlar.length < 2)
    throw new HisobXato("Boʻlak va oʻlchamlar soni bir xil, kamida 2 ta boʻlishi kerak");
  const berilgan = olchamlar.filter((x) => x !== null).map((x) => D(x));
  if (berilgan.some((x) => x.le(0))) throw new HisobXato("Boʻlak oʻlchami musbat boʻlishi kerak");
  const qoldiq = jami.sub(pySum(berilgan));
  const boshlar = olchamlar.map((x, i) => (x === null ? i : -1)).filter((i) => i >= 0);
  if (boshlar.length) {
    if (qoldiq.le(0)) throw new HisobXato("Boʻlaklar konstruksiyadan katta");
    let ichki = qoldiq.sub(pySum(boshlar.map((i) => ayirmalar[i]))).div(boshlar.length);
    ichki = ichki.quantize(D("0.01"), ROUND_HALF_UP);
    const natija = olchamlar.map((x) => (x === null ? null : D(x)));
    for (const i of boshlar.slice(0, -1)) natija[i] = ichki.add(ayirmalar[i]);
    natija[boshlar.at(-1)] = qoldiq.sub(pySum(boshlar.slice(0, -1).map((i) => natija[i])));
    return natija;
  }
  if (!qoldiq.isZero) throw new HisobXato(`Boʻlaklar yigʻindisi ${jami} ga teng emas`);
  return olchamlar.map((x) => D(x));
}

function _bolinish(b, z, h, ctx) {
  const vertikal = req(b, "yonalish") === "vertikal";
  if (!["vertikal", "gorizontal"].includes(b.yonalish)) throw new HisobXato(`Nomaʼlum yoʻnalish: ${s(b.yonalish)}`);
  if (truthy(get(b, "lapsha"))) throw new HisobXato("Lapsha faqat alohida ramalar orasida boʻladi (rama ichida — impost)");
  if (get(b, "egilgan") !== null) return _egilgan_bolinish(b, z, h, ctx);
  if (_chift_mask(b).some(Boolean) || _chift_mask(b, "tashqi").some(Boolean)) return _chift_bolinish(b, z, h, ctx, vertikal);
  if (vertikal && _tashqari_eshik_bor(b))
    throw new HisobXato("Tashqariga ochiladigan eshik yonidagi oyna alohida ramada boʻladi: 'lapshali' turini ishlating");
  const yarmi = ctx.yarmi;
  const oxirgi = (get(b, "olchamlar") || []).length - 1;
  const chetlar = (i) => [i > 0 ? yarmi : vertikal ? z.chap : z.tepa, i < oxirgi ? yarmi : vertikal ? z.ong : z.past];
  const olchamlar = _olchamlar(b, vertikal ? z.en : z.boy, Array.from({ length: oxirgi + 1 }, (_, i) => pySum(chetlar(i))));
  const nomi = vertikal ? "Impost vertikal" : "Impost gorizontal";
  const turlar = _impost_turlari(b, h, ctx);
  let joy = D(0);
  olchamlar.slice(0, -1).forEach((o, i) => {
    joy = joy.add(o);
    const u = _impost_uzunligi(vertikal, joy, z, h);
    _yozuv(h, has(b, "_yol") ? ["imp", b._yol, i + 1] : null, () => h.detal(nomi, turlar[i], u, 1));
    _impost_burchagi(nomi, turlar[i], u, vertikal, joy, z, h);
  });
  h.impost_soni += olchamlar.length - 1;
  const ichki_ctx = { ...ctx, bolinish_ichida: true };
  // teng boʻlaklar (foydalanuvchi, 2026-12-25): qoldiq (0,01) oxirgisida — oynasi birinchisidek yaxlitlanadi
  const teng = req(b, "olchamlar").map((x, i) => (x == null ? i : -1)).filter((i) => i >= 0);
  const asos = teng.length > 1 ? olchamlar[teng[0]].sub(pySum(chetlar(teng[0]))) : null;
  const o = vertikal ? 0 : 1;
  const tashqi = h.teng_tuzat[o];
  h.teng_tuzat[o] = D(0);
  let q = D(0);
  const bolaklar = req(b, "bolaklar");
  for (let i = 0; i < Math.min(olchamlar.length, bolaklar.length); i++) {
    const olcham = olchamlar[i], bola = bolaklar[i];
    const [boshi, oxiri] = chetlar(i);
    let yangi;
    if (vertikal) yangi = new Zona(olcham, z.boy, boshi, oxiri, z.tepa, z.past, z.x.add(q), z.y, z.tepa_yoy, z.past_yoy);
    else yangi = new Zona(z.en, olcham, z.chap, z.ong, boshi, oxiri, z.x, z.y.add(q), i === 0 ? z.tepa_yoy : null, i === oxirgi ? z.past_yoy : null);
    q = q.add(olcham);
    let farq = asos != null && teng.includes(i) ? olcham.sub(boshi).sub(oxiri).sub(asos) : D(0);
    const tur = get(bola, "tur");
    if (truthy(farq) && !(tur === "gluxoy"
        || ((tur === "tabaqa" || tur === "eshik") && !truthy(get(bola, "tabaqa_impost")) && (tur === "tabaqa" || get(bola, "tabaqa_soni", 1) === 1))
        || (tur === "bolinish" && get(bola, "yonalish") !== b.yonalish))) farq = D(0);
    h.teng_tuzat[o] = h.teng_tuzat[o].add(farq);
    try {
      _bolak(bola, yangi, h, ichki_ctx);
    } finally {
      h.teng_tuzat[o] = h.teng_tuzat[o].sub(farq);
    }
  }
  h.teng_tuzat[o] = tashqi;
}

export const IMPOST_TURLARI = new Map([["183", new Set(["182", "181", "198", "185"])]]);

function _impost_turlari(b, h, ctx) {
  const n = Math.max((get(b, "olchamlar") || []).length - 1, 0);
  const t = get(b, "impost_profil");
  if (!truthy(t)) return Array(n).fill(ctx.impost);
  if (!Array.isArray(t) || t.length !== n) throw new HisobXato("impost_profil roʻyxati impostlar soniga teng emas");
  const ruxsat = IMPOST_TURLARI.get(ctx.rama) || new Set();
  for (const x of t) if (x && !ruxsat.has(x)) throw new HisobXato(`${h.seriya.nomi}da impost oʻrnida ${s(x)} boʻlmaydi`);
  return t.map((x) => x || ctx.impost);
}

function _chift_mask(b, kalit = "chift") {
  const n = Math.max((get(b, "olchamlar") || []).length - 1, 0);
  const c = get(b, kalit);
  if (Array.isArray(c)) {
    if (c.length !== n) throw new HisobXato("Chift Quloq roʻyxati impostlar soniga teng emas");
    return c.map((x) => truthy(x));
  }
  return Array(n).fill(truthy(c));
}

const pdec = (d, k, n) => {  // h.profillar[k] -= n; 0 boʻlsa oʻchiriladi
  if (!d.has(k)) throw new KeyErr(k);
  d.set(k, d.get(k) - n);
  if (!d.get(k)) d.delete(k);
};

function _chift_bolinish(b, z, h, ctx, vertikal) {
  const profil = h.seriya.chift;
  if (!profil) throw new HisobXato(`${h.seriya.nomi}da Chift Quloq va tashqi chetigacha impost yoʻq`);
  if (ctx.bolinish_ichida && !h.arka && !h.segment && "kesim" in ctx) return _ichki_chift(b, z, h, ctx, vertikal, profil);
  if (ctx.bolinish_ichida || h.arka || h.segment)
    throw new HisobXato("Chift Quloq va tashqi chetigacha impost faqat ramaning birinchi boʻlinishida (arkasiz) boʻladi");
  const chift = _chift_mask(b);
  const tashqi = _chift_mask(b, "tashqi");
  const mask = chift.map((c, i) => c || tashqi[i]);
  const turlar = _impost_turlari(b, h, ctx);
  const cy = req(IMPOST_YARMI, profil).add(h.lam.div(2));
  const iy = ctx.yarmi;
  const oxirgi = (get(b, "olchamlar") || []).length - 1;
  const chetlar = (i) => [i > 0 ? (chift[i - 1] ? cy : iy) : vertikal ? z.chap : z.tepa,
    i < oxirgi ? (chift[i] ? cy : iy) : vertikal ? z.ong : z.past];
  const olchamlar = _olchamlar(b, vertikal ? z.en : z.boy, Array.from({ length: oxirgi + 1 }, (_, i) => pySum(chetlar(i))));
  const rama = ctx.rama;
  const zapas = h.seriya.rama_payvand;
  const kalit = [vertikal ? "Rama eni" : "Rama boʻyi", rama, (vertikal ? z.en : z.boy).add(zapas)];
  pdec(h.profillar, kalit, 2);
  let joy = D(0), bosh = D(0), oldingi = null;
  for (let i = 0; i < olchamlar.length; i++) {
    joy = joy.add(olchamlar[i]);
    if (i === oxirgi || mask[i]) {
      const chap_y = oldingi !== null ? (chift[oldingi] ? cy : iy) : 0;
      const ong_y = i < oxirgi ? (chift[i] ? cy : iy) : 0;
      const uz = joy.sub(bosh).add(zapas).sub(chap_y).sub(ong_y);
      const b90 = oldingi !== null;
      const o90 = i < oxirgi;
      oldingi = i < oxirgi ? i : null;
      _yozuv(h, has(b, "_yol") ? ["kosa", b._yol, i] : null, () => h.detal(kalit[0], rama, uz, 2));
      for (const kosa of vertikal ? ["tepa", "past"] : ["chap", "oʻng"])
        h.uch(kalit[0], rama, uz, kosa, b90, o90, ...(vertikal ? ["chap", "oʻng"] : ["tepa", "past"]), 1);
      bosh = joy;
    }
    if (i === oxirgi) break;
    if (mask[i]) {
      _yozuv(h, has(b, "_yol") ? ["imp", b._yol, i + 1] : null, () => {
        if (chift[i]) h.detal(vertikal ? "Chift Quloq vertikal" : "Chift Quloq gorizontal", profil, vertikal ? z.boy : z.en, 1);
        else h.detal(vertikal ? "Impost vertikal" : "Impost gorizontal", turlar[i], vertikal ? z.boy : z.en, 1);
      });
      h.impost_soni += 2;
    } else {
      const nomi = vertikal ? "Impost vertikal" : "Impost gorizontal";
      _yozuv(h, has(b, "_yol") ? ["imp", b._yol, i + 1] : null, () => h.detal(nomi, turlar[i], _impost_uzunligi(vertikal, joy, z, h), 1));
      h.impost_soni += 1;
    }
  }
  const ichki_ctx = { ...ctx, bolinish_ichida: true };
  let q = D(0);
  const bolaklar = req(b, "bolaklar");
  for (let i = 0; i < Math.min(olchamlar.length, bolaklar.length); i++) {
    const [boshi, oxiri] = chetlar(i);
    const olcham = olchamlar[i];
    const yangi = vertikal ? new Zona(olcham, z.boy, boshi, oxiri, z.tepa, z.past, z.x.add(q), z.y)
      : new Zona(z.en, olcham, z.chap, z.ong, boshi, oxiri, z.x, z.y.add(q));
    q = q.add(olcham);
    _bolak(bolaklar[i], yangi, h, ichki_ctx);
  }
}

function _ichki_chift(b, z, h, ctx, vertikal, profil) {
  if (_chift_mask(b, "tashqi").some(Boolean)) throw new HisobXato("Tashqi chetigacha impost faqat ramaning birinchi boʻlinishida boʻladi");
  const chift = _chift_mask(b);
  const turlar = _impost_turlari(b, h, ctx);
  const cy = req(IMPOST_YARMI, profil).add(h.lam.div(2));
  const iy = ctx.yarmi;
  const oxirgi = (get(b, "olchamlar") || []).length - 1;
  const chetlar = (i) => [i > 0 ? (chift[i - 1] ? cy : iy) : vertikal ? z.chap : z.tepa,
    i < oxirgi ? (chift[i] ? cy : iy) : vertikal ? z.ong : z.past];
  const olchamlar = _olchamlar(b, vertikal ? z.en : z.boy, Array.from({ length: oxirgi + 1 }, (_, i) => pySum(chetlar(i))));
  let jami, d1, d2, k1, k2, t1, t2;
  if (vertikal) [jami, d1, d2, k1, k2, t1, t2] = [z.boy, z.tepa, z.past, z.y.eq(0), z.y.add(z.boy).eq(ctx.rama_boy), "tepa", "past"];
  else [jami, d1, d2, k1, k2, t1, t2] = [z.en, z.chap, z.ong, z.x.eq(0), z.x.add(z.en).eq(ctx.rama_en), "chap", "ong"];
  const uz = jami.sub(k1 ? 0 : d1).sub(k2 ? 0 : d2);
  let joy = D(0);
  olchamlar.slice(0, -1).forEach((o, i) => {
    joy = joy.add(o);
    _yozuv(h, has(b, "_yol") ? ["imp", b._yol, i + 1] : null, () => {
      if (chift[i]) {
        h.detal(vertikal ? "Chift Quloq vertikal" : "Chift Quloq gorizontal", profil, uz, 1);
        const joyi = (vertikal ? z.x : z.y).add(joy);
        for (const [kosa, tomon] of [[k1, t1], [k2, t2]]) if (kosa) ctx.kesim[tomon].push(joyi);
        h.impost_uchi += (k1 ? 0 : 1) + (k2 ? 0 : 1) + 2 * ((k1 ? 1 : 0) + (k2 ? 1 : 0));
      } else {
        const nomi = vertikal ? "Impost vertikal" : "Impost gorizontal";
        h.detal(nomi, turlar[i], _impost_uzunligi(vertikal, joy, z, h), 1);
        h.impost_soni += 1;
      }
    });
  });
  let q = D(0);
  const bolaklar = req(b, "bolaklar");
  for (let i = 0; i < Math.min(olchamlar.length, bolaklar.length); i++) {
    const [boshi, oxiri] = chetlar(i);
    const olcham = olchamlar[i];
    const yangi = vertikal ? new Zona(olcham, z.boy, boshi, oxiri, z.tepa, z.past, z.x.add(q), z.y)
      : new Zona(z.en, olcham, z.chap, z.ong, boshi, oxiri, z.x, z.y.add(q));
    q = q.add(olcham);
    _bolak(bolaklar[i], yangi, h, ctx);
  }
}

function _kosa_kesimlari(profil, en, boy, h, kesim, cy, yol = null) {
  const zapas = h.seriya.rama_payvand;
  for (const tomon of ["chap", "ong", "tepa", "past"]) {
    const joylar = kesim[tomon];
    if (!joylar.length) continue;
    const [nomi, jami] = tomon === "chap" || tomon === "ong" ? ["Rama boʻyi", boy] : ["Rama eni", en];
    const kalit = [nomi, profil, jami.add(zapas)];
    if (!truthy(h.profillar.get(kalit))) throw new HisobXato("Bu chift joylashuvi hali hisoblanmaydi (kosa allaqachon boʻlingan)");
    pdec(h.profillar, kalit, 1);
    const nuqta = [D(0), ...[...joylar].sort((p, q) => p.cmp(q)), jami];
    for (let j = 0; j + 1 < nuqta.length; j++) {
      const a = nuqta[j], c = nuqta[j + 1];
      _yozuv(h, yol !== null && yol !== undefined ? ["kesik", yol, `${tomon}:${pyStr(a.add(c).div(2).toNumber())}`] : null, () => {
        const u = c.sub(a).sub(a.gt(0) ? cy : 0).sub(c.lt(jami) ? cy : 0).add(zapas);
        h.detal(nomi, profil, u, 1);
        h.uch(nomi, profil, u, tomon === "ong" ? "oʻng" : tomon, a.gt(0), c.lt(jami),
          ...(tomon === "chap" || tomon === "ong" ? ["tepa", "past"] : ["chap", "oʻng"]), 1);
      });
    }
  }
}

function _egilgan_bolinish(b, z, h, ctx) {
  if (get(b, "yonalish") !== "gorizontal" || (get(b, "bolaklar") || []).length !== 2)
    throw new HisobXato("Egilgan impost faqat yotiq, 2 boʻlakli boʻlinishda boʻladi");
  const eg = req(b, "egilgan") || {};
  let c;
  if (get(eg, "chuqurlik") !== null) c = D(eg.chuqurlik);
  else if (z.tepa_yoy) c = h.yoy_chuqurligi(z.tepa_yoy, z);
  else throw new HisobXato("Egilgan impost chuqurligi berilmagan (tepada arka yoʻq, parallel boʻlolmaydi)");
  const yarmi = ctx.yarmi;
  const olchamlar = _olchamlar(b, z.boy, [z.tepa.add(yarmi), yarmi.add(z.past)]);
  const tepa_ol = olchamlar[0];
  if (c.le(0) || c.gt(z.en.div(2)))
    throw new HisobXato(`Egilgan impost chuqurligi 0 dan katta va eni yarmidan katta boʻlmasligi kerak: ${c}`);
  if (tepa_ol.add(c).ge(z.boy)) throw new HisobXato("Egilgan impost uchlari boʻlakdan pastga tushib ketdi: chuqurlik yoki oʻlcham katta");
  const yoy = new Yoy(z.x.add(z.en.div(2)), z.en, c, z.y.add(tepa_ol));
  h.egilgan("Impost egilgan", ctx.impost, z.ichki_en, c);
  h.burchak_qosh("Impost egilgan", ctx.impost, z.ichki_en.add(c).add(h.seriya.arka_zapas), "ikki uchi",
    90 - new Yoy(0, z.ichki_en, c).uch_qiyaligi());
  h.impost_soni += 1;
  const ichki_ctx = { ...ctx, bolinish_ichida: true };
  _bolak(b.bolaklar[0], new Zona(z.en, tepa_ol.add(c), z.chap, z.ong, z.tepa, yarmi, z.x, z.y, z.tepa_yoy, yoy), h, ichki_ctx);
  _bolak(b.bolaklar[1], new Zona(z.en, z.boy.sub(tepa_ol), z.chap, z.ong, yarmi, z.past, z.x, z.y.add(tepa_ol), yoy, z.past_yoy), h, ichki_ctx);
}

function _impost_burchagi(nomi, profil, u, vertikal, joy, z, h) {
  if (vertikal) {
    for (const [yoy, ichkari, uch] of [[z.tepa_yoy, z.tepa, "tepa uchi"], [z.past_yoy, z.past.neg(), "past uchi"]]) {
      if (yoy) h.burchak_qosh(nomi, profil, u, uch, 90 - yoy.qiyalik(z.x.add(joy), ichkari));
    }
    return;
  }
  const yoy = z.tepa_yoy;
  const y = z.y.add(joy).toNumber();
  if (!yoy || y >= Math.max(yoy.y(z.x), yoy.y(z.x.add(z.en)))) return;
  const yarim = yoy.yarim_en(y, z.tepa.toNumber());
  if (yarim === null) throw new TypeError("unsupported operand type(s) for -: 'float' and 'NoneType'");
  const uchlar = [yoy.cx - yarim, yoy.cx + yarim].filter((x) => z.x.add(z.chap).toNumber() < x && x < z.x.add(z.en).sub(z.ong).toNumber());
  if (uchlar.length) {
    const b = yoy.qiyalik(uchlar[0], z.tepa.toNumber());
    h.burchak_qosh(nomi, profil, u, uchlar.length === 2 ? "ikki uchi" : "yoyga tegadigan uchi", b);
  }
}

function _impost_uzunligi(vertikal, joy, z, h) {
  if (!z.tepa_yoy && !z.past_yoy) return vertikal ? z.ichki_boy : z.ichki_en;
  let uzunlik;
  if (vertikal) {
    const x = z.x.add(joy).toNumber();
    const tepa = z.tepa_yoy ? z.tepa_yoy.y(x, z.tepa.toNumber()) : z.y.add(z.tepa).toNumber();
    const past = z.past_yoy ? z.past_yoy.y(x, -z.past.toNumber()) : z.y.add(z.boy).sub(z.past).toNumber();
    uzunlik = Df(pyRound(past - tepa, 2));
  } else {
    const yoy = z.tepa_yoy;
    const y = z.y.add(joy).toNumber();
    if (!yoy || y >= Math.max(yoy.y(z.x), yoy.y(z.x.add(z.en)))) return z.ichki_en;
    const yarim = yoy.yarim_en(y, z.tepa.toNumber());
    if (yarim === null) throw new HisobXato("Yotiq impost arkadan tashqarida qoldi");
    const chap = Math.max(z.x.add(z.chap).toNumber(), yoy.cx - yarim);
    const ong = Math.min(z.x.add(z.en).sub(z.ong).toNumber(), yoy.cx + yarim);
    uzunlik = Df(pyRound(ong - chap, 2));
  }
  if (uzunlik.le(0)) throw new HisobXato("Impost arkadan tashqarida qoldi");
  return uzunlik;
}

function _portal(b, z, h, ctx) {
  const yarmi = ctx.yarmi, impost = ctx.impost;
  const bol = get(b, "bolaklar") || [];
  if (bol.length !== 4 || !truthy(bol[1]) || !truthy(bol[0]) || get(bol[0], "tur") !== "gluxoy")
    throw new HisobXato("Portal: bolaklar [U oyna (gluxoy), arka ostidagi, chap pastki, oʻng pastki] boʻlishi kerak");
  if (z.past_yoy) throw new HisobXato("Portal ostida yoy boʻlmaydi");
  const tY = z.tepa_yoy;
  let chap = get(b, "chap") !== null ? get(b, "chap") : get(b, "ong");
  let ong = get(b, "ong") !== null ? get(b, "ong") : chap;
  chap = chap !== null ? D(chap) : z.en.div(3);
  ong = ong !== null ? D(ong) : z.en.div(3);
  const tepa = D(req(b, "tepa"));
  const orta = z.en.sub(chap).sub(ong);
  const c = get(b, "chuqurlik") !== null ? D(b.chuqurlik) : orta.div(2);
  if (chap.le(z.chap.add(yarmi)) || ong.le(z.ong.add(yarmi)) || orta.le(D(2).mul(yarmi)))
    throw new HisobXato("Portal: yon ustunlar yoki oʻrta juda tor");
  if (c.le(0) || c.gt(orta.div(2))) throw new HisobXato(`Portal arkasi chuqurligi 0 dan katta, oʻrta eni yarmidan katta boʻlmasligi kerak: ${c}`);
  if (tepa.le(z.tepa.add(yarmi)) || tepa.add(c).ge(z.boy.sub(z.past)))
    throw new HisobXato("Portal arkasi boʻlakka sigʻmaydi: tepa yoki chuqurlik notoʻgʻri");
  const xa = z.x.add(chap);
  const yoy = new Yoy(xa.add(orta.div(2)), orta, c, z.y.add(tepa));
  const tepa_ichki = z.y.add(z.tepa);
  const cx = xa.add(orta.div(2));
  const ust = (x) => (tY ? Df(pyRound(tY.y(x, z.tepa.toNumber()), 2)) : tepa_ichki);
  const ust_eng = (x1, x2) => {
    if (!tY) return tepa_ichki;
    const m = Df(tY.cx);
    const a = x1.gt(m) ? x1 : m;  // max(D(cx), x1) — teng boʻlsa birinchisi
    return ust(x2.lt(a) ? x2 : a);  // min(…, x2)
  };
  const ys = z.y.add(tepa).add(c);
  const xb = z.x.add(z.en).sub(ong);
  if (tY && (ust(xa).add(yarmi).ge(ys) || ust(xb).add(yarmi).ge(ys) || ust_eng(xa, xb).ge(z.y.add(tepa).sub(D(2).mul(yarmi)))))
    throw new HisobXato("Portal arkasi rama arkasiga tegib qoldi: tepa yoki yon ustunlarni oʻzgartiring");
  const pastki = z.y.add(z.boy).sub(z.past);
  const ichki_ctx = { ...ctx, bolinish_ichida: true };

  h.detal("Impost vertikal", impost, pastki.sub(ys), 2);
  h.egilgan("Impost egilgan", impost, orta.sub(D(2).mul(yarmi)), c);
  h.burchak_qosh("Impost egilgan", impost, orta.sub(D(2).mul(yarmi)).add(c).add(h.seriya.arka_zapas), "ikki uchi", yoy.uch_qiyaligi());
  h.impost_soni += 3;

  const oyoqlar = [];
  for (const [kalit, bola, x0, en, ichki_chap, ichki_ong, tashqi] of [
    ["chap_boy", bol[2], z.x, chap, z.chap, yarmi, z.chap],
    ["ong_boy", bol[3], z.x.add(z.en).sub(ong), ong, yarmi, z.ong, z.ong],
  ]) {
    const eni = en.sub(tashqi).sub(yarmi);
    if (get(b, kalit) === null) {
      if (truthy(bola)) throw new HisobXato(`Portal: ${kalit} berilmagan, pastki boʻlak boʻlmaydi`);
      oyoqlar.push([eni, pastki]);
      continue;
    }
    const yb = D(b[kalit]);
    const x_ichki = kalit === "chap_boy" ? z.x.add(z.chap) : z.x.add(z.en).sub(z.ong);
    if (tY && z.y.add(yb).sub(yarmi).le(ust(x_ichki).add(D(2).mul(h.shtapik))))
      throw new HisobXato("Portal: yon yotiq impost rama arkasidan pastda boʻlishi kerak");
    if (yb.le(tepa.add(c)) || yb.ge(z.boy.sub(z.past).sub(yarmi)))
      throw new HisobXato("Portal: yon yotiq impost arka boshlanishidan pastda va boʻlak ichida boʻlishi kerak");
    if (!truthy(bola)) throw new HisobXato(`Portal: ${kalit} bor, pastki boʻlak yoʻq`);
    h.detal("Impost gorizontal", impost, eni, 1);
    h.impost_soni += 1;
    _bolak(bola, new Zona(en, z.boy.sub(yb), ichki_chap, ichki_ong, yarmi, z.past, x0, z.y.add(yb)), h, ichki_ctx);
    oyoqlar.push([eni, z.y.add(yb).sub(yarmi)]);
  }

  _bolak(bol[1], new Zona(orta, z.boy.sub(tepa), yarmi, yarmi, yarmi, z.past, xa, z.y.add(tepa), yoy, null), h, ichki_ctx);

  const eski = h.joriy_oyna;
  if (get(bol[0], "oyna_turi")) h.joriy_oyna = bol[0].oyna_turi;
  try {
    if (get(b, "tepa_impost", true)) {
      const ti = z.y.add(tepa).sub(yarmi).sub(ust(cx));
      h.detal("Impost vertikal", impost, ti, 1);
      h.impost_soni += 1;
      const juft = [[z.x, cx, z.x.add(z.chap)], [cx, z.x.add(z.en), z.x.add(z.en).sub(z.ong)]];
      for (let j = 0; j < Math.min(oyoqlar.length, 2); j++) {
        const [eni, yb] = oyoqlar[j];
        const [x1, x2, x_chet] = juft[j];
        const yarim_en = (x_chet.lt(cx) ? cx.sub(x_chet) : x_chet.sub(cx)).sub(yarmi);
        const yoylar = [[orta.sub(D(2).mul(yarmi)).div(2), c]];
        const gor = [eni];
        if (tY) yoylar.push([yarim_en, tY.chuqurlik(x1, x2)]);
        else gor.push(yarim_en);
        h.shakl_oyna(yarim_en, yb.sub(ust_eng(x1, x2)), gor, [yb.sub(ust(x_chet)), yb.sub(ys), ti], yoylar);
      }
    } else {
      const en_ichki = z.en.sub(z.chap).sub(z.ong);
      const yoylar = [[orta.sub(D(2).mul(yarmi)), c]];
      const gor = oyoqlar.map(([e]) => e);
      if (tY) yoylar.push([en_ichki, tY.chuqurlik(z.x, z.x.add(z.en))]);
      else gor.push(en_ichki);
      const maxY = oyoqlar.map(([, y]) => y).reduce((m, y) => (y.gt(m) ? y : m));
      h.shakl_oyna(en_ichki, maxY.sub(ust_eng(z.x, z.x.add(z.en))), gor,
        [oyoqlar[0][1].sub(ust(z.x.add(z.chap))), oyoqlar[1][1].sub(ust(z.x.add(z.en).sub(z.ong))), ...oyoqlar.map(([, y]) => y.sub(ys))], yoylar);
    }
  } finally {
    h.joriy_oyna = eski;
  }
}

export const ALD_ESHIK_OGOH = [D(110), D(240)];

function _eshik_ogoh(h, qanotlar) {
  if (h.seriya !== ALDOKS) return;
  for (const [e, b] of qanotlar) {
    if (e.gt(ALD_ESHIK_OGOH[0]) || b.gt(ALD_ESHIK_OGOH[1])) {
      const m = `Aldoks eshik qanoti ${fmtG(e.toNumber()).replace(".", ",")} × ${fmtG(b.toNumber()).replace(".", ",")} — katalog chegarasidan katta (eni 110, boʻyi 240 gacha), tekshiring`;
      if (!h.ogohlantirishlar.includes(m)) h.ogohlantirishlar.push(m);
    }
  }
}

function _tabaqa_ogoh(h, t) {
  const js = h.seriya.pvx ? PVX_MALUMOT.get(h.seriya.nomi) || {} : {};
  const rn = laminat_rang_nomi(get(t, "rang_nomi"));
  if (get(t, "rang") === "Laminatsiya") {
    if (rn === null && truthy(get(js, "lam_alohida")))
      h.ogohlantirishlar.push(`${h.seriya.nomi}: laminat rangi tanlanmagan — grey narxi olindi; rangni tanlang`);
    if ((get(js, "lam_yoq") || []).includes(rn || "grey"))
      h.ogohlantirishlar.push(`${h.seriya.nomi} ${rn || "grey"} rangi AKFA da yoʻq — narx alux boʻyicha; boshqa rang tanlang`);
  }
  const ch = get(js, "tabaqa_chegara");
  if (!truthy(ch)) return;
  for (const [e, b] of h.rom_qanotlari) {
    if (b.gt(D(ch.boy)) || e.gt(D(ch.en)) || e.add(b).gt(D(ch.en_boy))) {
      const m = `Tabaqa ${fmtG(e.toNumber()).replace(".", ",")} × ${fmtG(b.toNumber()).replace(".", ",")} — ${h.seriya.nomi} `
        + `chegarasidan katta (boʻyi ${s(ch.boy)}, eni ${s(ch.en)}, en + boʻy ${s(ch.en_boy)} sm gacha), tekshiring`;
      if (!h.ogohlantirishlar.includes(m)) h.ogohlantirishlar.push(m);
    }
  }
}

function _eshik(b, z, h, arka = D(0)) {
  const ochilish = get(b, "ochilish");
  const sr = h.seriya;
  if (!has(sr.eshik_profili, ochilish)) throw new HisobXato("Eshik ochilishi 'ichkariga' yoki 'tashqariga' boʻlishi kerak");
  let profil = sr.eshik_profili[ochilish];
  if (h.eshik_tur === "yengil" && sr.eshik_profili_yengil) profil = req(sr.eshik_profili_yengil, ochilish);
  const ustma = (...tomonlar) => pySum(tomonlar.map((t) => (t.eq(h.r) ? sr.eshik_kosa : sr.eshik_impost)));
  const H1 = sr.eshik_boy_jami !== null ? z.ichki_boy.add(sr.eshik_boy_jami) : z.ichki_boy.add(ustma(z.tepa, z.past));
  const ii = get(b, "tabaqa_impost");
  const soni = get(b, "tabaqa_soni");
  if (soni === 1) {
    const L1 = z.ichki_en.add(sr.eshik_en_jami !== null ? sr.eshik_en_jami : ustma(z.chap, z.ong));
    h.tabaqa("Eshik tabaqasi", profil, L1, H1, { arka, ichki_impost: ii });
    h.eshik_qanotlari.push([L1, H1]);
    _eshik_ogoh(h, [[L1, H1]]);
    h.eshiklar.push(1);
  } else if (soni === 2) {
    const jami = z.ichki_en.add(sr.eshik_2_qoshimcha);
    let L1;
    if (get(b, "L1") !== null) {
      L1 = D(b.L1);
      if (L1.le(0) || L1.ge(jami)) throw new HisobXato(`L1 = ${L1} boʻlmaydi: ikki tabaqaga ${jami} sm`);
    } else {
      L1 = jami.div(2);
      if (L1.lt(ESHIK_MIN_TABAQA)) L1 = ESHIK_MIN_TABAQA;
    }
    const L2 = jami.sub(L1);
    if (L2.le(0)) throw new HisobXato(`Ikki tabaqa uchun joy yetmaydi: eshik oʻrni ${z.ichki_en}`);
    const ch1 = truthy(arka) ? z.tepa_yoy.chuqurlik(z.x.add(z.chap), z.x.add(z.chap).add(L1)) : D(0);
    const ch2 = truthy(arka) ? z.tepa_yoy.chuqurlik(z.x.add(z.chap).add(L1), z.x.add(z.en).sub(z.ong)) : D(0);
    h.tabaqa("Eshik tabaqasi L1", profil, L1, H1, { shtulp_yonida: true, arka: ch1, ichki_impost: ii });
    h.tabaqa("Eshik tabaqasi L2", profil, L2, H1, { shtulp_yonida: true, arka: ch2, ichki_impost: ii });
    h.eshik_qanotlari.push([L1, H1], [L2, H1]);
    _eshik_ogoh(h, [[L1, H1], [L2, H1]]);
    h.markaziy_rezina = h.markaziy_rezina.add(H1);
    _yozuv(h, has(b, "_yol") ? ["shtulp", b._yol] : null, () => h.detal("Shtulp", sr.shtulp, H1.sub(sr.shtulp_ayirma), 1));
    h.eshiklar.push(2);
  } else {
    throw new HisobXato("Eshik tabaqa soni 1 yoki 2 boʻlishi kerak");
  }
}

export function _qoida_yoq(h, matn) { if (!h.qoida_yoq.includes(matn)) h.qoida_yoq.push(matn); }

function _bolak(b, z, h, ctx) {
  const eski = h.joriy_oyna, eski_b = h.belgi;
  if (get(b, "oyna_turi")) h.joriy_oyna = b.oyna_turi;
  if (get(b, "_belgi") !== null) h.belgi = b._belgi;
  try {
    _bolak_ichi(b, z, h, ctx);
  } finally {
    h.joriy_oyna = eski; h.belgi = eski_b;
  }
}

function _tik_uch(alfa) { return alfa >= 89.99 ? 90 : 90 + alfa; }

function _geo(z) {
  if (!(z.tepa_yoy || z.past_yoy)) return null;
  return {
    x1: z.x.add(z.chap), x2: z.x.add(z.en).sub(z.ong), y1: z.y.add(z.tepa), y2: z.y.add(z.boy).sub(z.past),
    tepa: z.tepa_yoy ? [z.tepa_yoy, z.tepa.toNumber()] : null,
    past: z.past_yoy ? [z.past_yoy, z.past.toNumber()] : null,
  };
}

function _geo_ich(g, dx, dy) {
  if (!g) return null;
  return {
    x1: g.x1.add(dx), x2: g.x2.sub(dx), y1: g.y1.add(dy), y2: g.y2.sub(dy),
    tepa: g.tepa ? [g.tepa[0], g.tepa[1] + dy.toNumber()] : null,
    past: g.past ? [g.past[0], g.past[1] + dy.toNumber()] : null,
  };
}

function _bolak_ichi(b, z, h, ctx) {
  if (z.ichki_en.le(0) || z.ichki_boy.le(0)) throw new HisobXato(`Boʻlak juda kichik: ichki ${z.ichki_en} × ${z.ichki_boy}`);
  const tur = get(b, "tur");
  if (h.seriya.faqat_oddiy && (!["gluxoy", "tabaqa", "bolinish"].includes(tur) || truthy(get(b, "dvaynoy")) || truthy(get(b, "lapsha"))
    || truthy(get(b, "fortochka")) || truthy(get(b, "tabaqa_impost"))))
    throw new HisobXato(`${h.seriya.nomi}da hozircha faqat rom: gluxoy, oddiy tabaqa, impost (fortochka, dvaynoy, eshik, lapsha, tabaqa ichi impost yoʻq)`);
  if (h.seriya.faqat_rom && (!["gluxoy", "tabaqa", "bolinish", "eshik", "portal"].includes(tur) || truthy(get(b, "dvaynoy")) || truthy(get(b, "lapsha"))))
    throw new HisobXato(`${h.seriya.nomi}da hozircha: gluxoy, tabaqa, fortochka, eshik, impost, arka, portal, lambri (dvaynoy, lapsha yoʻq)`);
  if (h.seriya.faqat_oddiy && (truthy(get(b, "fortochka")) || truthy(get(b, "tabaqa_impost"))))
    throw new HisobXato(`${h.seriya.nomi}da hozircha faqat rom: gluxoy, oddiy tabaqa, impost (fortochka, tabaqa ichi impost yoʻq)`);
  if (!h.seriya.eshik && (tur === "eshik" || tur === "portal" || get(b, "egilgan") !== null))
    throw new HisobXato(`${h.seriya.nomi}: hozircha faqat rom (gluxoy, tabaqa, fortochka, impost) hisoblanadi`);
  if (TERMO_SERIYALAR.includes(h.seriya) && LAMBRI_TURLARI.has(get(b, "oyna_turi"))) throw new HisobXato(`${h.seriya.nomi}da lambri hozircha yoʻq`);
  const arka = h.yoy_chuqurligi(z.tepa_yoy, z);
  const past = h.yoy_chuqurligi(z.past_yoy, z);
  if (tur === "gluxoy") {
    let yonlar = 2;
    if (h.segment && z.tepa_yoy === h.arka) yonlar -= (z.x.eq(0) ? 1 : 0) + (z.x.add(z.en).eq(Df(h.arka.en)) ? 1 : 0);
    h.oyna("Gluxoy", z.ichki_en, z.ichki_boy, h.seriya.gluxoy_oyna, arka, past, yonlar, _geo(z));
  } else if (tur === "tabaqa" && truthy(get(b, "fortochka"))) {
    const ruchka = truthy(get(b, "ruchka")) || h.seriya.pvx;
    const q = h.seriya.tabaqa_qoshimcha;
    const qb = h.seriya.tabaqa_qoshimcha_boy !== null ? h.seriya.tabaqa_qoshimcha_boy : q;
    h.tabaqa("Fortochka", h.seriya.rom_tabaqa, z.ichki_en.add(q), z.ichki_boy.add(qb), {
      rom: true, fortochka: ruchka, arka, past, ichki_impost: get(b, "tabaqa_impost"),
      geo: _geo_ich(_geo(z), q.neg().div(2), qb.neg().div(2)),
    });
  } else if (tur === "tabaqa") {
    const q = h.seriya.tabaqa_qoshimcha;
    const qb = h.seriya.tabaqa_qoshimcha_boy !== null ? h.seriya.tabaqa_qoshimcha_boy : q;
    if (truthy(get(b, "dvaynoy"))) h.dvaynoy_tomonlari.push(get(b, "petlya_tomoni") || "chap");
    h.tabaqa("Rom tabaqasi", h.seriya.rom_tabaqa, z.ichki_en.add(q), z.ichki_boy.add(qb), {
      rom: true, dvaynoy: truthy(get(b, "dvaynoy")), arka, past, ichki_impost: get(b, "tabaqa_impost"),
      geo: _geo_ich(_geo(z), q.neg().div(2), qb.neg().div(2)),
    });
  } else if (tur === "eshik") _eshik(b, z, h, arka);
  else if (tur === "portal") _portal(b, z, h, ctx);
  else if (tur === "bolinish") _bolinish(b, z, h, ctx);
  else throw new HisobXato(`Nomaʼlum boʻlak turi: ${s(tur)}`);
}

// with _yozuv(h, belgi): …
function _yozuv(h, belgi, fn) {
  const eski = h.yozuv_belgi;
  if (belgi !== null) h.yozuv_belgi = belgi;
  try { return fn(); } finally { h.yozuv_belgi = eski; }
}

function _rama_hisobi(profil, impost, en, boy, bolak, h) {
  const r = RAMA_R.get(profil).add(h.lam);
  h.r = r;
  const yol = bolak && typeof bolak === "object" && !Array.isArray(bolak) && has(bolak, "_yol");
  _yozuv(h, yol ? ["rama", bolak._yol] : null, () => h.rama(profil, en, boy));
  const ctx = { impost, yarmi: req(IMPOST_YARMI, impost).add(h.lam.div(2)), bolinish_ichida: false, rama: profil,
    rama_en: en, rama_boy: boy, kesim: { chap: [], ong: [], tepa: [], past: [] } };
  _bolak(bolak, new Zona(en, boy, r, r, r, r, D(0), D(0), h.arka), h, ctx);
  if (Object.values(ctx.kesim).some((x) => x.length)) {
    _kosa_kesimlari(profil, en, boy, h, ctx.kesim, req(IMPOST_YARMI, h.seriya.chift).add(h.lam.div(2)),
      bolak && typeof bolak === "object" ? get(bolak, "_yol") : null);
  }
}

export const LAPSHA_SAMOREZ_QADAM = D(100);

export function medved_soni(en, boy) {
  const yon = D(boy).le(180) ? 2 : ceil(D(boy).div(100));
  const tepa = D(en).lt(160) ? 0 : ceil(D(en).div(100));
  return 2 * yon + 2 * tepa;
}

function _lapshami(b) {
  return !!b && typeof b === "object" && !Array.isArray(b) && get(b, "tur") === "bolinish" && truthy(get(b, "lapsha"));
}

function _ramalar_hisobi(profil, impost, en, boy, b, h) {
  if (!_lapshami(b)) { _rama_hisobi(profil, impost, en, boy, b, h); return; }
  const vertikal = get(b, "yonalish") === "vertikal";
  if (!["vertikal", "gorizontal"].includes(get(b, "yonalish"))) throw new HisobXato(`Nomaʼlum yoʻnalish: ${s(get(b, "yonalish"))}`);
  const n = (get(b, "bolaklar") || []).length;
  const jami = (vertikal ? en : boy).sub(LAPSHA_ENI.mul(n - 1));
  const olchamlar = _olchamlar(b, jami, Array(n).fill(D(0)));
  const yon = [];
  b.bolaklar.forEach((bola, i) => {
    const kalit = vertikal ? "boy" : "en";
    const toliq = vertikal ? boy : en;
    const dict = bola && typeof bola === "object" && !Array.isArray(bola);
    const ikkinchi = dict && get(bola, kalit) !== null ? D(bola[kalit]) : toliq;
    if (ikkinchi.le(0) || ikkinchi.gt(toliq))
      throw new HisobXato(`Lapshali rama ${vertikal ? "boʻyi" : "eni"} 0 dan katta va ${toliq} dan oshmasligi kerak: ${ikkinchi}`);
    const ichi = dict ? Object.fromEntries(Object.entries(bola).filter(([k]) => k !== kalit)) : bola;
    if (vertikal) _ramalar_hisobi(profil, impost, olchamlar[i], ikkinchi, ichi, h);
    else _ramalar_hisobi(profil, impost, ikkinchi, olchamlar[i], ichi, h);
    yon.push(ikkinchi);
  });
  for (let i = 0; i + 1 < yon.length; i++) {
    const a = yon[i], c = yon[i + 1];
    const uz = c.lt(a) ? c : a;  // min(a, c) — teng boʻlsa a
    h.detal("Lapsha", LAPSHA_PROFILI, uz, 1);
    h.lapsha_samorez += ceil(uz.div(LAPSHA_SAMOREZ_QADAM));
  }
}

export function hisobla(k) {
  const profil = get(k, "rama");
  if (!RAMA_R.has(profil)) {
    if (!seriyalarBor) throw new HisobXato(`Nomaʼlum rama: ${s(profil)} (seriyalar.json yuklanmadi — ilovani yangilang)`);
    throw new HisobXato(`Nomaʼlum rama: ${s(profil)}`);
  }
  const seriya = SERIYA_RAMA.get(profil);
  const impost = get(k, "impost") || seriya.impost;
  if (SERIYA_RAMA.get(IMPOST_RAMA.get(impost)) !== seriya) throw new HisobXato(`${s(impost)} impost ${profil} ramaga toʻgʻri kelmaydi`);
  if (!IMPOST_YARMI.has(impost)) throw new HisobXato(`Nomaʼlum impost: ${s(impost)}`);
  const L = D(req(k, "L")), H = D(req(k, "H"));
  if (L.le(0) || H.le(0)) throw new HisobXato("L va H musbat boʻlishi kerak");
  const tanlov = get(k, "tanlov") || {};
  const vertikal = get(tanlov, "vertikal_shtapik", "R");
  if (vertikal !== "R" && vertikal !== "oddiy") throw new HisobXato(`vertikal_shtapik faqat R yoki oddiy: ${s(vertikal)}`);
  const rang = get(tanlov, "rang");
  if (seriya.rang_yoq.includes(rang)) throw new HisobXato(`${seriya.nomi}da ${rang} rangi yoʻq`);
  const lam = rang === "Laminatsiya" && !seriya.laminat_yoq ? LAMINAT_QOSHIMCHA : D(0);
  const metall = s(get(tanlov, "eng_metall") || "1.5");
  const h = new Hisob(get(k, "oyna_qalinligi", seriya.oyna_standart), vertikal === "R", lam, seriya, metall, get(tanlov, "oyna_turi"));
  h.eshik_tur = get(tanlov, "eshik_tur") || "balkon";
  if (h.eshik_tur !== "balkon" && h.eshik_tur !== "yengil") throw new HisobXato(`Eshik turi balkon yoki yengil boʻlishi kerak: ${s(h.eshik_tur)}`);
  if (!seriya.eshik && truthy(get(k, "arka"))) throw new HisobXato(`${seriya.nomi}: arka hozircha yoʻq`);
  if (seriya.faqat_rom && (get(k, "tur") === "lapshali" || _lapshami(get(k, "bolak")))) throw new HisobXato(`${seriya.nomi}da lapsha hozircha yoʻq`);

  const arka = get(k, "arka");
  if (truthy(arka)) {
    const a = D(get(arka, "balandlik") || 0);
    if (get(k, "tur") === "lapshali" || _lapshami(get(k, "bolak"))) throw new HisobXato("Lapshali konstruksiyada arka boʻlmaydi");
    if (a.le(0) || a.gt(L.div(2)) || a.gt(H)) throw new HisobXato(`Arka chuqurligi 0 dan katta, L/2 dan va H dan katta emas boʻlishi kerak: ${a}`);
    h.arka = Arka(L, a);
    h.segment = a.eq(H);
  }

  let bolak = req(k, "bolak");
  if (get(k, "tur") === "lapshali") {
    const yonlar = ["chap", "ong"].filter((t) => get(k, t) !== null);
    if (!yonlar.length || yonlar.some((t) => D(k[t]).le(0))) throw new HisobXato("Lapshali vitrajda kamida bitta yon oyna eni kerak");
    if (L.sub(pySum(yonlar.map((t) => D(k[t])))).sub(LAPSHA_ENI.mul(yonlar.length)).le(0)) throw new HisobXato("Eshik ramasi uchun joy qolmadi");
    const bolaklar = [bolak], olchamlar = [null];
    if (get(k, "chap") !== null) { bolaklar.unshift({ tur: "gluxoy" }); olchamlar.unshift(k.chap); }
    if (get(k, "ong") !== null) { bolaklar.push({ tur: "gluxoy" }); olchamlar.push(k.ong); }
    bolak = { tur: "bolinish", yonalish: "vertikal", lapsha: true, olchamlar, bolaklar };
  }
  _ramalar_hisobi(profil, impost, L, H, bolak, h);
  _tabaqa_ogoh(h, tanlov);

  const m2 = pySum(h.oynalar.items().map(([[, en, boy], n]) => en.mul(boy).mul(n)), D(0)).div(10000);
  const natija = {
    seriya: seriya.nomi,
    profillar: h.profillar.items().map(([[n, p, u], sn]) => {
      const o = { nomi: n, profil: p, uzunlik: u.toNumber(), soni: sn };
      if (h.burchaklar.has([n, p, u])) o.burchak = h.burchaklar.get([n, p, u]);
      if (h.uchlar.has([n, p, u])) o.uch = mapObj(h.uchlar.get([n, p, u]));
      return o;
    }),
    oynalar: h.oynalar.items().map(([[j, e, b, t], sn]) => {
      const [ea, ba] = h.oyna_aniq.get([j, e, b, t]);
      return { joy: j, en: e.toNumber(), boy: b.toNumber(), soni: sn, ...(t ? { tur: t } : {}), en_aniq: ea.toNumber(), boy_aniq: ba.toNumber() };
    }),
    oyna_m2: m2.toNumber(),
    lambrilar: h.lambrilar.map(([j, e, b, n, t]) => ({ joy: j, en: e.toNumber(), boy: b.toNumber(), tasma: n, tur: t })),
    ogohlantirishlar: h.ogohlantirishlar,
    qoida_yoq: h.qoida_yoq,
  };
  if (h.yozuvlar.length) natija.yozuvlar = h.yozuvlar.map(([g, n, u]) => ({ belgi: [...g], nomi: n, uzunlik: u.toNumber() }));
  if (h.belgilangan.length) {
    natija.belgilangan = h.belgilangan.map(([g, j, e, b]) => ({ belgi: g, joy: j, en: e.toNumber(), boy: b.toNumber() }));
    natija.belgilangan_tur = h.belgilangan_tur;
  }
  natija.sanoq = {
    ramalar: mapObj(h.ramalar),
    segment_ramalar: h.segment_ramalar,
    rama_perimetri: h.rama_perimetri.toNumber(),
    tabaqa_soni: h.tabaqa_soni,
    tabaqalar: mapObj(h.tabaqalar),
    tabaqa_boylari: h.tabaqa_boylari.map((b) => b.toNumber()),
    rom_tabaqa_boylari: h.rom_tabaqa_boylari.map((b) => b.toNumber()),
    dvaynoylar: h.dvaynoylar.map(([e, b]) => [e.toNumber(), b.toNumber()]),
    rom_qanotlari: h.rom_qanotlari.map(([e, b]) => [e.toNumber(), b.toNumber()]),
    dvaynoy_tomonlari: h.dvaynoy_tomonlari,
    fortochkalar: h.fortochkalar.map(([e, b, r]) => [e.toNumber(), b.toNumber(), r]),
    impost_soni: h.impost_soni,
    impost_uchi: h.impost_uchi,
    armatura_samorez: h.armatura_samorez,
    lapsha_samorez: h.lapsha_samorez,
    medved_samorez: h.medved_samorez,
    eshiklar: h.eshiklar,
    eshik_qanotlari: h.eshik_qanotlari.map(([e, b]) => [e.toNumber(), b.toNumber()]),
    markaziy_rezina: h.markaziy_rezina.toNumber(),
    oyna_rezinasi: h.oyna_rezinasi.toNumber(),
    tabaqa_oyna_soni: h.tabaqa_oyna_soni,
    gluxoy_oyna_soni: h.gluxoy_oyna_soni,
    arka_metr: h.arka_metr.div(100).toNumber(),
    arka_burchak: h.burchaklar.items().filter(([kk]) => !h.profillar.has(kk))
      .map(([[n, p, u], m]) => ({ nomi: n, profil: p, uzunlik: u.toNumber(), burchak: m })),
    arka_oyna_m2: h.arka_oyna_m2.toNumber(),
    ...(h.yakka_oyna_soni ? { yakka_oyna_soni: h.yakka_oyna_soni } : {}),
    ...(truthy(h.oyna_rezinasi_yu_yoq) ? { oyna_rezinasi_yu_yoq: h.oyna_rezinasi_yu_yoq.toNumber() } : {}),
    ...(h.asosiy_oyna ? { oyna_turkum: h.qalinlik } : {}),
  };
  return natija;
}
