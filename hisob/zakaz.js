// zakaz.py ning JS nusxasi (2026-11-29): koʻp konstruksiyali zakaz miqdorlari va otxod qatorlari (Sheets kataklarisiz).
import { ZeroDivisionError, PyDict, get, nolmi, pyRound, pyRoundInt, pyS, req } from "./py.js";
import { SERIYA_RAMA, HisobXato, asl_profil, kesish_profili, kesish_turkumi, narx_kaliti, narx_turkumi, oyna_kalit, oyna_qalinligi, oyna_tarkibi, rangsiz_profil } from "./hisob.js";
import { hisobot, narxlarni_oqi } from "./hisobot.js";
import { OTXOD_USULLARI, _konstruksiya_rangi, otxod_hisobi, sklad_bolaklari, sklad_otxod_hisobi, togri_sklad_bolaklari } from "./raskroy.js";

export function _birlashtir(umumiy, k) {
  const natija = { ...umumiy, ...k };
  natija.tanlov = { ...(get(umumiy, "tanlov", {}) || {}), ...(get(k, "tanlov", {}) || {}) };
  return natija;
}

function _qator_kaliti(t, k, narxlar = null, rang_nomi = null) {
  if (t.bolim === "Profil") return ["Profil", t.nomi, narx_turkumi(narxlar || {}, t.nomi, req(k.tanlov, "rang"), rang_nomi), t.birlik];
  if (t.bolim === "Oyna") {
    const tur = get(t, "oyna_turi") || req(k.tanlov, "oyna_turi");
    if (oyna_tarkibi(tur)) return ["Oyna", oyna_kalit(tur), "", t.birlik];  // yangi yozuv (2026-11-30)
    return ["Oyna", tur, get(t, "qalinlik") || oyna_qalinligi(k), t.birlik];
  }
  if (t.nomi === "K188 kley") return [t.bolim, "K188", "", t.birlik];
  return [t.bolim, t.nomi, "", t.birlik];
}

// Har qanday oyna turi bor (narx bu yerda ishlatilmaydi)
class _HarQandayOyna extends Map {
  has() { return true; }
  get() { return {}; }
}

const butunmi = (x) => typeof x === "boolean" || Number.isInteger(x);
const sonInt = (x) => (typeof x === "boolean" ? (x ? 1 : 0) : x);

export function hisobla_zakaz(zakaz, otxod_usuli = "chegara", sklad = null) {
  const umumiy = get(zakaz, "umumiy", {});
  const royxat = get(zakaz, "konstruksiyalar") || [];
  if (!royxat.length) throw new HisobXato("Zakazda konstruksiya yoʻq");
  const narxlar = { ...narxlarni_oqi(), steklopaket_m2: new _HarQandayOyna() };

  const konstruksiyalar = [], oynalar = [], miqdorlar = new PyDict(), detallar = new PyDict();
  royxat.forEach((element, i) => {
    const nom = get(element, "nom") || `K${i + 1}`;
    let soni = get(element, "soni", 1);
    if (!butunmi(soni) || soni < 1) throw new HisobXato(`${nom}: soni musbat butun son boʻlishi kerak`);
    soni = sonInt(soni);
    const k = _birlashtir(umumiy, Object.fromEntries(Object.entries(element).filter(([a]) => a !== "nom" && a !== "soni")));
    if (!Object.prototype.hasOwnProperty.call(k.tanlov, "kurs")) k.tanlov.kurs = 1;
    let h;
    try { h = hisobot(k, narxlar); } catch (e) {
      if (e instanceof HisobXato || e.name === "KeyError") throw new HisobXato(`${nom}: ${e.message}`);
      throw e;
    }
    const n = h.n;
    const sklad_rangi = _konstruksiya_rangi(get(umumiy, "tanlov") || {}, element)[0];
    const izoh = [...n.qoida_yoq.map((x) => `Qoida yoʻq: ${x}`), ...n.ogohlantirishlar];
    const seriya = SERIYA_RAMA.get(get(k, "rama")) || null;
    konstruksiyalar.push({ nom, L: req(k, "L"), H: req(k, "H"), soni, izoh: izoh.join("; "), seriya: seriya ? seriya.nomi : "" });
    for (const o of n.oynalar) {
      oynalar.push({ nom, i, joy: o.joy, en: o.en, boy: o.boy, soni: o.soni, tur: oyna_kalit(get(o, "tur") || req(k.tanlov, "oyna_turi")) });
    }
    for (const t of h.qatorlar) {
      const kalit = _qator_kaliti(t, k, narxlar, sklad_rangi);
      const u = miqdorlar.setdefault(kalit, new Array(royxat.length).fill(0.0));
      u[i] += pyRound(t.miqdor.toNumber(), 6);
    }
    for (const p of n.profillar) {
      const kalit = [kesish_profili(p), kesish_turkumi(narx_kaliti(p.profil), req(k.tanlov, "rang"), sklad_rangi)];
      if (otxod_usuli.startsWith("sklad")) kalit.push(rangsiz_profil(p.profil) ? null : sklad_rangi);
      const guruh = detallar.setdefault(kalit, { kerak: new Map(), ulush: new Array(royxat.length).fill(0) });
      const uzun = pyRoundInt(p.uzunlik * 100);
      guruh.kerak.set(uzun, (guruh.kerak.get(uzun) || 0) + p.soni * soni);
      guruh.ulush[i] += uzun * p.soni * soni;
    }
  });
  const otxod = _otxod_qatorlari(detallar, miqdorlar, konstruksiyalar.map((k) => k.soni), otxod_usuli, sklad);
  return [konstruksiyalar, oynalar, miqdorlar, otxod];
}

function _otxod_qatorlari(detallar, miqdorlar, sonlar, usul = "chegara", sklad = null) {
  if (!Object.prototype.hasOwnProperty.call(OTXOD_USULLARI, usul)) throw new HisobXato(`Otxod usuli notoʻgʻri: ${pyS(usul)}`);
  const natija = [];
  for (const [kalit, g] of detallar.items()) {
    const [profil, rang] = kalit;
    const sklad_rang = kalit.length > 2 ? kalit[2] : null;
    let o;
    if (usul.startsWith("sklad")) {
      let bolak;
      if (!sklad_rang) bolak = [];
      else if (profil !== asl_profil(profil)) {
        const asl = detallar.get([asl_profil(profil), ...kalit.slice(1)], null);
        bolak = togri_sklad_bolaklari(sklad || [], profil, sklad_rang, asl && asl.kerak)[0];
      } else bolak = sklad_bolaklari(sklad || [], profil, sklad_rang)[0];
      o = sklad_otxod_hisobi(profil, g.kerak, bolak, usul);
    } else if (usul === "metrlik") {
      let s = 0;
      for (const [d, n] of g.kerak) s += d * n;
      o = { hivich: null, ishlatilgan: s, chegara_yoq: false, sarf: s };
    } else o = otxod_hisobi(profil, g.kerak, usul);
    const ishlatilgan = o.ishlatilgan / 10000;
    const jami = o.sarf / 10000;
    const ortiqcha = jami - ishlatilgan;
    const qator = miqdorlar.setdefault(["Profil otxod", narx_kaliti(profil), rang, "m"], new Array(sonlar.length).fill(0.0));
    g.ulush.forEach((u, j) => {
      if (j >= sonlar.length) return;
      if (o.ishlatilgan === 0) throw new ZeroDivisionError("float division by zero");
      qator[j] = pyRound(qator[j] + ortiqcha * u / o.ishlatilgan / sonlar[j], 6);
    });
    natija.push({
      profil, rang, hivich: o.hivich, ishlatilgan_m: pyRound(ishlatilgan, 3),
      sarf_m: pyRound(o.sarf / 10000, 3), jami_m: pyRound(jami, 3), chegara_yoq: o.chegara_yoq,
      sklad_rang, sklad_bolak: get(o, "sklad_bolak", 0), sklad_m: pyRound(get(o, "sklad_m", 0), 3),
    });
  }
  return natija;
}
