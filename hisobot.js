// Hisobot hisobi (Dodorom Hisobot Sheets oʻrniga), 2026-11-08. Sof funksiyalar: maʼlumot bazadan (amal "hisobot").
// Qoidalar (foydalanuvchi tasdiqlagan):
// - Har yozuv oʻz valyutasi va oʻz kursi bilan; jami soʻmda — USD yozuv oʻz kursida, shartnoma summasi AKFA kursida.
// - Toʻlangan = kassa kod 1 kirim (zakaz ID bilan). Kod 1 chiqim + zakaz ID = shu zakaz rasxodi.
// - Zakaz materiali = yuklar (Akfa 1, Akfa 2, oyna) shu zakaz ID bilan + kod 1 chiqim (bozor, boshqa joy). Kassadan Akfa (5, Kimga: Akfa 1/2) / oyna (6) toʻlovi faqat qarzni kamaytiradi.
// - Foyda faqat BITGAN ishlar boʻyicha, tugash oyiga yoziladi. Sof foyda = bitgan foyda − xodim m² (kod 8) − korxona rasxodlari.
// - Registratsiyadan koʻchgan maʼlumot: kassa "eski", yuk manba "eski" — hisobotda bor, lekin kassa qoldigʻi, Akfa/oyna qarzi va xodim qarziga kirmaydi.
// - Hayriya fondi (sherik, kod 40) = sof foydaning 10% (sozlanadi).
"use strict";
const hbSon = (x) => Number(x) || 0;

const HB_KODLAR = { 0: "Boshqa kirim / boshlangʻich qoldiq", 1: "Mijozlar uchun", 2: "Ishxona uchun", 3: "Shovroom", 4: "Rahbar", 5: "Akfa diller", 6: "Oyna", 7: "Bank",
  8: "Xodim m²", 9: "Sklad boʻlimi", 10: "Savdo boʻlimi", 11: "Mijozlar uchun qarz", 15: "Akfa qarz", 16: "Oyna qarz", 20: "Servis",
  30: "Marketing", 40: "Sherik (hayriya)", 44: "Rahbar investitsiya", 80: "Boʻlim boshligʻi", 85: "Zapas 1", 90: "Zapas 2" };
// Korxona rasxodi (zakazga bogʻlanmagan, sof foydadan ayriladi)
const KORXONA_KODLARI = [2, 3, 9, 10, 20, 30, 80, 85, 90];
const M2_TURLARI = [["m2_termo", "Termo"], ["m2_engelberg", "Engelberg"], ["m2_pvx", "PVX"], ["m2_aldoks", "Aldoks"], ["m2_exclusive", "Exclusive"], ["dona", "Dona"]];
// Stavka guruhlari (foydalanuvchi, 2026-12-06): seriya → guruh; ilovada yoʻq seriya qoʻlda (guruhi bilan)
const GURUHLAR = { termo: "Termo", engelberg: "Engelberg", pvx: "PVX", aldoks: "Aldoks", exclusive: "Exclusive" };
const SERIYA_GURUH = { "Termo 70": "termo", "BKT-57": "termo", "EWDT-70": "termo", "EWDT-80": "termo", "Engelberg 7000": "engelberg", "7600 Engelberg": "engelberg",
  "6000 QVT": "pvx", "6000 Trio": "pvx", "7000 AKFA": "pvx", "6500 PENTA": "pvx", "Aldoks": "aldoks" };
const seriyaGuruh = (nom) => SERIYA_GURUH[nom] || null;
// Stavkali seriya guruhlari (⚙ da bir marta, hammaga bir xil). Ilovada yoʻq seriya — qoʻlda, narxi zakazda (foydalanuvchi, 2026-12-06).
const STAVKA_GURUH = ["termo", "engelberg", "pvx", "aldoks"];
const qoldaQator = (x) => !STAVKA_GURUH.includes(x && x.guruh);
// seriyalar [{nom, guruh, m2, sex?, montaj?}] → {m2_termo, …}; qoʻlda seriyalar jami — m2_exclusive (eski Nachalnik "Exclusive" ustuni bilan bir kalit)
function guruhM2(seriyalar) {
  const r = {};
  for (const x of seriyalar || []) {
    const k = qoldaQator(x) ? "m2_exclusive" : "m2_" + x.guruh;
    r[k] = Math.round(((r[k] || 0) + hbSon(x.m2)) * 100) / 100;
  }
  return r;
}
const ishJamiM2 = (z) => M2_TURLARI.filter(([k]) => k !== "dona").reduce((a, [k]) => a + hbSon(z[k]), 0);
const MARJA_CHEGARA = { btb: 15, oddiy: 25 };
const YETKAZUVCHILAR = { akfa1: ["Akfa 1", "USD", 5], akfa2: ["Akfa 2", "USD", 5], oyna: ["Oyna", "UZS", 6] };

// Yozuvni soʻmga: oʻz kursi bilan
const hbSom = (summa, valyuta, kurs) => (valyuta === "USD" ? hbSon(summa) * hbSon(kurs) : hbSon(summa));
const hbValyutaga = (summa, valyuta, kurs, kerak) =>
  valyuta === kerak ? hbSon(summa) : kerak === "USD" ? (hbSon(kurs) ? hbSon(summa) / hbSon(kurs) : 0) : hbSon(summa) * hbSon(kurs);
const hbOy = (sana) => String(sana || "").slice(0, 7);
const bitganmi = (z) => z.holat === "montaj_tugadi" || (z.holat === "sex_tugadi" && !z.montaj);

function hisobotTuz(d, o = {}) {
  const kurs = hbSon(o.kurs) || (d.kurslar && d.kurslar.length ? hbSon(d.kurslar[d.kurslar.length - 1].kurs) : 0);
  const davr = o.davr || ""; // "" — hammasi, "2026" — yil, "2026-11" — oy
  const ichida = (sana) => !davr || String(sana || "").startsWith(davr);
  const hayriyaFoiz = o.hayriya_foiz ?? 10;
  const shartnomaSom = (z) => (z.valyuta === "USD" ? hbSon(z.summa) * kurs : hbSon(z.summa));

  const zakazlar = (d.zakazlar || []).filter((z) => z.id && !z.ochirilgan);
  const byId = Object.fromEntries(zakazlar.map((z) => [String(z.id), z]));
  const har = d.harakatlar || [], yuk = d.yuklar || [];

  // Har zakaz: toʻlangan (zakaz valyutasida), xarajat (soʻmda, har yozuv oʻz kursida)
  const zk = {};
  for (const z of zakazlar) zk[z.id] = { tolangan: 0, xarajat_som: 0, tolovlar: [], xarajatlar: [] };
  for (const h of har) {
    const z = byId[String(h.zakaz)];
    if (!z || String(h.kod) !== "1") continue;
    if (h.tur === "kirim") { zk[z.id].tolangan += hbValyutaga(h.summa, h.valyuta, h.kurs, z.valyuta); zk[z.id].tolovlar.push(h); }
    else if (h.tur === "chiqim") { zk[z.id].xarajat_som += -hbSom(h.summa, h.valyuta, h.kurs); zk[z.id].xarajatlar.push(h); }
  }
  for (const y of yuk) {
    const z = byId[String(y.zakaz)];
    if (!z) continue;
    zk[z.id].xarajat_som += hbSom(y.summa, y.valyuta, y.kurs);
    zk[z.id].xarajatlar.push(y);
  }
  const zakazQatori = (z) => {
    const x = zk[z.id], tol = Math.round(x.tolangan * 100) / 100;
    return { ...z, tolangan: tol, qarz: Math.round((hbSon(z.summa) - tol) * 100) / 100, xarajat_som: Math.round(x.xarajat_som),
      bitgan: bitganmi(z), tolovlar: x.tolovlar, xarajatlar: x.xarajatlar };
  };
  const hammasi = zakazlar.map(zakazQatori).sort((a, b) => a.id - b.id);

  // Savdo: shartnoma tuzilgan sana davrda. Kafolat servisi (bepul, 0011) savdo emas — soni va mijozga kirmaydi
  const kafolatmi = (z) => z.servis === "kafolat";
  const savdo = hammasi.filter((z) => ichida(z.shartnoma_sana || z.sana) && !kafolatmi(z));
  const bitgan = hammasi.filter((z) => z.bitgan && ichida(z.tugadi_sana));
  const m2 = (royxat) => Object.fromEntries(M2_TURLARI.map(([k]) => [k, Math.round(royxat.reduce((a, z) => a + hbSon(z[k]), 0) * 100) / 100]));
  const mijozSoni = (royxat) => new Set(royxat.map((z) => (z.btb ? "btb:" + String(z.mijoz).trim().toLowerCase() : "z:" + z.id))).size;
  const savdoSom = savdo.reduce((a, z) => a + shartnomaSom(z), 0);

  // Kassa: rasxod kod boʻyicha (davrda), soʻmda har yozuv oʻz kursida
  const rasxod = {};
  let tushum = 0;
  for (const h of har) {
    if (!ichida(h.sana) || h.tur === "ayirboshlash") continue;
    const s = hbSom(h.summa, h.valyuta, h.kurs);
    if (h.tur === "chiqim") { const k = String(h.kod); rasxod[k] = (rasxod[k] || 0) - s; }
    else if (h.tur === "kirim" && String(h.kod) === "1") tushum += s;
  }
  const rasxodJami = Object.values(rasxod).reduce((a, x) => a + x, 0);

  // Yetkazib beruvchiga qarz (davrsiz — hozirgi holat): yuk − kassa toʻlovi, qarz valyutasida
  const qarzlar = {};
  for (const [k, [nom, val, kod]] of Object.entries(YETKAZUVCHILAR)) {
    let olindi = 0;
    for (const y of yuk) if (y.yetkazuvchi === k && y.manba !== "eski") olindi += hbValyutaga(y.summa, y.valyuta, y.kurs, val);
    qarzlar[k] = { nom, valyuta: val, kod, olindi };
  }
  // Kassadan toʻlov: kod 5 → "Kimga" boʻyicha Akfa 1 yoki Akfa 2; kod 6 → Oyna
  for (const q of Object.values(qarzlar)) q.tolandi = 0;
  for (const h of har) {
    if (h.tur !== "chiqim" || h.kassa === "eski") continue; // Registratsiyadan koʻchgan: eski yuk toʻlangan deb olingan
    const kod = String(h.kod);
    const k = kod === "5" ? (String(h.kimga || "").trim() === "Akfa 2" ? "akfa2" : "akfa1") : kod === "6" ? "oyna" : null;
    if (k) qarzlar[k].tolandi += -hbValyutaga(h.summa, h.valyuta, h.kurs, qarzlar[k].valyuta);
  }
  // Akfa vazvrat pulini naqd qaytarsa (kod 5 KIRIM, 2026-12-06): vazvrat qarzni kamaytirgan — pul qaytgani qarzni qayta oshiradi
  for (const h of har) {
    if (h.tur !== "kirim" || h.kassa === "eski" || String(h.kod) !== "5") continue;
    const k = String(h.kimga || "").trim() === "Akfa 2" ? "akfa2" : "akfa1";
    qarzlar[k].tolandi -= hbValyutaga(h.summa, h.valyuta, h.kurs, qarzlar[k].valyuta);
  }
  for (const q of Object.values(qarzlar)) q.qarz = Math.round((q.olindi - q.tolandi) * 100) / 100;
  const xodimlar = xodimHaqi(d, hammasi);

  // Bitgan ishlar: foyda va marja
  const bitganSumma = bitgan.reduce((a, z) => a + shartnomaSom(z), 0);
  const bitganMaterial = bitgan.reduce((a, z) => a + z.xarajat_som, 0);
  const foyda = bitganSumma - bitganMaterial;
  const xodim = rasxod["8"] || 0;
  const korxona = KORXONA_KODLARI.reduce((a, k) => a + (rasxod[String(k)] || 0), 0);
  const sof = foyda - xodim - korxona;
  const bitganM2 = m2(bitgan);
  const jamiBitganM2 = ishJamiM2(bitganM2);
  // Zakaz marjasi (foydalanuvchi, 2026-12-06): har bitgan zakaz — sof = shartnoma − material − xodim haqi − m² × korxona stavkasi (12 oy).
  // Umumiy sof (yuqoridagi sof) bilan teng emas: u davr kassasi boʻyicha, bu — zakaz boʻyicha.
  const chegara = { ...MARJA_CHEGARA, ...((d.stavkalar && d.stavkalar.marja) || {}) };
  const korxonaKesh = {};
  for (const z of bitgan) {
    const oy = hbOy(z.tugadi_sana);
    const ks = (korxonaKesh[oy] = korxonaKesh[oy] || korxonaM2(d, oy));
    z.marja = zakazMarja(z, { d, kurs, korxona: ks, chegara });
  }

  const nasiya = hammasi.filter((z) => z.qarz > 0.009);
  const nasiyaSom = (royxat) => royxat.reduce((a, z) => a + (z.valyuta === "USD" ? z.qarz * kurs : z.qarz), 0);

  return {
    kurs, davr,
    zakazlar: hammasi,
    savdo: { soni: savdo.length, mijozlar: mijozSoni(savdo), summa_som: savdoSom, ortacha_som: savdo.length ? savdoSom / savdo.length : 0,
      usd: savdo.filter((z) => z.valyuta === "USD").reduce((a, z) => a + hbSon(z.summa), 0),
      som: savdo.filter((z) => z.valyuta !== "USD").reduce((a, z) => a + hbSon(z.summa), 0),
      bitgan_som: savdo.filter((z) => z.bitgan).reduce((a, z) => a + shartnomaSom(z), 0),
      m2: m2(savdo) },
    bitgan: { soni: bitgan.filter((z) => !kafolatmi(z)).length,
      // kafolat xarajati (0011): bitgan oyida, material + xodim (sof ichida bor, alohida koʻrsatish uchun)
      kafolat_som: bitgan.filter(kafolatmi).reduce((a, z) => a - (z.marja ? z.marja.sof_som : 0), 0),
      kafolat_soni: bitgan.filter(kafolatmi).length, summa_som: bitganSumma, material_som: bitganMaterial, foyda_som: foyda,
      marja: bitganSumma ? foyda / bitganSumma : 0, natsenka: bitganMaterial ? foyda / bitganMaterial : 0,
      m2: bitganM2, jami_m2: jamiBitganM2, xodim_som: xodim, korxona_som: korxona, sof_som: sof,
      bir_m2_sof: jamiBitganM2 ? sof / jamiBitganM2 : 0, ogoh_soni: bitgan.filter((z) => z.marja && z.marja.ogoh).length, chegara,
      // eskirgan (0010 dan ekranda yoʻq, eski test uchun qoldi) — hayriya hisobi: hayriyaYil
      hayriya_som: Math.max(0, sof) * hayriyaFoiz / 100, hayriya_berildi: rasxod["40"] || 0 },
    kassa: { qoldiq: d.qoldiq || {}, tushum_som: tushum, rasxod, rasxod_jami: rasxodJami },
    nasiya: { soni: nasiya.length, som: nasiyaSom(nasiya), bitgan_som: nasiyaSom(nasiya.filter((z) => z.bitgan)) },
    qarzlar, xodimlar,
  };
}

// Xodim haqi (foydalanuvchi, 2026-11-08; 2026-12-06 Nachalnik shakli): bitgan ish m² × stavka. Sex haqi — sex tugaganda guruhga, montaj — montaj tugaganda montajchiga.
// Stavka (sex, montaj) guruh boʻyicha: termo, engelberg, pvx, aldoks — ⚙ da.
// Dona — zakazdagi narx (ish.dona_sex, dona_montaj); eski zakazda Exclusive narxi (exclusive_sex …).
// Stavka hamma guruh va montajchiga bir xil (foydalanuvchi, 2026-12-06). Ilovada yoʻq seriya — zakazda oʻz narxi (yozilmasa 0 va ⚠).
// Muzlatish: sex tugaganda sex_stavka, montaj tugaganda montaj_stavka (+ qoʻlda seriya narxlari "qolda"). Yoʻq boʻlsa — hozirgi.
// 0006 shakli (engelberg kaliti yoʻq): 0 qiymat muzlatilmagan deb olinadi (oʻsha paytda PVX/Aldoks stavkasi berilmagan edi).
// Eski zakaz (Nachalnik dan nachalnik_haq) — qatʼiy summa. Toʻlangan — kassa kod 8 chiqim, "Kimga" = guruh nomi; Registratsiyadan koʻchgan (eski) 2026 toʻlovlari —
// Nachalnik haqi qoʻyilgan boʻlsa (aks holda eski toʻlov hisoblanmagan haqqa qarshi turib, qarzni buzadi).
const STAVKA_TURI = { termo: "m2_termo", engelberg: "m2_engelberg", pvx: "m2_pvx", aldoks: "m2_aldoks", exclusive: "m2_exclusive", dona: "dona" };
const SEXDAN_KEYIN = ["sex_tugadi", "montaj_jarayon", "montaj_tugadi"];
const ESKI_TOLOV_DAN = "2026-01-01";
const hbJson = (x) => { if (x && typeof x === "object") return x; try { return x ? JSON.parse(x) : null; } catch (e) { return null; } };
function zakazXodimHaqi(z, hozir = {}) {
  const ogoh = [], nh = hbJson(z.nachalnik_haq);
  if (nh) {
    const roy = (a) => (Array.isArray(a) ? a : []).map((x) => ({ kim: String(x.kim || "").trim(), summa: hbSon(x.summa) }));
    const sex = roy(nh.sex), montaj = roy(nh.montaj);
    return { sex: sex.reduce((a, x) => a + x.summa, 0), montaj: montaj.reduce((a, x) => a + x.summa, 0), sex_roy: sex, montaj_roy: montaj, qatiy: true, ogoh };
  }
  const muz = (x) => { const o = hbJson(x); return o && typeof o === "object" ? o : null; };
  const ss = muz(z.sex_stavka), ms = muz(z.montaj_stavka);
  // Registratsiyadan koʻchgan zakaz (uid reg-…) 0006 shaklida: stavka ataylab 0 (baza_skript.gs NOL_STAVKA) — haqi Nachalnik dan qoʻyiladi
  const reg = String(z.uid || "").startsWith("reg-");
  const eskiShakl = (o) => o && !("engelberg" in o);
  const muzQiymat = (o, t) => (o && o[t] != null && (reg || !eskiShakl(o) || hbSon(o[t])) ? hbSon(o[t]) : null);
  const sexSt = (t) => {
    if (t === "exclusive" || t === "dona") {   // narx sex tugagandan keyin yozilgan boʻlsa (muzlaganda 0) — zakazdagi narx
      const x = muzQiymat(ss, t);
      return x ? x : reg && eskiShakl(ss) ? 0 : hbSon(z[t + "_sex"]);
    }
    const x = muzQiymat(ss, t);
    return x != null ? x : hbSon(hozir[t] && hozir[t].sex);
  };
  const mj = z.mantajchi || "";
  const jad = ms && !eskiShakl(ms) ? ms : null;   // muzlatilgan montaj (0008)
  if (z.montaj && SEXDAN_KEYIN.includes(z.holat) && !mj && !reg) ogoh.push("montajchi tanlanmagan");
  // Qoʻlda seriyalar (ilovada yoʻq): m² × oʻz narxi (zakazda); muzlagan narx (qolda: {nom: narx}) — 0 boʻlsa zakazdagi
  const qolda = (Array.isArray(z.seriyalar) ? z.seriyalar : []).filter(qoldaQator);
  // 0008 shaklidagi "Exclusive" qatori (narxi zakazning exclusive_sex/montaj ida) — qatorda narx yoʻq boʻlsa oʻshandan
  const eskiEx = (x) => x.guruh === "exclusive" || x.nom === "Exclusive";
  const qNarx = (x, muzO, k) => {
    const f = muzO && muzO.qolda && hbSon(muzO.qolda[x.nom]);
    if (f) return f;
    if (x[k] == null && eskiEx(x)) return k === "sex" ? sexSt("exclusive") : monSt("exclusive");
    return hbSon(x[k]);
  };
  // qoʻlda qatorlar boʻlmasa — eski shakl: m2_exclusive × exclusive narxi (yozilmasa 0 va ⚠)
  if (!qolda.length && hbSon(z.m2_exclusive) > 0 && !sexSt("exclusive") && !reg) ogoh.push("Exclusive narxi yozilmagan");
  if (hbSon(z.dona) > 0 && !sexSt("dona") && !reg) ogoh.push("dona narxi yozilmagan");
  const monSt = (t) => {
    if (!jad && ms) {   // 0006 shaklida muzlagan: >0 (yoki reg- zakazda 0) — oʻsha
      const x = muzQiymat(ms, t);
      if (x != null && (x > 0 || reg)) return x;
    }
    if (t === "dona") return jad && hbSon(jad.dona) ? hbSon(jad.dona) : hbSon(z.dona_montaj);
    if (t === "exclusive") return jad && hbSon(jad.exclusive) ? hbSon(jad.exclusive) : hbSon(z.exclusive_montaj);
    const m = jad && jad.montajchi && jad.montajchi[mj];   // 0008 da montajchi stavkasi bilan muzlagan boʻlsa — oʻsha
    if (m && m[t] != null) return hbSon(m[t]);
    return jad ? hbSon(jad[t]) : hbSon(hozir[t] && hozir[t].montaj);
  };
  let qSex = 0, qMon = 0;
  for (const x of qolda) {
    const sx = qNarx(x, ss, "sex"), mn = qNarx(x, jad, "montaj");
    if (!reg && hbSon(x.m2) > 0 && (!sx || (z.montaj && !mn))) ogoh.push(`${x.nom || "seriya"}: narx yozilmagan`);
    qSex += hbSon(x.m2) * sx; qMon += hbSon(x.m2) * mn;
  }
  const turlar = Object.entries(STAVKA_TURI).filter(([t]) => !(t === "exclusive" && qolda.length));
  const haq = (f) => turlar.reduce((a, [t, k]) => a + hbSon(z[k]) * f(t), 0);
  const sex = Math.round(haq(sexSt) + qSex), montaj = z.montaj ? Math.round(haq(monSt) + qMon) : 0;
  return { sex, montaj, sex_roy: [{ kim: z.grux || "Guruh belgilanmagan", summa: sex }], montaj_roy: [{ kim: mj || "Montajchi belgilanmagan", summa: montaj }], qatiy: false, ogoh };
}
function xodimHaqi(d, zakazlar) {
  const hozir = d.stavkalar || {};
  const x = {};
  // Registratsiyadan koʻchgan (eski) kod 8 toʻlovlari — faqat Nachalnik haqi (eski hisoblangan) qoʻyilgan boʻlsa, 2026 dan
  const eskiHaq = zakazlar.some((z) => hbJson(z.nachalnik_haq));
  const kim = (nom, tur) => (x[nom] = x[nom] || { nom, tur, hisoblandi: 0, tolandi: 0, ishlar: [], tolovlar: [] });
  const yoz = (roy, tur, z) => { for (const r of roy) if (r.summa) { const g = kim(r.kim || "Belgilanmagan", tur); g.hisoblandi += r.summa; g.ishlar.push({ id: z.id, mijoz: z.mijoz, haq: r.summa }); } };
  for (const z of zakazlar) {
    const h = zakazXodimHaqi(z, hozir);
    if (SEXDAN_KEYIN.includes(z.holat)) yoz(h.sex_roy, "sex", z);
    if (z.holat === "montaj_tugadi" && (z.montaj || h.qatiy)) yoz(h.montaj_roy, "montaj", z);
  }
  for (const h of d.harakatlar || []) {
    if (h.tur !== "chiqim" || String(h.kod) !== "8" || (h.kassa === "eski" && (!eskiHaq || String(h.sana || "") < ESKI_TOLOV_DAN))) continue;
    const g = kim(String(h.kimga || "").trim() || "Kimga yozilmagan", "");
    g.tolandi += -hbSom(h.summa, h.valyuta, h.kurs);
    g.tolovlar.push(h);
  }
  const royxat = Object.values(x).map((g) => ({ ...g, qarz: g.hisoblandi - g.tolandi }));
  return royxat.sort((a, b) => a.nom.localeCompare(b.nom, "uz", { numeric: true }));
}

// 1 m² ga korxona xarajati (foydalanuvchi, 2026-12-06): oy bilan oxirgi 12 oy korxona kodlari chiqimi ÷ shu davrda bitgan m² (dona kirmaydi).
// Kam boʻlsa — bori. m² 0 boʻlsa stavka null (taxminiy). Server _korxona_m2 bilan bir xil.
function korxonaM2(d, oy) {
  const [y, m] = String(oy).split("-").map(Number);
  if (!y || !m) return { rasxod: 0, m2: 0, stavka: null };   // bitgan sanasi yoʻq (eski yozuv) — taxminiy
  const bosh = new Date(Date.UTC(y, m - 12, 1)).toISOString().slice(0, 7), oxir = oy;
  const ich = (sana) => { const o = hbOy(sana); return o >= bosh && o <= oxir; };
  let rasxod = 0, m2 = 0;
  for (const h of d.harakatlar || []) if (h.tur === "chiqim" && KORXONA_KODLARI.includes(Number(h.kod)) && ich(h.sana)) rasxod -= hbSom(h.summa, h.valyuta, h.kurs);
  for (const z of d.zakazlar || []) if (z.id && !z.ochirilgan && bitganmi(z) && ich(z.tugadi_sana)) m2 += ishJamiM2(z);
  m2 = Math.round(m2 * 1000) / 1000;
  return { rasxod: Math.round(rasxod * 100) / 100, m2, stavka: m2 > 0 ? Math.round(rasxod / m2 * 100) / 100 : null };
}
// Kurs sanada: zakaz kursi, boʻlmasa shu kungacha oxirgisi
function kursSanada(d, sana, zaxira) {
  let k = 0, ks = "";
  for (const x of d.kurslar || []) if (!x.umumiy && String(x.sana) <= String(sana) && String(x.sana) >= ks) { ks = String(x.sana); k = hbSon(x.kurs); }
  return k || hbSon(zaxira);
}
// Bitgan zakaz marjasi: shartnoma (soʻm; $ — zakaz kursi, yoʻq boʻlsa tugagan kun kursi), material = yuk + kod 1 chiqim (xarajat_som)
function zakazMarja(z, { d = {}, kurs = 0, korxona, chegara = MARJA_CHEGARA } = {}) {
  const shartnoma = z.valyuta === "USD" ? hbSon(z.summa) * (hbSon(z.kurs) || kursSanada(d, z.tugadi_sana, kurs)) : hbSon(z.summa);
  const xh = zakazXodimHaqi(z, d.stavkalar || {});
  const m2 = ishJamiM2(z), ks = korxona && korxona.stavka;
  const korx = ks == null ? 0 : m2 * ks;
  const sof = shartnoma - hbSon(z.xarajat_som) - xh.sex - xh.montaj - korx;
  const marja = shartnoma > 0 ? sof / shartnoma : null;
  const ch = z.btb ? hbSon(chegara.btb) : hbSon(chegara.oddiy);
  return { shartnoma_som: Math.round(shartnoma), material_som: hbSon(z.xarajat_som), xodim_som: xh.sex + xh.montaj, korxona_som: Math.round(korx),
    sof_som: Math.round(sof), marja, chegara: ch, ogoh: marja != null && marja * 100 < ch, taxminiy: ks == null, xodim_ogoh: xh.ogoh };
}
// Zakaz kartasidagi taxminiy marja (shartnoma tuzishdan oldin): material = tannarx, xodim = hozirgi stavka, korxona — marja_sozlama (12 oy)
// ms = { chegara: {btb, oddiy}, xodim: {termo: sex+montaj, …}, korxona_stavka }
function taxminiyMarja(z, ms = {}) {
  const shartnoma = hbSon(z.shartnoma_som), xod = ms.xodim || {};
  let xodim = 0;
  for (const t of ["termo", "engelberg", "pvx", "aldoks"]) xodim += hbSon(z["m2_" + t]) * hbSon(xod[t]);
  const qolda = (Array.isArray(z.seriyalar) ? z.seriyalar : []).filter(qoldaQator);
  const ex = (x, k) => (x[k] == null && (x.guruh === "exclusive" || x.nom === "Exclusive") ? hbSon(z["exclusive_" + k]) : hbSon(x[k]));   // 0008 "Exclusive" qatori
  if (qolda.length) for (const x of qolda) xodim += hbSon(x.m2) * (ex(x, "sex") + ex(x, "montaj"));
  else xodim += hbSon(z.m2_exclusive) * (hbSon(z.exclusive_sex) + hbSon(z.exclusive_montaj));
  xodim += hbSon(z.dona) * (hbSon(z.dona_sex) + hbSon(z.dona_montaj));
  const ks = ms.korxona_stavka == null ? null : hbSon(ms.korxona_stavka);
  const korx = ks == null ? 0 : ishJamiM2(z) * ks;
  const sof = shartnoma - hbSon(z.material_som) - xodim - korx;
  const marja = shartnoma > 0 ? sof / shartnoma : null;
  const ch = { ...MARJA_CHEGARA, ...(ms.chegara || {}) }, c = z.btb ? hbSon(ch.btb) : hbSon(ch.oddiy);
  return { sof_som: Math.round(sof), xodim_som: Math.round(xodim), korxona_som: Math.round(korx), marja, chegara: c, ogoh: marja != null && marja * 100 < c, taxminiy: ks == null };
}

// Seriya boʻyicha m² (foydalanuvchi, 2026-12-06: "yil oxirida qaysi seriyadan necha kv qilganmiz"): shartnoma — shartnoma yili, bitgan — tugagan yili.
// ish.seriyalar yoʻq zakaz (koʻchgan) — guruh nomi bilan (Termo, PVX …).
function seriyaM2Jadval(d, davr) {
  const r = {};
  const qosh = (nom, guruh, k, m2) => { const x = (r[nom] = r[nom] || { nom, guruh, shartnoma: 0, bitgan: 0 }); x[k] = Math.round((x[k] + m2) * 100) / 100; };
  for (const z of d.zakazlar || []) {
    if (!z.id || z.ochirilgan) continue;
    const roy = Array.isArray(z.seriyalar) && z.seriyalar.length ? z.seriyalar
      : Object.keys(GURUHLAR).filter((g) => hbSon(z["m2_" + g]) > 0).map((g) => ({ nom: GURUHLAR[g], guruh: g, m2: hbSon(z["m2_" + g]) }));
    for (const x of roy) {
      if (String(z.shartnoma_sana || z.sana || "").startsWith(davr)) qosh(x.nom, x.guruh, "shartnoma", hbSon(x.m2));
      if (bitganmi(z) && String(z.tugadi_sana || "").startsWith(davr)) qosh(x.nom, x.guruh, "bitgan", hbSon(x.m2));
    }
  }
  return Object.values(r).sort((a, b) => b.shartnoma - a.shartnoma || a.nom.localeCompare(b.nom));
}

// Oylar boʻyicha jadval (yil): shartnoma soni, mijozlar, summa; bitgan ishlar soni, summa, m²; tushum
function oylikJadval(d, yil, kurs) {
  const oylar = [];
  for (let i = 1; i <= 12; i++) {
    const oy = `${yil}-${String(i).padStart(2, "0")}`;
    const h = hisobotTuz(d, { davr: oy, kurs });
    oylar.push({ oy, shartnoma: h.savdo.soni, mijozlar: h.savdo.mijozlar, summa_som: h.savdo.summa_som,
      bitgan: h.bitgan.soni, bitgan_som: h.bitgan.summa_som, bitgan_m2: h.bitgan.jami_m2, tushum_som: h.kassa.tushum_som, sof_som: h.bitgan.sof_som });
  }
  return oylar;
}

// Hayriya fondi (sherik, kod 40; foydalanuvchi, 2026-12-06): foiz × bitgan ishlar sof foydasi (zakaz boʻyicha — Ishlar marjasi bilan bir xil,
// ish bitgan oyida). Kod 10 (savdo boʻlimi oyligi) — korxona xarajati, asosga qaytarilmaydi. Yil ichida oylar qoʻshiladi (zarar keyingi foydadan
// ayriladi); yil jami manfiy → 0, keyingi yilga oʻtmaydi. Foiz ⚙ da: stavkalar.hayriya [{dan: "YYYY-MM", foiz}] — oʻzgargan oydan; yoʻq — 10.
// Berilgan — kassa kod 40 chiqim (kod 40 kirim — qaytgan, ayriladi). Oʻtgan oy hisoblangani yangi maʼlumot (kech yuk, kurs) bilan oʻzgarishi mumkin.
const HAYRIYA_FOIZ = 10;
// Toshkent boʻyicha bugungi oy "YYYY-MM" (server _bugun() bilan bir xil; UTC da oy boshida soat 00–05 oʻtgan oy chiqardi)
function hbBugunOy(d = new Date()) { return d.toLocaleDateString("sv", { timeZone: "Asia/Tashkent" }).slice(0, 7); }
function hayriyaFoiz(tarix, oy) {
  let f = HAYRIYA_FOIZ;
  const t = (Array.isArray(tarix) ? tarix : []).filter((x) => x && /^\d{4}-\d{2}$/.test(String(x.dan))).sort((a, b) => String(a.dan).localeCompare(String(b.dan)));
  for (const x of t) if (String(x.dan) <= oy) f = hbSon(x.foiz);
  return f;
}
function hayriyaBirYil(d, yil, kurs) {
  yil = String(yil).slice(0, 4);
  const h = hisobotTuz(d, { davr: yil, kurs });
  const tarix = d.stavkalar && d.stavkalar.hayriya;
  const oylar = [];
  for (let i = 1; i <= 12; i++) { const oy = `${yil}-${String(i).padStart(2, "0")}`; oylar.push({ oy, sof_som: 0, foiz: hayriyaFoiz(tarix, oy), hayriya_som: 0, berilgan_som: 0, soni: 0 }); }
  const byOy = Object.fromEntries(oylar.map((x) => [x.oy, x]));
  let taxminiy = 0, sanasiz = 0;
  for (const z of h.zakazlar) {
    if (!z.bitgan) continue;
    if (!z.tugadi_sana) { if (String(z.shartnoma_sana || z.sana || "").startsWith(yil)) sanasiz++; continue; }   // faqat shu yil shartnomasi
    const o = byOy[hbOy(z.tugadi_sana)];
    if (!o || !z.marja) continue;
    o.sof_som += z.marja.sof_som; o.soni++;
    if (z.marja.taxminiy || (z.marja.xodim_ogoh && z.marja.xodim_ogoh.length)) taxminiy++;
  }
  for (const x of d.harakatlar || []) {
    if (String(x.kod) !== "40" || (x.tur !== "chiqim" && x.tur !== "kirim")) continue;
    const o = byOy[hbOy(x.sana)];
    if (o) o.berilgan_som -= hbSom(x.summa, x.valyuta, x.kurs);   // chiqim summasi manfiy (berildi +), kirim musbat (qaytdi −)
  }
  for (const o of oylar) { o.hayriya_som = Math.round(o.sof_som * o.foiz / 100); o.berilgan_som = Math.round(o.berilgan_som); }
  const jami = oylar.reduce((a, o) => a + o.hayriya_som, 0), berilgan = oylar.reduce((a, o) => a + o.berilgan_som, 0);
  const hisoblangan = Math.max(0, jami);
  return { yil, oylar, jami_som: jami, hisoblangan, berilgan, qoldiq: hisoblangan - berilgan, taxminiy, sanasiz,
    foiz: hayriyaFoiz(tarix, oylar[11].oy) };
}
// Qoldiq yildan yilga oʻtadi (foydalanuvchi, 2026-12-06): dekabr hayriyasi yanvarda berilsa — oʻtgan yil qoldigʻi keyingi yilga.
// oldingi = Σ oldingi yillar (hisoblangan − berilgan); qoldiq = oldingi + shu yil hisoblangan − shu yil berilgan.
function hayriyaYil(d, yil, kurs) {
  const r = hayriyaBirYil(d, yil, kurs);
  let bosh = +r.yil;
  for (const z of d.zakazlar || []) { const y = +String(z.tugadi_sana || "").slice(0, 4); if (y && y < bosh) bosh = y; }
  for (const x of d.harakatlar || []) { const y = +String(x.sana || "").slice(0, 4); if (String(x.kod) === "40" && y && y < bosh) bosh = y; }
  let oldingi = 0;
  for (let y = Math.max(bosh, +r.yil - 20); y < +r.yil; y++) { const o = hayriyaBirYil(d, y, kurs); oldingi += o.hisoblangan - o.berilgan; }
  return { ...r, oldingi, qoldiq: oldingi + r.hisoblangan - r.berilgan };
}

// ---------- Registratsiya (1-qadam, foydalanuvchi 2026-12-06) ----------
// Tur: Servis (pullik/kafolat) > BTB > BTC. Olingan sana — shartnoma sanasi; bitish — Buyurtmachi "Muddat"; kechikdi — bitish oʻtgan, ish bitmagan.
const regTuri = (z) => (z.servis === "kafolat" ? "Kafolat" : z.servis === "pullik" ? "Servis" : z.btb ? "BTB" : "BTC");
const REG_TURLAR = { btb: (z) => !z.servis && z.btb, btc: (z) => !z.servis && !z.btb, servis: (z) => !!z.servis };
function regQatorlar(zakazlar, f = {}) {
  const bugun = f.bugun || new Date().toISOString().slice(0, 10), q = String(f.qidiruv || "").trim().toLowerCase();
  return (zakazlar || []).filter((z) => z.id && !z.ochirilgan).map((z) => {
    const bitgan = z.bitgan ?? bitganmi(z), olingan = z.shartnoma_sana || z.sana || "", bitish = z.bitish || "";
    return { uid: z.uid, id: z.id, mijoz: z.mijoz || "", tur: regTuri(z), holat: z.holat, bitgan, olingan, bitish, servis: z.servis || "", asl: z.asl ?? null,
      summa: z.summa, valyuta: z.valyuta, qarz: z.qarz, kechikdi: !!bitish && !bitgan && bitish < bugun };
  }).filter((x) => {
    const z = zakazlar.find((y) => y.uid === x.uid);
    if (f.tur && REG_TURLAR[f.tur] && !REG_TURLAR[f.tur](z)) return false;
    if (f.holat === "jarayonda" && x.bitgan) return false;
    if (f.holat === "bitgan" && !x.bitgan) return false;
    if (f.oy && !x.olingan.startsWith(f.oy)) return false;
    if (f.qarzdor && !(hbSon(x.qarz) > 0.009)) return false;
    if (q && !(x.mijoz.toLowerCase().includes(q) || String(x.id).includes(q))) return false;
    return true;
  }).sort((a, b) => (b.kechikdi - a.kechikdi) || b.id - a.id);
}
// Zakaz kartasi → Natija: reja (straxovkasiz material, ilova hisobi) va haqiqiy; 3 bosqich marja (foydalanuvchi, 2026-12-06):
// ustama = shartnoma − material; ish = ustama − xodim haqi; sof = ish − korxona ulushi (⚠ chegara shunda). Kafolat xarajati — shu zakazga kafolatlar
// (material + xodim), faqat kartada koʻrsatiladi; hisobotda kafolat bitgan oyida. Bitmagan zakaz — korxona ulushi bugungi oy stavkasi bilan (taxminiy).
const REJA_CHEGARA = 0.10;
function regNatija(z, h, d, o = {}) {
  const kurs = hbSon(o.kurs) || h.kurs, chegara = { ...MARJA_CHEGARA, ...((d.stavkalar && d.stavkalar.marja) || {}) };
  const korxona = korxonaM2(d, z.bitgan && z.tugadi_sana ? hbOy(z.tugadi_sana) : (o.bugunOy || hbBugunOy()));
  const m = zakazMarja(z, { d, kurs, korxona, chegara });
  const kafolatlar = (h.zakazlar || []).filter((k) => k.servis === "kafolat" && Number(k.asl) === Number(z.id)).map((k) => {
    const km = zakazMarja(k, { d, kurs, korxona: { stavka: 0 }, chegara });
    return { id: k.id, holat: k.holat, bitgan: k.bitgan, som: Math.round(km.material_som + km.xodim_som) };
  });
  const kafolat = kafolatlar.reduce((a, k) => a + k.som, 0);
  const sh = m.shartnoma_som, ulush = (x) => (sh > 0 ? x / sh : null);
  const reja = o.reja_som > 0 ? Math.round(o.reja_som) : null;
  const farq = reja && m.material_som > 0 ? (m.material_som - reja) / reja : null;
  const ustama = sh - m.material_som, ish = ustama - m.xodim_som;
  const ogohlar = [];
  if (farq != null && farq > REJA_CHEGARA) ogohlar.push(`Material rejadan ${String(Math.round(farq * 1000) / 10).replace(".", ",")} % koʻp`);
  if (z.servis === "kafolat" && hbSon(z.tolangan) > 0) ogohlar.push("Kafolat (bepul) zakazga toʻlov yozilgan — tekshiring");
  if (m.xodim_ogoh && m.xodim_ogoh.length) ogohlar.push(...m.xodim_ogoh);
  return { shartnoma_som: sh, reja_som: reja, material_som: m.material_som, farq, reja_ogoh: farq != null && farq > REJA_CHEGARA,
    ustama_som: Math.round(ustama), ustama_marja: ulush(ustama), xodim_som: Math.round(m.xodim_som), ish_som: Math.round(ish), ish_marja: ulush(ish),
    korxona_som: m.korxona_som, korxona_taxminiy: m.taxminiy || !z.bitgan, sof_som: m.sof_som, sof_marja: m.marja, chegara: m.chegara, ogoh: m.ogoh,
    kafolatlar, kafolat_som: kafolat, sof_kafolat_som: m.sof_som - kafolat, sof_kafolat_marja: ulush(m.sof_som - kafolat), ogohlar };
}

// ---------- Yuk tarkibi (1d, 2026-12-06) ----------
// Tarkib summasi — server (0012 _tarkib_summa) bilan bir xil: hamma qatorda narx boʻlsa Σ round(soni × narx, 2), aks holda null
// Yaxlitlash SQL round(numeric) kabi (0,5 — noldan uzoqqa): son avval 15 xonali oʻnli yozuvga, keyin siljitiladi (float xatosi yoʻqoladi)
const sonYaxlit = (x, k) => { if (!x) return 0; const a = Number(Math.abs(x).toPrecision(15)); return Math.sign(x) * Number(Math.round(a + "e" + k) + "e-" + k); };
const r2 = (x) => sonYaxlit(x, 2);
function tarkibSumma(tarkib) {
  const t = (tarkib || []).filter((q) => q && String(q.nom || "").trim());
  if (!t.length || t.some((q) => q.narx === undefined || q.narx === null || q.narx === "" || !isFinite(Number(q.narx)))) return null;
  return r2(t.reduce((a, q) => a + r2(sonYaxlit(hbSon(q.soni), 3) * hbSon(q.narx)), 0));   // soni 3 xona — server _tarkib kabi
}
// Bekor qilingan yozuvlar (asl va teskari) chiqarib tashlanadi
function bekorsiz(yozuvlar) {
  const b = new Set((yozuvlar || []).filter((x) => x.bekor_qilgan).map((x) => x.bekor_qilgan));
  return (yozuvlar || []).filter((x) => !x.bekor_qilgan && !b.has(x.uuid));
}
// Zakaz xarajati bloklarga: akfa (yuk + kam), oyna, vazvrat, boshqa (kod 1 chiqim)
function xarajatBloklar(xarajatlar) {
  const r = { akfa: [], oyna: [], vazvrat: [], boshqa: [] };
  for (const x of bekorsiz(xarajatlar)) {
    if (!x.yetkazuvchi) r.boshqa.push(x);
    else if (x.tur === "vazvrat" || hbSon(x.summa) < 0) r.vazvrat.push(x);
    else r[x.yetkazuvchi === "oyna" ? "oyna" : "akfa"].push(x);
  }
  return r;
}
const nomKalit = (nom, birlik) => String(nom || "").trim().toLowerCase().replace(/\s+/g, " ") + "|" + String(birlik || "").trim().toLowerCase();
// Kerak ↔ Keldi: kerak [{nomi|nom, soni, birlik}], yuklar — shu yetkazuvchi(lar) yozuvlari. Keldi = Σ yuk/kam tarkibi − vazvrat tarkibi.
// Natija: [{nom, birlik, kerak, keldi, farq, yoq}] — kerak tartibida, keyin roʻyxatda yoʻqlari; farq = keldi − kerak
function regSolishtir(kerak, yuklar) {
  const m = new Map(), tartib = [];
  const qator = (nom, birlik) => {
    const k = nomKalit(nom, birlik);
    if (!m.has(k)) { m.set(k, { nom: String(nom).trim(), birlik: String(birlik || "").trim(), kerak: 0, keldi: 0, yoq: true }); tartib.push(k); }
    return m.get(k);
  };
  for (const q of kerak || []) { const x = qator(q.nomi ?? q.nom, q.birlik); x.kerak += hbSon(q.soni); x.yoq = false; }
  let tarkibsiz = 0;
  for (const y of bekorsiz(yuklar)) {
    const t = y.tarkib || [];
    if (!t.length) { tarkibsiz++; continue; }
    const ishora = y.tur === "vazvrat" || hbSon(y.summa) < 0 ? -1 : 1;
    for (const q of t) if (String(q.nom || "").trim()) qator(q.nom, q.birlik).keldi += ishora * hbSon(q.soni);
  }
  const yax = (x) => Math.round(x * 1000) / 1000;
  const qatorlar = tartib.map((k) => m.get(k)).map((x) => ({ ...x, kerak: yax(x.kerak), keldi: yax(x.keldi), farq: yax(x.keldi - x.kerak) }))
    .filter((x) => x.kerak || x.keldi);
  qatorlar.sort((a, b) => a.yoq - b.yoq);
  return { qatorlar, farqli: qatorlar.filter((x) => Math.abs(x.farq) > 1e-9).length, tarkibsiz };
}

if (typeof module !== "undefined") module.exports = { sonYaxlit, tarkibSumma, bekorsiz, xarajatBloklar, regSolishtir, regTuri, regQatorlar, regNatija, REJA_CHEGARA, hbBugunOy, hayriyaFoiz, hayriyaYil, HAYRIYA_FOIZ, qoldaQator, STAVKA_GURUH, hisobotTuz, oylikJadval, seriyaM2Jadval, xodimHaqi, zakazXodimHaqi, korxonaM2, zakazMarja, taxminiyMarja, guruhM2, seriyaGuruh, ishJamiM2,
  HB_KODLAR, KORXONA_KODLARI, M2_TURLARI, GURUHLAR, SERIYA_GURUH, YETKAZUVCHILAR };
