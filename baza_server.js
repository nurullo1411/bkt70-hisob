// Baza serverda (Supabase, 0006; foydalanuvchi, 2026-12-06: "Google Sheetsdan kechishimiz kerak"). docs/server.md → "0006".
// Firma Bazasi serverga koʻchirilgan boʻlsa (baza_holat.kochirildi), kassa.js dagi baza(amal) Apps Script oʻrniga shu yerga keladi:
// Supabase RPC javobi Apps Script (baza_skript.gs) shakliga keltiriladi — kassa.js, zakaz_baza.js, hisobot.js oʻzgarmaydi.
// Yuqorida — sof funksiyalar (Node: test_baza/test_baza_server.js), pastda — brauzer qismi.
"use strict";

const BS_KASSALAR = ["naqd_usd", "naqd_som", "karta", "hisob"];
const BS_SKLAD_YOZADI = ["ega", "ishchi", "nachalnik"];  // qaror 4 (2026-12-06)
const bsSon = (x) => (x === null || x === undefined || x === "" ? "" : Number(x));
const bsKursYaroqli = (k) => Number(k) >= 1000 && Number(k) <= 100000;

// Rol va ruxsatlar: ega Bazadagi rahbar kabi foydalanuvchi va sozlama ruxsatini ham oladi
function bsRuxsat(h) {
  const r = (h && h.ruxsat) || [];
  return h && h.rol === "ega" ? [...new Set([...r, "foydalanuvchi", "sozlama_yoz"])] : r;
}
// Bugungi kurs (forma, 10 % ogohlantirish, hisobot): umumiy AKFA kursi (0004, qaror 1), boʻlmasa firmaning oxirgi kursi
function bsKurs(kurslar, umumiy, bugun) {
  if (Number(umumiy)) return { sana: bugun, kurs: Number(umumiy) };
  const k = (kurslar || []).slice().sort((a, b) => String(a.sana).localeCompare(String(b.sana)) || (a.id || 0) - (b.id || 0));
  return k.length ? { sana: k[k.length - 1].sana, kurs: Number(k[k.length - 1].kurs) } : null;
}
function bsHarakat(h) {
  return { uuid: h.kalit, vaqt: h.vaqt, sana: h.sana, kassa: h.kassa, tur: h.tur, summa: Number(h.summa), valyuta: h.valyuta, kurs: bsSon(h.kurs),
    kod: h.kod, zakaz: h.zakaz_raqam ?? "", zakaz_uid: h.zakaz_uid || "", kimga: h.kimga || "", izoh: h.izoh || "", kim: h.kim || "",
    juft: h.juft || "", bekor_qilgan: h.bekor_qilgan || "", manba: h.manba || "", tarkib: Array.isArray(h.tarkib) ? h.tarkib : [] };
}
function bsYuk(y) {
  return { uuid: y.kalit, vaqt: y.vaqt, sana: y.sana, yetkazuvchi: y.yetkazuvchi, zakaz: y.zakaz_raqam ?? "", zakaz_uid: y.zakaz_uid || "",
    summa: Number(y.summa), valyuta: y.valyuta, kurs: bsSon(y.kurs), izoh: y.izoh || "", kim: y.kim || "", bekor_qilgan: y.bekor_qilgan || "", manba: y.manba || "",
    tur: y.tur || (Number(y.summa) < 0 && !y.bekor_qilgan ? "vazvrat" : "yuk"), tarkib: Array.isArray(y.tarkib) ? y.tarkib : [] };
}
// Zakaz → Baza zakazJavob shakli (zakaz_baza.js bazadanQoy shuni kutadi). Pulsiz rolda summa, tolangan yoʻq.
function bsZakazJavob(z) {
  return { uid: z.uid, id: z.raqam ?? null, holat: z.holat, versiya: z.versiya, yangilangan: z.yangilangan, summa: Number(z.summa) || 0,
    valyuta: z.valyuta || "UZS", montaj: z.montaj !== false, zakaz: bsMalumotIsh(z), ...(z.tolangan !== undefined ? { tolangan: Number(z.tolangan) || 0 } : {}) };
}
// Server ish → telefon zakazi (z.ish): koʻchgan zakazda m² Nachalnik dan — telefon avto bilan ustidan yozmasin (0008).
// Avto m² (m2_avto) olinmaydi — konstruktordan qayta hisoblanadi.
const BS_M2 = ["m2_termo", "m2_engelberg", "m2_pvx", "m2_aldoks", "m2_exclusive", "seriyalar", "m2_avto"];
function bsMalumotIsh(z) {
  if (!z.malumot) return null;
  const si = z.ish && typeof z.ish === "object" ? { ...z.ish } : {};
  if (si.m2_avto) for (const k of BS_M2) delete si[k];
  if (!Object.keys(si).length) return z.malumot;
  return { ...z.malumot, ish: { ...(z.malumot.ish || {}), ...si } };
}
// Hisobot uchun zakaz qatori (Baza hisobotMalumot shakli). Mijoz: mijozlar jadvali (koʻchgan BTB) yoki zakaz JSON.
function bsHisobotZakaz(z, mijozlar) {
  const m = (z.mijoz_id && mijozlar[z.mijoz_id]) || null, zm = (z.malumot && z.malumot.mijoz) || {}, i = z.ish || {};
  const st = (x) => (x && typeof x === "object" ? JSON.stringify(x) : x || "");
  return { uid: z.uid, id: z.raqam ?? null, sana: z.sana || "", holat: z.holat, montaj: z.montaj !== false, summa: Number(z.summa) || 0,
    valyuta: z.valyuta || "UZS", kurs: bsSon(z.kurs), m2: bsSon(z.m2), mijoz: (m && m.ism) || zm.ism || "", telefon: (m && m.telefon) || zm.telefon || "",
    btb: !!((m && m.btb) || zm.btb), izoh: i.izoh || "", m2_termo: bsSon(i.m2_termo), m2_pvx: bsSon(i.m2_pvx), m2_aldoks: bsSon(i.m2_aldoks),
    m2_exclusive: bsSon(i.m2_exclusive), dona: bsSon(i.dona), bitish: i.bitish || "", grux: i.grux || "", mantajchi: i.mantajchi || "",
    m2_engelberg: bsSon(i.m2_engelberg), seriyalar: Array.isArray(i.seriyalar) ? i.seriyalar : [], nachalnik_haq: i.nachalnik_haq || null,
    exclusive_sex: i.exclusive_sex ?? null, exclusive_montaj: i.exclusive_montaj ?? null, dona_sex: i.dona_sex ?? null, dona_montaj: i.dona_montaj ?? null,
    shartnoma_sana: z.shartnoma_sana || "", tugadi_sana: z.tugadi_sana || "", sex_stavka: st(z.sex_stavka), montaj_stavka: st(z.montaj_stavka),
    servis: ["pullik", "kafolat"].includes(i.servis) ? i.servis : "", asl: i.asl ?? null, ochirilgan: !!z.ochirilgan };
}
// Kassa yozuvi (telefon shakli) → server shakli; zakaz raqami → uid. Xato boʻlsa {xato}.
function bsQoshYozuv(y, raqamUid) {
  if (!bsKursYaroqli(y.kurs)) return { xato: "kurs 1 000 – 100 000 oraligʻida boʻlishi kerak" };
  const s = { kalit: y.uuid, tur: y.tur, sana: y.sana, kassa: y.kassa, summa: Number(y.summa), kurs: Number(y.kurs), izoh: y.izoh || "", kimga: y.kimga || "" };
  if (y.tur === "ayirboshlash") { s.kassa2 = y.kassa2; s.summa2 = Number(y.summa2); }
  else s.kod = String(y.kod);
  if (y.tur === "chiqim" && Array.isArray(y.tarkib) && y.tarkib.length) s.tarkib = y.tarkib;   // 0012
  if (y.zakaz !== undefined && y.zakaz !== "" && y.zakaz !== null) {
    const u = raqamUid[String(y.zakaz)];
    if (!u) return { xato: `zakaz ID ${y.zakaz} topilmadi` };
    s.zakaz_uid = u;
  }
  return s;
}
function bsYukYozuv(y, raqamUid) {
  if (!bsKursYaroqli(y.kurs)) return { xato: "kurs 1 000 – 100 000 oraligʻida boʻlishi kerak" };
  const s = { kalit: y.uuid, yetkazuvchi: y.yetkazuvchi, sana: y.sana, summa: Number(y.summa), valyuta: y.valyuta, kurs: Number(y.kurs), izoh: y.izoh || "" };
  // 0012: tur (yuk|kam|vazvrat), tarkib; vazvrat summasi manfiy — eski server uni rad etadi (qarzga qoʻshilib ketmaydi)
  if (y.tur && y.tur !== "yuk") s.tur = y.tur;
  if (Array.isArray(y.tarkib) && y.tarkib.length) s.tarkib = y.tarkib;
  if (y.zakaz !== undefined && y.zakaz !== "" && y.zakaz !== null) {
    const u = raqamUid[String(y.zakaz)];
    if (!u) return { xato: `zakaz ID ${y.zakaz} topilmadi` };
    s.zakaz_uid = u;
  }
  return s;
}
// zakaz_baza.js yuboradigan zakaz (Baza shakli) → zakaz_yoz p_z
function bsZakazPz(d) {
  const z = d.zakaz || {};
  const ish = {};
  for (const k of ["m2_termo", "m2_engelberg", "m2_pvx", "m2_aldoks", "m2_exclusive", "dona", "exclusive_sex", "exclusive_montaj", "dona_sex", "dona_montaj"]) if (d[k] !== undefined && d[k] !== "" && d[k] !== null && isFinite(Number(d[k]))) ish[k] = Number(d[k]);
  for (const k of ["grux", "mantajchi", "bitish"]) if (d[k]) ish[k] = String(d[k]);
  // seriya boʻyicha m² (0008): [{nom, guruh, m2}]; avto — konstruktordan
  if (Array.isArray(d.seriyalar)) ish.seriyalar = d.seriyalar.filter((x) => x && String(x.nom || "").trim() && isFinite(Number(x.m2)) && Number(x.m2) >= 0)
    .map((x) => {
      const r = { nom: String(x.nom).trim().slice(0, 40), guruh: ["termo", "engelberg", "pvx", "aldoks"].includes(x.guruh) ? x.guruh : null, m2: Number(x.m2) };
      if (!r.guruh) for (const k of ["sex", "montaj"]) if (x[k] !== undefined && x[k] !== "" && isFinite(Number(x[k])) && Number(x[k]) >= 0) r[k] = Number(x[k]);
      return r;
    });
  if (d.m2_avto) ish.m2_avto = true;
  // 0011: zakaz turi — aniq yuboriladi ("oddiy" ham), server servisda m² ni olib tashlaydi
  if (["oddiy", "pullik", "kafolat"].includes(d.servis)) ish.servis = d.servis;
  if (d.servis === "kafolat" && Number(d.asl) > 0) ish.asl = Number(d.asl);
  const malumot = { ...z };
  for (const k of ["tolangan", "versiya", "baza_id"]) delete malumot[k];
  if (malumot.ish && typeof malumot.ish === "object") {  // narx va haq — faqat ish da (rol tekshiruvi bilan), malumot nusxasiga emas
    malumot.ish = { ...malumot.ish };
    for (const k of ["nachalnik_haq", "exclusive_sex", "exclusive_montaj", "dona_sex", "dona_montaj"]) delete malumot.ish[k];
  }
  const p = { summa: Number(d.summa) || 0, valyuta: d.valyuta === "USD" ? "USD" : "UZS", m2: Number(d.m2) || null, ish, malumot, ochirilgan: z.ochirilgan === true };
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(z.sana || ""))) p.sana = z.sana;
  if (d.montaj !== undefined) p.montaj = d.montaj !== false;
  if (bsKursYaroqli(d.kurs)) p.kurs = Number(d.kurs);
  return p;
}
// Raqam → uid xaritasi (kassa va yuk zakaz ID bilan yoziladi)
function bsRaqamUid(zakazlar) {
  const m = {};
  for (const z of zakazlar || []) if (z.raqam) m[String(z.raqam)] = z.uid;
  return m;
}
// baza_ozgarishlar(0) → Baza hisobotMalumot shakli
function bsHisobot(oz, holat) {
  const mij = Object.fromEntries((oz.mijozlar || []).map((m) => [m.id, m]));
  return { vaqt: new Date().toISOString(), zakazlar: (oz.zakazlar || []).map((z) => bsHisobotZakaz(z, mij)),
    harakatlar: (oz.harakatlar || []).map(bsHarakat), yuklar: (oz.yuklar || []).map(bsYuk),
    // hisobot.js oxirgi kursni oladi — oxirida umumiy kurs (qaror 1); firma kurslari — tarix
    kurslar: [...(oz.kurslar || []).slice().sort((a, b) => String(a.sana).localeCompare(String(b.sana)) || (a.id || 0) - (b.id || 0)).map((k) => ({ sana: k.sana, kurs: Number(k.kurs) })),
      ...(holat && Number(holat.kurs) ? [{ sana: new Date().toISOString().slice(0, 10), kurs: Number(holat.kurs), umumiy: true }] : [])],
    qoldiq: (holat && holat.qoldiq) || null, stavkalar: (holat && holat.stavkalar) || {} };
}
// Koʻchirish natijasi: Baza (eksport.baza) va server (baza_kochir) solishtiriladi
function bsSolishtir(b, s) {
  const teng = (x, y) => Math.abs((Number(x) || 0) - (Number(y) || 0)) < 0.01;
  const q = [["Zakazlar", b.zakaz, s.zakaz], ["Kassa yozuvlari", b.harakat, s.harakat], ["Yuklar", b.yuk, s.yuk],
    ...BS_KASSALAR.map((k) => ["Qoldiq: " + { naqd_usd: "naqd $", naqd_som: "naqd soʻm", karta: "karta", hisob: "hisob raqam" }[k], (b.qoldiq || {})[k], (s.qoldiq || {})[k]]),
    ["Shartnoma jami, soʻm", b.shartnoma_jami, s.shartnoma_jami], ["Shartnoma jami, $", b.shartnoma_jami_usd, s.shartnoma_jami_usd],
    ...["akfa1", "akfa2", "oyna"].map((k) => ["Qarz (yuk): " + { akfa1: "AKFA 1", akfa2: "AKFA 2", oyna: "oyna" }[k], (b.yuk_jami || {})[k], (s.yuk_jami || {})[k]]),
    ["Zakazi topilmagan toʻlov", 0, s.boglanmagan_tolov], ["Zakazi topilmagan yuk", 0, s.boglanmagan_yuk]];
  return q.map(([nom, x, y]) => ({ nom, baza: Number(x) || 0, server: Number(y) || 0, teng: teng(x, y) }));
}
// Kurs bugungidan 10 % dan koʻp farq qiladimi (qaror 2 — ogohlantirish, taqiq emas)
function bsKursFarq(k, bugungi) { return Number(bugungi) > 0 && Number(k) > 0 && Math.abs(Number(k) - Number(bugungi)) / Number(bugungi) > 0.1; }

if (typeof module !== "undefined") module.exports = { bsMalumotIsh, bsRuxsat, bsKurs, bsHarakat, bsYuk, bsZakazJavob, bsHisobotZakaz, bsQoshYozuv, bsYukYozuv,
  bsZakazPz, bsRaqamUid, bsHisobot, bsSolishtir, bsKursFarq, bsKursYaroqli, BS_SKLAD_YOZADI };

// ======================= brauzerda =======================
let bsOxirgiHolat = null, bsOxirgiOz = null;
// Server rejimidagi ruxsatlar (kassa ochilmasdan ham — zakaz_baza.js zakazBazaRuxsat): bazaRejim saqlaydi
function bsRuxsatlar() { try { return JSON.parse(localStorage.getItem("baza_server_ruxsat") || "null"); } catch (e) { return null; } }
function bazaServerda() {
  try { return localStorage.getItem("baza_server") === "1" && typeof SB !== "undefined" && SB.kirgan(); } catch (e) { return false; }
}
// Rejim: serverga kirgan boʻlsa baza_holat soʻraladi — firma Bazasi koʻchirilgan boʻlsa server rejimi (firmaning hamma aʼzolari)
async function bazaRejim() {
  if (typeof SB === "undefined" || !SB.kirgan() || navigator.onLine === false) return;
  try {
    bsOxirgiHolat = await SB.rpc("baza_holat", {});
    localStorage.setItem("baza_server", bsOxirgiHolat && bsOxirgiHolat.kochirildi ? "1" : "0");
    localStorage.setItem("baza_server_ruxsat", JSON.stringify(bsRuxsat(bsOxirgiHolat)));
  } catch (e) {
    if (e.st === 403 || /aʼzosi emas|Kirish kerak/.test(e.message || "")) { try { localStorage.setItem("baza_server", "0"); } catch (x) {} }
  }
}
const bsOp = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
// Bitta yangilashda bir marta (15 s kesh); yozuvdan keyin kesh tashlanadi
let bsOzVaqt = 0;
async function bsOz(majbur) {
  if (!majbur && bsOxirgiOz && Date.now() - bsOzVaqt < 15000) return bsOxirgiOz;
  bsOxirgiOz = await SB.rpc("baza_ozgarishlar", { p_dan: 0 }); bsOzVaqt = Date.now(); return bsOxirgiOz;
}
async function bsRaqamlar(kerak) {
  let m = bsRaqamUid((bsOxirgiOz || {}).zakazlar);
  if (kerak.some((r) => !m[String(r)])) m = bsRaqamUid((await bsOz(true)).zakazlar);
  return m;
}
const bsTarmoq = (e) => !e.st || e.st >= 500;
// Navbat joyida qolishi kerak boʻlgan xato: tarmoq, sessiya tugadi, ruxsat/aʼzolik yoʻq
const bsToxta = (e) => bsTarmoq(e) || e.st === 401 || e.st === 403;
// Toʻplam: server "yo hammasi, yo hech biri". Rad etilsa (tarmoq emas) — bittalab, har qatorga oʻz xatosi (Baza kabi)
async function bsToplam(rpcNom, yozuvlar, ozgart) {
  const m = await bsRaqamlar(yozuvlar.map((y) => y.zakaz).filter((x) => x !== undefined && x !== "" && x !== null));
  const natija = [], yaxshi = [];
  for (const y of yozuvlar) {
    const s = ozgart(y, m);
    if (s.xato) natija.push({ uuid: y.uuid, xato: s.xato }); else yaxshi.push(s);
  }
  if (!yaxshi.length) return { natija };
  let j;
  try { j = await SB.rpc(rpcNom, { p_op: bsOp(), p_yozuvlar: yaxshi }); }
  catch (e) {
    if (bsToxta(e)) throw e;
    for (const s of yaxshi) {
      try { const r = await SB.rpc(rpcNom, { p_op: bsOp(), p_yozuvlar: [s] }); natija.push({ uuid: s.kalit, ...(r.natija[0].takror ? { takror: true } : { ok: true }) }); }
      catch (x) { if (bsToxta(x)) throw x; natija.push({ uuid: s.kalit, xato: x.message }); }
    }
    bsOzVaqt = 0;
    return { natija };
  }
  bsOzVaqt = 0;
  for (const r of j.natija) natija.push({ uuid: r.kalit, ...(r.takror ? { takror: true } : { ok: true }) });
  return { natija, qoldiq: j.qoldiq };
}
async function bsBaza(amal, d = {}) {
  const bugunS = (() => { const x = new Date(); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); })();
  if (amal === "holat") {
    const h = bsOxirgiHolat || await SB.rpc("baza_holat", {});
    bsOxirgiHolat = null;  // keyingi safar yangisi
    const kurslar = h.ruxsat.includes("kassa_kor") ? (await bsOz()).kurslar : [];
    return { ism: h.ism, rol: h.rol, ruxsat: bsRuxsat(h), vaqt: new Date().toISOString(), kochirildi: h.kochirildi, server: true,
      ...(h.qoldiq ? { qoldiq: h.qoldiq, kassalar: BS_KASSALAR.map((id) => ({ id })) } : {}), kurs: bsKurs(kurslar, h.kurs, bugunS), stavkalar: h.stavkalar };
  }
  if (amal === "sinx") { const oz = await bsOz(true); return { vaqt: new Date().toISOString(), harakatlar: oz.harakatlar.map(bsHarakat), kurslar: oz.kurslar }; }
  if (amal === "zakazlar") { const oz = await bsOz(); return { vaqt: new Date().toISOString(), zakazlar: oz.zakazlar.map(bsZakazJavob) }; }
  if (amal === "hisobot") {
    const [oz, h] = [await bsOz(), await SB.rpc("baza_holat", {})];
    if (!h.ruxsat.includes("hisobot")) throw new Error("bu amalga ruxsat yoʻq (" + h.rol + ")");
    return bsHisobot(oz, h);
  }
  if (amal === "qosh") return bsToplam("harakat_qosh", d.yozuvlar || [], bsQoshYozuv);
  if (amal === "yuk_qosh") return bsToplam("yuk_qosh", d.yozuvlar || [], bsYukYozuv);
  if (!["holat", "sinx", "zakazlar", "hisobot"].includes(amal)) bsOzVaqt = 0;
  if (amal === "bekor") return SB.rpc("harakat_bekor", { p_op: bsOp(), p_kalit: d.uuid, p_sabab: d.sabab || "" });
  if (amal === "yuk_bekor") return SB.rpc("yuk_bekor", { p_op: bsOp(), p_kalit: d.uuid, p_sabab: d.sabab || "" });
  if (amal === "kurs") return SB.rpc("kurs_yoz", { p_op: bsOp(), p_sana: d.sana, p_kurs: Number(d.kurs) });
  if (amal === "stavka_yoz") return SB.rpc("stavka_yoz", { p_op: bsOp(), p_st: d.stavkalar });
  if (amal === "stavka_tarix") return SB.rpc("stavka_tarix", {});
  if (amal === "marja_sozlama") return SB.rpc("marja_sozlama", {});
  if (amal === "xodim_haq_qoy") return SB.rpc("xodim_haq_qoy", { p_op: bsOp(), p: d.zakazlar });
  if (amal === "zakaz_yoz") {
    const z = d.zakaz || {};
    const r = await SB.rpc("zakaz_yoz", { p_op: bsOp(), p_uid: z.uid, p_versiya: Number(z.versiya) || 0, p_z: bsZakazPz(z) });
    if (r.ziddiyat) return { ziddiyat: true, server: bsZakazJavob(r.server) };
    return { ok: true, uid: r.uid, id: r.raqam ?? null, versiya: r.versiya, holat: r.holat };
  }
  if (amal === "holat_ozgar") {
    const z = (typeof arxivOl === "function" ? arxivOl() : []).find((x) => x.id === d.uid) || (typeof zakaz !== "undefined" && zakaz && zakaz.id === d.uid ? zakaz : {});
    const r = await SB.rpc("holat_ozgar", { p_op: bsOp(), p_uid: d.uid, p_yangi: d.yangi, p_versiya: Number(z.versiya) || 0,
      p_muzlat: d.yangi === "shartnoma" && z.muzlatilgan ? z.muzlatilgan : null });
    if (r.ziddiyat) {
      if (typeof bazadanQoy === "function") bazadanQoy(bsZakazJavob(r.server), true);
      throw new Error("zakaz boshqa qurilmada oʻzgargan — yangilandi, qayta urinib koʻring");
    }
    // serverdagi muzlatilgan narx mahalliyga (server p_muzlat ni qabul qilmagan boʻlishi mumkin — eski muzlatish qoladi)
    try {
      const sz = (await bsOz(true)).zakazlar.find((x) => x.uid === d.uid);
      if (sz && typeof zakazgaYoz === "function" && sz.summa !== undefined) zakazgaYoz(d.uid, { muzlatilgan: (sz.malumot && sz.malumot.muzlatilgan) || null });
    } catch (e) {}
    return { ok: true, uid: r.uid, id: r.raqam ?? null, holat: r.holat, versiya: r.versiya };
  }
  throw new Error("Bu amal serverda yoʻq (" + amal + "): aʼzolar — Sklad → ⚙");
}

// ---------- Bazadan serverga koʻchirish (rahbar: Apps Script kaliti + Supabase ega) ----------
let bsKochir = null;  // {holat: "tayyor" | "ishlamoqda" | "natija" | "xato", matn, jadval}
async function bsKochirishKerakmi() {
  if (typeof SB === "undefined" || !SB.kirgan() || bazaServerda() || !(localStorage.getItem("baza_kalit") && localStorage.getItem("baza_url"))) return false;
  if (!kassaHolat || kassaHolat.server || kassaHolat.rol !== "rahbar") return false;
  try { const h = bsOxirgiHolat || await SB.rpc("baza_holat", {}); bsOxirgiHolat = h; return h.rol === "ega" && !h.kochirildi; } catch (e) { return false; }
}
async function bsKochirish() {
  bsKochir = { holat: "ishlamoqda", matn: "Telefondagi navbat yuborilmoqda…" };
  kassaniChiz();
  try {
    await navbatniYubor(); await yukNavbatniYubor();
    if (typeof zakazlarniYubor === "function") await zakazlarniYubor();
    const rad = navbat().filter((y) => y._xato).length + yukNavbat().filter((y) => y._xato).length;
    if (rad) throw new Error(`${rad} ta rad etilgan yozuv bor — Kassa/Yuklar da koʻrib oʻchiring`);
    if (navbat().length || yukNavbat().length || (typeof zNavbat === "function" && zNavbat().length)) throw new Error("navbatda yuborilmagan yozuv bor — internetni tekshirib qayta urining");
    bsKochir.matn = "Bazadan maʼlumot olinmoqda (Apps Script)…"; kassaniChiz();
    const e = await baza("kochir_boshla");
    bsKochir.matn = `Serverga yozilmoqda: ${e.baza.zakaz} zakaz, ${e.baza.harakat} kassa yozuvi, ${e.baza.yuk} yuk…`; kassaniChiz();
    let op = localStorage.getItem("baza_kochir_op");
    if (!op) { op = bsOp(); localStorage.setItem("baza_kochir_op", op); }
    let s;
    try { s = await SB.rpc("baza_kochir", { p_op: op, p: e }); }
    catch (x) {
      if (bsTarmoq(x)) {
        let h = null;
        try { h = await SB.rpc("baza_holat", {}); } catch (y) {}
        bsKochir = { holat: "xato", qaytar: !!(h && !h.kochirildi), matn: "Koʻchirilmadi: javob kelmadi (" + x.message + "). Yana bosing — takror yozilmaydi" +
          (h && !h.kochirildi ? ". Yoki Bazani qaytaring — u yana yozadi" : "") };
        kassaYangila();
        return;
      }
      // server rad etdi: serverda koʻchmagan boʻlsa — Baza yana ochiladi
      let h = null;
      try { h = await SB.rpc("baza_holat", {}); } catch (y) {}
      if (h && !h.kochirildi) { await baza("kochir_qaytar", { tasdiq: "QAYTAR" }); localStorage.removeItem("baza_kochir_op"); }
      throw new Error("server rad etdi: " + x.message + (h && !h.kochirildi ? " (Baza avvalgidek ishlaydi)" : ""));
    }
    localStorage.removeItem("baza_kochir_op");
    localStorage.setItem("baza_server", "1");
    const jadval = bsSolishtir(e.baza, s);
    bsKochir = { holat: "natija", jadval, ogoh: [...(e.ogoh || []), ...(e.kurs_almashdi || []).map((k) => `${k.nom} ${k.uuid}: kurs ${k.eski || "yoʻq"} → ${k.yangi}`)],
      matn: jadval.every((q) => q.teng) ? "Koʻchirildi — hammasi Baza bilan teng" : "Koʻchirildi, lekin farq bor — jadvalni tekshiring" };
  } catch (x) {
    bsKochir = { holat: "xato", matn: "Koʻchirilmadi: " + x.message };
  }
  kassaYangila();
}
function bsKochirHtml() {
  if (!bsKochir) return "";
  if (bsKochir.holat === "tayyor") return `<section class="karta bs-kochir"><h2>Serverga koʻchirish</h2>
    <p class="xira">Kassa, zakazlar, yuklar, kurslar va stavkalar Google Sheets (Baza) dan serverga bir marta koʻchadi. Keyin Baza faqat oʻqiladi, hamma telefon serverdan ishlaydi.</p>
    <button id="bs-kochir" class="tugma asosiy keng">Serverga koʻchirish</button></section>`;
  if (bsKochir.holat === "ishlamoqda") return `<section class="karta bs-kochir"><p>⏳ ${esc(bsKochir.matn)}</p></section>`;
  if (bsKochir.holat === "xato") return `<section class="karta bs-kochir"><p class="ogoh">${esc(bsKochir.matn)}</p><button id="bs-kochir" class="tugma keng">Qayta urinish</button>
    ${bsKochir.qaytar ? `<button id="bs-qaytar" class="tugma keng">Bazani qaytarish (Sheets yana yozadi)</button>` : ""}</section>`;
  const pul = (x) => Number(x).toLocaleString("ru-RU", { maximumFractionDigits: 2 });
  return `<section class="karta bs-kochir"><h2>${esc(bsKochir.matn)}</h2><table class="bs-jadval"><tr><th></th><th>Baza</th><th>Server</th><th></th></tr>
    ${bsKochir.jadval.map((q) => `<tr class="${q.teng ? "" : "farq"}"><td>${esc(q.nom)}</td><td>${pul(q.baza)}</td><td>${pul(q.server)}</td><td>${q.teng ? "✓" : "✗"}</td></tr>`).join("")}</table>
    ${bsKochir.ogoh.length ? `<details><summary>${bsKochir.ogoh.length} ta eslatma</summary><ul>${bsKochir.ogoh.map((o) => `<li>${esc(o)}</li>`).join("")}</ul></details>` : ""}
    <button id="bs-yop" class="tugma keng">Yopish</button></section>`;
}
if (typeof document !== "undefined") setTimeout(() => { bazaRejim().catch(() => {}); }, 2500);  // ilova ochilganda (kassa ochilmasa ham)
if (typeof document !== "undefined") document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.id === "bs-kochir") bsKochirish();
  if (b.id === "bs-yop") { bsKochir = null; kassaniChiz(); }
  if (b.id === "bs-qaytar") {
    (async () => {
      try {
        const h = await SB.rpc("baza_holat", {});
        if (h.kochirildi) throw new Error("server koʻchirishni qabul qilgan — qaytarilmaydi");
        await baza("kochir_qaytar", { tasdiq: "QAYTAR" }); localStorage.removeItem("baza_kochir_op");
        bsKochir = { holat: "tayyor" };
      } catch (x) { bsKochir = { holat: "xato", matn: "Qaytarilmadi: " + x.message }; }
      kassaYangila();
    })();
  }
});
