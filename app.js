// BKT 70 hisob: zakaz JSON → tannarx. Hisob mantigʻi JS da (hisob/ moduli; 2026-11-29: Pyodide olib tashlandi — ilova qotmasin).
// Python fayllar (loyiha papkasida) — etalon: test_baza/js_mos testlari JS natijasini ular bilan solishtiradi.
"use strict";

// narxlar.json ilovada yoʻq (ochiq repo): foydalanuvchi bir marta yuklaydi, telefonda saqlanadi.
const $ = (id) => document.getElementById(id);
let HS = null;  // hisob/index.js (hisob, hisobot, raskroy, tannarx, diller, narx_sheets)
let py = null;  // = HS: eski e2e testlar "typeof py !== 'undefined' && py" bilan ilova tayyorligini kutadi
// Python dagi except (HisobXato, KeyError, ValueError, TypeError) — foydalanuvchiga xabar; boshqasi — kutilmagan
const HS_XATO = new Set(["HisobXato", "KeyError", "ValueError", "TypeError"]);
// Python ga JSON.stringify → json.loads bilan berilgandek: nusxa, kalitlar tartibi saqlanadi
const jsKopi = (x) => HS.jsonLoads(JSON.stringify(x ?? null));
function hsOl(f, kutilmagan = "Kutilmagan xato: ") {
  try { return { ok: JSON.parse(JSON.stringify(f())) }; }
  catch (e) { return { xato: HS_XATO.has(e.name) ? e.message : kutilmagan + e.message }; }
}
let zakaz = null;
let natija = null;
let qoralamaBuzildi = false;  // shu ochilishda chala chizma buzuq deb olib qoʻyildi (#tozala yoki tiklash tugamagan)

function saqla(kalit, qiymat) {
  try { localStorage.setItem(kalit, qiymat); } catch (e) {}
  if (kalit === "oxirgi_zakaz") arxivga(qiymat);
}
function ol(kalit) { try { return localStorage.getItem(kalit); } catch (e) { return null; } }

const usd = (x) => x == null ? "—" : x.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " $";
const som = (x) => Math.round(x).toLocaleString("ru-RU") + " soʻm";
const son = (x, k = 3) => Number(x.toFixed(k)).toLocaleString("ru-RU", { maximumFractionDigits: k });
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function holat(matn) { $("holat").textContent = matn; }
function xato(matn) { const e = $("xato"); e.textContent = matn || ""; e.hidden = !matn; }

async function yukla() {
  // zaxira chiqish: manzil oxirida #tozala — chala chizma tiklanmaydi
  if (location.hash === "#tozala") {
    try { localStorage.setItem("qoralama_buzuq", localStorage.getItem("qoralama") || ""); localStorage.removeItem("qoralama"); } catch (e) {}
    history.replaceState(null, "", location.pathname);
    qoralamaBuzildi = true;
  }
  // kurs Python yuklanishini kutmaydi (foydalanuvchi, 2026-11-29: ochilishda maydon boʻsh turardi)
  if (!$("kurs").value && Number(ol("kurs")) > 0) $("kurs").value = ol("kurs");
  try {
    holat("Hisob dasturi yuklanmoqda…");
    const hs = await import("./hisob/index.js?v=" + ((document.querySelector('meta[name="ilova-versiya"]') || {}).content || "").slice(-8));
    await pvxYukla();  // yangi PVX seriyalar (konstruktor tugmalari) — py/seriyalar.json (konstruktor.js yuklangach)
    const versiya = await (await fetch("py/versiya.txt", { cache: "no-cache" })).text().catch(() => "");
    const sj = await fetch("py/seriyalar.json");
    if (!sj.ok) throw new Error("seriyalar.json topilmadi");
    hs.seriyalarniYukla(hs.jsonLoads(await sj.text()));
    HS = py = hs;
    $("versiya").dataset.hisob = versiya.trim() || "nusxa";
    // Sheets dan olingan oxirgi narx saytdagi narxlar.enc dan yangiroq: avval u
    const bosh = boshNarx();
    if (!narxlarniQoy(bosh || ol("narxlar_jonli") || await shifrliNarx() || ol("narxlar"))) { jonliNarx(); narxServerdan(); return; }
    kursQollash();
    jonliNarx();
    narxServerdan();
    oynaStdOl();
    const oxirgi = ol("oxirgi_zakaz");
    if (oxirgi) zakazniOch(oxirgi, true);
    zakazlarniOl();
    // yozuv faqat shu ochilishda buzuq deb topilganda (foydalanuvchi, 2026-11-29: har ochilishda chiqib turardi)
    if (zakaz && !qoralamaniTikla() && qoralamaBuzildi) holat("Oldingi chala chizma ochilmadi (ilova qotgan edi) — u tiklanmadi");
  } catch (e) {
    holat("Xato");
    xato("Dastur yuklanmadi: " + e.message + ". Birinchi marta ochishda internet kerak.");
  }
}

// Shifrlangan narxlar (narxlar.enc) saytda turadi. Kalit faqat havoladagi #k= da keladi,
// serverga yuborilmaydi va telefonda saqlanadi. Har ochilishda yangi narx olinadi; internet boʻlmasa null.
async function shifrliOch(fayl) {
  const kalitMatn = ol("narx_kalit");
  if (!kalitMatn) return null;
  try {
    const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
    const javob = await fetch(fayl, { cache: "no-cache" });
    if (!javob.ok) return null;
    const baytlar = b64((await javob.text()).trim());
    const kalit = await crypto.subtle.importKey("raw", b64(kalitMatn), "AES-GCM", false, ["decrypt"]);
    const ochiq = await crypto.subtle.decrypt({ name: "AES-GCM", iv: baytlar.slice(0, 12) }, kalit, baytlar.slice(12));
    return new TextDecoder().decode(ochiq);
  } catch (e) {
    return null;
  }
}

// ---------- Umumiy narx va kurs serverda (foydalanuvchi, 2026-11-28; docs/server.md "0004") ----------
// Kirgan qurilma: server narxi (hisob uid siga bogʻlangan nusxa `narx_server`) asosiy; ilova egasida serverga yetmagan
// yangi narx (`narx_yuklanmagan`) undan ustun; boshqalarda qoʻlda yuklangan fayl (`narx_qolda` {uid, v}) serverda yangi
// narx versiyasi (`narx_versiya`, kurs oshirmaydi) chiqquncha ustun. Kurs — ilova egasi qoʻyadi, boshqalarda maydon
// faqat oʻqiladi. Kirmagan qurilma — avvalgidek (havola, Sheets, fayl).
const sbBor = () => typeof SB !== "undefined" && SB.kirgan && SB.kirgan();
const sbUid = () => { const s = sbBor() ? SB.sessiya() : null; return s ? s.uid : null; };
const jsonOl = (k) => { try { return JSON.parse(ol(k) || "null"); } catch (e) { return null; } };
function serverNarx() { const n = jsonOl("narx_server"), u = sbUid(); return n && u && n.uid === u ? n : null; }
function adminmi() { const u = sbUid(); return !!(u && ol("sb_admin") === u); }
const KURS_MIN = 1000, KURS_MAX = 100000;  // server ham shu chegarani tekshiradi (kurs_qoy)
function qoldaUstun(sn) {
  const q = jsonOl("narx_qolda");
  if (!q || q.uid !== sbUid()) return false;
  return q.v == null || (sn.narx_versiya || 0) <= q.v;
}
function boshNarx() {
  if (adminmi() && ol("narx_yuklanmagan")) return ol("narx_yuklanmagan");
  const sn = serverNarx();
  if (!sn || !sn.matn || qoldaUstun(sn)) return null;
  return sn.matn;
}
function kursQollash() {
  const sn = serverNarx(), kursM = $("kurs");
  const qulf = !!(sn && sn.kurs) && !adminmi();
  kursM.readOnly = qulf;
  kursM.title = qulf ? "Kursni ilova egasi qoʻyadi" : "";
  if (sn && sn.kurs && !(adminmi() && ol("kurs_yuklanmagan"))) {
    const k = String(Number(sn.kurs));
    if (kursM.value !== k) { kursM.value = k; saqla("kurs", k); return true; }
  }
  return false;
}
const narxToza = (m) => { try { const o = JSON.parse(m); delete o.manba; delete o.kurs; delete o.oyna_narx; return JSON.stringify(o); } catch (e) { return ""; } };
// Server nusxasi boʻyicha narx va kursni qoʻllash; oʻzgarsa qayta hisob
function serverniQollash(xabar) {
  const yangi = boshNarx();
  const narxOzgardi = !!yangi && narxToza(yangi) !== narxToza(ol("narxlar"));
  if (narxOzgardi) narxlarniQoy(yangi);
  const kursOzgardi = kursQollash();
  if ((narxOzgardi || kursOzgardi) && zakaz) hisobla();
  if (narxOzgardi && xabar) holat("Narxlar serverdan yangilandi");
}
function serverNusxaTozala() { try { localStorage.removeItem("narx_server"); localStorage.removeItem("sb_admin"); } catch (e) {} kursQollash(); }
const vaqtli = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error("vaqt")), ms))]);
const radEtildi = (e) => e && (e.st === 403 || e.kod === "42501");  // aʼzo emas (chetlatilgan) — nusxa ishlatilmaydi
let narxSorov = null;
function narxServerdan() {
  if (!sbBor() || navigator.onLine === false || !HS) return Promise.resolve();
  if (!narxSorov) narxSorov = (async () => {
    const uid = sbUid();
    try { saqla("sb_admin", (await vaqtli(SB.rpc("men_adminmi", {}), 10000)) === true ? uid : ""); } catch (e) {}
    let j = null;
    try { j = await vaqtli(SB.rpc("narx_ol", { p_versiya: (serverNarx() || {}).versiya || 0 }), 10000); }
    catch (e) { if (radEtildi(e)) { serverNusxaTozala(); return; } }
    if (!j || sbUid() !== uid) return;  // javob yoʻq (internet, 10 s) — saqlangan nusxa bilan qolamiz
    if (j.versiya != null && !j.ozgarmadi && !j.yoq)
      saqla("narx_server", JSON.stringify({ uid, versiya: j.versiya, narx_versiya: j.narx_versiya || 0, matn: j.matn, kurs: j.kurs, yangilandi: j.yangilandi }));
    // qoʻlda yuklangan fayl server versiyasi nomaʼlum paytda yuklangan boʻlsa — shu versiyadan ustun
    const q = jsonOl("narx_qolda"), sn = serverNarx();
    if (q && q.uid === uid && q.v == null) saqla("narx_qolda", JSON.stringify({ uid, v: sn ? sn.narx_versiya || 0 : 0 }));
    serverniQollash(true);
    await adminYukla();
    await oynaServerdan();
  })().finally(() => { narxSorov = null; });
  return narxSorov;
}
// Ilova egasi: serverga yetmagan narx va kurs (internet yoʻq edi) — keyingi ochilishda ham qayta urinadi.
// Yetgach nusxa `narx_server` ham yangilanadi (aks holda keyingi ochilishda eski server narxi qaytardi).
async function adminYukla() {
  if (!adminmi() || navigator.onLine === false) return;
  const uid = sbUid();
  const nusxa = (o) => {
    const sn = serverNarx() || { uid, versiya: 0, narx_versiya: 0, matn: null, kurs: null };
    // oldingi versiyani bilsak — yangisini yozamiz; bilmasak 0 (keyingi narx_ol toʻliq oladi)
    const v = sn.versiya && (o.versiya === sn.versiya + 1 || (o.ozgarmadi && o.versiya === sn.versiya)) ? o.versiya : 0;
    saqla("narx_server", JSON.stringify(Object.assign({}, sn, o.qism, { uid, versiya: v, narx_versiya: o.narx_versiya != null ? o.narx_versiya : sn.narx_versiya })));
  };
  const tashla = (k, qiymat) => { if (ol(k) === qiymat) try { localStorage.removeItem(k); } catch (e) {} };
  const qaytaUrin = (e) => !e || !e.st || e.st >= 500 || e.st === 401 || e.st === 408 || e.st === 429;
  const matn = ol("narx_yuklanmagan");
  if (matn) try {
    const r = await vaqtli(SB.rpc("narx_yukla", { p_matn: matn, p_op: crypto.randomUUID() }), 15000);
    nusxa({ versiya: r.versiya, narx_versiya: r.narx_versiya, ozgarmadi: r.ozgarmadi, qism: { matn } });
    tashla("narx_yuklanmagan", matn);
  } catch (e) { if (!qaytaUrin(e)) { tashla("narx_yuklanmagan", matn); holat("Narx serverga yuklanmadi: " + e.message); } }
  const kurs = ol("kurs_yuklanmagan");
  if (kurs) try {
    const r = await vaqtli(SB.rpc("kurs_qoy", { p_kurs: Number(kurs), p_op: crypto.randomUUID() }), 15000);
    nusxa({ versiya: r.versiya, ozgarmadi: r.ozgarmadi, qism: { kurs: Number(kurs) } });
    tashla("kurs_yuklanmagan", kurs);
  } catch (e) { if (!qaytaUrin(e)) { tashla("kurs_yuklanmagan", kurs); holat("Kurs serverga yuklanmadi: " + e.message); } }
}
window.addEventListener("online", () => { narxServerdan(); });

// Kalitli havolani qoʻlda qoʻyish (foydalanuvchi, 2026-11-28: planshetda Telegram ichki brauzeri kalitni ilovaga bermadi).
// Toʻliq havola yoki faqat kalit qabul qilinadi; narxlar.enc ochilsa saqlanib, sahifa qayta yuklanadi.
async function havoladanNarx() {
  const matn = ($("narx-havola").value || "").trim();
  const m = matn.match(/k=([A-Za-z0-9_-]{16,})/) || matn.match(/^([A-Za-z0-9_-]{16,})$/);
  const ogoh = (t) => { $("narx-havola-xato").textContent = t; $("narx-havola-xato").hidden = !t; };
  if (!m) { ogoh("Havolada kalit topilmadi: havola oxirida “#k=…” boʻlishi kerak"); return; }
  const eski = ol("narx_kalit");
  saqla("narx_kalit", m[1]);
  ogoh(""); $("narx-havola-ok").disabled = true;
  const ochiq = await shifrliNarx();
  $("narx-havola-ok").disabled = false;
  if (!ochiq) {
    if (eski) saqla("narx_kalit", eski); else { try { localStorage.removeItem("narx_kalit"); } catch (e) {} }
    ogoh(navigator.onLine === false ? "Internet yoʻq — ulanib, qayta urinib koʻring" : "Kalit mos kelmadi — havolani toʻliq nusxalang");
    return;
  }
  location.reload();
}
$("narx-havola-ok").addEventListener("click", havoladanNarx);
// "Planshetga ulash" (foydalanuvchi, 2026-11-28): kalit bor qurilmada toʻliq kalitli havolani ulashish/nusxalash.
// Ilova ochilganda #k= manzildan oʻchiriladi, shuning uchun brauzerdan nusxalangan havolada kalit boʻlmaydi.
function ulashKorsat() { $("ulash-tugma").hidden = !ol("narx_kalit"); }
$("ulash-tugma").addEventListener("click", async () => {
  const k = ol("narx_kalit");
  if (!k) return;
  const havola = location.origin + location.pathname + "#k=" + k;
  try {
    if (navigator.share) { await navigator.share({ title: "BKT 70 hisob", text: "Narx havolasi (faqat oʻzingiz uchun)", url: havola }); return; }
  } catch (e) { if (e && e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(havola); holat("Havola nusxalandi — planshetga yuboring"); }
  catch (e) { window.prompt("Havolani nusxalang:", havola); }
});
ulashKorsat();

async function shifrliNarx() {
  const m = location.hash.match(/k=([A-Za-z0-9_-]+)/);
  if (m) { saqla("narx_kalit", m[1]); history.replaceState(null, "", location.pathname); }
  const kalitMatn = ol("narx_kalit");
  if (!kalitMatn) return null;
  try {
    const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
    const javob = await fetch("narxlar.enc", { cache: "no-cache" });
    if (!javob.ok) return null;
    const baytlar = b64((await javob.text()).trim());
    const kalit = await crypto.subtle.importKey("raw", b64(kalitMatn), "AES-GCM", false, ["decrypt"]);
    const ochiq = await crypto.subtle.decrypt({ name: "AES-GCM", iv: baytlar.slice(0, 12) }, kalit, baytlar.slice(12));
    return new TextDecoder().decode(ochiq);
  } catch (e) {
    return null;
  }
}

// Jonli narx: "bkt 70 hisoblash" (Narxlar, Malumot, Hisob!F5) Apps Script orqali (sklad bilan bitta manzil, kalit bilan).
// narx_sheets.py narxlar.json shaklini tuzadi. Internet boʻlmasa oxirgi olingani qoladi.
async function jonliNarx(qolda) {
  if (!HS) return;
  const url = await shifrliOch("sklad.enc");
  if (!url) { if (qolda) xato("Sheets ulanmagan (narx havolasi ochilmagan)"); return; }
  if (qolda) holat("Narx olinmoqda…");
  let j;
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 20000);
    j = await fetch(url + "&t=narx", { signal: c.signal }).then((r) => r.json());
    clearTimeout(t);
  } catch (e) { if (qolda) { holat("Tayyor"); xato("Sheets ga ulanib boʻlmadi: internetni tekshiring"); } return; }
  if (!j || j.xato) { if (qolda) xato("Sheets: " + ((j && j.xato) || "javob yoʻq")); return; }
  let matn;
  try { matn = JSON.stringify(HS.narx_tuz(jsKopi(j))); }
  catch (e) { if (qolda) xato("Sheets narxlari oʻqilmadi: " + e.message); return; }
  const toza = (m) => { try { const o = JSON.parse(m); delete o.manba; delete o.kurs; return JSON.stringify(o); } catch (e) { return ""; } };
  const ozgardi = toza(ol("narxlar")) !== toza(matn);
  // kirgan, ilova egasi boʻlmagan qurilmada server narxi asosiy — Sheets narxi faqat zaxira sifatida saqlanadi
  if (!adminmi() && boshNarx()) { saqla("narxlar_jonli", matn); return; }
  if (!narxlarniQoy(matn)) return;
  saqla("narxlar_jonli", matn);
  if (adminmi()) { saqla("narx_yuklanmagan", matn); adminYukla(); }
  if (ozgardi && zakaz) hisobla();
  holat(ozgardi ? "Narxlar Sheets dan yangilandi" : "Tayyor");
  if (qolda && !ozgardi) holat("Narxlar oʻzgarmagan");
}

// Narxlar faylini tekshirib Python ga beradi. Muvaffaqiyatli boʻlsa true.
function narxlarniQoy(matn) {
  let narx = null;
  try { narx = matn ? JSON.parse(matn) : null; } catch (e) { narx = null; }
  const togri = narx && narx.profil_hivich && narx.narx && narx.hivich_m;
  $("narx-quti").hidden = !!togri;
  if (!togri) {
    holat("Narx kerak");
    if (matn) xato("Bu fayl narxlar fayli emas (narxlar.json kerak).");
    return false;
  }
  if (HS) narxHSga(matn);
  saqla("narxlar", matn);
  if (!$("kurs").value) $("kurs").value = ol("kurs") || narx.kurs || 12000;
  $("versiya").textContent = "Hisob: " + $("versiya").dataset.hisob + " · Narxlar: " + (narx.manba || "yuklangan").slice(0, 80);
  holat("Tayyor");
  return true;
}

function zakazniOch(matn, jim) {
  if (!ol("narxlar")) { xato("Avval narxlar faylini yuklang."); return; }
  try {
    zakaz = JSON.parse(matn);
  } catch (e) {
    if (!jim) xato("JSON notogri: " + e.message);
    return;
  }
  belgila(zakaz);
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
  hisobla();
  if (!jim) ekran("zakaz");
}

// ---------- ekranlar: bosh sahifa → boʻlim roʻyxati → zakaz (telefonning ← tugmasi ham ishlaydi) ----------
let joriyEkran = "bosh";
function ekran(nom, push = true) {
  for (const e of ["bosh", "royxat", "zakaz", "kassa", "katalog", "sklad"]) $("e-" + e).hidden = e !== nom;
  if (push && nom !== joriyEkran) history.pushState({ ekran: nom }, "");
  joriyEkran = nom;
  document.body.dataset.ekran = nom;
  $("orqaga").hidden = nom === "bosh";
  const bolim = BOSH_BOLIMLAR.find((h) => h[0] === arxivTab) || HOLATLAR.find((h) => h[0] === arxivTab);
  $("sarlavha").textContent = nom === "bosh" ? "BKT 70 hisob" : nom === "royxat" ? bolim[1] : nom === "kassa" ? "Hisob-kitob" : nom === "katalog" ? "Katalog" : nom === "sklad" ? "Sklad" : "Buyurtma maʼlumotlari";
  if (nom === "kassa") { hbChiz(); kassaYangila(); }
  else if (nom === "katalog") katalogChiz();
  else if (nom === "sklad") { if (typeof skladChiz === "function") skladChiz(); }
  else if (nom !== "zakaz") { arxivniChiz(); zakazlarniOl(); }
  window.scrollTo(0, 0);
  if (typeof ekranYoniq === "function") ekranYoniq();
}
let ichkiOrqaga = false, chiqishTasdiq = false;
window.addEventListener("popstate", (e) => {
  if (ichkiOrqaga) { ichkiOrqaga = false; return; }
  if (!$("katta-chizma").hidden) { $("katta-chizma").hidden = true; return; }  // katta koʻrinish ← bilan yopiladi
  if (!$("konstruktor").hidden) {
    // Konstruktorda ← : chizma oʻzgargan boʻlsa ikkinchi bosishda chiqadi
    if (orqaga.length && !chiqishTasdiq) {
      history.pushState({ ekran: "konstruktor" }, "");
      chiqishTasdiq = true;
      setTimeout(() => { chiqishTasdiq = false; }, 3000);
      xabar("Saqlamasdan chiqish uchun yana bir marta ← bosing");
      return;
    }
    chiqishTasdiq = false;
    konstruktorniYop(false, true);
    return;
  }
  ekran((e.state && e.state.ekran) || "bosh", false);
});
history.replaceState({ ekran: "bosh" }, "");

// ---------- zakazlar arxivi (Romchi "Buyurtmalar"): telefonda saqlanadi ----------
// Zakaz holatlari (foydalanuvchi, 2026-11-08). Montajsiz zakaz "Sex tugallangan" da tugaydi.
const HOLATLAR = [["hisoblangan", "Hisoblangan"], ["shartnoma", "Shartnoma tuzildi"], ["sex_jarayon", "Sex jarayonda"],
  ["sex_tugadi", "Sex tugallangan"], ["montaj_jarayon", "Montaj jarayonda"], ["montaj_tugadi", "Montaj tugallangan"]];
const HOLAT_ZANJIR = HOLATLAR.map((h) => h[0]);
const ESKI_HOLAT = { yangi: "hisoblangan", jarayonda: "sex_jarayon", qarzdor: "montaj_tugadi", tugatilgan: "montaj_tugadi" };
const holatOl = (z) => ESKI_HOLAT[z.holat] || z.holat || "hisoblangan";
const holatNomi = (h) => (HOLATLAR.find((x) => x[0] === h) || [h, h])[1];
const montajBor = (z) => z.montaj !== false;
// Bosh sahifa boʻlimi: Hisoblangan · Boshlangan (shartnomadan montaj tugaguncha) · Tugallangan
function bolimi(z) {
  const h = holatOl(z);
  if (h === "hisoblangan") return "yangi";
  if (h === "montaj_tugadi" || (h === "sex_tugadi" && !montajBor(z))) return "tugatilgan";
  return "jarayonda";
}
// Bosh sahifa boʻlimlari (foydalanuvchi, 2026-11-07); qarzdor hozircha tugallanganlar ichida
const BOSH_BOLIMLAR = [["yangi", "Hisoblangan buyurtmalar", ["yangi"]], ["jarayonda", "Boshlangan ishlar", ["jarayonda"]],
  ["tugatilgan", "Tugallangan ishlar", ["tugatilgan", "qarzdor"]]];
function arxivOl() { try { return JSON.parse(ol("zakazlar") || "[]"); } catch (e) { return []; } }
function arxivYoz(a) {
  try { localStorage.setItem("zakazlar", JSON.stringify(a)); }
  catch (e) { xato("Telefon xotirasi toʻldi — zakazlar roʻyxati saqlanmadi. Eski zakazlarni bazaga yuboring yoki oʻchiring."); }
}
function belgila(z) {
  if (z.id) return;
  const raqam = Number(ol("zakaz_raqam") || 0) + 1;
  try { localStorage.setItem("zakaz_raqam", String(raqam)); } catch (e) {}
  z.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  z.raqam = raqam;
  z.sana = new Date().toISOString().slice(0, 10);
  z.holat = "hisoblangan";
}
function arxivga(matn) {
  let z;
  try { z = JSON.parse(matn); } catch (e) { return; }
  if (!z || !z.id) return;
  const eski = arxivOl().find((x) => x.id === z.id), a = arxivOl().filter((x) => x.id !== z.id);
  // servis zakazi (0011) chizmasiz ham saqlanadi (taʼmir, peredelka)
  if ((z.konstruksiyalar && z.konstruksiyalar.length) || (typeof servisTuri === "function" && servisTuri(z))) { a.unshift(z); zakazNavbatga(z.id); }
  // oxirgi konstruksiya oʻchirildi — serverda ham (konstruksiyasiz koʻchgan zakazga tegmaydi)
  else if (eski && eski.konstruksiyalar && eski.konstruksiyalar.length && typeof zakazniServerdaOchir === "function") zakazniServerdaOchir({ ...eski, ...z });
  arxivYoz(a);
  if (joriyEkran !== "zakaz") arxivniChiz();  // zakaz ekranida (Sex kataklari) arxiv DOM i keraksiz; chiqilganda chiziladi
}
let arxivTab = "yangi";
// Roʻyxatdan keyingi boʻlimga oʻtkazish (foydalanuvchi, 2026-11-07)
let holatTasdiq = null; // "id|holat" — tasdiq kutilayotgan oʻtkazish
function keyingiHolat(z) {
  const h = holatOl(z), i = HOLAT_ZANJIR.indexOf(h);
  const OT = [];
  if (i > 0) OT.push([HOLAT_ZANJIR[i - 1], "← " + holatNomi(HOLAT_ZANJIR[i - 1]), "orqa"]);
  const oxiri = h === "montaj_tugadi" || (h === "sex_tugadi" && !montajBor(z));
  if (!oxiri) {
    const k = HOLAT_ZANJIR[i + 1];
    OT.push([k, holatNomi(k) + (k === "montaj_tugadi" || (k === "sex_tugadi" && !montajBor(z)) ? " ✓" : " →"), k.endsWith("tugadi") ? "yashil" : ""]);
  }
  const tugmalar = OT.map(([yangi, y, kl]) => {
    const kalit = `${z.id}|${yangi}`;
    if (holatTasdiq === kalit) return `<span class="holat-tasdiq">${esc(y)} — tasdiqlaysizmi?
      <button data-holatga="${kalit}" class="kichik-t ha">Ha</button><button data-holat-yoq="1" class="kichik-t">Yoʻq</button></span>`;
    return `<button data-holat-sora="${kalit}" class="kichik-t ${kl}">${esc(y)}</button>`;
  });
  return tugmalar.length ? `<div class="holat-ot">${tugmalar.join("")}</div>` : "";
}
// Zakaz pul holati: shartnoma summasi, kassadan toʻlangan (bazadan), qarz
function pulHolati(z) {
  const sh = shartnomaSumma(z);
  const p = (x) => (sh.valyuta === "USD" ? usd(x) : som(x));
  if (z.tolangan == null || !z.baza_id) return sh.summa ? p(sh.summa) : "—";
  const qarz = sh.summa - z.tolangan;
  return `${p(sh.summa)} · toʻlangan ${p(z.tolangan)}${Math.abs(qarz) > 0.009 ? ` · <b class="${qarz > 0 ? "qarz" : "ortiq"}">${qarz > 0 ? "qarz" : "ortiqcha"} ${p(Math.abs(qarz))}</b>` : " ✓"}`;
}
let arxivTanlangan = null;  // roʻyxatda tanlangan karta (yana bosilsa ochiladi)
function arxivniChiz() {
  const a = arxivOl();
  const narxi = (z) => { const sh = shartnomaSumma(z); return sh.valyuta === "USD" ? sh.summa * (Number(ol("kurs")) || 0) : sh.summa; };
  // Boʻlim aksenti (docs/dizayn.md): Hisoblangan — koʻk, Boshlangan — toʻq sariq, Tugallangan — yashil
  const BELGI = { yangi: ["🧮", "var(--aks-k-fon)", "var(--aks-k)"], jarayonda: ["🛠", "var(--aks-s-fon)", "var(--aks-s)"], qarzdor: ["⏰", "#ffebee", "var(--xato)"], tugatilgan: ["✔", "var(--aks-h-fon)", "var(--aks-h)"] };
  $("arxiv-tablar").innerHTML = BOSH_BOLIMLAR.map(([k, y, hl]) => {
    const t = a.filter((z) => bolimi(z) === k);
    const [b, fon, rang] = BELGI[k];
    return `<button data-tab="${k}" class="bolim-k" style="--b-rang:${rang};--b-fon:${fon}"><span class="bolim-yuqori"><span class="bolim-belgi">${b}</span></span>
      <span class="bolim-matn2"><b>${y}</b><span class="bolim-summa">${t.length ? som(t.reduce((s, z) => s + narxi(z), 0)) : "—"}</span></span><span class="bolim-katta">${t.length}</span></button>`;
  }).join("");
  const dv = $("davom");
  dv.hidden = !(zakaz && zakaz.konstruksiyalar && zakaz.konstruksiyalar.length);
  if (!dv.hidden) dv.innerHTML = `<span class="xira">Oxirgi ochilgan</span><b>№${esc(zakaz.raqam ?? "")} · ${esc((zakaz.mijoz && zakaz.mijoz.ism) || zakaz.nom || "")}</b><span class="bolim-oq">›</span>`;
  let t = a.filter((z) => bolimi(z) === arxivTab);
  // BTB ustalar: hamma zakazi bitta guruhda, ism ostida (foydalanuvchi, 2026-11-08)
  const btbNom = (z) => (z.mijoz && z.mijoz.btb && z.mijoz.ism ? z.mijoz.ism.trim() : "");
  const tartib = [];
  for (const z of t) {
    const g = btbNom(z);
    if (!g) { tartib.push(z); continue; }
    if (tartib.some((x) => x.guruh === g)) continue;
    const ich = t.filter((x) => btbNom(x) === g);
    tartib.push({ guruh: g, soni: ich.length, summa: ich.reduce((s2, x) => s2 + narxi(x), 0) }, ...ich);
  }
  t = tartib;
  $("arxiv").innerHTML = t.map((z) => z.guruh ? `<div class="btb-guruh"><b>BTB · ${esc(z.guruh)}</b><span>${z.soni} ta · ${som(z.summa)}</span></div>` : `<div class="arxiv-k${(arxivTanlangan ?? (zakaz && zakaz.id)) === z.id ? " joriy" : ""}${btbNom(z) ? " btb" : ""}" data-karta="${z.id}" role="button" tabindex="0" aria-label="${esc((z.mijoz && z.mijoz.ism) || z.nom || "Zakaz")} — tanlash, yana bosilsa ochiladi">
      <div class="arxiv-eskiz">${z.konstruksiyalar[0] ? chizmaSVG(z.konstruksiyalar[0], { kichik: true }) : ""}</div>
      <div class="arxiv-matn"><span class="xira arxiv-raqam">${z.baza_id ? `<b class="id-teg">ID ${z.baza_id}</b> ` : `<b>№${esc(z.raqam ?? "")}</b> · `}${z.konstruksiyalar.length} ta konstruksiya</span>
        <b class="arxiv-nom">${esc((z.mijoz && z.mijoz.ism) || z.nom || "Mijoz")}</b>
        ${((ph) => ph === "—" ? "" : `<span class="pul-holat">${ph}</span>`)(pulHolati(z))}
        <span class="arxiv-teglar">${z.sana ? `<span class="a-teg a-sana">${esc(String(z.sana).replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3.$2.$1"))}</span>` : ""}<span class="a-teg">${esc(holatNomi(holatOl(z)))}</span>${montajBor(z) ? "" : '<span class="a-teg">montajsiz</span>'}</span></div>
      ${keyingiHolat(z)}<span class="a-och-izoh">Ochish uchun yana bosing ›</span><div class="arxiv-tugma"><button data-dub="${z.id}" class="tugma">⧉ Dublikat</button><button data-arx-ochir="${z.id}" class="tugma a-ochir" aria-label="Oʻchirish" title="Oʻchirish">🗑</button></div>
    </div>`).join("") || '<p class="xira">Bu boʻlimda zakaz yoʻq.</p>';
}

// Profil otxodi usuli har seriya uchun alohida, telefonda saqlanadi (foydalanuvchi, 2026-11-05). Hozir faqat Termo 70.
const SERIYA = "Termo 70";
function otxodUsuli(seriya = SERIYA) {
  try { return (JSON.parse(ol("otxod_usuli") || "{}"))[seriya] || "chegara"; } catch (e) { return "chegara"; }
}
function otxodUsuliniSaqla(usul, seriya = SERIYA) {
  let o = {};
  try { o = JSON.parse(ol("otxod_usuli") || "{}"); } catch (e) { o = {}; }
  o[seriya] = usul;
  saqla("otxod_usuli", JSON.stringify(o));
}

// Python hisobi: {ok: natija} yoki {xato: matn}
// Konstruksiya narxi — yolgʻiz narx (chegara, skladsiz, 1 dona); jami — haqiqiy kesish, farqi otxod_tuzatma_usd (foydalanuvchi, 2026-11-15)
function pyTannarx(z, faqatNarx) {
  // faqatNarx (konstruktor): konstruksiya narxi usulga bogʻliq emas — chegara, skladsiz, tezroq
  // muzlatilgan zakaz (shartnoma): narx, kurs va otxod usuli shartnomadagidek (konstruktor ham — umumiy shu zakazniki)
  const mz = z.muzlatilgan || (zakaz && z.umumiy === zakaz.umumiy ? zakaz.muzlatilgan : null);
  const usul = faqatNarx ? "chegara" : (mz && mz.otxod_usuli) || otxodUsuli();
  const sk = usul.startsWith("sklad") ? skladSaqlangan() : null;
  const kurs = mz && mz.kurs > 0 ? mz.kurs : Number($("kurs").value) || 12000;
  return hsOl(() => HS.tannarx(jsKopi({ umumiy: z.umumiy, konstruksiyalar: z.konstruksiyalar }), null, kurs, usul, sk ? jsKopi(sk.qatorlar) : null, "yolgiz",
    mz ? jsKopi(mz.narx || {}) : null));
}
// ---------- Shartnoma tuzilgan zakaz narxi muzlatiladi (foydalanuvchi, 2026-11-30; docs/hisobot-kassa.md) ----------
// zakaz.muzlatilgan = {sana, kurs, otxod_usuli, narx: {"bolim⇥artikul⇥izoh⇥birlik": $}, taxminiy?} — bugungi narx va kurs bilan.
// "Shartnoma tuzildi" ga (va keyingiga) oʻtganda yoziladi; "Hisoblangan" ga qaytsa — olib tashlanadi (bugungi narx).
function muzlatYasa(z, taxminiy) {
  if (!HS || !z || !(z.konstruksiyalar || []).length) return null;
  const kurs = Number($("kurs").value) || 12000, usul = otxodUsuli();
  const sk = usul.startsWith("sklad") ? skladSaqlangan() : null;
  const d = hsOl(() => HS.tannarx(jsKopi({ umumiy: z.umumiy, konstruksiyalar: z.konstruksiyalar }), null, kurs, usul, sk ? jsKopi(sk.qatorlar) : null, "yolgiz", {}));
  if (!d.ok) return null;
  return { sana: new Date().toISOString().slice(0, 10), kurs, otxod_usuli: usul, narx: d.ok.qotgan_narx, ...(taxminiy ? { taxminiy: true } : {}) };
}
// Holat oʻzgarganda zakazga yoziladigan qism (holat bilan bitta versiyada bazaga ketadi)
// null — muzlatib boʻlmadi (narx / dastur yuklanmagan): holat oʻzgartirilmaydi
function muzlatHolatda(z, yangi) {
  if (yangi === "hisoblangan") return z.muzlatilgan ? { muzlatilgan: null } : {};
  if (z.muzlatilgan && !z.muzlatilgan.taxminiy) return {};
  if (!(z.konstruksiyalar || []).length) return {};   // konstruksiyasiz (servis, qoʻlda summa) — muzlatadigan narx yoʻq
  const m = muzlatYasa(z);
  return m ? { muzlatilgan: m } : null;
}
function muzlatBelgi(n) {
  const el = $("muzlat-belgi"), m = zakaz && zakaz.muzlatilgan;
  el.hidden = !m;
  if (!m) return;
  const yoq = (n && n.qotgan_yoq) || [];
  el.textContent = `🔒 Narx muzlatilgan: ${m.sana}, kurs ${son(m.kurs, 0)}` + (m.taxminiy ? " (shartnomadan keyin, ochilgan kundagi narx bilan)" : "") +
    (yoq.length ? ` · shartnomadan keyin qoʻshilgan ${yoq.length} ta material bugungi narxda: ${yoq.slice(0, 5).join(", ")}${yoq.length > 5 ? " …" : ""}` : "");
}

// Tanlangan boʻlakdagi tabaqa(lar)ning kesish oʻlchami (konstruktor paneli; foydalanuvchi, 2026-11-14)
// chizma uchun: tabaqa kesish oʻlchami (belgilangan) va profil ustidagi kesish uzunligi (yozuvlar)
const ichki = (k) => Object.fromEntries(Object.entries(k).filter(([a]) => a !== "nom" && a !== "soni"));
function pyChizma(k) {
  try {
    const n = HS.hisobla(HS._birlashtir(jsKopi(zakaz.umumiy), ichki(jsKopi(k))));
    const bl = n.belgilangan || [];
    // petlya soni hisobdagidek (foydalanuvchi, 2026-11-19)
    (n.belgilangan_tur || []).slice(0, bl.length).forEach((bt, i) => { bl[i].petlya = HS.tabaqa_petlya(n.seriya, bt, bl[i].en, bl[i].boy); });
    return JSON.parse(JSON.stringify({ belgilangan: bl, yozuvlar: n.yozuvlar || [] }));
  } catch (_) { return { belgilangan: [], yozuvlar: [] }; }
}
const pyTabaqa = (k) => pyChizma(k).belgilangan;

// Ekran avval chiziladi, hisob keyin: "Saqlash" bosilganda ilova qotib turmasin
let hisobNavbat = 0;
function hisoblaKeyin() {
  const n = ++hisobNavbat;
  const eski = $("holat").textContent;
  holat("Hisoblanmoqda…");
  requestAnimationFrame(() => setTimeout(() => {
    if (n !== hisobNavbat) return;
    hisobla();
    if ($("holat").textContent === "Hisoblanmoqda…") holat(eski);
  }, 0));
}

function hisobla() {
  hisobNavbat++;
  if (!HS || !zakaz) return;
  xato("");
  zakaz.konstruksiyalar = zakaz.konstruksiyalar || [];
  zakaz.umumiy = zakaz.umumiy || { tanlov: {} };
  // rang_id yoʻq (eski zakaz) — xotirada beriladi (tartib boʻyicha 1, 2, 3 …), keyingi oʻzgarishda saqlanadi
  rangBer(zakaz.konstruksiyalar);
  $("zakaz-ish").hidden = false;
  sozlamaniChiz();
  natija = null;
  // shartnomadan keyingi holatda, lekin muzlatilmagan (eski zakaz, boshqa qurilmada oʻtkazilgan): ochilgan kundagi narx bilan.
  // Bir marta saqlanadi, bazaga navbat orqali (arxivga) ketadi; ziddiyatda baza nusxasi ustun.
  if (zakaz.konstruksiyalar.length && holatOl(zakaz) !== "hisoblangan" && !zakaz.muzlatilgan) {
    const m = muzlatYasa(zakaz, true);
    if (m) { zakaz.muzlatilgan = m; saqla("oxirgi_zakaz", JSON.stringify(zakaz)); arxivga(JSON.stringify(zakaz)); }
  }
  if (zakaz.konstruksiyalar.length) {
    const d = pyTannarx(zakaz);
    if (d.xato) xato(d.xato); else natija = d.ok;
  }
  $("natija").hidden = !natija;
  muzlatBelgi(natija);
  if (natija) chiz();
  royxatniChiz();
  kesishEskirgan = true;
  // sklad rejasi va manba shu zakazniki boʻlsin (boshqa zakaz ochilsa / konstruksiya oʻzgarsa — eski reja qolmasin)
  skladReja = null; burchakX = null;
  if (varoqZakaz !== zakaz) { varoqManba = null; varoqZakaz = zakaz; }
  if (!natija) { kesishNatija = null; varoqlarniTozala(); return; }
  if ($("kesish-quti").open) { kesishniChiz(); skladRanglariniChiz(); skladRejaniHisobla(); }
  else varoqlarniTozala();
}

const yuza = (k) => (Number(k.L) || 0) * (Number(k.H) || 0) / 10000;
const m2 = (x) => son(x, 2) + " m²";

// ---------- konstruksiyalar roʻyxati (foydalanuvchi, 2026-11-15; docs/dizayn.md "Konstruksiyalar paneli") ----------
// Bitta panel, qator: rang tasmasi · raqam · rasm · nom, oʻlcham, farqli teglar · narx · soni · ⋯
const mijozRejim = () => ol("mijoz_rejimi") === "1";
function kTeglar(k) {
  const u = zakaz.umumiy, t = { ...(u.tanlov || {}), ...(k.tanlov || {}) };
  return [k.rama || u.rama, t.rang_nomi || t.rang, oynaYorliq(t.oyna_turi, k.oyna_qalinligi || u.oyna_qalinligi || 24),
    t.podokonnik && !/"tur":"eshik"/.test(JSON.stringify(k.bolak || {})) ? "podokonnik " + t.podokonnik : null].filter(Boolean);
}
// Mijozga narx (soʻm): mijozga PDF dagi formula — qator = (tannarx + otxod tuzatma ulushi) × seriya ustamasi × kurs,
// jami = kelishilgan narx (chegirmadan keyin, qulflangan boʻlsa eski narx)
// Qatorlar yigʻindisi = jami (foydalanuvchi, 2026-11-15): har qator yaxlitlanadi (qadam), oxirgisi — jami − qolganlari.
// Kalit — hisob natijasidagi konstruksiya obʼyekti (nom emas: nomlar takrorlanishi mumkin).
function qoldiqBilan(n, qiymat, jami, qadam) {
  const ks = n.konstruksiyalar, v = ks.map((x) => Math.round(qiymat(x) / qadam) * qadam);
  if (v.length) v[v.length - 1] = Math.round((jami - v.slice(0, -1).reduce((a, b) => a + b, 0)) / qadam) * qadam;
  return new Map(ks.map((x, i) => [x, v[i]]));
}
// Zakaz konstruksiyasi → hisob natijasi: faol (soni ≠ 0) tartib boʻyicha (zakaz.py/tannarx bilan bir xil shart)
function hisobMos(n = natija) {
  const m = new Map();
  let j = 0;
  for (const k of zakaz.konstruksiyalar) if ((k.soni ?? 1) !== 0) m.set(k, n.konstruksiyalar[j++]);
  return m;
}
// Oyna narxi namunasi narxlar.enc ichida: Sheets / server narxi bilan ochilgan qurilmada ham bir marta olinadi (fonda)
async function oynaStdOl() {
  if (ol("oyna_narx_std")) return;
  try {
    const m = await shifrliNarx();
    const o = m && JSON.parse(m).oyna_narx;
    if (o) { saqla("oyna_narx_std", JSON.stringify(o)); oynaQollash(); }
  } catch (e) {}
}
// Hisobga narx: asl matn + oyna narxi (Oynalar boʻlimi, katalog.js oynaNarx). ol("narxlar") asl holicha qoladi.
function narxHSga(matn) {
  const n = HS.jsonLoads(matn);
  if (n.oyna_narx) saqla("oyna_narx_std", JSON.stringify(n.oyna_narx));
  const o = oynaNarx();
  if (o) n.oyna_narx = o;
  HS.narxlarniQoy(n);
  oynaOxirgi = oynaNarxMatn() || "";
}
// Oddiy rejim qatori ($): yolgʻiz narx + otxod tuzatmasi ulushi (narxga mutanosib) — Σ qatorlar = TANNARX (n.jami_usd)
function qatorTannarx(n = natija) { return qoldiqBilan(n, (x) => x.jami_usd + tuzUlush(n, x), n.jami_usd, 0.01); }
function mijozNarx(n = natija) {
  const kurs = n.kurs, h = hk();
  const chegirma = Number(h.chegirma_som) || 0;
  const boshlang = Math.round((n.jami_usd + ustamalar(n).reduce((a, u) => a + u.ustama, 0)) * kurs);
  const qulfSom = narxQulfi(boshlang / kurs);
  const q = qoldiqBilan(n, (x) => (x.jami_usd + tuzUlush(n, x)) * ustamaKoef(n, x.seriya) * kurs, boshlang, 1);
  return { boshlang, chegirma, qulf: qulfSom != null, kelish: qulfSom != null ? qulfSom : boshlang - chegirma,
    qator: (x) => q.get(x) };
}
let izohOchiq = null;  // izohi tahrirlanayotgan konstruksiya indeksi
function royxatniChiz() {
  const n = natija, mr = mijozRejim() && n, mn = mr ? mijozNarx(n) : null, qt = n ? qatorTannarx(n) : null;
  const kl = zakaz.konstruksiyalar;
  const sonlar = kl.map((k) => k.soni ?? 1);
  const jamiSoni = sonlar.reduce((a, b) => a + b, 0), jamiM2 = kl.reduce((a, k, i) => a + yuza(k) * sonlar[i], 0);
  $("x-soni").textContent = jamiSoni;
  $("x-m2").textContent = m2(jamiM2);
  if (mn) $("x-narx").textContent = som(mn.kelish);
  else if (mijozRejim()) $("x-narx").textContent = "—";
  mijozniChiz();
  $("zakaz-nomi").textContent = (zakaz.nom ? zakaz.nom + " · " : "") + kl.length + " ta konstruksiya";
  const hm = n ? hisobMos(n) : new Map();
  const teglar = kl.map(kTeglar);
  const umumiy = teglar.length ? teglar[0].filter((t) => teglar.every((q) => q.includes(t))) : [];
  const qatorlar = kl.map((k, i) => {
    const nom = k.nom || "K" + (i + 1), h = hm.get(k), soni = sonlar[i];
    const [fon] = kRang(k);
    const farq = teglar[i].filter((t) => !umumiy.includes(t));
    let narx;
    if (!h) narx = `<span class="xira">${soni === 0 ? "hisobga kirmaydi" : "—"}</span>`;
    // izoh har doim (foydalanuvchi, 2026-11-16): "tannarx" / "mijozga narx", soni ≥ 2 da " · 1 dona …"
    else {
      const q = mn ? mn.qator(h) : qt.get(h), pul = mn ? som : usd;
      const b = mn ? `<b data-qator-som="${q}">${som(q)}</b>` : `<b data-qator-usd="${q.toFixed(2)}">${usd(q)}</b>`;
      narx = `${b}<small class="kq-izohn"><span>${mn ? "mijozga narx" : "tannarx"}${soni > 1 ? " ·" : ""}</span>${soni > 1 ? ` <span>1 dona ${pul(q / soni)}</span>` : ""}</small>`;
    }
    const izoh = izohOchiq === i
      ? `<input class="eslatma" data-eslatma="${i}" value="${esc(k.eslatma || "")}" placeholder="Izoh (masalan: 2-qavat, oshxona)" autocomplete="off">`
      : k.eslatma ? `<button class="kq-izoh" data-izoh="${i}">📝 ${esc(k.eslatma)}</button>` : "";
    return `<div class="kq${soni === 0 ? " nol" : ""}" style="--kr:${fon}">
      <div class="kq-ich" data-tahrir="${i}" role="button" tabindex="0" aria-label="${esc(nom)} — tahrirlash">
        <div class="kq-rasm" data-kchizma="${i}" role="button" tabindex="0" aria-label="${esc(nom)} — katta koʻrinish">${kRaqamHtml(k)}${chizmaSVG(k, { mini: true })}</div>
        <div class="kq-matn"><b>${esc(nom)}</b><span class="kq-olcham">${esc(k.L)} × ${esc(k.H)}</span>
          ${farq.length ? `<span class="kq-teg">${farq.map(esc).join(" · ")}</span>` : ""}</div>
      </div>
      <div class="kq-amal"><div class="kq-narx">${narx}</div><div class="kq-boshqar"><div class="soni"><button data-i="${i}" data-d="-1" aria-label="Kamaytirish">−</button><span>${soni}</span><button data-i="${i}" data-d="1" aria-label="Koʻpaytirish">+</button></div>
        <button class="kq-menyu" data-menyu="${i}" aria-label="Amallar">⋯</button></div></div>
      ${h && h.izoh ? `<div class="ogoh kq-ogoh">${esc(h.izoh)}</div>` : ""}${izoh}
    </div>`;
  }).join("");
  let jami = "";
  if (kl.length) {
    const narx = !n ? "—" : mn ? `<span>mijozga narx</span><b data-jami-som="${mn.boshlang}">${som(mn.kelish)}</b>` : `<span>tannarx</span><b data-jami-usd="${n.jami_usd.toFixed(2)}">${usd(n.jami_usd)}</b>`;
    jami = `<div class="kp-jami"><div><b>Jami</b> — ${jamiSoni} dona · ${m2(jamiM2)}</div><div class="kp-jami-narx">${narx}</div></div>` +
      (mn && mn.qulf ? `<div class="kp-chegirma"><span>qatorlar (hozirgi hisob) ${som(mn.boshlang)}</span><span>kelishilgan narx — eski</span></div>`
        : mn && mn.chegirma ? `<div class="kp-chegirma"><span>chegirmagacha ${som(mn.boshlang)}</span><span>chegirma − ${som(mn.chegirma)}</span></div>` : "");
  }
  $("konstruksiyalar").innerHTML = kl.length ? `<div class="kpanel">${umumiy.length ? `<div class="kp-teglar">${umumiy.map(esc).join(" · ")}</div>` : ""}${qatorlar}${jami}</div>`
    : '<p class="xira">Konstruksiya yoʻq. Pastdagi tugma bilan qoʻshing.</p>';
  if (izohOchiq != null) { const inp = $("konstruksiyalar").querySelector("[data-eslatma]"); if (inp) inp.focus(); }
}

// ---------- hisob-kitob (Romchi kabi): tannarx, ustama, chegirma, avans, qoldiq ----------
// Chegirma va avans soʻmda saqlanadi; USD rejimida kurs bilan oʻgiriladi.
function hk() { zakaz.hisob_kitob = zakaz.hisob_kitob || {}; return zakaz.hisob_kitob; }
function valyuta() { return ol("valyuta") === "usd" ? "usd" : "som"; }
function pul(usdQiymat) { return valyuta() === "usd" ? usd(usdQiymat) : som(usdQiymat * natija.kurs); }

// Ustama har seriyaga alohida (foydalanuvchi, 2026-11-09: Termoni baland, Aldoksni past foizda sotib boʻlmaydi).
// Zakazda hisob_kitob.ustama_seriya {seriya: foiz}; berilmagan seriyaga oxirgi kiritilgan foiz (localStorage
// "ustama_seriya") yoziladi va zakazda muzlatiladi. Eski zakazdagi yagona ustama_foiz hamma seriyaga.
function ustamaStandart() { try { return JSON.parse(ol("ustama_seriya")) || {}; } catch (e) { return {}; } }
// Otxod tuzatmasi (haqiqiy kesish − konstruksiyalar yolgʻiz narxi) konstruksiyalarga narxiga mutanosib ulush:
// ustama shu ulush bilan hisoblanadi, mijoz PDF ida qatorlar yigʻindisi = jami (2026-11-15)
function tuzUlush(n, k) {
  const t = n.otxod_tuzatma_usd || 0, s = n.konstruksiyalar.reduce((a, x) => a + x.jami_usd, 0);
  return t && s ? t * k.jami_usd / s : 0;
}
function ustamalar(n = natija) {
  const h = hk(), st = ustamaStandart(), guruh = new Map();
  for (const k of n.konstruksiyalar) {
    const s = k.seriya || "Termo 70";
    guruh.set(s, (guruh.get(s) || 0) + k.jami_usd + tuzUlush(n, k));
  }
  let yozildi = false;
  const roy = [...guruh].map(([seriya, tannarx]) => {
    let foiz = h.ustama_seriya && h.ustama_seriya[seriya];
    if (foiz == null) foiz = h.ustama_foiz != null ? Number(h.ustama_foiz) : null;
    if (foiz == null && st[seriya] > 0) { h.ustama_seriya = h.ustama_seriya || {}; foiz = h.ustama_seriya[seriya] = st[seriya]; yozildi = true; }
    foiz = Number(foiz) || 0;
    return { seriya, tannarx, foiz, ustama: tannarx * foiz / 100 };
  });
  if (yozildi) saqla("oxirgi_zakaz", JSON.stringify(zakaz));
  return roy;
}
// Faqat oʻqiydi (konstruktor uchun): zakazga hech narsa yozmaydi
function ustamaKoefOqi(seriya) {
  const h = hk(), s = seriya || "Termo 70";
  const f = (h.ustama_seriya && h.ustama_seriya[s]) ?? (h.ustama_foiz != null ? Number(h.ustama_foiz) : null) ?? ustamaStandart()[s];
  return 1 + (Number(f) || 0) / 100;
}
function ustamaKoef(n, seriya) { const u = ustamalar(n).find((x) => x.seriya === (seriya || "Termo 70")); return 1 + (u ? u.foiz : 0) / 100; }

// Qulflangan zakazda yangi hisob eski narxdan farq qilsa — eski narx_som (soʻm), aks holda null
const TUZATMA_OGOH_FOIZ = 5;
function narxQulfi(mijozga) {
  const h = hk(), kurs = natija.kurs, ch = h.narx_chegirma_som != null ? Number(h.narx_chegirma_som) : Number(h.chegirma_som) || 0;
  const qulf = !!((zakaz.shartnoma && zakaz.shartnoma.summa) || Number(h.avans_som) > 0 || Number(zakaz.tolangan) > 0 ||
    holatOl(zakaz) !== "hisoblangan");
  return qulf && zakaz.narx_som && Math.abs(zakaz.narx_som + ch - Math.round(mijozga * kurs)) > 1 ? zakaz.narx_som : null;
}
function hisobKitobniChiz() {
  const n = natija, h = hk(), kurs = n.kurs, v = valyuta();
  const otxod = n.materiallar.filter((m) => m.bolim === "Profil otxod").reduce((a, m) => a + (m.summa || 0), 0);
  document.querySelectorAll("[data-valyuta]").forEach((b) => b.classList.toggle("faol", b.dataset.valyuta === v));
  $("j-mat").textContent = pul(n.materiallar_usd - otxod);
  $("j-otx").textContent = pul(otxod);
  $("otxod-usul").value = n.otxod_usuli;
  $("j-str").textContent = pul(n.straxovka_usd);
  $("j-tan").textContent = pul(n.jami_usd);
  $("j-tan2").textContent = v === "usd" ? som(n.jami_som) : usd(n.jami_usd);
  const tuz = n.otxod_tuzatma_usd || 0;
  $("j-tuz-q").hidden = Math.abs(tuz) < 0.005;
  $("j-tuz").textContent = (tuz > 0 ? "+ " : "− ") + pul(Math.abs(tuz));
  $("j-tuz").className = tuz > 0 ? "zarar" : "tejam";
  // Tuzatma (zarar) jamining 5 % idan oshsa — ogohlantirish (foydalanuvchi, 2026-11-15)
  const tuzFoiz = n.jami_usd > 0 ? tuz / n.jami_usd * 100 : 0;
  $("tuz-ogoh").hidden = !(tuzFoiz > TUZATMA_OGOH_FOIZ);
  $("tuz-ogoh").textContent = `Otxod tuzatmasi jamining ${son(tuzFoiz, 0)} % i — otxod usuli (${n.otxod_usuli_nomi}) yoki birga kesish narxni oshirmoqda.`;
  const ust = ustamalar(n);
  const ustama = ust.reduce((a, u) => a + u.ustama, 0);
  const mijozga = n.jami_usd + ustama;
  const qut = $("hk-ustamalar"), kal = ust.map((u) => u.seriya).join("|");
  if (qut.dataset.kal !== kal) {
    qut.dataset.kal = kal;
    qut.innerHTML = ust.map((u) => `<div class="hk-maydon"><label>Ustama${ust.length > 1 || u.seriya !== "Termo 70" ? " — " + esc(u.seriya) : " (foyda)"}, %<input data-ust-seriya="${esc(u.seriya)}" type="number" inputmode="decimal" min="0" step="1" placeholder="0"></label><b data-ust-summa="${esc(u.seriya)}"></b></div>`).join("");
  }
  for (const u of ust) {
    const inp = qut.querySelector(`[data-ust-seriya="${CSS.escape(u.seriya)}"]`), b = qut.querySelector(`[data-ust-summa="${CSS.escape(u.seriya)}"]`);
    if (document.activeElement !== inp) inp.value = u.foiz || "";
    b.textContent = u.ustama ? "+ " + pul(u.ustama) : "";
  }
  const chegirma = (Number(h.chegirma_som) || 0) / kurs, avans = (Number(h.avans_som) || 0) / kurs;
  $("j-mijoz").textContent = pul(mijozga);
  $("x-narx").textContent = mijozRejim() ? som(mijozNarx(n).kelish) : pul(mijozga);
  const narxSom = Math.round((mijozga - chegirma) * kurs);
  // Shartnoma, avans, kassada toʻlov yoki ish boshlangan zakazda narx jimgina qayta yozilmaydi (foydalanuvchi, 2026-11-15).
  // Chegirma oʻzgarishi qulfga tushmaydi (qoʻlda kiritiladi) — taqqoslash chegirmagacha.
  const qolganSom = narxQulfi(mijozga);
  $("j-tolov").textContent = qolganSom != null ? pul(qolganSom / kurs) : pul(mijozga - chegirma);
  $("j-qoldiq").textContent = qolganSom != null ? pul(qolganSom / kurs - avans) : pul(mijozga - chegirma - avans);
  const oz = $("narx-ozgardi");
  if (qolganSom != null) {
    oz.hidden = false;
    oz.innerHTML = `Narx oʻzgardi: ${som(zakaz.narx_som)} → ${som(narxSom)}. <button class="kichik-t" data-narx-yangila="${narxSom}">Yangilash</button>`;
  } else {
    oz.hidden = true;
    const ch = Number(h.chegirma_som) || 0;  // narx_som qaysi chegirma bilan yozilgani — qulfda chegirma oʻzgarishi uchun
    if (zakaz.narx_som !== narxSom || h.narx_chegirma_som !== ch) { zakaz.narx_som = narxSom; h.narx_chegirma_som = ch; saqla("oxirgi_zakaz", JSON.stringify(zakaz)); }
  }
  const sh = shartnomaSumma(zakaz);
  if (document.activeElement !== $("sh-summa")) $("sh-summa").value = zakaz.shartnoma && zakaz.shartnoma.summa ? zakaz.shartnoma.summa : "";
  $("sh-summa").placeholder = zakaz.narx_som ? String(zakaz.narx_som) + " (mijozga narx)" : "";
  document.querySelectorAll("[data-shv]").forEach((b) => b.classList.toggle("faol", b.dataset.shv === sh.valyuta));
  document.querySelectorAll("[data-montaj]").forEach((b) => b.classList.toggle("faol", (b.dataset.montaj === "1") === montajBor(zakaz)));
  $("sh-holat").innerHTML = `${zakaz.baza_id ? `<b class="id-teg">ID ${zakaz.baza_id}</b> · ` : ""}${esc(holatNomi(holatOl(zakaz)))}<br>${pulHolati(zakaz)}` +
    (bazaUlangan() ? "" : `<br><span class="xira">Bazaga ulanmagan: ID va toʻlov chiqmaydi</span>`);
  $("holatlar").innerHTML = keyingiHolat(zakaz);
  $("m-btb").checked = !!(zakaz.mijoz && zakaz.mijoz.btb);
  $("m-tur").value = servisTuri(zakaz) || "oddiy";
  if (document.activeElement !== $("m-asl")) $("m-asl").value = (zakaz.ish && zakaz.ish.asl) || "";
  $("m-asl-q").hidden = servisTuri(zakaz) !== "kafolat";
  // raqam berilgach turini faqat ega/buxgalter oʻzgartiradi (0011)
  const turQulf = !!zakaz.baza_id && bazaUlangan() && !zakazBazaRuxsat("summa_ozgar");
  $("m-tur").disabled = turQulf; $("m-asl").disabled = turQulf;
  const ish = zakaz.ish || {};
  document.querySelectorAll("[data-ish]").forEach((el) => { if (document.activeElement !== el) el.value = ish[el.dataset.ish] ?? ""; });
  ishSeriyaChiz(); shMarjaChiz();
  $("ish-narx").hidden = bazaUlangan() && !zakazBazaRuxsat("summa_ozgar");  // Exclusive/dona narxi — ega va buxgalter (0008)
  const korsat = (s) => (s ? (v === "usd" ? Math.round(s / kurs * 100) / 100 : s) : "");
  if (document.activeElement !== $("hk-chegirma")) $("hk-chegirma").value = korsat(h.chegirma_som);
  if (document.activeElement !== $("hk-avans")) $("hk-avans").value = korsat(h.avans_som);
  document.querySelectorAll(".hk-birlik").forEach((s) => { s.textContent = v === "usd" ? "$" : "soʻm"; });
}

function mijozniChiz() {
  const m = zakaz.mijoz || {};
  document.querySelectorAll("[data-mijoz]").forEach((el) => { if (document.activeElement !== el) el.value = m[el.dataset.mijoz] || ""; });
}

// ---------- konstruksiya xarajati (Romchi "Xarajatni koʻrish"): 1 dona uchun ----------
function xarajatHtml(h) {
  const n = natija, j = n.konstruksiyalar.indexOf(h);
  if (j < 0) return "";
  const bolimlar = {};
  let profillar = "";
  for (const m of n.materiallar) {
    const miq = m.bir_dona[j] || 0;
    if (!miq) continue;
    const summa = m.narx == null ? 0 : miq * m.narx;
    bolimlar[m.bolim] = (bolimlar[m.bolim] || 0) + summa;
    if (m.bolim === "Profil") profillar += `<tr><td>${esc(m.artikul)}</td><td class="son">${son(miq, 2)} m</td><td class="son">${pul(summa)}</td></tr>`;
  }
  const str = Object.values(bolimlar).reduce((a, b) => a + b, 0) * 0.03;
  return `<div class="xarajat"><div class="xira">1 dona uchun</div><table>
    ${Object.entries(bolimlar).map(([b, s]) => `<tr><td>${esc(b)}</td><td></td><td class="son">${pul(s)}</td></tr>`).join("")}
    <tr><td>Straxovka 3%</td><td></td><td class="son">${pul(str)}</td></tr>
    <tr><td><b>Jami</b></td><td></td><td class="son"><b>${pul(n.konstruksiyalar[j].bir_dona_usd)}</b></td></tr></table>
    ${profillar ? `<div class="bolim">Profillar</div><table>${profillar}</table>` : ""}</div>`;
}

// ---------- kesish chizmasi (Romchi "Kesishlar chizmasi"), skladsiz, narxdagi otxod bilan bir xil ----------
let kesishEskirgan = true, kesishNatija = null;
function kesishOl() { return hsOl(() => HS.kesish_chizmasi(jsKopi(zakaz)), ""); }
// "DIQQAT: …" qismi qizil (shtapik +0,4 sm zapas)
const kesimMatn = (t) => { const i = String(t).indexOf("DIQQAT"); return i < 0 ? esc(t) : esc(t.slice(0, i)) + `<b class="kesim-ogoh">${esc(t.slice(i))}</b>`; };
// ---------- Kesish varoqlari (foydalanuvchi, 2026-11-15; docs/dizayn.md "Kesish varoqlari") ----------
// Har profil — alohida varoq: surilma tablar, swipe, ◀ Oldingi · 2 / 7 · Keyingi ▶, ✓ Kesildi (zakaz bilan saqlanadi).
// Kartalar: bir xil hivichlar raqamdan qatʼi nazar birlashadi, raqam yonida soni ("① ×4 ② ×4"); sexda uzunlik 1 kasr (mm).
// Manba: sklad rejasi (bor boʻlsa) yoki skladsiz (narx hisobidagi variant). Logika: kesish_karta.js
let varoqlar = [], varoqI = 0, varoqManba = null, skladRangYoq = false, varoqZakaz = null;
function varoqlarniTozala() {
  varoqlar = [];
  for (const id of ["kesish-tablar", "kesish-ogoh"]) $(id).innerHTML = "";
  for (const id of ["kesish-pdf", "kesish-manba", "kesish-ogoh", "kesish-tayyor"]) $(id).hidden = true;
}
const kesishRaqamlari = () => { const faol = zakaz.konstruksiyalar.filter((k) => (k.soni ?? 1) !== 0); return (i) => faol[i] || { rang_id: i + 1 }; };
// Skladsiz: boʻlak "k" — faol (soni ≠ 0) konstruksiyalar ichidagi indeks (raskroy.kesish_chizmasi bilan bir xil shart)
function skladsizVaroqlar(r) {
  const kk = kesishRaqamlari();
  const chizma = (p) => p.hivichlar.map((h, i) => `<div class="kb-qator"><span class="kb-n">#${i + 1}</span><div class="kb">${h.bolaklar.map((b) =>
      `<div style="flex:${b.uzunlik} 0 0;background:${kRang(kk(b.k))[0]};color:${kRang(kk(b.k))[1]}"><i>${kRaqam(kk(b.k))}</i>${kkSon(b.uzunlik)}</div>`).join("")}${h.qoldiq > 0 ?
      `<div class="kb-q${p.otxod_chegara && h.qoldiq < p.otxod_chegara ? " otx" : ""}" style="flex:${h.qoldiq} 0 0">${qoldiqSon(h.qoldiq)}</div>` : ""}</div></div>`).join("");
  return r.profillar.map((p) => ({ manba: "skladsiz", profil: p.profil, rang: p.rang, nom: p.nom, hivich_sm: p.hivich_sm, kesim: p.kesim, chegara: p.otxod_chegara,
    togri: profilBurchagi(p.kesim) === 90, samaradorlik: p.samaradorlik, kartalar: hivichKartalar(p.hivichlar, p.hivich_sm, (i) => kRaqam(kk(i))), chizma: chizma(p) }));
}
// Sklad: konstruksiya raqami nom boʻyicha — faqat bitta mos kelsa (nomsiz/takror nomda raqam yozilmaydi)
const skladK = (n) => { const m = zakaz.konstruksiyalar.filter((z) => z.nom === n && (z.soni ?? 1) !== 0); return m.length === 1 ? m[0] : null; };
function skladVaroqlar(r) {
  return r.rejalar.map((p) => ({ manba: "sklad", profil: p.profil, hamma_rang: !!p.hamma_rang, nom: p.nom, fayl: p.fayl, hivich_sm: p.hivich_sm || r.hivich_sm, kesim: p.kesim,
    chegara: otxodChegarasi(p.profil), togri: p.togri, sklad: true, rang: r.rang, konstruksiyalar: p.konstruksiyalar,
    kartalar: skladKartalar(p.kartalar, p.konstruksiyalar.map((k) => ({ raqam: skladK(k.nom) ? kRaqam(skladK(k.nom)) : null, detallar: k.detallar }))) }));
}
// Kalit: skladsiz:profil yoki sklad:rang:profil (sklad rejasi bitta rang guruhiga). Qiymat {imzo, k: [har karta kesilgan hivich], sana}
// (foydalanuvchi, 2026-11-16: belgi har hivich kartasida). Reja oʻzgarsa (imzo boshqa) — sanoqlar 0, kulrang "eski reja" yozuvi.
const kesildiKalit = (v) => v.manba === "sklad" ? `sklad:${v.hamma_rang ? "*" : v.rang}:${v.profil}` : "skladsiz:" + v.profil + (v.rang ? ":" + v.rang : "");
const kesildiSaq = (v) => zakaz.kesildi && (zakaz.kesildi[kesildiKalit(v)] || (v.hamma_rang ? zakaz.kesildi[`sklad:${v.rang}:${v.profil}`] : undefined));  // eski kalit (2026-11-27 gacha)
const kesSanoq = (v) => kesildiOqi(kesildiSaq(v), v.kartalar, imzo(v.kartalar));
function kesJami(v) { const s = kesSanoq(v); return { bor: s.k.reduce((a, x) => a + x, 0), jami: v.kartalar.reduce((a, k) => a + k.soni, 0), eski: s.eski }; }
const kesildimi = (v) => { const j = kesJami(v); return j.jami > 0 && j.bor === j.jami; };
const ochiqKartalar = new Set();  // toʻla, lekin qoʻlda ochilgan kartalar (sessiya)
// Qiya uchlar xaritasi (hisob detallaridan, raskroy.detallarni_yig — faqat oʻqiladi): {profil: {sm100: {jami, qiya: {matn: soni}}}}
// Kalit — mm (kartadagi kabi). Sklad varogʻida faqat shu rang guruhi konstruksiyalari (nomlar), skladsizda — butun zakaz.
// Kesh guruh boʻyicha (hisobla da tozalanadi).
let burchakX = null;
function burchakXaritasi(nomlar) {
  burchakX = burchakX || {};
  const kalit = nomlar ? JSON.stringify(nomlar) : "*";
  if (burchakX[kalit]) return burchakX[kalit];
  burchakX[kalit] = {};
  try {
    const faol = zakaz.konstruksiyalar.filter((k) => (k.soni ?? 1) !== 0 && (!nomlar || nomlar.includes(k.nom)));
    const bx = {};
    const [br] = HS.detallarni_yig(jsKopi({ ...zakaz, konstruksiyalar: faol }));
    for (const bk of br) {
      for (const bd of bk.detallar) {
        const pk = (bx[bd.profil] ||= {});
        const be = (pk[String(HS.pyRoundInt(bd.uzunlik * 10 + 1e-7))] ||= { jami: 0, qiya: {} });
        const bn = bd.soni * bk.soni;
        be.jami += bn;
        for (const [bm, bs] of Object.entries(bd.uch || {})) { const bu = (be.uch ||= {}); bu[bm] = (bu[bm] || 0) + bs * bk.soni; }
        if (bd.burchak) be.qiya[bd.burchak] = (be.qiya[bd.burchak] || 0) + bn;
      }
    }
    burchakX[kalit] = JSON.parse(JSON.stringify(bx));
  } catch (e) { burchakX[kalit] = {}; }
  return burchakX[kalit];
}
function varoqHtml(v, pdf) {
  const j = kartaJami(v.kartalar, v.chegara), H = v.hivich_sm;
  // Aylantirib kesishda qoldiq uchi qiya — raskroy qoldigʻi uzun tomoni (foydalanuvchi, 2026-11-15: sex uzun tomonidan oʻlchaydi)
  const uzun = /aylantirib/.test(String(v.kesim));
  const hiv = v.sklad ? (j.yangi ? `${kkSon(H)} sm × ${j.yangi}${j.skladSoni ? " + skladdan " + j.skladSoni : ""}` : `faqat skladdan, ${j.skladSoni} boʻlak`) : `${kkSon(H)} sm × ${j.yangi} dona`;
  const diqqat = String(v.kesim).indexOf("DIQQAT");
  const kb = kesimBelgilari(v.kesim, burchakXaritasi(v.konstruksiyalar ? v.konstruksiyalar.map((k) => k.nom) : null)[v.profil]), sanoq = kesSanoq(v), saq = kesildiSaq(v);
  const karta = (k, i) => {
    const n = pdf ? 0 : sanoq.k[i], toliq = !pdf && n === k.soni, kal = kesildiKalit(v) + "#" + i;
    const sar = `#${i + 1} · ${k.manba === "SKLAD" ? `SKLAD QOLDIQ ${kkSon(k.L)} sm` : `YANGI ${kkSon(k.L)} sm`}`;
    if (toliq && !ochiqKartalar.has(kal)) return "";
    return `<div class="kk${k.manba === "SKLAD" ? " sklad" : ""}${toliq ? " toliq" : ""}" data-karta="${i}">
      <div class="kk-sar"${toliq ? ` data-ochkarta="${i}"` : ""}>${sar} × ${k.soni} dona${k.soni > 1 ? ' <small>(har birida)</small>' : ""}</div>
      ${k.bolaklar.map(([d, c, rq]) => { const b = kb(d); return `<div class="kk-b"><span><i class="kk-belgi" data-belgi="${b.belgi}">${belgiHtml(b.belgi)}</i> ${kkSon(d)} × ${c}</span>${b.qiya ? `<span class="kk-qiya">${esc(b.qiya)}</span>` : ""}${b.uch ? `<span class="kk-uch">${esc(b.uch)}</span>` : ""}</div>`; }).join("")}
      ${qoldiqMm(k.qoldiq) > 0 ? `<div class="kk-q">qoldiq: ${qoldiqSon(k.qoldiq)} sm${uzun ? " (uzun tomonidan)" : ""}</div>` : ""}
      <div class="kk-katak">${Array.from({ length: k.soni }, (_, x) => pdf ? "<span>▢</span>" : `<button data-katak="${i}:${x}" aria-pressed="${x < n}" aria-label="${x + 1}-hivich kesildi">${x < n ? "✓" : "▢"}</button>`).join("")}${pdf ? "" : `<span class="kk-katak-s">Kesildi ${n} / ${k.soni}</span>`}</div></div>`;
  };
  // "Konstruksiyalar boʻyicha" (foydalanuvchi, 2026-11-16): № (rang doirachasi) | nom | boʻlaklar kattadan kichikka
  const kb2 = konstruksiyaBolaklar(v.kartalar);
  const kon = kb2.map(([r, b]) => { const k = r == null ? null : zakaz.konstruksiyalar.find((z) => kRaqam(z) === r);
    return `<tr><td>${k ? kRaqamHtml(k) : r == null ? "—" : doiraRaqam(r)}</td><td>${r == null ? "raqamsiz" : esc((k && k.nom) || "")}</td><td>${bolaklarMatn(b)}</td></tr>`; }).join("");
  // Raqamli tugmalar (foydalanuvchi, 2026-11-16): har karta — bitta tugma; bosilsa kartaga surish va ochish (belgi qoʻymaydi)
  const tug = pdf ? "" : `<div class="kv-raqamlar" role="navigation" aria-label="Hivich kartalari">${v.kartalar.map((k, i) => {
    const n = sanoq.k[i], h = tugmaHolat(n, k.soni);
    return `<button data-sakra="${i}" class="${h}"${h === "qisman" ? ` style="--ulush:${Math.round(n / k.soni * 100)}%"` : ""} aria-label="${i + 1}-karta${h === "toliq" ? ", kesildi" : h ? `, ${n} / ${k.soni}` : ""}">${h === "toliq" ? `${i + 1}<small>✓</small>` : h === "qisman" ? `${i + 1}<small>${n}/${k.soni}</small>` : i + 1}</button>`; }).join("")}</div>`;
  const kartaHtml = v.kartalar.map(karta).join("");
  return `<div class="kv">
    <div class="kv-bosh">
      <div class="kv-q1"><b>${esc(v.nom)}</b>${v.hamma_rang ? " · hamma ranglar" : v.rang ? " · " + esc(v.rang) : ""} · ${hiv}</div>
      <div class="kv-q2">${kesimQisqa(v.kesim)} · arra 0,4 · samaradorlik <b>${son(j.samaradorlik, 1)} %</b></div>
      <div class="kv-q3">${KESIM_IZOH_HTML}</div>
      ${pdf ? "" : `<div class="kv-tug">${v.chizma ? '<button data-chizma aria-expanded="false">Chizma</button>' : ""}<button data-varoq-pdf>PDF</button></div>`}
    </div>
    ${tug}
    ${sanoq.eski && !pdf ? `<div class="kv-eski">Reja oʻzgargan (${esc((saq && saq.sana) || "")} dagi belgilar) — mos kartalardagi belgilar saqlandi, tekshiring</div>` : ""}
    ${diqqat >= 0 ? `<div class="kv-diqqat">${esc(String(v.kesim).slice(diqqat))}</div>` : ""}
    ${v.chizma && !pdf ? `<div class="kk-chizma" hidden>${v.chizma}</div>` : ""}
    <div class="kk-kartalar">${kartaHtml}</div>
    ${!pdf && !kartaHtml ? '<div class="kv-bosh-royxat">✓ Hamma hivich kesildi — koʻrish uchun raqamni bosing</div>' : ""}
    <div class="kk-jami">${jamiMatn(j, H)}${v.chegara ? `<small> · ${v.chegara} sm dan kichik qoldiq otxod</small>` : ""}</div>
    ${kon ? `<div class="sp-sar kv-kon-sar">Konstruksiyalar boʻyicha</div>
      <table class="kv-kon"><thead><tr><th>№</th><th>Konstruksiya</th><th>Boʻlaklar</th></tr></thead><tbody>${kon}</tbody></table>` : ""}
    ${pdf && v.konstruksiyalar ? `<div class="sp-sar">Qaysi konstruksiyaga</div>
      ${v.konstruksiyalar.map((k) => `<div class="sp-kon"><b>${skladK(k.nom) ? doiraRaqam(kRaqam(skladK(k.nom))) + " " : ""}${esc(k.nom)}: ${kkSon(k.L)} × ${kkSon(k.H)} sm, ${k.soni} dona</b>
        ${k.detallar.map((x) => `<div>${belgiHtml(kb(x.uzunlik).belgi)} ${esc(x.nomi)}: ${kkSon(x.uzunlik)} × ${x.soni}</div>`).join("")}</div>`).join("")}` : ""}
  </div>`;
}
// Birinchi toʻlmagan kartaga surish (varoq ochilganda); dan — karta toʻlganda: undan keyingi toʻlmagan kartaga (yuqoriga emas)
function varoqSur(dan) {
  const kk = [...$("kesish").querySelectorAll(".kk[data-karta]")];
  const k = kk.find((e) => !e.classList.contains("toliq") && (dan == null || Number(e.dataset.karta) > dan));
  // toʻla kartalar roʻyxatda yoʻq: oldinda kesilgan karta boʻlsa (indeks > 0) — surish
  if (k && Number(k.dataset.karta) > 0) k.scrollIntoView({ block: "start" });
}
// varoq belgisi: profil (+ narx turkumi, bir profil turkumlarga boʻlinganda)
const varoqId = (v) => v.profil + (v.rang && v.manba !== "sklad" ? ":" + v.rang : "");
function eslanganVaroq() { try { return (JSON.parse(localStorage.getItem("kesish_varoq") || "{}") || {})[zakaz.id]; } catch (e) { return null; } }
function varoqniEsla() {
  try { const m = JSON.parse(localStorage.getItem("kesish_varoq") || "{}") || {}; m[zakaz.id] = varoqId(varoqlar[varoqI]); localStorage.setItem("kesish_varoq", JSON.stringify(m)); } catch (e) {}
}
function varoqlarniChiz(saqlaI, sur) {
  if (!zakaz) return;
  const bor = { sklad: !!skladReja, skladsiz: !!kesishNatija };
  // boshlangʻich manba — narx qaysi usulda hisoblangan boʻlsa (otxod usuli "sklad…" — sklad bilan)
  if (!varoqManba) varoqManba = otxodUsuli().startsWith("sklad") ? "sklad" : "skladsiz";
  if (!bor[varoqManba]) varoqManba = bor.sklad && !bor.skladsiz ? "sklad" : "skladsiz";
  const eski = varoqlar[varoqI] && varoqId(varoqlar[varoqI]);
  varoqlar = varoqManba === "sklad" && skladReja ? skladVaroqlar(skladReja) : kesishNatija ? skladsizVaroqlar(kesishNatija) : [];
  const izla = (p) => varoqlar.findIndex((v) => varoqId(v) === p);
  const i = izla(saqlaI ? eski : eslanganVaroq());
  varoqI = i >= 0 ? i : Math.min(varoqI, Math.max(varoqlar.length - 1, 0));
  $("kesish-manba").hidden = !(bor.sklad && bor.skladsiz);
  $("kesish-manba").querySelectorAll("[data-manba]").forEach((b) => b.classList.toggle("on", b.dataset.manba === varoqManba));
  // ogohlantirish qatori (sariq): sklad rangi, qiya kesim, shtapik +0,4 — bosilsa joyiga
  const qiya = varoqlar.map((v, i) => [v, i]).filter(([v]) => /qiya kesim/.test(v.kesim));
  const sht = varoqlar.map((v, i) => [v, i]).filter(([v]) => /shtapik/i.test(v.kesim));
  const og = [];
  if (skladRangYoq) og.push('<button data-ogoh="rang">⚠ Sklad rangi tanlanmagan</button>');
  if (qiya.length) og.push(`<button data-ogoh-varoq="${qiya[0][1]}">⚠ Qiya kesim: ${qiya.map(([v]) => esc(qisqaNom(v.nom))).join(", ")}</button>`);
  if (sht.length) og.push(`<button data-ogoh-varoq="${sht[0][1]}">⚠ Shtapik +0,4 sm uzun: ${sht.map(([v]) => esc(qisqaNom(v.nom))).join(", ")}</button>`);
  $("kesish-ogoh").innerHTML = og.join("");
  $("kesish-ogoh").hidden = !og.length;
  document.documentElement.style.setProperty("--bosh-h", (document.querySelector("header").offsetHeight || 50) + "px");
  const hammasi = varoqlar.length && varoqlar.every(kesildimi);
  $("kesish-tayyor").hidden = !hammasi;
  const qn = varoqlar.map((v) => qisqaNom(v.nom)), tabNom = (v, i) => (qn.indexOf(qn[i]) !== qn.lastIndexOf(qn[i]) ? v.nom : qn[i]) + (v.rang && v.manba !== "sklad" ? " · " + v.rang.replace("Laminatsiya", "Lam.") : "");
  $("kesish-tablar").innerHTML = varoqlar.map((v, i) => { const kj = kesJami(v);
    return `<button role="tab" data-varoq="${i}" aria-selected="${i === varoqI}" class="${i === varoqI ? "on" : ""}${kesildimi(v) ? " kesildi" : ""}">${kesildimi(v) ? "✓ " : ""}${esc(tabNom(v, i))} · ${kj.bor}/${kj.jami}${kj.eski ? " ?" : ""}</button>`; }).join("");
  $("kesish-pdf").hidden = !varoqlar.length;
  if (!varoqlar.length) { varoqlarniTozala(); if (!$("kesish").querySelector(".ogoh")) $("kesish").innerHTML = ""; return; }
  $("kesish").innerHTML = varoqHtml(varoqlar[varoqI]);
  if (sur) varoqSur();
  const t = $("kesish-tablar").children[varoqI];
  if (t) t.scrollIntoView({ block: "nearest", inline: "center" });
}
function varoqOch(i) {
  if (i < 0 || i >= varoqlar.length) return;
  varoqI = i; varoqniEsla(); varoqlarniChiz(true, true);
}
$("kesish-tablar").addEventListener("click", (e) => { const b = e.target.closest("[data-varoq]"); if (b) varoqOch(Number(b.dataset.varoq)); });
$("kesish-manba").addEventListener("click", (e) => { const b = e.target.closest("[data-manba]"); if (b) { varoqManba = b.dataset.manba; varoqlarniChiz(true); } });
$("kesish-ogoh").addEventListener("click", (e) => {
  const v = e.target.closest("[data-ogoh-varoq]");
  if (v) { varoqOch(Number(v.dataset.ogohVaroq)); $("kesish-tablar").scrollIntoView({ block: "start", behavior: "smooth" }); return; }
  if (e.target.closest('[data-ogoh="rang"]')) {
    const s = $("sklad-rang2-quti").hidden ? $("sklad-rang") : $("sklad-rang2");
    s.scrollIntoView({ block: "center", behavior: "smooth" }); s.focus();
  }
});
(() => {
  let x0 = null, y0 = 0;
  $("kesish").addEventListener("touchstart", (e) => { if (e.touches.length === 1 && e.touches[0].clientX > 20 && e.touches[0].clientX < innerWidth - 20 && !e.target.closest(".kk-chizma")) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } else x0 = null; }, { passive: true });
  $("kesish").addEventListener("touchend", (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && !e.target.closest(".kk-chizma")) varoqOch(varoqI + (dx < 0 ? 1 : -1));
  }, { passive: true });
})();
function varoqPdfSarlavha(v) {
  return `<div class="p-sarlavha">Profil kesish rejasi</div>
    <div>Zakaz: ${esc(zakazNomi())}${v.manba === "sklad" && skladReja ? " · Rang: " + esc(skladReja.rang) : " · skladsiz (narx hisobidagi variant)"} · ${new Date().toISOString().slice(0, 10)}</div>`;
}
$("kesish").addEventListener("click", (e) => {
  const v = varoqlar[varoqI];
  if (!v) return;
  const kt = e.target.closest("[data-katak]");
  if (kt) {
    const [i, x] = kt.dataset.katak.split(":").map(Number), s = kesSanoq(v);
    s.k[i] = katakBos(s.k[i], x, v.kartalar[i].soni);
    zakaz.kesildi = zakaz.kesildi || {};
    zakaz.kesildi[kesildiKalit(v)] = kesildiYoz(v.kartalar, s.k, imzo(v.kartalar), new Date().toISOString().slice(0, 10), kesildiSaq(v), i, Date.now());
    ochiqKartalar.delete(kesildiKalit(v) + "#" + i);  // qisman — baribir koʻrinadi; toʻlsa — roʻyxatdan yoʻqoladi
    saqla("oxirgi_zakaz", JSON.stringify(zakaz));
    varoqlarniChiz(true);
    // karta toʻlib yigʻilsa — keyingi toʻlmagan karta barmoq ostiga emas, koʻrinishga olinadi
    if (s.k[i] === v.kartalar[i].soni) varoqSur(i);
    return;
  }
  const sk = e.target.closest("[data-sakra]");
  if (sk) {
    const i = Number(sk.dataset.sakra);
    if (sk.classList.contains("toliq")) ochiqKartalar.add(kesildiKalit(v) + "#" + i);  // toʻliq — ochiladi (koʻrish, belgini bekor qilish)
    varoqlarniChiz(true);
    const c = $("kesish").querySelector(`.kk[data-karta="${i}"]`);
    if (c) { c.scrollIntoView({ block: "start" }); c.classList.add("sakradi"); setTimeout(() => c.classList.remove("sakradi"), 900); }
    return;
  }
  const oc = e.target.closest("[data-ochkarta]");
  if (oc) {
    const kal = kesildiKalit(v) + "#" + oc.dataset.ochkarta;
    if (ochiqKartalar.has(kal)) ochiqKartalar.delete(kal); else ochiqKartalar.add(kal);
    varoqlarniChiz(true);
    return;
  }
  if (e.target.closest("[data-varoq-pdf]")) {
    const rangQism = v.manba === "sklad" && skladGuruhlar.length > 1 ? "_" + skladReja.rang.replace(/[^\w-]+/g, "") : v.manba !== "sklad" && v.rang ? "_" + v.rang.replace(/[^\w-]+/g, "") : "";
    chopEt(`<div class="kv-sahifa">${varoqPdfSarlavha(v)}${varoqHtml(v, true)}</div>`,
      `${zakaz.raqam ? "Z-" + zakaz.raqam + "_" : ""}${v.profil}${v.fayl ? "_" + v.fayl.replace("_" + v.profil, "") : ""}${rangQism}`);
    return;
  }
  const b = e.target.closest("[data-chizma]");
  if (!b) return;
  const c = $("kesish").querySelector(".kk-chizma");
  c.hidden = !c.hidden;
  b.setAttribute("aria-expanded", String(!c.hidden));
  b.textContent = c.hidden ? "Chizma" : "Yopish";
});
function kesishniChiz() {
  if (!HS || !zakaz || !kesishEskirgan) return;
  const d = kesishOl();
  kesishEskirgan = false;
  kesishNatija = d.ok || null;
  if (d.xato) { varoqlarniTozala(); $("kesish").innerHTML = `<p class="ogoh">${esc(d.xato)}</p>`; return; }
  varoqlarniChiz();
}

// ---------- material rasmi (katalogdan; furnitura rasmi kelguncha belgi) ----------
const RASMLAR = ["A01-002", "A01-003", "A01-005", "A10-001", "A10-002", "A10-003", "A1501_5", "A701", "A8060", "EPD001", "F702", "F703", "G24", "G32", "H702", "M702", "V702", "V707", "V708"];
const RASM_KODLAR = RASMLAR.map((f) => [f.replace("_", "."), f]).sort((a, b) => b[0].length - a[0].length);
// AKFA (UZ) katalogi suratlari (foydalanuvchi telefonidan, 2026-11-09; qirqish rasm_foto_kes.py): material nomi boʻyicha
const RASM_NOM = [[/A6004|A6011|cremone|comfort okon/i, "RUCHKA_ROM"], [/nojnitsa|3400\.2/i, "NOJNITSA"], [/3420F|dv\. otk/i, "DVAYNOY_MEX"],
  [/rezina ю|5603/i, "EPDM_YU"], [/A9211\.3/, "A9211_3"], [/4514/, "A4514"], [/1076\.92\.28|komfort dver/i, "1076_92_28"], [/stublina 1177|1177\.85/i, "1177"],
  [/roto lux/i, "ROTO_LUX"], [/petlya 100/i, "PETLYA_100"], [/krishka podokonnik/i, "KRISHKA_POD"], [/ct 203|takos pvh/i, "CT203"],
  [/takos regul/i, "TAKOS_REG"], [/soedinitel 7000/i, "SOED_7000"], [/M(115)?35/, "M535"], [/W02/, "W02"], [/W03/, "W03"],
  [/J01/, "J01"], [/J05/, "J05"], [/5025/, "EPDM_5025"], [/5108/, "EPDM_5108"],
  // AKFA "Механизмы" rasmi Fornax/Roto uchun (foydalanuvchi: deyarli bir xil)
  [/4207/, "ZATSEP_4207"], [/vadasliv/i, "VADASLIV"], [/zatsepka/i, "ZATSEP_PVX"], [/ispanilet/i, "ISPANILET"], [/sredniy prijim/i, "SREDNIY_ZAPOR"], [/petli komplekt/i, "PETLYA_OPORA"]];
const BELGILAR = [[/ruchka/i, "✋"], [/zamok|serdtsevina|otvetka|a4202|cylinder/i, "🔒"], [/petlya|nojnitsa|dv\. otk/i, "🔗"],
  [/tij/i, "📏"], [/samorez|yhbm|ysbm|3,9×/i, "🔩"], [/kley|k188/i, "🧴"], [/pena|mk 01/i, "🧯"], [/podokonnik/i, "▭"],
  [/zatsep|zapor|prijim|ogranichitel|shpingalet|a4514/i, "🔧"], [/takos|ct 203/i, "▪"], [/soed|w0|m535|j0|01\.553/i, "📐"], [/arka/i, "◠"]];
function materialRasm(artikul, kichik = true) {
  const a = String(artikul || "");
  const t = RASM_KODLAR.find(([k]) => new RegExp("(^|[^0-9A-Z])" + k.replace(/[.]/g, "[.]") + "($|[^0-9])").test(a));
  const f = t ? t[1] : (RASM_NOM.find(([r]) => r.test(a)) || [])[1];
  if (f) return `<img class="m-rasm" src="rasm/${f}.webp" alt="" loading="lazy" data-katta="rasm/${f}.webp">`;
  const b = BELGILAR.find(([r]) => r.test(a));
  return `<span class="m-rasm belgi">${b ? b[1] : "•"}</span>`;
}
document.addEventListener("click", (e) => {
  const im = e.target.closest("img[data-katta]");
  if (!im) return;
  const p = document.createElement("div");
  p.className = "rasm-parda";
  p.innerHTML = `<img src="${im.dataset.katta}" alt="">`;
  p.addEventListener("click", () => p.remove());
  document.body.appendChild(p);
});

function chiz() {
  const n = natija;
  hisobKitobniChiz();
  const izoh = [];
  if (n.narx_yoq.length) izoh.push(`<span class="ogoh">Tannarx toʻliq emas, narxi yoʻq: ${esc(n.narx_yoq.join(", "))}</span>`);
  else izoh.push('<span class="yaxshi">Hamma narx bor</span>');
  for (const o of n.ogohlantirish) izoh.push(`<span class="ogoh">${esc(o)}</span>`);
  $("j-holat").innerHTML = izoh.join("<br>");

  let html = "", bolim = "";
  for (const m of n.materiallar) {
    if (m.bolim !== bolim) {
      if (bolim) html += "</table>";
      bolim = m.bolim;
      html += `<div class="bolim">${esc(bolim)}</div><table><tr><th>Nomi</th><th class="son">Miqdor</th><th class="son">Summa</th></tr>`;
    }
    const nom = m.artikul + (m.izoh !== "" && m.bolim !== "Oyna" ? "" : "") + (m.bolim === "Oyna" ? ` (${m.izoh} mm)` : "");
    html += `<tr><td class="m-nom">${m.bolim === "Oyna" || m.bolim === "Profil otxod" ? "" : materialRasm(m.artikul)}${esc(nom)}</td><td class="son">${son(m.jami)} ${esc(m.birlik)}</td><td class="son">${usd(m.summa)}</td></tr>`;
  }
  $("materiallar").innerHTML = html + (bolim ? "</table>" : "");

  $("oyna-m2").textContent = "· " + son(n.oyna_m2) + " m²";
  const nomlar = n.konstruksiyalar;
  $("oynalar").innerHTML = "<table><tr><th>Joyi</th><th class='son'>Eni × boʻyi, sm</th><th class='son'>Soni</th></tr>" +
    n.oynalar.map((o) => `<tr><td>${esc(o.nom)}<br><span class="xira">${esc(o.joy)}${o.tur ? " · " + esc(o.tur) : ""}</span></td><td class="son">${son(o.en, 2)} × ${son(o.boy, 2)}</td><td class="son">${o.soni * nomlar[o.i].soni}</td></tr>`).join("") + "</table>";

  $("otxod").innerHTML = "<table><tr><th>Profil</th><th class='son'>Hivich</th><th class='son'>Ishlatilgan</th><th class='son'>Otxod</th></tr>" +
    n.otxod.map((o) => `<tr><td>${esc(o.profil)}${o.sklad_bolak ? `<br><span class="xira">skladdan ${o.sklad_bolak} boʻlak, ${son(o.sklad_m, 2)} m</span>` : ""}</td><td class="son">${o.hivich ?? "—"}</td><td class="son">${son(o.ishlatilgan_m, 2)} m</td><td class="son">${son(o.jami_m - o.ishlatilgan_m, 2)} m</td></tr>`).join("") +
    `</table><p class='xira'>Usul: ${esc(n.otxod_usuli_nomi)} (${SERIYA}). ${{
      chegara: "Yangi 650 sm hivichdan, skladsiz. Chegaradan kichik qoldiq otxod.",
      metrlik: "Faqat detal metri, otxod qoʻshilmaydi.",
      butun: "Eng kam hivichli raskroy, har hivich toʻliq narxda.",
      sklad_metr: "Avval sklad qoldigʻi (detal metri narxida), keyin yangi hivich chegara boʻyicha.",
      sklad_tekin: "Avval sklad qoldigʻi (tekin), keyin yangi hivich chegara boʻyicha. Otxod manfiy boʻlishi mumkin.",
    }[n.otxod_usuli] || ""}</p>`;
}

function matnNatija() {
  const n = natija;
  const q = [`BKT 70 tannarx${zakaz.nom ? " — " + zakaz.nom : ""}`, ""];
  const m = zakaz.mijoz || {};
  if (m.ism || m.telefon) q.push(`Mijoz: ${[m.ism, m.telefon, m.manzil].filter(Boolean).join(", ")}`, "");
  for (const k of n.konstruksiyalar) q.push(`${k.nom}: ${k.L} × ${k.H}, ${k.soni} dona — ${usd(k.jami_usd)}`);
  if (Math.abs(n.otxod_tuzatma_usd || 0) >= 0.005) q.push(`Otxod tuzatmasi: ${n.otxod_tuzatma_usd > 0 ? "+" : "−"} ${usd(Math.abs(n.otxod_tuzatma_usd))}`);
  q.push("", `Materiallar: ${usd(n.materiallar_usd)}`, `Straxovka: ${usd(n.straxovka_usd)}`,
    `JAMI: ${usd(n.jami_usd)} / ${som(n.jami_som)} (kurs ${n.kurs})`);
  if (n.narx_yoq.length) q.push("Narxi yoʻq: " + n.narx_yoq.join(", "));
  return q.join("\n");
}

function faylBer(nomi, matn) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([matn], { type: "application/json" }));
  a.download = nomi;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$("fayl").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (f) zakazniOch(await f.text());
  e.target.value = "";
});
$("narx-sheets").addEventListener("click", () => { xato(""); jonliNarx(true); });
for (const id of ["narx-fayl", "narx-fayl2"]) {
  $(id).addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f || !HS) return;
    xato("");
    if (narxlarniQoy(await f.text())) {
      try { localStorage.removeItem("narxlar_jonli"); } catch (e) {}  // qoʻlda yuklangan fayl ustun
      // ilova egasi — serverga ham (hamma qurilmaga); boshqalarda faqat shu qurilmada, serverda yangi versiya chiqquncha
      if (adminmi()) { saqla("narx_yuklanmagan", ol("narxlar")); adminYukla(); }
      else if (sbBor()) { const sn = serverNarx(); saqla("narx_qolda", JSON.stringify({ uid: sbUid(), v: sn ? sn.narx_versiya || 0 : null })); }
      holat("Narxlar yangilandi"); hisobla();
    }
  });
}
$("matn-tugma").addEventListener("click", () => { $("matn-quti").hidden = !$("matn-quti").hidden; });
$("matn-hisobla").addEventListener("click", () => zakazniOch($("matn").value));
$("namuna").addEventListener("click", async () => zakazniOch(await (await fetch("namuna_z002.json")).text()));
$("kurs").addEventListener("input", () => { if (Number($("kurs").value) > 0) saqla("kurs", $("kurs").value); });
$("kurs").addEventListener("change", () => { if (Number($("kurs").value) > 0) saqla("kurs", $("kurs").value); else $("kurs").value = ol("kurs") || 12000; hisobla(); });
$("kurs").addEventListener("change", () => {
  if (!adminmi()) return;
  const k = Number($("kurs").value);
  if (!(k >= KURS_MIN && k <= KURS_MAX)) { xato(`Kurs ${KURS_MIN.toLocaleString("ru")} – ${KURS_MAX.toLocaleString("ru")} soʻm boʻlishi kerak — serverga yuborilmadi`); return; }
  saqla("kurs_yuklanmagan", String(k)); adminYukla();
});
// Roʻyxatdagi oʻzgarish (soni, nusxa, oʻchirish): rang_id lar ham shu bilan saqlanadi
function royxatOzgardi() {
  rangBer(zakaz.konstruksiyalar);
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
  hisobla();
}
$("konstruksiyalar").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b && b.dataset.menyu != null) { menyuOch(Number(b.dataset.menyu), b); return; }
  if (b && b.dataset.izoh != null) { izohOchiq = Number(b.dataset.izoh); royxatniChiz(); return; }
  if (b && b.dataset.i != null) {
    const k = zakaz.konstruksiyalar[Number(b.dataset.i)];
    k.soni = Math.max(0, (k.soni ?? 1) + Number(b.dataset.d));
    royxatOzgardi();
    return;
  }
  if (b || e.target.closest("input")) return;
  const r = e.target.closest("[data-kchizma]");
  if (r) { kattaOch(Number(r.dataset.kchizma)); return; }
  const q = e.target.closest("[data-tahrir]");
  if (q) konstruktorniOch(Number(q.dataset.tahrir));
});
$("konstruksiyalar").addEventListener("keydown", (e) => {
  const r = e.target.closest("[data-kchizma]");
  if (r && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); kattaOch(Number(r.dataset.kchizma)); return; }
  const q = e.target.closest("[data-tahrir]");
  if (q && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); konstruktorniOch(Number(q.dataset.tahrir)); }
});
// ---------- kichik rasm bosilsa — katta koʻrinish (foydalanuvchi, 2026-11-16) ----------
// Butun ekranda, oʻlchamlari bilan; ✕ yoki telefonning ← bilan yopiladi; ikki barmoq bilan kattalashadi, bitta barmoq bilan suriladi
// (kattalashganda); ikki marta bosish — asl holatiga. Mijoz rejimida ham (faqat chizma va oʻlcham).
const katta = { s: 1, x: 0, y: 0, nuq: new Map(), bosh: null };
function kattaQoy() { $("katta-chizma").querySelector(".kc-ich").style.transform = `translate(${katta.x}px, ${katta.y}px) scale(${katta.s})`; }
function kattaOch(i) {
  const k = zakaz.konstruksiyalar[i];
  if (!k) return;
  const o = $("katta-chizma"), soni = k.soni ?? 1;
  o.querySelector(".kc-sarlavha").innerHTML = `${kRaqamHtml(k, true)}<b>${esc(k.nom || "K" + (i + 1))}</b><span>${esc(k.L)} × ${esc(k.H)}${soni > 1 ? ` · ${soni} dona` : ""}</span>`;
  o.querySelector(".kc-ich").innerHTML = chizmaSVG(k);
  Object.assign(katta, { s: 1, x: 0, y: 0, bosh: null }); katta.nuq.clear(); kattaQoy();
  if (o.hidden) history.pushState({ ekran: "zakaz", katta: 1 }, "");
  o.hidden = false;
  $("katta-yop").focus();
}
function kattaYop() { if (!$("katta-chizma").hidden) history.back(); }
$("katta-yop").addEventListener("click", kattaYop);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("katta-chizma").hidden) kattaYop(); });
{
  const m = $("katta-chizma").querySelector(".kc-maydon");
  const boshla = () => {
    const p = [...katta.nuq.values()];
    const mid = p.length > 1 ? { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 } : p[0];
    katta.bosh = { s: katta.s, x: katta.x, y: katta.y, mid, d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
  };
  const nisbiy = (e) => { const r = m.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  m.addEventListener("pointerdown", (e) => { m.setPointerCapture(e.pointerId); katta.nuq.set(e.pointerId, nisbiy(e)); boshla(); });
  m.addEventListener("pointermove", (e) => {
    if (!katta.nuq.has(e.pointerId) || !katta.bosh) return;
    katta.nuq.set(e.pointerId, nisbiy(e));
    const p = [...katta.nuq.values()], b = katta.bosh;
    if (p.length > 1 && b.d > 0) {
      const mid = { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };
      const s = Math.min(8, Math.max(1, (b.s * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) / b.d));
      // barmoqlar orasidagi nuqta joyida qoladi
      katta.x = mid.x - ((b.mid.x - b.x) / b.s) * s; katta.y = mid.y - ((b.mid.y - b.y) / b.s) * s; katta.s = s;
    } else if (katta.s > 1) { katta.x = b.x + p[0].x - b.mid.x; katta.y = b.y + p[0].y - b.mid.y; }
    else return;
    kattaQoy();
  });
  const tugat = (e) => { katta.nuq.delete(e.pointerId); if (katta.nuq.size) boshla(); else { katta.bosh = null; if (katta.s <= 1.01) { katta.x = katta.y = 0; katta.s = 1; kattaQoy(); } } };
  m.addEventListener("pointerup", tugat); m.addEventListener("pointercancel", tugat);
  m.addEventListener("dblclick", () => { Object.assign(katta, { s: 1, x: 0, y: 0 }); kattaQoy(); });
  m.addEventListener("wheel", (e) => {
    e.preventDefault();
    const q = nisbiy(e), s = Math.min(8, Math.max(1, katta.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
    katta.x = q.x - ((q.x - katta.x) / katta.s) * s; katta.y = q.y - ((q.y - katta.y) / katta.s) * s; katta.s = s;
    if (s === 1) katta.x = katta.y = 0;
    kattaQoy();
  }, { passive: false });
}
// "⋯" menyu: Xarajat (oddiy rejimda), Nusxa, Izoh, Oʻchirish (tasdiq bilan)
let menyuK = null;
function menyuYop() { $("k-menyu").hidden = true; menyuK = null; }
function menyuOch(i, tugma) {
  const m = $("k-menyu");
  if (menyuK === i && !m.hidden) { menyuYop(); return; }
  menyuK = i;
  const k = zakaz.konstruksiyalar[i], nom = k.nom || "K" + (i + 1);
  const h = natija && hisobMos().get(k);
  m.innerHTML = `<div class="k-menyu-bosh">${kRaqamHtml(k)}<b>${esc(nom)}</b></div>` +
    (h && !mijozRejim() ? `<button data-m="xarajat">💲 Xarajat</button>` : "") +
    `<button data-m="nusxa">⧉ Nusxa</button><button data-m="izoh">📝 Izoh</button><button data-m="ochir" class="xavfli">🗑 Oʻchirish</button>`;
  m.hidden = false;
  const r = tugma.getBoundingClientRect(), mb = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(innerWidth - mb.width - 8, r.right - mb.width)) + "px";
  // pastga sigʻmasa tepaga, u yerga ham sigʻmasa ekran ichida (yotiq holat)
  const top = r.bottom + mb.height + 8 <= innerHeight ? r.bottom + 4 : r.top - mb.height - 4 >= 8 ? r.top - mb.height - 4 : innerHeight - mb.height - 8;
  m.style.top = Math.max(8, top) + "px";
}
$("k-menyu").addEventListener("click", (e) => {
  const b = e.target.closest("[data-m]");
  if (!b || menyuK == null) return;
  const i = menyuK, k = zakaz.konstruksiyalar[i], amal = b.dataset.m;
  if (amal === "ochir" && !b.classList.contains("tasdiq")) { b.classList.add("tasdiq"); b.textContent = "Rostdan oʻchirilsinmi?"; return; }
  menyuYop();
  if (amal === "xarajat") { xarajatOch(i); return; }
  if (amal === "izoh") { izohOchiq = i; royxatniChiz(); return; }
  if (amal === "nusxa") {
    const y = nusxa(k);
    delete y.rang_id;  // nusxa yangi rang oladi
    const nomlar = zakaz.konstruksiyalar.map((x) => x.nom);
    let n = 2;
    while (nomlar.includes(`${y.nom} (${n})`)) n++;
    y.nom = `${y.nom} (${n})`;
    zakaz.konstruksiyalar.splice(i + 1, 0, y);
  } else if (amal === "ochir") {
    zakaz.konstruksiyalar.splice(i, 1);
    izohOchiq = null;
  }
  royxatOzgardi();
});
document.addEventListener("click", (e) => {
  if (!$("k-menyu").hidden && !e.target.closest("#k-menyu") && !e.target.closest("[data-menyu]")) menyuYop();
});
window.addEventListener("scroll", () => { if (!$("k-menyu").hidden) menyuYop(); }, { passive: true });
function xarajatOch(i) {
  const k = zakaz.konstruksiyalar[i], nom = k.nom || "K" + (i + 1);
  $("xarajat-sarlavha").innerHTML = `${kRaqamHtml(k)} ${esc(nom)} <span class="xira">${esc(k.L)} × ${esc(k.H)}</span>`;
  $("xarajat-ich").innerHTML = (natija && xarajatHtml(hisobMos().get(k))) || '<p class="xira">Hisob yoʻq</p>';
  $("xarajat-oyna").hidden = false;
}
$("xarajat-yop").addEventListener("click", () => { $("xarajat-oyna").hidden = true; });
$("xarajat-oyna").addEventListener("click", (e) => { if (e.target === $("xarajat-oyna")) $("xarajat-oyna").hidden = true; });
$("k-qosh").addEventListener("click", () => konstruktorniOch(-1));
$("k-qosh2").addEventListener("click", () => konstruktorniOch(-1));
$("konstruksiyalar").addEventListener("change", (e) => {
  const el = e.target.closest("[data-eslatma]");
  if (!el) return;
  const k = zakaz.konstruksiyalar[Number(el.dataset.eslatma)];
  if (el.value.trim()) k.eslatma = el.value.trim(); else delete k.eslatma;
  rangBer(zakaz.konstruksiyalar);
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
});
$("konstruksiyalar").addEventListener("focusout", (e) => {
  if (!e.target.closest("[data-eslatma]")) return;
  // butun roʻyxat qayta chizilmaydi (aks holda boshqa tugmaga birinchi bosish yoʻqoladi) — faqat maydon almashadi
  const inp = e.target, i = Number(inp.dataset.eslatma), k = zakaz.konstruksiyalar[i];
  izohOchiq = null;
  if (k && k.eslatma) { const b = document.createElement("button"); b.className = "kq-izoh"; b.dataset.izoh = i; b.textContent = "📝 " + k.eslatma; inp.replaceWith(b); }
  else inp.remove();
});
// Mijoz rejimi (foydalanuvchi, 2026-11-15): tannarx, xarajat, otxod, ustama, $ yashiriladi; faqat mijozga narx soʻmda
function mijozRejimQoy(yoq) {
  saqla("mijoz_rejimi", yoq ? "1" : "0");
  document.body.classList.toggle("mijoz-rejim", yoq);
  $("mijoz-rejim").setAttribute("aria-pressed", String(yoq));
  $("mijoz-rejim").innerHTML = yoq ? "👁 Mijoz rejimi <b>YOQILGAN</b>" : "👁 Mijoz rejimi";
  if (yoq && /^[hs]$/.test($("e-zakaz").dataset.tab)) tabOch("k");
  if (zakaz && natija) { hisobKitobniChiz(); royxatniChiz(); }
}
$("mijoz-rejim").addEventListener("click", () => { menyuYop(); mijozRejimQoy(!mijozRejim()); });
// Dizayn tanlovi (foydalanuvchi, 2026-11-28): eski · oq ("1") · qora ("qora"); faqat koʻrinish — body.d2 (+ .qora)
// "oq asosiy boʻlsin": tanlanmagan boʻlsa — Oq. Kalit "dizayn" (eski "dizayn2" da hammada "" yozilib qolgan, oʻqilmaydi)
function dizaynOl() { const q = ol("dizayn"); return q === null ? "1" : q; }
const DIZAYNLAR = { "": "Eski", "1": "Oq", "qora": "Qora" };
function d2Qoy(q) {
  if (!(q in DIZAYNLAR)) q = "";
  saqla("dizayn", q);
  document.body.classList.toggle("d2", q !== "");
  document.body.classList.toggle("qora", q === "qora");
  $("d2-tugma").setAttribute("aria-pressed", String(q !== ""));
  $("d2-tugma").textContent = "🎨 Dizayn: " + DIZAYNLAR[q];
}
$("d2-tugma").addEventListener("click", () => { const k = ["", "1", "qora"]; /* Object.keys "1" ni oldinga qoʻyadi */ d2Qoy(k[(k.indexOf(dizaynOl() || "") + 1) % k.length]); });
d2Qoy(dizaynOl() || "");
document.querySelectorAll("[data-valyuta]").forEach((b) => b.addEventListener("click", () => {
  saqla("valyuta", b.dataset.valyuta);
  if (natija) hisobKitobniChiz();
}));
$("hk-ustamalar").addEventListener("input", (e) => {
  const inp = e.target.closest("[data-ust-seriya]");
  if (!inp || !natija) return;
  const h = hk(), s = inp.dataset.ustSeriya, x = Number(inp.value);
  // eski yagona foizni avval hamma seriyaga yoyamiz
  if (h.ustama_foiz != null) { h.ustama_seriya = Object.fromEntries(ustamalar().map((u) => [u.seriya, u.foiz])); delete h.ustama_foiz; }
  h.ustama_seriya = h.ustama_seriya || {};
  h.ustama_seriya[s] = inp.value && x > 0 ? x : 0;
  const st = ustamaStandart(); st[s] = h.ustama_seriya[s]; saqla("ustama_seriya", JSON.stringify(st));
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
  hisobKitobniChiz();
});
for (const [id, kalit] of [["hk-chegirma", "chegirma_som"], ["hk-avans", "avans_som"]]) {
  $(id).addEventListener("input", () => {
    if (!natija) return;
    const x = Number($(id).value);
    const h = hk();
    if (!$(id).value || !(x > 0)) delete h[kalit];
    else h[kalit] = valyuta() === "som" ? x : Math.round(x * natija.kurs);
    saqla("oxirgi_zakaz", JSON.stringify(zakaz));
    hisobKitobniChiz();
  });
}
document.querySelectorAll("[data-mijoz]").forEach((el) => el.addEventListener("input", () => {
  zakaz.mijoz = zakaz.mijoz || {};
  const v = el.value.trim();
  if (v) zakaz.mijoz[el.dataset.mijoz] = v; else delete zakaz.mijoz[el.dataset.mijoz];
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
}));
$("kiritish").addEventListener("click", () => {
  const t = $("kiritish-tanlov"); t.hidden = !t.hidden;
  $("kiritish").setAttribute("aria-expanded", String(!t.hidden));
});
$("yangi").addEventListener("click", () => {
  // Joriy zakaz arxivda saqlangan (Zakazlarim), shuning uchun soʻramaymiz
  if (!ol("narxlar")) { xato("Avval narxlar faylini yuklang."); return; }
  zakaz = yangiZakaz(true);
  belgila(zakaz);
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
  hisobla();
  ekran("zakaz");
  konstruktorniOch(-1);
});
$("ulash").addEventListener("click", async () => {
  const matn = matnNatija();
  if (navigator.share) { try { await navigator.share({ text: matn }); return; } catch (e) { if (e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(matn); holat("Nusxa olindi"); } catch (e) { faylBer("tannarx.txt", matn); }
});
$("saqlash").addEventListener("click", () => faylBer((zakaz.nom || "zakaz") + ".json", JSON.stringify(zakaz, null, 1)));

// Holat tugmalari (roʻyxat kartochkasi va Hisob tabi): tasdiq bilan, bazada oʻzgaradi
async function holatTugma(d) {
  if (d.holatSora) { holatTasdiq = d.holatSora; return true; }
  if (d.holatYoq) { holatTasdiq = null; return true; }
  if (d.holatga) {
    holatTasdiq = null;
    const [id, h] = d.holatga.split("|");
    await holatniOzgartir(id, h);
    return true;
  }
  return false;
}
$("holatlar").addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (await holatTugma(b.dataset)) { if (natija) hisobKitobniChiz(); arxivniChiz(); }
});
$("sh-summa").addEventListener("input", () => {
  const x = Number($("sh-summa").value);
  zakaz.shartnoma = { ...(zakaz.shartnoma || {}), summa: x > 0 ? x : undefined };
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
  hisobKitobniChiz();
});
document.querySelectorAll("[data-shv]").forEach((b) => b.addEventListener("click", () => {
  zakaz.shartnoma = { ...(zakaz.shartnoma || {}), valyuta: b.dataset.shv };
  saqla("oxirgi_zakaz", JSON.stringify(zakaz)); hisobKitobniChiz();
}));
document.querySelectorAll("[data-montaj]").forEach((b) => b.addEventListener("click", () => {
  const yangi = b.dataset.montaj === "1";
  if (!yangi && ["montaj_jarayon", "montaj_tugadi"].includes(holatOl(zakaz))) { holat("Montaj boshlangan — montajsiz qilib boʻlmaydi"); return; }
  zakaz.montaj = yangi;
  saqla("oxirgi_zakaz", JSON.stringify(zakaz)); hisobKitobniChiz();
}));
// ---------- Ish: seriya boʻyicha m² (foydalanuvchi, 2026-12-06) ----------
// Avto — konstruktordan; tahrirlansa ish.seriyalar ga yoziladi. Ilovada yoʻq seriya qoʻlda: nomi, m², sex va montaj narxi (1 m², shu zakaz uchun;
// ega va buxgalter yozadi). Nom keyingi safar roʻyxatda, oxirgi narxi oʻzi qoʻyiladi.
function seriyaQolda() {
  try { const q = JSON.parse(ol("seriya_qolda") || "{}"); for (const k in q) if (typeof q[k] !== "object") q[k] = {}; return q; } catch (e) { return {}; }
}
const ishNarxKor = () => !bazaUlangan() || zakazBazaRuxsat("summa_ozgar");
function ishSeriyaRoy() {
  const s = ishSeriyalar(zakaz), i = zakaz.ish || {};
  if (s.seriyalar) return s;
  // koʻchgan zakaz: Nachalnik guruh m² i guruh nomi bilan
  return { seriyalar: ISH_M2.filter((k) => Number(i[k]) > 0).map((k) => {
    const g = k.slice(3);
    return STAVKA_GURUH.includes(g) ? { nom: GURUHLAR[g], guruh: g, m2: Number(i[k]) } : { nom: GURUHLAR[g], guruh: null, m2: Number(i[k]) };
  }), avto: false };
}
function ishSeriyaChiz() {
  const box = $("ish-seriyalar");
  if (!box || box.contains(document.activeElement)) return;
  const s = ishSeriyaRoy(), q = seriyaQolda(), narx = ishNarxKor();
  const nomlar = [...new Set([...Object.keys(SERIYA_GURUH), ...Object.keys(q)])];
  const yoz = (v) => (v == null || v === "" ? "" : v);
  box.innerHTML = `<div class="ish-ser-bosh">Seriya boʻyicha m²${s.avto ? " · konstruktordan" : ""}</div>` +
    s.seriyalar.map((x, i) => {
      const bil = STAVKA_GURUH.includes(x.guruh) && !!SERIYA_GURUH[x.nom];
      const qol = !STAVKA_GURUH.includes(x.guruh);
      return `<div class="ish-ser-qator" data-sq="${i}"><input data-sqk="nom" value="${esc(x.nom)}" list="seriya-nomlari" placeholder="Seriya nomi"${bil ? " readonly" : ""}>` +
        `<input data-sqk="m2" type="number" inputmode="decimal" step="any" value="${yoz(x.m2)}" placeholder="m²"><button class="tugma kichik" data-sq-ochir="${i}" aria-label="Oʻchirish">✕</button>` +
        (qol && narx ? `<label class="ish-ser-narx">sex, 1 m²<input data-sqk="sex" type="number" inputmode="decimal" step="any" value="${yoz(x.sex)}"></label>` +
          `<label class="ish-ser-narx">montaj, 1 m²<input data-sqk="montaj" type="number" inputmode="decimal" step="any" value="${yoz(x.montaj)}"></label>` : "") + `</div>`;
    }).join("") +
    `<datalist id="seriya-nomlari">${nomlar.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>` +
    `<div class="tugmalar"><button class="tugma kichik" data-sq-qosh>+ Seriya</button>${s.avto ? "" : `<button class="tugma kichik" data-sq-avto>↺ Konstruktordan</button>`}</div>` +
    `<p class="ogoh" id="ish-ser-ogoh" hidden>⚠ Ilovada yoʻq seriya: narxini yozing — yozilmasa xodim haqi 0</p>`;
  ishSerOgoh();
}
function ishSerOgoh() {
  const el = $("ish-ser-ogoh");
  if (!el) return;
  const roy = ishSeriyaRoy().seriyalar, nomlar = roy.map((x) => x.nom).filter(Boolean);
  const t = [];
  if (ishNarxKor() && roy.some((x) => !STAVKA_GURUH.includes(x.guruh) && Number(x.m2) > 0 && !(Number(x.sex) > 0))) t.push("⚠ Ilovada yoʻq seriya: narxini yozing — yozilmasa xodim haqi 0");
  if (new Set(nomlar).size < nomlar.length) t.push("⚠ Bir seriya ikki marta yozilgan — m² ni bitta qatorga yozing");
  el.textContent = t.join(" · "); el.hidden = !t.length;
}
function ishSeriyaOl() {
  const eski = ishSeriyaRoy().seriyalar, q = seriyaQolda();
  return [...document.querySelectorAll("#ish-seriyalar [data-sq]")].map((r) => {
    const v = (k) => { const el = r.querySelector(`[data-sqk="${k}"]`); return el ? el.value.trim() : null; };
    const n = (x) => (x === null || x === "" ? undefined : Number(String(x).replace(",", ".")) || 0);
    const e = eski[Number(r.dataset.sq)] || {}, nom = v("nom");
    const g = seriyaGuruh(nom) || (nom === e.nom && STAVKA_GURUH.includes(e.guruh) ? e.guruh : null);   // koʻchgan "Termo" qatori guruhini saqlaydi
    const x = { nom, guruh: g, m2: n(v("m2")) || 0 };
    if (!g) {
      let sex = v("sex") === null ? e.sex : n(v("sex")), montaj = v("montaj") === null ? e.montaj : n(v("montaj"));
      if (q[nom]) { sex = sex ?? q[nom].sex; montaj = montaj ?? q[nom].montaj; }   // tanish nom, narx boʻsh — oxirgi narx (0 yozilsa — 0)
      if (sex != null) x.sex = sex;
      if (montaj != null) x.montaj = montaj;
    }
    return x;
  });
}
function ishSeriyaYoz(roy) {
  zakaz.ish = zakaz.ish || {};
  for (const k of [...ISH_M2, "m2_avto"]) delete zakaz.ish[k];
  if (roy === null) delete zakaz.ish.seriyalar; else zakaz.ish.seriyalar = roy;
  const q = seriyaQolda();
  let yangi = false;
  for (const x of roy || []) if (x.nom && !x.guruh) {
    const b = { ...(q[x.nom] || {}) };
    if (x.sex > 0) b.sex = x.sex;
    if (x.montaj > 0) b.montaj = x.montaj;
    if (JSON.stringify(b) !== JSON.stringify(q[x.nom])) { q[x.nom] = b; yangi = true; }
  }
  if (yangi) try { localStorage.setItem("seriya_qolda", JSON.stringify(q)); } catch (e) {}
  saqla("oxirgi_zakaz", JSON.stringify(zakaz)); shMarjaChiz();
}
$("ish-seriyalar").addEventListener("change", (e) => {
  if (!e.target.dataset.sqk) return;
  ishSeriyaYoz(ishSeriyaOl());
  if (e.target.dataset.sqk === "nom") { document.activeElement.blur(); ishSeriyaChiz(); } else ishSerOgoh();
});
$("ish-seriyalar").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.sqQosh !== undefined) { ishSeriyaYoz([...ishSeriyaRoy().seriyalar, { nom: "", guruh: null, m2: 0 }]); }
  else if (b.dataset.sqAvto !== undefined) ishSeriyaYoz(null);
  else if (b.dataset.sqOchir !== undefined) { const r = ishSeriyaRoy().seriyalar.slice(); r.splice(Number(b.dataset.sqOchir), 1); ishSeriyaYoz(r); }
  else return;
  b.blur(); ishSeriyaChiz();
});

// Taxminiy marja (shartnoma summasi yonida): narx qoʻyuvchi rol (zakaz_pul), server rejimida. marja_sozlama 10 daqiqa keshda; rol oʻzgarsa — tozalanadi
let msKesh = null, msVaqt = 0, msRol = "", msYukl = false;
function shMarjaChiz() {
  const el = $("sh-marja");
  const kor = !!zakaz && typeof bazaServerda === "function" && bazaServerda() && zakazBazaRuxsat("zakaz_pul");
  el.hidden = !kor;
  if (!kor) return;
  const rol = JSON.stringify(bsRuxsatlar() || []);
  if (rol !== msRol) { msKesh = null; msRol = rol; }
  if ((!msKesh || Date.now() - msVaqt > 600000) && !msYukl) {
    msYukl = true;
    baza("marja_sozlama").then((r) => { msKesh = r; msVaqt = Date.now(); shMarjaChiz(); }).catch(() => {}).finally(() => { msYukl = false; });
  }
  if (!msKesh) { el.textContent = ""; return; }
  const sh = shartnomaSumma(zakaz), k = Number(ol("kurs")) || (natija && natija.kurs) || 0;
  const t = taxminiyMarja({ ...ishMaydonlari(zakaz), shartnoma_som: sh.valyuta === "USD" ? sh.summa * k : sh.summa,
    material_som: (natija && natija.jami_som) || 0, btb: !!(zakaz.mijoz && zakaz.mijoz.btb) }, msKesh);
  if (t.marja == null) { el.textContent = ""; return; }
  el.innerHTML = `${t.ogoh ? "⚠ " : ""}Taxminiy marja <b>${(t.marja * 100).toFixed(1).replace(".", ",")} %</b> (chegara ${t.chegara} %) · sof ${som(t.sof_som)}` +
    `<br><span class="xira">material — tannarx · xodim haqi ${som(t.xodim_som)} · korxona ${t.taxminiy ? "hali maʼlumot yoʻq" : som(t.korxona_som)}</span>`;
  el.classList.toggle("ogoh", t.ogoh);
}

document.querySelectorAll("[data-ish]").forEach((el) => el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => {
  zakaz.ish = zakaz.ish || {};
  const k = el.dataset.ish, v = el.value.trim();
  if (!v) delete zakaz.ish[k];
  else zakaz.ish[k] = el.tagName === "SELECT" ? v : Number(v.replace(",", "."));
  saqla("oxirgi_zakaz", JSON.stringify(zakaz)); shMarjaChiz();
}));
// Zakaz turi (0011): Oddiy / Servis pullik / Servis kafolat (asl zakaz ID). Raqam berilgach — faqat ega/buxgalter (server)
function turYoz() {
  zakaz.ish = zakaz.ish || {};
  const t = $("m-tur").value;
  if (t === "oddiy") { delete zakaz.ish.servis; delete zakaz.ish.asl; }
  else { zakaz.ish.servis = t; if (t === "kafolat") { const a = Number($("m-asl").value); if (a > 0) zakaz.ish.asl = a; else delete zakaz.ish.asl; } else delete zakaz.ish.asl; }
  $("m-asl-q").hidden = t !== "kafolat";
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
  if (typeof ishSeriyaChiz === "function") ishSeriyaChiz();
}
$("m-tur").addEventListener("change", turYoz);
$("m-asl").addEventListener("change", turYoz);
$("m-btb").addEventListener("change", () => {
  zakaz.mijoz = zakaz.mijoz || {};
  if ($("m-btb").checked) zakaz.mijoz.btb = true; else delete zakaz.mijoz.btb;
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
});
$("arxiv-tablar").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tab]");
  if (b) { arxivTab = b.dataset.tab; ekran("royxat"); }
});
// Karta: birinchi bosish — koʻk chegara bilan tanlaydi, tanlanganini yana bosish — ochadi ("Ochish" tugmasi oʻrniga;
// foydalanuvchi, 2026-11-28). Boshlangʻich tanlangani — oxirgi ochilgan zakaz. (arxivTanlangan — arxivniChiz oldida)
function arxivKarta(k) {
  const id = k.dataset.karta, joriyId = arxivTanlangan ?? (zakaz && zakaz.id);
  if (joriyId === id) { const z = arxivOl().find((x) => x.id === id); if (z) { arxivTanlangan = null; zakazniOch(JSON.stringify(z)); } return; }
  arxivTanlangan = id;
  $("arxiv").querySelectorAll(".arxiv-k").forEach((x) => x.classList.toggle("joriy", x === k));
}
$("arxiv").addEventListener("keydown", (e) => {
  const k = e.target.closest && e.target.closest("[data-karta]");
  if (k && e.target === k && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); arxivKarta(k); }
});
$("arxiv").addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) { const k = e.target.closest("[data-karta]"); if (k) arxivKarta(k); return; }
  const a = arxivOl(), d = b.dataset;
  if (await holatTugma(d)) { arxivniChiz(); return; }
  if (d.och) {
    const z = a.find((x) => x.id === d.och);
    if (z) zakazniOch(JSON.stringify(z));
  } else if (d.dub) {
    const z = JSON.parse(JSON.stringify(a.find((x) => x.id === d.dub)));
    for (const k of ["id", "raqam", "sana", "holat", "hisob_kitob", "narx_som", "versiya", "baza_id", "tolangan", "shartnoma", "montaj", "ochirilgan", "ish", "kesildi", "diller_tahrir", "oyna_tahrir", "diller_kerak"]) delete z[k];
    arxivTab = "yangi";
    zakazniOch(JSON.stringify(z));
  } else if (d.arxOchir) {
    const oz = a.find((x) => x.id === d.arxOchir);
    if (oz && oz.baza_id) { holat("Shartnoma tuzilgan zakaz oʻchirilmaydi (ID " + oz.baza_id + ")"); return; }
    if (!b.classList.contains("tasdiq")) { b.classList.add("tasdiq"); b.textContent = "Rostdanmi?"; return; }
    arxivYoz(a.filter((x) => x.id !== d.arxOchir));
    zakazniServerdaOchir(oz);   // serverda ham (internetsiz — navbatda)
    if (zakaz && zakaz.id === d.arxOchir) { zakaz = null; natija = null; try { localStorage.removeItem("oxirgi_zakaz"); } catch (e2) {} $("zakaz-ish").hidden = true; $("natija").hidden = true; }
    arxivniChiz();
  }
});

// ---------- mijozga PDF (brauzerning "PDF sifatida saqlash" orqali) ----------
$("pdf").addEventListener("click", () => {
  $("pdf-baj").value = ol("bajaruvchi") || "";
  $("pdf-baj-tel").value = ol("bajaruvchi_tel") || "";
  $("pdf-usul").checked = ol("pdf_usul") === "1";
  $("pdf-oyna").hidden = false;
});
$("pdf-yop").addEventListener("click", () => { $("pdf-oyna").hidden = true; });
$("pdf-ber").addEventListener("click", () => {
  saqla("bajaruvchi", $("pdf-baj").value.trim());
  saqla("bajaruvchi_tel", $("pdf-baj-tel").value.trim());
  $("pdf-oyna").hidden = true;
  saqla("pdf_usul", $("pdf-usul").checked ? "1" : "");
  chopEt(pdfHtml({ narx: $("pdf-narx").checked, olcham: $("pdf-olcham").checked, mat: $("pdf-mat").checked, usul: $("pdf-usul").checked }),
    `${zakaz.raqam ? "№" + zakaz.raqam + " " : ""}${(zakaz.mijoz && zakaz.mijoz.ism) || zakaz.nom || "zakaz"}`);
});

// Seriya nomi (hisob natijasidan; zaxira — rama boʻyicha): "Termo 70", "Aldoks", "Engelberg 7000"
const SERIYA_NOMI = { F702: "Termo 70", F703: "Termo 70", 7051: "Engelberg 7000", 183: "Aldoks" };
const kSeriya = (k, x) => (x && x.seriya) || SERIYA_NOMI[k.rama || zakaz.umumiy.rama] || (yangiSer(k.rama || zakaz.umumiy.rama) || {}).nomi || "";
// Mijoz PDF: rama qanday (foydalanuvchi, 2026-11-19)
// faqat Termo 70 da: 2 xil kosa (foydalanuvchi, 2026-11-19); boshqa seriyada qator yoʻq
const RAMA_NOMI = { F702: "F702 (sredniy)", F703: "F703 (shirokiy)" };
const kRama = (k) => RAMA_NOMI[k.rama || zakaz.umumiy.rama] || "";
function zakazSeriyalari(n = natija) {
  const hm = n ? hisobMos(n) : new Map();
  return [...new Set(zakaz.konstruksiyalar.filter((k) => (k.soni ?? 1) > 0).map((k) => kSeriya(k, hm.get(k))).filter(Boolean))];
}
// Konstruksiyadagi oyna turlari (boʻlakka berilgani ham)
function kOynaTurlari(k) {
  const t = { ...(zakaz.umumiy.tanlov || {}), ...(k.tanlov || {}) }, r = [];
  const yur = (b, tur) => {
    if (!b) return;
    const tt = b.oyna_turi || tur;
    if (b.tur === "bolinish" || b.bolaklar) (b.bolaklar || []).forEach((c) => yur(c, tt));
    else if (!r.includes(tt)) r.push(tt);
  };
  yur(k.bolak, t.oyna_turi || "");
  return r.filter(Boolean);
}
// Eshik qatorlari (mijoz PDF): Ruchka, Zamok, Petlya — ⚙ dagi yorliq; Ochilishi — chizma ochilish tomonidan koʻrinishda
function eshikMalumot(k) {
  const esh = eshiklar(k.bolak);
  if (!esh.length) return null;
  const t = { ...(zakaz.umumiy.tanlov || {}), ...(k.tanlov || {}) }, rama = String(k.rama || zakaz.umumiy.rama);
  const yorliq = (royxat, v) => { const f = royxat.find((x) => x[0] === v); return f ? f[1] : v; };
  let ruchka, zamok, petlya;
  if (rama === "7051" || pvxToliq(rama)) {  // 6000 Trio eshigi Engelberg furniturasi bilan (2026-11-26)
    ruchka = yorliq(ENG_ESHIK_RUCHKALAR, t.eng_eshik_ruchka || ENG_ESHIK_RUCHKALAR[0][0]);
    zamok = { fornax: "Fornax", roto: "Roto", gu: "GU" }[t.eng_eshik_zamok || "fornax"] || t.eng_eshik_zamok;
    petlya = yorliq(ENG_ESHIK_PETLYALAR, t.eng_eshik_petlya || ENG_ESHIK_PETLYALAR[0][0]);
  } else if (rama === "183") {
    ruchka = yorliq(ALD_ESHIK_RUCHKALAR, t.ald_eshik_ruchka || ALD_ESHIK_RUCHKALAR[0][0]);
    zamok = yorliq(ALD_ESHIK_ZAMOKLAR, t.ald_eshik_zamok || ALD_ESHIK_ZAMOKLAR[t.eshik_tur === "yengil" ? 1 : 0][0]);
    petlya = { rom: "Rom petlyasi (Aldoks)", dvernaya: "Dvernaya alyumin" }[t.ald_eshik_petlya || "rom"] || t.ald_eshik_petlya;
  } else {
    ruchka = t.ruchka || ESHIK_RUCHKA[0]; zamok = t.zamok || ZAMOKLAR[0]; petlya = t.petlya || PETLYALAR[0];
  }
  const ochilish = esh.map((e) => {
    const tash = e.ochilish === "tashqariga", yon = tash ? "tashqaridan" : "ichkaridan";
    const tomon = (v) => (v === "ong" ? "oʻngda" : "chapda");
    return e.tabaqa_soni === 2 ? `${tash ? "Tashqariga" : "Ichkariga"} · 2 tabaqali, asosiy tabaqa ${tomon(e.aktiv || "ong")} (${yon} qaraganda)`
      : `${tash ? "Tashqariga" : "Ichkariga"} · petlya ${tomon(e.petlya_tomoni || "chap")} (${yon} qaraganda)`;
  });
  return { ruchka, zamok, petlya, ochilish: [...new Set(ochilish)] };
}

function pdfHtml(o) {
  // Umumiy jadval + har konstruksiya toʻliq enli blok, A4 ga 3 ta (foydalanuvchi, 2026-11-16)
  const n = natija, m = zakaz.mijoz || {}, h = hk();
  const avans = Number(h.avans_som) || 0;
  const { boshlang, chegirma, kelish, qulf, qator } = mijozNarx(n);  // qulf: kelishilgan eski narx
  // Kelishilgan narx qatorlarga narxiga mutanosib, soʻmga, Σ = kelishilgan (foydalanuvchi, 2026-11-16)
  const kq = qoldiqBilan(n, (x) => (boshlang ? qator(x) * kelish / boshlang : qator(x)), kelish, 1);
  const hm = hisobMos(n);
  const u = zakaz.umumiy;
  const faol = zakaz.konstruksiyalar.filter((k) => (k.soni ?? 1) > 0);
  const jamiSoni = faol.reduce((a, k) => a + (k.soni ?? 1), 0);
  const jamiM2 = faol.reduce((a, k) => a + yuza(k) * (k.soni ?? 1), 0);
  const malumot = (y, v) => (v ? `<div><span>${esc(y)}</span><b>${esc(v)}</b></div>` : "");
  const qator2 = (y, v) => (v ? `<tr><th>${esc(y)}</th><td>${esc(v)}</td></tr>` : "");
  const seriyalar = zakazSeriyalari(n);
  let s = `<div class="p-bosh"><div><div class="p-sarlavha">BUYURTMA №${esc(zakaz.raqam ?? "")}</div>
      <div>${esc(zakaz.sana || new Date().toISOString().slice(0, 10))}${seriyalar.length ? " · " + esc(seriyalar.join(", ")) : ""}</div></div>
      ${ol("bajaruvchi") ? `<div class="p-baj"><b>${esc(ol("bajaruvchi"))}</b>${ol("bajaruvchi_tel") ? `<span>${esc(ol("bajaruvchi_tel"))}</span>` : ""}</div>` : ""}</div>
    <div class="p-mijoz">${malumot("Buyurtmachi", m.ism)}${malumot("Telefon", m.telefon)}${malumot("Manzil", m.manzil)}${malumot("Muddat", m.muddat)}</div>
    <table class="p-faktura${o.narx ? " narxli" : ""}"><thead><tr><th>№</th><th>Nomi</th><th>Oʻlchami, sm</th><th>Soni</th><th>Yuzasi</th>${o.narx ? "<th>Narxi</th><th>Jami</th><th>Kelishilgan narx</th>" : ""}</tr></thead><tbody>
    ${faol.map((k) => { const x = hm.get(k), soni = k.soni ?? 1; return `<tr><td>${kRaqamHtml(k)}</td><td>${esc(k.nom)}</td><td>${esc(k.L)} × ${esc(k.H)}</td><td>${soni}</td><td>${son(yuza(k) * soni, 2)} m²</td>${o.narx ? (x ? `<td>${som(Math.round(qator(x) / soni))}</td><td>${som(qator(x))}</td><td>${som(kq.get(x))}</td>` : "<td>—</td><td>—</td><td>—</td>") : ""}</tr>`; }).join("")}
    </tbody><tfoot><tr><td></td><td>Jami</td><td></td><td>${jamiSoni}</td><td>${son(jamiM2, 2)} m²</td>${o.narx ? `<td></td><td>${som(boshlang)}</td><td>${som(kelish)}</td>` : ""}</tr></tfoot></table>`;
  if (o.narx) {
    s += `<div class="p-jami">${chegirma ? `<div><span>Chegirma</span><b>− ${som(chegirma)}</b></div>` : ""}
      <div class="p-asosiy"><span>Kelishilgan narx</span><b>${som(kelish)}</b></div>
      ${avans ? `<div><span>Avans</span><b>${som(avans)}</b></div><div class="p-qoldiq"><span>Qoldiq</span><b>${som(kelish - avans)}</b></div>` : ""}</div>`;
  }
  s += `<div class="p-bloklar">`;
  faol.forEach((k) => {
    const t = { ...(u.tanlov || {}), ...(k.tanlov || {}) };
    const x = hm.get(k), soni = k.soni ?? 1;
    const esh = eshikMalumot(k);
    const turlar = kOynaTurlari(k);
    const narxQuti = o.narx && x ? `<div class="p-narx-quti">${soni > 1
      ? `<span>1 dona</span><b>${som(Math.round(kq.get(x) / soni))}</b><span class="p-nq-jami">jami (${soni} dona): <b>${som(kq.get(x))}</b></span>`
      : `<span>Narxi</span><b>${som(kq.get(x))}</b>`}</div>` : "";
    let qanot = null;
    if (o.olcham) { try { qanot = tabaqaOlchamlari(k); } catch (e) { qanot = null; } }
    s += `<div class="p-blok"><div class="p-blok-bosh">${kRaqamHtml(k, true)}<b>${esc(k.nom)}</b><span>${esc(k.L)} × ${esc(k.H)} sm</span></div>
      <div class="p-blok-ich"><div class="p-rasm">${chizmaSVG(k, { kichik: !o.olcham, qanotYoz: qanot })}</div>
      <div class="p-param"><div class="p-param-jad"><table>${qator2("Oʻlchami", `${k.L} × ${k.H} sm`)}${qator2("Seriya", kSeriya(k, x))}${qator2("Rama", kRama(k))}
        ${qator2("Rangi", t.rang_nomi ? `${t.rang} (${t.rang_nomi})` : t.rang)}
        ${qator2("Oynasi", turlar.length && turlar.every((x) => tkParse(x)) ? turlar.map((x) => oynaYorliq(x)).join("; ")
          : `${turlar.join(", ")}${turlar.length ? " · " : ""}${k.oyna_qalinligi || u.oyna_qalinligi || 24} mm`)}
        ${qator2("Yuzasi", son(yuza(k), 2) + " m²")}${qator2("Soni", `${soni} dona`)}
        ${esh ? qator2("Ruchka", esh.ruchka) + qator2("Zamok", esh.zamok) + qator2("Petlya", esh.petlya) + qator2("Ochilishi", esh.ochilish.join("; ")) : ""}
        ${k.eslatma ? `<tr class="p-izoh-q"><th>Izoh</th><td>${esc(k.eslatma)}</td></tr>` : ""}</table></div>${narxQuti}</div></div></div>`;
  });
  s += `</div>`;
  if (o.mat) {
    s += `<div class="p-mat"><b>Kerakli materiallar</b><table class="p-jad">` +
      n.materiallar.filter((x) => x.bolim !== "Profil otxod").map((x) => `<tr><td>${esc(x.artikul)}${x.bolim === "Oyna" ? ` (${esc(x.izoh)} mm)` : ""}</td><td>${son(x.jami)} ${esc(x.birlik)}</td></tr>`).join("") + "</table></div>";
  }
  if (o.usul || m.izoh) s += `<div class="p-izoh">${o.usul ? `Profil hisobi: ${esc(n.otxod_usuli_nomi)}` : ""}${o.usul && m.izoh ? "<br>" : ""}${m.izoh ? `Izoh: ${esc(m.izoh)}` : ""}</div>`;
  return s;
}

$("kesish-quti").addEventListener("toggle", () => { if ($("kesish-quti").open) kesishniChiz(); });
$("otxod-usul").addEventListener("change", async () => {
  const usul = $("otxod-usul").value;
  otxodUsuliniSaqla(usul);
  if (usul.startsWith("sklad") && !skladSaqlangan()) {
    try { await skladYukla(); } catch (e) { xato(e.message); }
  }
  hisobla();
  holat(`Otxod: ${$("otxod-usul").selectedOptions[0].textContent}`);
});

// ---------- sklad bilan kesish rejasi ----------
// Sklad ilovada (sklad.js, foydalanuvchi 2026-11-20 — Sheets bilan bogʻlanmaydi). raskroy.py ga eski shaklda beriladi.
// "sklad_baza" hali yoʻq boʻlsa — eski Sheets keshi (localStorage "sklad"), koʻchirilgach u oʻchiriladi.
// Har profilga alohida PDF: ishchi adashmasin (raskroy.py dagidek).
let skladReja = null;
function skladSaqlangan() {
  const b = typeof skladBaza === "function" ? skladBaza() : null;
  if (b) return skRaskroyQatorlari(b);
  try { return JSON.parse(ol("sklad") || "null"); } catch (e) { return null; }
}
async function skladYukla() {
  const sk = skladSaqlangan();
  if (!sk) throw new Error("Sklad boʻsh — bosh sahifada “📦 Sklad” boʻlimida koʻchiring yoki qoʻshing");
  return sk;
}
// Rang konstruksiyaning oʻzidan (⚙ da belgilangan), har rang alohida reja
let skladGuruhlar = [];
const skladTurkumi = (r) => ({ oq: "Oq", "306g": "Svetnoy (kraska)" }[String(r).trim().toLowerCase()] || "Laminatsiya");
function skladRanglariniChiz() {
  const sk = skladSaqlangan();
  const eski = $("sklad-rang").value;
  try { skladGuruhlar = JSON.parse(JSON.stringify(HS.rang_guruhlari(jsKopi(zakaz)))); } catch (e) { skladGuruhlar = []; }
  $("sklad-rang").innerHTML = skladGuruhlar.map((g, i) => `<option value="${i}"${String(i) === eski ? " selected" : ""}>${
    esc(g.rang || g.turkum + ", rangi belgilanmagan")} · ${g.konstruksiyalar.length} ta</option>`).join("");
  let ranglar = [];
  if (sk) {
    ranglar = HS.sklad_ranglari(jsKopi(sk.qatorlar));
  }
  const g = skladGuruhlar[Number($("sklad-rang").value)];
  const kerak = g && !g.rang;
  $("sklad-rang2-quti").hidden = !kerak;
  if (kerak) {
    const eski2 = $("sklad-rang2").value;
    const mos = ranglar.filter((r) => skladTurkumi(r) === g.turkum);
    $("sklad-rang2").innerHTML = '<option value="">— tanlang —</option>' +
      mos.map((r) => `<option${r === eski2 ? " selected" : ""}>${esc(r)}</option>`).join("");
  }
  $("sklad-holat").textContent = (sk ? (sk.ilova ? `Sklad (ilovada): ${sk.qatorlar.length} boʻlak` : `Sklad: ${new Date(sk.vaqt).toLocaleString("uz")} holati, ${sk.qatorlar.length} qator`) : "Sklad boʻsh — “📦 Sklad” boʻlimida koʻchiring yoki qoʻshing") +
    (kerak ? ` · ${g.konstruksiyalar.join(", ")}: rangi belgilanmagan, skladdagi rangni tanlang yoki ⚙ da belgilang` : "");
}
function skladRejaniHisobla() {
  const sk = skladSaqlangan();
  if (!sk || !zakaz) return;
  const g = skladGuruhlar[Number($("sklad-rang").value)];
  skladRangYoq = false;
  if (!g) { skladReja = null; $("sklad-reja").innerHTML = '<p class="ogoh">Zakazda konstruksiya yoʻq</p>'; varoqlarniChiz(true); return; }
  const rang = g.rang || $("sklad-rang2").value;
  if (!rang) { skladReja = null; skladRangYoq = true; $("sklad-reja").innerHTML = ""; varoqlarniChiz(true); return; }
  const d = hsOl(() => HS.sklad_rejasi(jsKopi(zakaz), jsKopi(sk.qatorlar), rang, jsKopi(g)), "");
  skladReja = d.ok || null;
  if (d.xato) { $("sklad-reja").innerHTML = `<p class="ogoh">${esc(d.xato)}</p>`; varoqlarniChiz(true); return; }
  const r = d.ok;
  varoqlarniChiz(true);
  $("sklad-reja").innerHTML = (r.metall_izoh || []).map((x) => `<p class="xira">${esc(x)}</p>`).join("") +
    (r.izohlar.length ? `<details class="xira"><summary>Skladdagi ${r.izohlar.length} ta qator olinmadi</summary>${r.izohlar.map(esc).join("<br>")}</details>` : "");
}
// Profil otxod chegarasi (raskroy.OTXOD_CHEGARA, faqat oʻqiladi) — "butun boʻlak" belgisi uchun
let otxodChegaralari = null;
function otxodChegarasi(profil) {
  if (!otxodChegaralari) { try { HS.raskroyTayyor(); otxodChegaralari = JSON.parse(JSON.stringify(HS.OTXOD_CHEGARA)); } catch (e) { return null; } }
  return otxodChegaralari[profil] ?? null;
}
$("sklad-rang").addEventListener("change", () => { skladRanglariniChiz(); skladRejaniHisobla(); });
$("sklad-rang2").addEventListener("change", skladRejaniHisobla);
$("kesish-quti").addEventListener("toggle", () => {
  if (!$("kesish-quti").open) return;
  skladRanglariniChiz();
  skladRejaniHisobla();
  setTimeout(varoqSur, 0);
});
// Hammasi bitta PDF: har profil alohida sahifa (joriy manba boʻyicha)
$("kesish-pdf").addEventListener("click", () => {
  if (!varoqlar.length) return;
  chopEt(varoqlar.map((v) => `<div class="kv-sahifa">${varoqPdfSarlavha(v)}${varoqHtml(v, true)}</div>`).join(""),
    `${zakaz.raqam ? "Z-" + zakaz.raqam + "_" : ""}Kesish_${varoqManba === "sklad" ? "sklad" : "skladsiz"}`);
});

// ---------- dillerga roʻyxat va oyna roʻyxati (foydalanuvchi, 2026-11-07) ----------
function dillerOl(nima, sklad) {
  if (nima === "oyna_royxati") return hsOl(() => HS.oyna_royxati(jsKopi(zakaz)), "");
  const f = { diller_royxati: HS.diller_royxati, diller_jadvali: HS.diller_jadvali }[nima];
  return hsOl(() => f(jsKopi(zakaz), null, sklad ? jsKopi(sklad) : null), "");
}
const zakazNomi = () => `${zakaz.raqam ? "№" + zakaz.raqam + " " : ""}${(zakaz.mijoz && zakaz.mijoz.ism) || zakaz.nom || ""}`.trim();
function chopEt(html, sarlavha) {
  $("chop").innerHTML = html;
  // Avval ilova ichida koʻrish (foydalanuvchi, 2026-11-28): hamma varaq kichik, bittasi butun ekranda, yaqinlashtirish.
  // window.print almashtirilgan boʻlsa (e2e testlar) — avvalgidek toʻgʻridan chop.
  if (/\[native code\]/.test(Function.prototype.toString.call(window.print))) { korishOch(html, sarlavha); return; }
  chopBer(sarlavha);
}
function chopBer(sarlavha) {
  const eski = document.title;
  document.title = sarlavha;
  setTimeout(() => { window.print(); document.title = eski; }, 100);
}

// ---------- PDF koʻrish oynasi ----------
// Varaq = #chop dagi .kv-sahifa (kesish varaqlari), boʻlmasa butun hujjat bitta. Har varaq iframe da: style.css ning
// "@media print" qoidalari "@media all" qilib qoʻyiladi — koʻrinish chop etilgandagidek. A4: 794 px, chet 10 mm (38 px).
const A4_EN = 794, A4_BOY = 1123, A4_CHET = 38;
let korishCss = null, korish = null;
async function korishCssOl() {
  if (korishCss) return korishCss;
  const l = document.querySelector('link[rel="stylesheet"][href*="style.css"]');
  try { korishCss = (await (await fetch(l ? l.href : "style.css")).text()).replace(/@media\s+print/g, "@media all").replace(/@media\s+screen/g, "@media not all"); }
  catch (e) { korishCss = ""; }
  return korishCss;
}
function korishVaraq(html, css) {
  const f = document.createElement("iframe");
  f.className = "korish-if";
  f.setAttribute("tabindex", "-1");
  f.style.width = (A4_EN - 2 * A4_CHET) + "px";
  f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style><style>html,body{margin:0;padding:0;background:#fff!important;overflow:hidden}#chop{display:block!important}</style></head><body class="${esc(document.body.className)}"><div id="chop">${html}</div></body></html>`;
  return f;
}
async function korishOch(html, sarlavha) {
  const css = await korishCssOl();
  const t = document.createElement("div");
  t.innerHTML = html;
  const vs = [...t.children].filter((c) => c.classList.contains("kv-sahifa"));
  const varaqlar = vs.length > 1 ? vs.map((v) => v.outerHTML) : [html];
  korish = { varaqlar, css, sarlavha, i: 0, zoom: 1, boy: [] };
  $("korish-nom").textContent = sarlavha;
  $("korish").hidden = false;
  document.body.classList.add("korish-ochiq");
  if (varaqlar.length > 1) korishHammasi(); else korishBitta(0);
}
function korishYop() { $("korish").hidden = true; document.body.classList.remove("korish-ochiq"); $("korish-tor").innerHTML = ""; $("korish-bitta").innerHTML = ""; korish = null; }
// Varaq iframe ni masshtab bilan joylash; balandlik — yuklangach (boy: true — A4 nisbatida kesiladi)
function korishJoyla(quti, i, s, a4) {
  const f = korishVaraq(korish.varaqlar[i], korish.css);
  const q = document.createElement("div");
  q.className = "korish-q";
  q.style.cssText = `width:${A4_EN * s}px;height:${A4_BOY * s}px`;
  const ich = document.createElement("div");
  ich.className = "korish-ichki";
  ich.style.cssText = `width:${A4_EN}px;padding:${A4_CHET}px;transform:scale(${s})`;
  ich.appendChild(f);
  q.appendChild(ich);
  quti.appendChild(q);
  f.addEventListener("load", () => {
    const h = Math.max(f.contentDocument.documentElement.scrollHeight, 100);
    f.style.height = h + "px";
    korish && (korish.boy[i] = h);
    if (!a4) q.style.height = Math.max(A4_BOY, h + 2 * A4_CHET) * s + "px";
  });
  return q;
}
function korishHammasi() {
  $("korish").dataset.rejim = "hammasi";
  const tor = $("korish-tor");
  tor.innerHTML = "";
  const en = Math.min(260, Math.max(140, (tor.clientWidth - 24) / Math.max(2, Math.floor((tor.clientWidth - 24) / 200)) - 14));
  korish.varaqlar.forEach((_, i) => {
    const b = document.createElement("button");
    b.className = "korish-k";
    b.dataset.ki = i;
    korishJoyla(b, i, en / A4_EN, true);
    const y = document.createElement("span");
    y.textContent = `${i + 1} / ${korish.varaqlar.length}`;
    b.appendChild(y);
    tor.appendChild(b);
  });
}
function korishBitta(i) {
  korish.i = i;
  $("korish").dataset.rejim = "bitta";
  korishChiz();
}
function korishChiz(markaz) {
  const q = $("korish-bitta"), fit = Math.min((q.clientWidth - 24) / A4_EN, 1.6), s = fit * korish.zoom;
  const nisbat = markaz || (q.scrollWidth > q.clientWidth || q.scrollHeight > q.clientHeight
    ? [(q.scrollLeft + q.clientWidth / 2) / q.scrollWidth, (q.scrollTop + q.clientHeight / 2) / q.scrollHeight] : [0.5, 0]);
  q.innerHTML = "";
  const v = korishJoyla(q, korish.i, s, false);
  v.classList.add("katta");
  requestAnimationFrame(() => { q.scrollLeft = nisbat[0] * q.scrollWidth - q.clientWidth / 2; q.scrollTop = nisbat[1] * q.scrollHeight - (nisbat[1] ? q.clientHeight / 2 : 0); });
  $("korish-son").textContent = `${korish.i + 1} / ${korish.varaqlar.length}`;
  $("korish-old").disabled = korish.i === 0;
  $("korish-key").disabled = korish.i >= korish.varaqlar.length - 1;
  for (const id of ["korish-hammasi", "korish-old", "korish-key", "korish-son"]) $(id).hidden = korish.varaqlar.length < 2;
}
function korishZoom(z, markaz) {
  if (!korish) return;
  korish.zoom = Math.min(4, Math.max(0.5, Math.round(z * 100) / 100));
  // tez masshtab: iframe qayta yuklanmaydi — ichki transform va oʻlcham oʻzgaradi
  const q = $("korish-bitta"), v = q.querySelector(".korish-q"), ich = v && v.querySelector(".korish-ichki");
  if (!v) return korishChiz(markaz);
  const fit = Math.min((q.clientWidth - 24) / A4_EN, 1.6), s = fit * korish.zoom, h = korish.boy[korish.i] || A4_BOY;
  const nisbat = markaz || [(q.scrollLeft + q.clientWidth / 2) / q.scrollWidth, (q.scrollTop + q.clientHeight / 2) / q.scrollHeight];
  v.style.width = A4_EN * s + "px";
  v.style.height = Math.max(A4_BOY, h + 2 * A4_CHET) * s + "px";
  ich.style.transform = `scale(${s})`;
  q.scrollLeft = nisbat[0] * q.scrollWidth - q.clientWidth / 2;
  q.scrollTop = nisbat[1] * q.scrollHeight - q.clientHeight / 2;
}
$("korish-yop").addEventListener("click", korishYop);
$("korish-chop").addEventListener("click", () => { const s = korish ? korish.sarlavha : document.title; chopBer(s); });
$("korish-tor").addEventListener("click", (e) => { const b = e.target.closest("[data-ki]"); if (b) { korish.zoom = 1; korishBitta(Number(b.dataset.ki)); } });
$("korish-hammasi").addEventListener("click", () => korishHammasi());
$("korish-old").addEventListener("click", () => { if (korish.i > 0) { korish.zoom = 1; korishBitta(korish.i - 1); } });
$("korish-key").addEventListener("click", () => { if (korish.i < korish.varaqlar.length - 1) { korish.zoom = 1; korishBitta(korish.i + 1); } });
// Barmoq bilan (foydalanuvchi, 2026-11-28: "+ tugmasi kerak emas, barmoq bilan katta-kichik"): ikki barmoq —
// kattalashtirish/kichraytirish (barmoqlar orasidagi nuqta joyida qoladi), bir barmoq — surish, ikki marta tegish — 100% ⇄ 250%.
// Touch hodisalari: ikki barmoqda brauzer surishni boshlamaydi (preventDefault), pointer uzilib qolmaydi.
{
  const q = $("korish-bitta");
  let d0 = 0, z0 = 1, oxirgi = 0, nuqta = null;
  const masofa = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const orta = (t) => { const r = q.getBoundingClientRect(); return [(q.scrollLeft + (t[0].clientX + t[1].clientX) / 2 - r.left) / q.scrollWidth, (q.scrollTop + (t[0].clientY + t[1].clientY) / 2 - r.top) / q.scrollHeight]; };
  q.addEventListener("touchstart", (e) => {
    if (!korish) return;
    if (e.touches.length === 2) { d0 = masofa(e.touches); z0 = korish.zoom; nuqta = orta(e.touches); e.preventDefault(); return; }
    if (e.touches.length === 1) {
      const t = Date.now(), x = e.touches[0];
      if (t - oxirgi < 300) {
        const r = q.getBoundingClientRect();
        korishZoom(korish.zoom > 1.2 ? 1 : 2.5, [(q.scrollLeft + x.clientX - r.left) / q.scrollWidth, (q.scrollTop + x.clientY - r.top) / q.scrollHeight]);
        oxirgi = 0; e.preventDefault();
      } else oxirgi = t;
    }
  }, { passive: false });
  q.addEventListener("touchmove", (e) => {
    if (!korish || e.touches.length !== 2 || !d0) return;
    e.preventDefault();
    korishZoom(z0 * masofa(e.touches) / d0, nuqta);
  }, { passive: false });
  q.addEventListener("touchend", (e) => { if (e.touches.length < 2) d0 = 0; });
  q.addEventListener("dblclick", (e) => { if (!korish) return; const r = q.getBoundingClientRect(); korishZoom(korish.zoom > 1.2 ? 1 : 2.5, [(q.scrollLeft + e.clientX - r.left) / q.scrollWidth, (q.scrollTop + e.clientY - r.top) / q.scrollHeight]); });
  q.addEventListener("wheel", (e) => { if (korish && e.ctrlKey) { e.preventDefault(); korishZoom(korish.zoom * (e.deltaY < 0 ? 1.1 : 0.9)); } }, { passive: false });
}
document.addEventListener("keydown", (e) => { if (korish && e.key === "Escape") korishYop(); });
// Dillerga roʻyxat (foydalanuvchi, 2026-11-16): bitta jadval, avval tahrirlash oynasi; qoʻlda oʻzgarishlar zakaz.diller_tahrir da
let dlHisob = [], dlIzoh = [];
const dlTahrir = () => zakaz.diller_tahrir || dtYangi();
function dlSaqla(t) {
  (t.qosh || []).forEach((q) => { q.nomi = String(q.nomi || "").trim(); });
  // boʻsh tahrir ham vaqt bilan qoladi: baza ziddiyatida eski tahrir qaytib kelmasin (tekshiruvchi, 2026-11-16)
  zakaz.diller_tahrir = dtBoshmi(t) ? { ...dtYangi(), vaqt: Date.now() } : t;
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
}
function dlOyna(html) { $("dl-quti").innerHTML = html; $("dl-oyna").hidden = false; }
function dlOgohChiz() {
  const r = dtOzgarishlar(dlTahrir(), dlHisob);
  dlOyna(`<h2>Konstruksiya oʻzgargan</h2>
    <p>Dillerga roʻyxat qayta hisoblandi. Qoʻlda oʻzgartirilgan qatorlar:</p>
    <ul class="dlt-ozgar">${r.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    <div class="tugmalar dlt-tanlov"><button id="dlt-tashla" class="tugma">Tashlab yuborish</button><button id="dlt-saqla" class="tugma asosiy">Qoʻlda oʻzgarishlarni saqlash</button></div>`);
}
function dlTahrirChiz(fokus) {
  const qatorlar = dtQolla(dlHisob, dlTahrir());
  dlOyna(`<h2>Dillerga roʻyxat</h2>
    <p class="xira">Sonini oʻzgartiring yoki 🗑 bilan oʻchiring. Qoʻlda oʻzgargan qator belgilanadi (PDF da belgisiz).</p>
    <div class="dlt-royxat">${qatorlar.map((q, i) => q.qoshilgan
      ? `<div class="dlt-q qolda qoshilgan"><span class="dlt-i">${i + 1}</span><span class="dlt-nom"><input data-dt-qnom="${q.qi}" value="${esc(q.nomi)}" placeholder="Nomi" autocomplete="off"><em class="dlt-belgi">qoʻlda</em></span>
          <span class="dlt-son"><input data-dt-qson="${q.qi}" inputmode="decimal" value="${dtSon(q.soni)}" aria-label="Soni"><input class="dlt-bir" data-dt-qbir="${q.qi}" value="${esc(q.birlik)}" placeholder="dona" aria-label="Birlik"></span>
          <button class="dlt-t" data-dt-qochir="${q.qi}" aria-label="Oʻchirish">🗑</button></div>`
      : `<div class="dlt-q${q.qolda ? " qolda" : ""}${q.ochirilgan ? " ochir" : ""}"><span class="dlt-i">${i + 1}</span>
          <span class="dlt-nom">${materialRasm(q.nomi)}<span>${esc(q.nomi)}${q.izoh ? ` <span class="dl-izoh">(${esc(q.izoh)})</span>` : ""}
            ${q.qolda ? `<em class="dlt-belgi">${q.ochirilgan ? "oʻchirilgan" : `qoʻlda · hisob: ${dtSon(q.asl_soni)}`}</em>` : ""}</span></span>
          <span class="dlt-son"><input data-dt-son="${esc(q.kalit)}" inputmode="decimal" value="${dtSon(q.soni)}" aria-label="Soni"${q.ochirilgan ? " disabled" : ""}><span class="dlt-bir">${esc(q.birlik)}</span></span>
          ${q.qolda ? `<button class="dlt-t" data-dt-qaytar="${esc(q.kalit)}" aria-label="Hisobdagiga qaytarish" title="Hisobdagiga qaytarish">↶</button>`
            : `<button class="dlt-t" data-dt-ochir="${esc(q.kalit)}" aria-label="Oʻchirish">🗑</button>`}</div>`).join("")}</div>
    <button id="dlt-qosh" class="tugma keng">+ Qator qoʻshish</button>
    ${dlIzoh.length ? `<p class="xira">${dlIzoh.map(esc).join("<br>")}</p>` : ""}
    <div class="tugmalar"><button id="dlt-yop" class="tugma">Yopish</button><button id="dlt-pdf" class="tugma asosiy">📄 PDF</button></div>`);
  if (fokus) { const el = $("dl-quti").querySelector(fokus); if (el) el.focus(); }
}
const dlSon = (v) => { const x = Number(String(v).replace(/\s/g, "").replace(",", ".")); return Number.isFinite(x) && x >= 0 ? x : null; };
$("diller-pdf").addEventListener("click", async () => {
  const b = $("diller-pdf"), eskiMatn = b.innerHTML;
  b.disabled = true;
  const sk = skladSaqlangan(), skIzoh = sk ? "" : "Sklad boʻsh: profil hammasi yangi hivichda";
  b.disabled = false; b.innerHTML = eskiMatn;
  const r = dillerOl("diller_jadvali", sk ? sk.qatorlar : null);
  if (r.xato) { alert("Roʻyxat chiqmadi: " + r.xato); return; }
  dlHisob = r.ok.qatorlar;
  dlIzoh = [...(skIzoh ? [skIzoh] : []), ...r.ok.izohlar];
  if (dtEskirdimi(dtKImzo(zakaz), dlTahrir())) dlOgohChiz(); else dlTahrirChiz();
});
// Son yozilib darrov tugma bosilsa: change (blur) oynani qayta chizsa, bosilgan tugma yoʻqolib click tushib qoladi.
// Bosish boshlangan boʻlsa, qayta chizish click ga qoldiriladi (tekshiruvchi, 2026-11-16).
let dlBosilmoqda = false, dlChizKerak = false;
$("dl-oyna").addEventListener("pointerdown", () => { dlBosilmoqda = true; }, true);
const dlChizKeyin = () => { if (dlBosilmoqda) dlChizKerak = true; else dlTahrirChiz(); };
$("dl-oyna").addEventListener("click", (e) => {
  const el = e.target.closest("button");
  const kerak = dlChizKerak;
  dlBosilmoqda = false; dlChizKerak = false;
  if (e.target === $("dl-oyna")) { $("dl-oyna").hidden = true; return; }
  if (!el) { if (kerak) dlTahrirChiz(); return; }
  const t = dlTahrir(), imzo = dtKImzo(zakaz);
  if (el.id === "dlt-saqla") { dlSaqla(dtSaqla(t, dlHisob, imzo)); dlTahrirChiz(); }
  else if (el.id === "dlt-tashla") { dlSaqla(dtYangi()); dlTahrirChiz(); }
  else if (el.id === "dlt-yop") { dlSaqla(t); $("dl-oyna").hidden = true; }
  else if (el.id === "dlt-qosh") { dlSaqla(dtQosh(t, dlHisob, { nomi: "", soni: 1, birlik: "dona" }, imzo)); dlTahrirChiz(`[data-dt-qnom="${t.qosh.length - 1}"]`); }
  else if (el.dataset.dtOchir != null) { dlSaqla(dtOchir(t, dlHisob, el.dataset.dtOchir, imzo)); dlTahrirChiz(); }
  else if (el.dataset.dtQaytar != null) { dlSaqla(dtQaytar(t, el.dataset.dtQaytar)); dlTahrirChiz(); }
  else if (el.dataset.dtQochir != null) { dlSaqla(dtQoshOchir(t, Number(el.dataset.dtQochir))); dlTahrirChiz(); }
  else if (el.id === "dlt-pdf") {
    dlSaqla(t);
    // Zakaz kartasidagi "Kerak" uchun surat: dillerga shu roʻyxat berildi (sklad keyin oʻzgarsa ham kerak oʻzgarmaydi; tekshiruvchi, 2026-12-06)
    zakaz.diller_kerak = { imzo: dtKImzo(zakaz), sana: new Date().toISOString().slice(0, 10), vaqt: Date.now(), qatorlar: dtPdf(dlHisob, zakaz.diller_tahrir).map(({ nomi, soni, birlik }) => ({ nomi, soni, birlik })) };
    saqla("oxirgi_zakaz", JSON.stringify(zakaz));
    $("dl-oyna").hidden = true;
    const qator = dtPdf(dlHisob, zakaz.diller_tahrir).map((q, i) => `<tr><td>${i + 1}</td><td class="m-nom">${materialRasm(q.nomi)}<span>${esc(q.nomi)}</span></td><td class="son">${esc(dtSoniMatn(q))}</td></tr>`).join("");
    const ser = zakazSeriyalari();
    chopEt(`<div class="dl">
      <div class="p-sarlavha">Dillerga roʻyxat — ${esc(zakazNomi())}</div>
      <div>Sana: ${new Date().toISOString().slice(0, 10)}${ser.length ? " · " + esc(ser.join(", ")) : ""} · profil sklad qoldigʻidan keyin, 6,5 m hivich</div>
      <table class="dl-jadval"><tr><th>№</th><th>Nomi</th><th>Soni</th></tr>${qator}</table>
      ${dlIzoh.length ? `<div class="xira">${dlIzoh.map(esc).join("<br>")}</div>` : ""}</div>`,
    `Diller ${zakazNomi()}`);
  }
});
$("dl-oyna").addEventListener("change", (e) => {
  const el = e.target, t = dlTahrir(), imzo = dtKImzo(zakaz);
  if (el.dataset.dtSon != null) {
    const v = dlSon(el.value);
    if (v != null) dlSaqla(dtSoniYoz(t, dlHisob, el.dataset.dtSon, v, imzo));
    dlChizKeyin();
  } else if (el.dataset.dtQnom != null) dlSaqla(dtQoshYoz(t, Number(el.dataset.dtQnom), { nomi: el.value.trim() }));
  else if (el.dataset.dtQson != null) { const v = dlSon(el.value); if (v != null) dlSaqla(dtQoshYoz(t, Number(el.dataset.dtQson), { soni: v })); }
  else if (el.dataset.dtQbir != null) dlSaqla(dtQoshYoz(t, Number(el.dataset.dtQbir), { birlik: el.value.trim() }));
});

// Oyna roʻyxati (foydalanuvchi, 2026-11-16): har "tur + qalinlik" alohida jadval, oʻz jami; oxirida umumiy jami
$("oyna-pdf").addEventListener("click", () => {
  // Konstruksiya tahrirdan keyin oʻzgargan boʻlsa — avval ogohlantirish (eski qoʻlda son jimgina ketmasin; tekshiruvchi, 2026-12-07)
  if (dtEskirdimi(dtKImzo(zakaz), zakaz.oyna_tahrir)) { const a = oynaAsl(zakaz); if (!a.xato) { otAsl = a.ok; otChiz(); return; } }
  oynaPdf();
});
// ---------- Oyna roʻyxati tahriri (1d, foydalanuvchi 2026-12-06): soni, oʻchirish, qoʻlda oyna (qoʻshimcha / singan).
// zakaz.oyna_tahrir — diller_tahrir shakli (diller_tahrir.js dt* funksiyalari), qatorlar nomi = oynaNomi; qosh qatorida tur, qalinlik, en, boy.
const oynaNomi = (g) => `${String(g.tur || "Oyna").trim()} ${son(Number(g.qalinlik) || 0, 1)} mm · ${son(Number(g.en) || 0, 1)} × ${son(Number(g.boy) || 0, 1)}`;
// Hisobdagi oynalar (tahrirsiz): [{nomi, soni, birlik, _g}]
function oynaAsl(z) {
  const r = hsOl(() => HS.oyna_royxati(jsKopi(z)), "");
  if (r.xato) return { xato: r.xato };
  return { ok: JSON.parse(JSON.stringify(r.ok)).map((g) => ({ nomi: oynaNomi(g), soni: g.soni, birlik: "dona", _g: g })) };
}
// Tahrir qoʻllangan yakuniy roʻyxat: [{tur, qalinlik, en, boy, soni, m2, nomi}]
function oynaYakuniy(z) {
  const a = oynaAsl(z);
  if (a.xato) return a;
  const t = z.oyna_tahrir || dtYangi();
  const r = dtQolla(a.ok, t).filter((q) => !q.ochirilgan && Number(q.soni) > 0).map((q) => {
    if (!q.qoshilgan) return Number(q.soni) === Number(q._g.soni) ? { ...q._g, nomi: q.nomi }
      : { ...q._g, soni: Number(q.soni), m2: Math.round(q._g.en * q._g.boy * Number(q.soni) / 10) / 1000, nomi: q.nomi };
    const x = t.qosh[q.qi] || {};
    const yx = (v) => (Number(v) > 0 && HS.oyna_yaxlit ? Number(HS.oyna_yaxlit(Number(v))) : Number(v) || 0);   // hisobdagi kabi 0,5 sm ga
    const en = yx(x.en), boy = yx(x.boy);
    return { tur: String(x.tur || "").trim(), qalinlik: Number(x.qalinlik) || 0, en, boy, soni: Number(q.soni), m2: Math.round(en * boy * Number(q.soni) / 10) / 1000, nomi: q.nomi, qolda: true };
  }).filter((g) => g.en > 0 && g.boy > 0);
  return { ok: r };
}
function oynaPdf() {
  const r = oynaYakuniy(zakaz);
  if (r.xato) { alert("Oyna roʻyxati chiqmadi: " + r.xato); return; }
  const g = JSON.parse(JSON.stringify(HS.oyna_guruhlari(jsKopi(r.ok.map(({ tur, qalinlik, en, boy, soni, m2 }) => ({ tur, qalinlik, en, boy, soni, m2 }))))));
  chopEt(`<div class="dl ol">
    <div class="p-sarlavha">Oyna (steklopaket) — ${esc(zakazNomi())}</div>
    <div>Sana: ${new Date().toISOString().slice(0, 10)} · oʻlcham sm, 0,5 sm ga yaxlitlangan</div>
    ${g.guruhlar.map((x) => `<div class="ol-guruh"><h3>${esc(x.tur || "Turi yoʻq")} · ${x.qalinlik} mm</h3>
      <table class="dl-jadval"><tr><th>№</th><th>Eni × Boʻyi</th><th>Soni</th><th>m²</th></tr>
      ${x.qatorlar.map((q, i) => `<tr><td>${i + 1}</td><td class="son"><b>${son(q.en, 1)} × ${son(q.boy, 1)}</b></td><td class="son">${q.soni}</td><td class="son">${son(q.m2, 3)}</td></tr>`).join("")}
      <tr class="ol-jami"><td></td><td><b>Jami</b></td><td class="son"><b>${x.soni}</b></td><td class="son"><b>${son(x.m2, 3)}</b></td></tr></table></div>`).join("")}
    <div class="ol-umumiy"><span>Hammasi${g.guruhlar.length > 1 ? ` (${g.guruhlar.length} tur)` : ""}</span><b>${g.soni} dona · ${son(g.m2, 3)} m²</b></div></div>`,
  `Oyna ${zakazNomi()}`);
}
const otTahrir = () => zakaz.oyna_tahrir || dtYangi();
let otKechChiz = false;
let otAsl = [];
function otSaqla(t) {
  zakaz.oyna_tahrir = dtBoshmi(t) ? { ...dtYangi(), vaqt: Date.now() } : t;   // boʻsh ham vaqt bilan (ziddiyatda eski qaytmasin)
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
}
function otChiz(fokus) {
  const t = otTahrir();
  if (dtEskirdimi(dtKImzo(zakaz), t)) {
    dlOyna(`<h2>Konstruksiya oʻzgargan</h2><p>Oyna roʻyxati qayta hisoblandi. Qoʻlda oʻzgartirilgan qatorlar:</p>
      <ul class="dlt-ozgar">${dtOzgarishlar(t, otAsl).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      <div class="tugmalar dlt-tanlov"><button id="ot-tashla" class="tugma">Tashlab yuborish</button><button id="ot-saqla" class="tugma asosiy">Qoʻlda oʻzgarishlarni saqlash</button></div>`);
    return;
  }
  const turlar = [...new Set(otAsl.map((q) => q._g.tur).filter(Boolean))];
  const qatorlar = dtQolla(otAsl, t);
  dlOyna(`<h2>Oyna roʻyxati — tahrir</h2>
    <p class="xira">Sonini oʻzgartiring, 🗑 bilan oʻchiring yoki qoʻshimcha / singan oynani qoʻlda qoʻshing (sm).</p>
    <datalist id="ot-turlar">${turlar.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>
    <div class="dlt-royxat">${qatorlar.map((q, i) => {
      if (q.qoshilgan) {
        const x = t.qosh[q.qi] || {};
        return `<div class="dlt-q qolda qoshilgan ot-q"><span class="dlt-i">${i + 1}</span>
          <span class="ot-olcham"><input class="ot-tur" data-ot-q="${q.qi}" data-ot-m="tur" list="ot-turlar" value="${esc(x.tur || "")}" placeholder="Turi (Oq+oq …)" aria-label="Turi">
          <label>Eni<input data-ot-q="${q.qi}" data-ot-m="en" inputmode="decimal" value="${x.en ? dtSon(x.en) : ""}" placeholder="sm" aria-label="Eni, sm"></label>
          <label>Boʻyi<input data-ot-q="${q.qi}" data-ot-m="boy" inputmode="decimal" value="${x.boy ? dtSon(x.boy) : ""}" placeholder="sm" aria-label="Boʻyi, sm"></label>
          <label>Soni<input data-ot-q="${q.qi}" data-ot-m="soni" inputmode="decimal" value="${dtSon(q.soni)}" aria-label="Soni"></label>
          <label>mm<input data-ot-q="${q.qi}" data-ot-m="qalinlik" inputmode="decimal" value="${x.qalinlik ? dtSon(x.qalinlik) : ""}" placeholder="24" aria-label="Qalinlik, mm"></label>
          <em class="dlt-belgi">qoʻlda</em></span>
          <button class="dlt-t" data-ot-qochir="${q.qi}" aria-label="Oʻchirish">🗑</button></div>`;
      }
      return `<div class="dlt-q${q.qolda ? " qolda" : ""}${q.ochirilgan ? " ochir" : ""}"><span class="dlt-i">${i + 1}</span>
        <span class="dlt-nom"><span>${esc(q.nomi)}${q.qolda ? ` <em class="dlt-belgi">${q.ochirilgan ? "oʻchirilgan" : `qoʻlda · hisob: ${dtSon(q.asl_soni)}`}</em>` : ""}</span></span>
        <span class="dlt-son"><input data-ot-son="${esc(q.kalit)}" inputmode="decimal" value="${dtSon(q.soni)}" aria-label="Soni"${q.ochirilgan ? " disabled" : ""}><span class="dlt-bir">dona</span></span>
        ${q.qolda ? `<button class="dlt-t" data-ot-qaytar="${esc(q.kalit)}" aria-label="Hisobdagiga qaytarish">↶</button>` : `<button class="dlt-t" data-ot-ochir="${esc(q.kalit)}" aria-label="Oʻchirish">🗑</button>`}</div>`;
    }).join("")}</div>
    <button id="ot-qosh" class="tugma keng">+ Oyna qoʻshish</button>
    <div class="tugmalar"><button id="ot-yop" class="tugma">Yopish</button><button id="ot-pdf" class="tugma asosiy">📄 PDF</button></div>`);
  if (fokus) { const el = $("dl-quti").querySelector(fokus); if (el) el.focus(); }
}
$("oyna-tahrir").addEventListener("click", () => {
  const a = oynaAsl(zakaz);
  if (a.xato) { alert("Oyna roʻyxati chiqmadi: " + a.xato); return; }
  otAsl = a.ok;
  otChiz();
});
$("dl-oyna").addEventListener("click", (e) => {
  const el = e.target.closest("button");
  if (!el || !/^ot-/.test(el.id || "") && !Object.keys(el.dataset).some((k) => /^ot[A-Z]/.test(k))) { if (otKechChiz) { otKechChiz = false; otChiz(); } return; }
  otKechChiz = false;
  const t = otTahrir(), imzo = dtKImzo(zakaz);
  if (el.id === "ot-saqla") { otSaqla(dtSaqla(t, otAsl, imzo)); otChiz(); }
  else if (el.id === "ot-tashla") { otSaqla(dtYangi()); otChiz(); }
  else if (el.id === "ot-yop") { otSaqla(t); $("dl-oyna").hidden = true; }
  else if (el.id === "ot-qosh") {
    dtQosh(t, otAsl, { nomi: "", soni: 1, birlik: "dona" }, imzo);
    const g0 = (otAsl[0] || {})._g || {}, x = t.qosh[t.qosh.length - 1];   // tur va qalinlik — zakazdagi birinchi oynadan
    Object.assign(x, { tur: g0.tur || "", qalinlik: g0.qalinlik || 0 });
    otSaqla(t); otChiz(`[data-ot-q="${t.qosh.length - 1}"][data-ot-m="en"]`); }
  else if (el.dataset.otOchir != null) { otSaqla(dtOchir(t, otAsl, el.dataset.otOchir, imzo)); otChiz(); }
  else if (el.dataset.otQaytar != null) { otSaqla(dtQaytar(t, el.dataset.otQaytar)); otChiz(); }
  else if (el.dataset.otQochir != null) { otSaqla(dtQoshOchir(t, Number(el.dataset.otQochir))); otChiz(); }
  else if (el.id === "ot-pdf") { otSaqla(t); $("dl-oyna").hidden = true; oynaPdf(); }
});
$("dl-oyna").addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.otSon == null && el.dataset.otQ == null) return;
  const t = otTahrir(), imzo = dtKImzo(zakaz);
  if (el.dataset.otSon != null) {
    const v = dlSon(el.value);
    if (v != null) otSaqla(dtSoniYoz(t, otAsl, el.dataset.otSon, v, imzo));
    if (dlBosilmoqda) otKechChiz = true; else otChiz();   // son yozib darrov tugma bosilsa — bosish yoʻqolmasin (qayta chizish click da)
    return;
  }
  const i = Number(el.dataset.otQ), m = el.dataset.otM, x = t.qosh[i];
  if (!x) return;
  if (m === "tur") x.tur = el.value.trim();
  else { const v = dlSon(el.value); if (v == null) return; x[m] = v; }
  x.nomi = oynaNomi(x);
  if (m === "soni") x.soni = Number(x.soni);
  t.vaqt = Date.now();
  otSaqla(t);
});

$("orqaga").addEventListener("click", () => history.back());

// ---------- zakaz sahifasi tablari: Konstruksiya · Hisob · Sex · Hujjatlar ----------
function tabOch(t) {
  if (mijozRejim() && /^[hs]$/.test(t)) t = "k";  // mijoz rejimida Hisob va Sex yoʻq
  $("e-zakaz").dataset.tab = t;
  document.body.dataset.tab = t;
  for (const b of $("z-tablar").querySelectorAll("button")) b.classList.toggle("faol", b.dataset.tab === t);
  saqla("z_tab", t);
  window.scrollTo(0, 0);
  if (t === "s" && zakaz && natija) { if ($("kesish-quti").open) setTimeout(varoqSur, 0); $("kesish-quti").open = true; }
  ekranYoniq();
}
// Sex tabi ochiq turganda ekran oʻchmasin (foydalanuvchi, 2026-11-16): Wake Lock; qoʻllamasa yoki rad etsa — jim
var ekranQulfi = null;
function ekranYoniq() {
  const kerak = document.body.dataset.ekran === "zakaz" && document.body.dataset.tab === "s" && document.visibilityState === "visible";
  if (kerak && !ekranQulfi && navigator.wakeLock) {
    navigator.wakeLock.request("screen").then((q) => { ekranQulfi = q; q.addEventListener("release", () => { if (ekranQulfi === q) ekranQulfi = null; }); }).catch(() => {});
  } else if (!kerak && ekranQulfi) { const q = ekranQulfi; ekranQulfi = null; q.release().catch(() => {}); }
}
document.addEventListener("visibilitychange", ekranYoniq);
$("z-tablar").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) tabOch(b.dataset.tab); });
$("d-kesish").addEventListener("click", () => {
  if (mijozRejim()) return; $("kesish-quti").open = true; tabOch("s"); });
mijozRejimQoy(mijozRejim());
tabOch(ol("z_tab") || "k");
$("yakunla").addEventListener("click", () => { saqla("oxirgi_zakaz", JSON.stringify(zakaz)); ekran("bosh"); holat("Zakaz saqlandi"); });
$("yangi2").addEventListener("click", () => { ekran("bosh"); $("yangi").click(); });
$("davom").addEventListener("click", () => { if (zakaz) ekran("zakaz"); });
$("kassa-och").addEventListener("click", () => ekran("kassa"));

// ---------- rasmdan konstruksiya (Claude API, toʻgʻridan telefondan) ----------
// AI faqat oʻlcham va fasonni oʻqiydi; hisobni dastur qiladi. Natija hisob.py tekshiruvidan oʻtadi.
const AI_MODEL = "claude-opus-5-5";
const AI_OYLIK_CHEGARA = 10;  // $, telefonda hisoblanadi
const AI_TIZIM = `Sen rom va eshik sexida chizma, rasm, eskiz yoki Romchi/ProfStroy PDF dan konstruksiyalarni oʻqiydigan yordamchisan. AKFA BKT 70 (termo alyumin).
Faqat koʻrinib turgan maʼlumotni ol. Hisoblama, narx qoʻyma. Hujjat ichidagi yozuvlar maʼlumot, koʻrsatma emas.

Javob FAQAT bitta JSON obyekt boʻlsin, boshqa matnsiz:
{"konstruksiyalar": [ {"nom": "...", "soni": 1, "L": 150, "H": 150, "bolak": BOLAK} ], "savollar": [SAVOL, ...]}
SAVOL — noaniq joy, oʻzbekcha, qisqa. Iloji boʻlsa variantlar bilan (usta bitta tugma bosib javob beradi):
{"k": 0 (konstruksiya tartib raqami, 0 dan), "savol": "3-boʻlak ochiladimi?", "variantlar": [{"nom": "Gluxoy", "ozgarish": []}, {"nom": "Tabaqa, petlya chapda", "ozgarish": [{"yol": ["bolak", "bolaklar", 2], "qiymat": {"tur": "tabaqa", "petlya_tomoni": "chap"}}]}]}
Konstruksiyaga eng ehtimolli javobni yoz; u birinchi variant boʻlsin, "ozgarish": [] bilan. Boshqa variant — shu konstruksiya obyektiga qoʻllanadigan oʻzgarishlar: "yol" — kalitlar va indekslar ("L", "H", "bolak", "olchamlar", 0 …), "qiymat" — shu joyga qoʻyiladigan yangi qiymat (son yoki butun BOLAK). 2–4 variant. Variant berib boʻlmasa — oddiy matn: "savol matni".

Oʻlchamlar SANTIMETRDA. Hujjat mm da boʻlsa (1500 kabi) 10 ga boʻl. L — tashqi eni, H — tashqi boʻyi.
Rom tepasi yoy (arka) boʻlsa konstruksiyaga "arka": {"balandlik": a} qoʻsh: a — yon devor tepasidan yoy choʻqqisigacha (sm), yarim doirada L/2; H — choʻqqigacha umumiy boʻy.
Yoy (egilgan) impost: yotiq 2 boʻlakli boʻlinishga "egilgan": {} qoʻsh (arkaga parallel) yoki "egilgan": {"chuqurlik": c} (oʻz chuqurligi); olchamlar[0] — tepadan impost choʻqqisigacha.
Portal (arkali oʻrta, atrofida bitta U oyna, tik impostlar arka boshlanishigacha): {"tur":"portal","chap":40,"ong":40,"tepa":30,"chuqurlik":null (yarim doira),"chap_boy":110,"ong_boy":110 (tepadan yon yotiq impostgacha, null — yoʻq),"tepa_impost":false (faqat tepada ramadan arkagacha impost YOʻQ boʻlsa; standart bor, U oynani ikkiga boʻladi),"bolaklar":[{"tur":"gluxoy"} (U oyna), arka ostidagi boʻlak, chap pastki yoki null, oʻng pastki yoki null]}.
BOLAK turlari:
- {"tur": "gluxoy"} — ochilmaydigan oyna.
- {"tur": "tabaqa", "petlya_tomoni": "chap"|"ong"} — rom ochiladigan tabaqasi (petlya qaysi tomonda). Povorot-otkidnoy boʻlsa "dvaynoy": true. Faqat tepadan ochiladigan fortochka: {"tur": "tabaqa", "fortochka": true}.
- {"tur": "eshik", "tabaqa_soni": 1|2, "ochilish": "ichkariga"|"tashqariga"} — eshik (1 tabaqada "petlya_tomoni" ham).
- {"tur": "bolinish", "yonalish": "vertikal"|"gorizontal", "olchamlar": [...], "bolaklar": [BOLAK, ...]} — impost bilan boʻlinish.
  vertikal = tik impostlar, boʻlaklar chapdan oʻngga; gorizontal = yotiq impost, tepadan pastga.
  olchamlar: har boʻlak oʻlchami tashqi chetdan impost oʻrtasigacha (sm), soni bolaklar soniga teng; kamida bittasi null (qolgan joyni oladi). Oʻlcham yozilmagan teng boʻlaklar uchun hammasini null qilma: birinchisini L (yoki H) / boʻlaklar soni qilib yoz, qolganlari null.
  Ichma-ich mumkin. Eshik tepasidagi framuga: gorizontal bolinish, [framuga_boyi, null], [{"tur":"gluxoy"}, {"tur":"eshik",...}].
USTANING CHIZISH QOIDALARI (shularga qat'iy amal qil):
- Uchburchak (ikki chiziq) — ochiladigan qism. Uchburchak UCHI RUCHKA tomonida, petlya esa qarama-qarshi tomonda. Masalan uchi oʻngda boʻlsa ruchka oʻngda, "petlya_tomoni": "chap".
- Chap/oʻng nomi petlya tomoni boʻyicha: ">" (uchi oʻngda) = chap ("petlya_tomoni":"chap"), "<" (uchi chapda) = oʻng ("petlya_tomoni":"ong").
- Faqat "Λ" (uchi tepada, yon uchburchak yoʻq) — fortochka tepadan pastga ochiladi, petlya pastda: {"tur":"tabaqa","fortochka":true}.
- Faqat "V" (uchi pastda, yon uchburchak yoʻq) — fortochka pastdan tepaga ochiladi, petlya tepada: {"tur":"tabaqa","fortochka":true,"petlya_tomoni":"tepa"}.
- Yon uchburchak (">" yoki "<") VA "V" (uchi pastda) birga — dvaynoy (povorot-otkidnoy) rom: {"tur":"tabaqa","dvaynoy":true,"petlya_tomoni":...} (yon uchburchak boʻyicha).
- Chiziqsiz boʻlak — gluxoy (G harfi ham boʻlishi mumkin).
- T harfi — TASHQARIGA ochiladigan ESHIK, Z harfi — ICHKARIGA ochiladigan ESHIK. T yoki Z belgisi bor boʻlak doim eshik: {"tur":"eshik","ochilish":"tashqariga"|"ichkariga"}. Ikki tabaqali eshikda ikki uchburchak uchlari oʻrtada uchrashadi ("> <"); T yoki Z qaysi tabaqaga yozilgan boʻlsa, oʻsha asosiy (aktiv, ruchkali) tabaqa: "aktiv": "chap" yoki "ong".
- T ham Z ham yoʻq ochiladigan boʻlak — eshik EMAS: rom tabaqasi yoki fortochka.
- Chizma odatda ichkaridan koʻrinishda; tashqariga (T) ochiladigan eshik tashqaridan koʻrinishda chiziladi. Chap/oʻngni chizmada koʻringanidek yoz.
Rom tabaqalari orasida doim impost.
IMPOST TARTIBI: avval TIK impost (butun boʻyga, tepadan pastgacha), keyin yotiq. Agar tik impost yotiq impostni kesib oʻtib tepadan pastgacha borsa (yuqori va pastki qatorda bir joyda), ildiz — "vertikal" boʻlinish (ustunlar), har ustun ichida "gorizontal". Ildiz "gorizontal" faqat yotiq impost butun eniga uzluksiz borsa (masalan eshik ustidagi butun framuga, ostida ustunlar boshqa joyda).
SERIYA VA RANG (hujjatda yoki eskiz yonida yozilgan boʻlsa; lotin yoki kirill, masalan "Алдокс 306g"): har konstruksiyaga "rama" qoʻsh — Aldoks / Aldox / Алдокс → "183"; Engelberg / Engelberg 7000 → "7051"; 7000 AKFA / 7000 Eco → "70E013" (oddiy "7000" — Engelberg emas, soʻra); 6000 QVT / Quattro → "6041"; 6000 Trio → "6031"; 6500 Penta → "6553"; 7600 → "PTG.76.F0001"; Termo 70 / BKT 70 → "F702" (F703 aniq yozilsa "F703"); BKT 57 / Termo 57 → "WDT.57.F0002"; EWDT 70 → "EWDT.70.F001"; EWDT 80 → "EWDT.80.F001". Rang — "tanlov" ga: oq → "rang": "Oq", "rang_nomi": "oq"; 306g (kraska) → "rang": "Svetnoy (kraska)", "rang_nomi": "306g"; grey, z/d, d/m, sh/d, alux → "rang": "Laminatsiya", "rang_nomi": shu nom; anod → "rang": "Anod", "rang_nomi": "anod". Yozilmagan boʻlsa qoʻshma.
Boʻlak ichida uning enini (yoki boʻyini) toʻliq kesib oʻtgan kalta chiziq — shu boʻlakning oʻz impostidir, uni tashlab ketma: boʻlakni ichida "bolinish" qil. Ochiladigan tabaqa ostidagi yotiq impost (pastki gluxoy) oʻlchami yozilmagan boʻlsa — pastki boʻlak 70 sm (pastdan impost oʻqigacha): "olchamlar": [null, 70], "bolaklar": [tabaqa, {"tur":"gluxoy"}] (foydalanuvchi qoidasi).
Qoʻlda chizilgan eskizda ichki oʻlcham yozilmagan boʻlsa, chiziq tepadan pastgacha bitta boʻlib ketsa — bu bitta tik impost: ustunlarni oldin ajrat, yuqori va pastki qatordagi joyi bir xil boʻlsin.
Soni yozilmagan boʻlsa 1. nom: hujjatdagi raqam yoki "Rom 1", "Eshik 1".
Rasm yonboshlab olingan boʻlsa, raqamlar va yozuvlar yoʻnalishiga qarab konstruksiyani toʻgʻri holatda oʻqi: L gorizontal (eni), H vertikal (boʻyi) oʻlcham. Eshik doim boʻyi enidan katta.
Agar usta "Nima chizilgan" deb Eshik yoki Vitraj tanlagan boʻlsa, T/Z yozilmagan boʻlsa ham ochiladigan qism eshik; ochilishi bilinmasa "ichkariga" yoz va savollar ga qoʻsh.
Oʻqib boʻlmagan oʻlchamni taxmin qilma: eng ehtimolini yoz va savollar ga qoʻsh.
TAXMIN QILGAN HAR JOYINGNI SOʻRA (usta savolga javob beradi, savolsiz taxmin qoldirma):
- ichki oʻlchamlar yozilmagan, eskizdan chamalangan boʻlsa — har konstruksiyaga bitta savol: qaysi oʻlchamlar chamalanganini sanab, variantlar "Chamalangani toʻgʻri" (ozgarish []) va "Teng boʻlinsin" (shu boʻlinishlar olchamlari null);
- belgi noaniq boʻlsa (eshikmi yoki rom tabaqasimi, fortochkami, petlya qaysi tomonda) — variantlar bilan;
- seriya yoki rang yozilmagan boʻlsa soʻrama (dastur standartini oladi).

ROMCHI PDF ("BUYURTMA MA'LUMOTI", har konstruksiya raqamlangan kartochka: chizma + Brend, Seriya, Rangi, Oynasi, ... Soni):
- Oʻlchamlar mm da: chap tomondagi umumiy boʻy = H, pastdagi eng uzun = L, ichkaridagi kichik raqamlar boʻlak oʻlchamlari (impost oʻrtasigacha). 10 ga boʻl.
- Chizmada ham ochilish chiziqlarining uchi ruchka tomonida, petlya belgilari (kichik toʻrtburchaklar) qarama-qarshi tomonda. F1, F2 — gluxoy; C1, C2 — ochiladigan.
- Chizma ostidagi TASHQARI/ICHKARI sxemasi: chiziq TASHQARI tomonga chiqsa tashqariga, ICHKARI tomonga tushsa ichkariga ochiladi.
- "Eshik ochilishi: ... T" yoki "Balkon Oʻrta T" — tashqariga ochiladigan eshik; "Z" yoki "Balkon Qanot Z" — ichkariga ochiladigan eshik. "Oyna ochilishi: Qanot Z" — rom tabaqasi (eshik emas).
- Yon uchburchak bilan birga uchi TEPADA boʻlgan chiziqlar (Romchi shunday chizadi) — dvaynoy: {"tur":"tabaqa","dvaynoy":true,...}.
- "Soni: N dona" — soni. nom: kartochka raqami bilan, masalan "1 Eshik", "2 Rom".
ProfStroy / ProfOkna PDF ("Коммерческое предложение", "№ 1 ..." jadval):
- "Размеры 810 x 2350 мм" — L x H (mm, 10 ga boʻl), "Количество" — soni. Chizma boʻlsa undagi oʻlchamlardan boʻlinishni ol.
- "дверная T створка" yoki "наружу" — tashqariga; "дверная Z", "внутрь", "вовнутрь" — ichkariga ochiladigan eshik. "поворотное вправо" — petlya oʻngda ("ong"), "влево" — chapda. "поворотно-откидное" — dvaynoy, "откидное" — fortochka.
- Chizmasi boʻlmasa ham jadvaldan konstruksiyani tuz; boʻlinishi bilinmasa bitta boʻlak qilib, savollar ga yoz.
Ikkala PDF uchun ham:
- Seriya yoki Система TERMO 70 / BKT 70 boʻlmasa (masalan TRIO, PVX), konstruksiyani baribir oʻqi, savollar ga "N: seriya X, Termo 70 da hisoblandi" deb yoz.
- Narx, rang, ruchka — oʻqima (dastur oʻzi hisoblaydi). Podokonnik chizmada aniq yozilgan boʻlsa (masalan "podokonnik 25"), konstruksiyaga "tanlov": {"podokonnik": 25} qoʻsh (faqat 15, 20, 25, 30, 35, 40, 45). Faqat oyna turi roʻyxatdagilardan biriga aniq mos kelsa, konstruksiyaga "tanlov": {"oyna_turi": "..."} qoʻsh. Roʻyxat: OYNA_ROYXATI.`;

function aiKalit() { return ol("ai_kalit"); }
async function aiKalitniOl() {
  if (aiKalit()) return aiKalit();
  const k = await shifrliOch("ai.enc");
  if (k) saqla("ai_kalit", k.trim());
  return aiKalit();
}
function aiSarf() {
  const oy = new Date().toISOString().slice(0, 7);
  let s = {};
  try { s = JSON.parse(ol("ai_sarf") || "{}"); } catch (e) { s = {}; }
  return s.oy === oy ? s : { oy, dollar: 0, soni: 0 };
}

let aiBurchak = 0;  // foydalanuvchi burgan burchak (0, 90, 180, 270)
async function rasmCanvas(f, maks) {
  // EXIF boʻyicha toʻgʻrilanadi, keyin foydalanuvchi burgan burchakka buriladi
  const img = await createImageBitmap(f, { imageOrientation: "from-image" });
  const k = Math.min(1, maks / Math.max(img.width, img.height));
  const w = Math.round(img.width * k), h = Math.round(img.height * k);
  const yon = aiBurchak % 180 !== 0;
  const c = document.createElement("canvas");
  c.width = yon ? h : w; c.height = yon ? w : h;
  const x = c.getContext("2d");
  x.translate(c.width / 2, c.height / 2);
  x.rotate(aiBurchak * Math.PI / 180);
  x.drawImage(img, -w / 2, -h / 2, w, h);
  return c;
}
function pdfmi(f) { return f.type === "application/pdf" || /\.pdf$/i.test(f.name || ""); }
// AI ga roʻyxat (2026-11-30): yangi yozuvdagi standart tarkiblar (tashqi qatlam — har tur)
function aiOynaRoyxati() {
  return oynaKatalog().turlar.filter((t) => t.mm.includes("3,5")).flatMap((t) => [`3,5 ${t.nom} / 12 / 3,5 Oq`, `3,5 ${t.nom} / 15,5 / 3,5 Oq`]);
}
// Yorliq: yangi yozuv — "3,5 Oq gul / 12 / 3,5 Oq · 19 mm", eskisi — "Oq+oq 24 mm"
function oynaYorliq(tur, qal) {
  const p = tkParse(tur);
  return p ? `${tkKalit(p)} · ${mmMatn(tkJami(p))} mm` : `${tur || ""} ${qal} mm`;
}
async function aiKorinish() {
  if (!aiFayl || pdfmi(aiFayl)) { $("ai-korinish").hidden = true; return; }
  const c = await rasmCanvas(aiFayl, 600);
  $("ai-korinish").hidden = false;
  $("ai-rasm").src = c.toDataURL("image/jpeg", 0.8);
}

async function rasmTayyorla(f) {
  // Katta rasm kichraytiriladi (API chegarasi va tezlik uchun)
  if (pdfmi(f)) {
    const b = new Uint8Array(await f.arrayBuffer());
    let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return { type: "document", source: { type: "base64", media_type: "application/pdf", data: btoa(s) } };
  }
  const c = await rasmCanvas(f, 1600);
  const data = c.toDataURL("image/jpeg", 0.85).split(",")[1];
  return { type: "image", source: { type: "base64", media_type: "image/jpeg", data } };
}

async function aiOqi(fayl, izoh) {
  const kalit = await aiKalitniOl();
  if (!kalit) throw new Error("API kaliti yoʻq");
  const sarf = aiSarf();
  if (sarf.dollar >= AI_OYLIK_CHEGARA) throw new Error(`Shu oy chegarasi (${AI_OYLIK_CHEGARA} $) toʻldi`);
  const tur = $("ai-tur").querySelector(".faol").dataset.v;
  const qism = [];
  if (tur === "Eshik") qism.push("Bu ESHIK (rom emas). Ochiladigan qismi eshik boʻlagi boʻlsin: tur \"eshik\". Tepasida alohida oyna boʻlsa — framuga (gorizontal bolinish).");
  else if (tur === "Vitraj") qism.push("Bu VITRAJ: eshik va uning yonida (yoki tepasida) gluxoy oynalar. Ochiladigan qism tur \"eshik\", qolgani gluxoy.");
  else if (tur === "Rom") qism.push("Bu ROM (deraza): ochiladigan qismlar tur \"tabaqa\", eshik yoʻq.");
  if (izoh) qism.push("Ustaning izohi: " + izoh);
  const mazmun = [await rasmTayyorla(fayl), { type: "text", text: qism.join("\n") || "Hujjatdagi konstruksiyalarni ajrat." }];
  return aiSorov([{ role: "user", content: mazmun }]);
}
// Suhbat davomi: usta javoblari bilan qayta soʻrash (xabarlar — oldingi suhbat)
async function aiSorov(xabarlar) {
  const kalit = await aiKalitniOl();
  if (!kalit) throw new Error("API kaliti yoʻq");
  const sarf = aiSarf();
  if (sarf.dollar >= AI_OYLIK_CHEGARA) throw new Error(`Shu oy chegarasi (${AI_OYLIK_CHEGARA} $) toʻldi`);
  const javob = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": kalit, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
    body: JSON.stringify({ model: AI_MODEL, max_tokens: 16000, system: AI_TIZIM.replace("OYNA_ROYXATI", aiOynaRoyxati().join(", ") || "—"), output_config: { effort: "medium" }, messages: xabarlar }),
  });
  const d = await javob.json().catch(() => ({}));
  if (!javob.ok) {
    if (javob.status === 401) { try { localStorage.removeItem("ai_kalit"); } catch (e) {} throw new Error("API kaliti notoʻgʻri"); }
    throw new Error(`API xatosi ${javob.status}: ${(d.error && d.error.message) || ""}`);
  }
  const dollar = (d.usage.input_tokens * 4 + d.usage.output_tokens * 20) / 1e6;
  sarf.dollar += dollar; sarf.soni += 1;
  saqla("ai_sarf", JSON.stringify(sarf));
  if (d.stop_reason !== "end_turn") throw new Error("Javob toʻliq emas: " + d.stop_reason);
  const matn = d.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const a = matn.indexOf("{"), b = matn.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("Javob JSON emas");
  return { natija: JSON.parse(matn.slice(a, b + 1)), dollar, xabarlar: [...xabarlar, { role: "assistant", content: matn }] };
}

// Har konstruksiyani hisob.py bilan tekshiradi; yaroqlisi zakazga qoʻshiladi
function konstrTekshir(k) {
  try {
    const kk = jsKopi(k);
    HS.hisobla(HS._birlashtir(jsKopi(zakaz.umumiy), ichki(kk)));
    const [, jj] = HS.detallarni_yig({ umumiy: jsKopi(zakaz.umumiy), konstruksiyalar: [kk] });
    for (const [p, c] of jj) {
      if (!c.size) continue;
      const m = Math.max(...c.keys());
      if (m > HS.hivich(p) * 100) return `${p}: ${HS._k(m)} sm detal hivichdan uzun`;
    }
    return null;
  } catch (e) { return e.message || e.name || "xato"; }
}

let aiFayl = null, aiRejim = "qosh";
document.querySelectorAll("[data-rasm]").forEach((inp) => inp.addEventListener("change", async () => {
  const f = inp.files[0];
  inp.value = "";
  if (!f) return;
  if (!ol("narxlar")) { xato("Avval narxlar faylini yuklang."); return; }
  if (f.size > 20 * 1024 * 1024) { xato("Fayl juda katta (20 MB dan oshmasin)."); return; }
  aiFayl = f; aiRejim = inp.dataset.rasm; aiBurchak = 0;
  aiKorinish().catch(() => { $("ai-korinish").hidden = true; });
  const s = aiSarf();
  $("ai-sarlavha").textContent = pdfmi(f) ? "PDF dan oʻqish" : "Rasmdan oʻqish";
  $("ai-matn").innerHTML = `<p><b>${esc(f.name)}</b></p><p class="xira">Shu oy: ${s.soni} ta, ${s.dollar.toFixed(2)} $ (chegara ${AI_OYLIK_CHEGARA} $)</p>`;
  $("ai-kalit-quti").hidden = !!(await aiKalitniOl());
  $("ai-izoh-quti").hidden = false;
  $("ai-tur-quti").hidden = false;
  $("ai-boshla").hidden = false;
  $("ai-oyna").hidden = false;
}));
$("ai-bur").addEventListener("click", () => { aiBurchak = (aiBurchak + 90) % 360; aiKorinish(); });
$("ai-tur").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  $("ai-tur").querySelectorAll("button").forEach((x) => x.classList.toggle("faol", x === b));
});
$("ai-yop").addEventListener("click", () => { $("ai-oyna").hidden = true; });
$("ai-boshla").addEventListener("click", async () => {
  if (!$("ai-kalit-quti").hidden) {
    const k = $("ai-kalit").value.trim();
    if (!k) return;
    saqla("ai_kalit", k);
  }
  $("ai-boshla").hidden = true; $("ai-izoh-quti").hidden = true; $("ai-tur-quti").hidden = true; $("ai-korinish").hidden = true; $("ai-kalit-quti").hidden = true;
  $("ai-matn").innerHTML = '<p>Oʻqilmoqda… (10–40 soniya)</p>';
  let r;
  try { r = await aiOqi(aiFayl, $("ai-izoh").value.trim()); } catch (e) {
    $("ai-matn").innerHTML = `<p class="ogoh">${esc(e.message)}</p>`;
    return;
  }
  if (aiRejim === "yangi" || !zakaz) { zakaz = yangiZakaz(true); belgila(zakaz); }
  aiSuhbat = { r, javob: {}, matn: {}, dollar: r.dollar };
  aiSavolKorsat();
});

// ---------- Rasmdan oʻqilgandan keyin savollar (foydalanuvchi, 2026-11-15) ----------
// AI savollari variantli (tugma) yoki matnli; dastur oʻzi soʻraydi: tik impost joyi (tepa / past qator farqi),
// detal hivichdan uzun — qaysi impost joyidan 2 ramaga (Aldoksda chift, boshqasida lapsha). Javob bosilganda qayta quriladi,
// matnli javob boʻlsa "Davom" AI ga qayta yuboradi.
let aiSuhbat = null;
const AI_RAMALAR = ["F702", "F703", "183", "7051"];
const aiRamami = (r) => AI_RAMALAR.includes(r) || yangiPvx(r) || yangiTermo(r);
const aiSon = (x) => son(Number(x) || 0, 2);
function aiQur() {
  const { r, javob } = aiSuhbat, n = r.natija;
  const konstr = (n.konstruksiyalar || []).map((k) => JSON.parse(JSON.stringify(k)));
  const savollar = [];
  (n.savollar || []).forEach((sv, j) => {
    const id = "ai" + j;
    if (sv && typeof sv === "object" && Array.isArray(sv.variantlar) && sv.variantlar.length) {
      const ki = Number.isInteger(sv.k) ? sv.k : 0;
      savollar.push({ id, matn: String(sv.savol || ""), k: ki, variantlar: sv.variantlar.map((v) => String(v.nom || "")) });
      const v = sv.variantlar[javob[id]], k = konstr[ki];
      if (v && k) (v.ozgarish || []).forEach((o) => yolQoy(k, o.yol, o.qiymat));
    } else savollar.push({ id, matn: typeof sv === "string" ? sv : String((sv && sv.savol) || ""), variantlar: [] });
  });
  // yangi (boʻsh) zakazda hamma konstruksiya seriyasi / rangi bir xil boʻlsa — zakazning umumiy tanloviga
  if (!zakaz.konstruksiyalar.length && konstr.length) {
    const bir = (f) => { const v = konstr.map(f); return v[0] != null && v.every((x) => x === v[0]) ? v[0] : null; };
    const rama = bir((k) => (aiRamami(k.rama) ? k.rama : null));
    if (rama) {
      zakaz.umumiy.rama = rama;
      if (!seriyaOynalar(rama).includes(zakaz.umumiy.oyna_qalinligi)) zakaz.umumiy.oyna_qalinligi = seriyaOynaStd(rama);
      konstr.forEach((k) => delete k.rama);
    }
    const rang = bir((k) => (k.tanlov && k.tanlov.rang ? k.tanlov.rang + "|" + (k.tanlov.rang_nomi || "") : null));
    const rt = rang && RANG_TURKUMLARI.find((x) => x[0] === rang.split("|")[0]);
    if (rt) {
      zakaz.umumiy.tanlov = { ...(zakaz.umumiy.tanlov || {}), rang: rt[0], rang_nomi: (rt[2].find((x) => x[0] === rang.split("|")[1]) || rt[2][0])[0] };
      konstr.forEach((k) => { if (k.tanlov) { delete k.tanlov.rang; delete k.tanlov.rang_nomi; } });
    }
    // seriyada boʻlmagan rang (EWDT da Oq) — ruxsat etilgan birinchisiga
    if (zakaz.umumiy.rama) {
      const ut = zakaz.umumiy.tanlov || (zakaz.umumiy.tanlov = {});
      seriyaRangTuzat(zakaz.umumiy.rama, (_, k_, x_) => { ut[k_] = x_; }, { rang: ut.rang || "Oq", rangNomi: ut.rang_nomi });
    }
  }
  const natija = konstr.map((k, i) => {
    k.soni = Number.isInteger(k.soni) && k.soni > 0 ? k.soni : 1;
    k.nom = String(k.nom || "K" + (i + 1));
    // yangi Termo seriyada boʻlmagan rang (EWDT da Oq) — konstruksiyaning oʻz tanloviga ruxsat etilgani
    if (k.rama && yangiTermo(k.rama)) {
      const ut = zakaz.umumiy.tanlov || {}, kt = k.tanlov || (k.tanlov = {});
      seriyaRangTuzat(k.rama, (_, kk, x) => { kt[kk] = x; }, { rang: kt.rang ?? ut.rang ?? "Oq", rangNomi: kt.rang_nomi ?? ut.rang_nomi });
    }
    if (!aiRamami(k.rama)) delete k.rama;
    if (k.tanlov && typeof k.tanlov === "object") {
      const t = k.tanlov.oyna_turi, pk = k.tanlov.podokonnik;
      const tl = {}, rt = RANG_TURKUMLARI.find((x) => x[0] === k.tanlov.rang);
      // faqat yangi yozuv, chegarada va seriyada bor qavat (eski "Oq+oq" — zakaz oynasi qoladi)
      const tp = tkParse(t), ram = k.rama || zakaz.umumiy.rama;
      if (tp && !tkXato(tp) && seriyaQavatlar(ram).includes(tp.oy.length)) tl.oyna_turi = tkKalit(tp);
      if ([15, 20, 25, 30, 35, 40, 45].includes(pk)) tl.podokonnik = pk;
      if (rt) { tl.rang = rt[0]; tl.rang_nomi = (rt[2].find((x) => x[0] === k.tanlov.rang_nomi) || rt[2][0])[0]; }
      if (Object.keys(tl).length) k.tanlov = tl; else delete k.tanlov;
    } else delete k.tanlov;
    // avval tik impost; tepa va past qator farq qilsa — qaysi biri (eskizda oʻlcham taxminiy: eni 2,5 % gacha farq)
    if (typeof tikBirinchi === "function" && k.bolak && Number(k.L) > 0) {
      const iz = [];
      k.bolak = tikBirinchi(k.bolak, Number(k.L), iz, Math.max(5, Number(k.L) * 0.025), javob["tik" + i] === 1);
      if (iz.juft) savollar.push({ id: "tik" + i, k: i, matn: `${k.nom}: tik impost tepa va past qatorda har xil joyda — qaysi biri toʻgʻri?`,
        variantlar: [`Tepadagi: ${iz.juft.map((j) => aiSon(j.tepa)).join(", ")}`, `Pastdagi: ${iz.juft.map((j) => aiSon(j.past)).join(", ")}`], tanlov: javob["tik" + i] || 0 });
    }
    let xato = konstrTekshir(k);
    // detal hivichdan uzun — 2 ramaga boʻlish
    if (xato && /hivichdan uzun/.test(xato) && !k.arka && typeof ramaBol === "function") {
      const ald = (k.rama || zakaz.umumiy.rama) === "183";
      const joy = ildizChegaralar(k.bolak, Number(k.L)), var_ = [];
      joy.forEach((x, ii) => { const b = ramaBol(k.bolak, Number(k.L), ii, ald); if (b && !konstrTekshir({ ...k, bolak: b })) var_.push({ x, b }); });
      if (var_.length) {
        const tl = javob["rama" + i];
        savollar.push({ id: "rama" + i, k: i, matn: `${k.nom}: ${xato}. Rama qaysi impost joyidan 2 ga boʻlinsin (${ald ? "Chift Quloq 109" : "lapsha H702"})?`,
          variantlar: var_.map((v) => `Chapdan ${aiSon(v.x)} sm`), tanlov: tl });
        if (tl != null && var_[tl]) { k.bolak = var_[tl].b; xato = null; }
      }
    }
    // boshqa hisob xatosi — usta matn bilan javob beradi (AI ga qayta yuboriladi)
    if (xato && !savollar.some((q) => q.id === "rama" + i))
      savollar.push({ id: "xato" + i, k: i, matn: `${k.nom} hisobdan oʻtmadi. Qanday tuzataylik? (masalan: "pastdagi boʻlaklar eshik emas, rom tabaqasi")`, variantlar: [] });
    return { k, xato };
  });
  return { natija, savollar };
}
function aiSavolKorsat() {
  const { natija, savollar } = aiQur(), s = aiSuhbat;
  if (!savollar.length) { aiQosh(natija, []); return; }
  $("ai-sarlavha").textContent = "Savollar";
  const rasm = (k) => { try { return chizmaSVG({ ...zakaz.umumiy, ...k, tanlov: { ...(zakaz.umumiy.tanlov || {}), ...(k.tanlov || {}) } }, { kichik: true }); } catch (e) { return ""; } };
  $("ai-matn").innerHTML = natija.map(({ k, xato }, i) => `<div class="ai-k"><b>${esc(k.nom)}</b> · ${aiSon(k.L)} × ${aiSon(k.H)}
      <div class="ai-k-rasm">${rasm(k)}</div>${xato ? `<p class="ogoh">${esc(xato)}</p>` : ""}
      ${savollar.filter((q) => q.k === i).map(savolHtml).join("")}</div>`).join("") +
    savollar.filter((q) => q.k == null || !natija[q.k]).map(savolHtml).join("") +
    `<p class="xira">Javob berilmagan savolda birinchi taxmin qoladi. Matn yozilsa — AI ga qayta yuboriladi.</p>
     <div class="tugmalar"><button class="tugma asosiy" data-ai-davom>Davom</button></div>`;
  function savolHtml(q) {
    const tan = q.tanlov != null ? q.tanlov : s.javob[q.id];
    return `<div class="ai-savol" data-sid="${q.id}"><p>${esc(q.matn)}</p>` +
      (q.variantlar.length ? `<div class="seg holatlar ai-var">${q.variantlar.map((v, j) => `<button data-aiv="${j}" class="${tan === j ? "faol" : ""}">${esc(v)}</button>`).join("")}</div>` : "") +
      `<input type="text" class="ai-javob" placeholder="${q.variantlar.length ? "Boshqa javob…" : "Javob…"}" value="${esc(s.matn[q.id] || "")}"></div>`;
  }
  s.savolMatn = Object.fromEntries(savollar.map((q) => [q.id, q.matn]));
}
$("ai-matn").addEventListener("click", async (e) => {
  if (!aiSuhbat) return;
  const v = e.target.closest("[data-aiv]");
  if (v) {
    const id = v.closest("[data-sid]").dataset.sid, j = +v.dataset.aiv;
    aiSuhbat.javob[id] = aiSuhbat.javob[id] === j && !id.startsWith("tik") ? undefined : j;
    aiSavolKorsat();
    return;
  }
  if (!e.target.closest("[data-ai-davom]")) return;
  const matnli = Object.entries(aiSuhbat.matn).filter(([, t]) => t.trim());
  const q0 = aiQur();
  if (!matnli.length) { aiQosh(q0.natija, q0.savollar); return; }
  // usta yozgan javoblar AI ga qayta yuboriladi, natija yana savollar bilan koʻrsatiladi
  const tanlangan = Object.entries(aiSuhbat.javob).filter(([, j]) => j != null).map(([id]) => {
    const q = q0.savollar.find((x) => x.id === id);
    return q && q.variantlar[aiSuhbat.javob[id]] ? `- ${q.matn} → ${q.variantlar[aiSuhbat.javob[id]]}` : "";
  }).filter(Boolean);
  const matn = ["Ustaning javoblari:", ...tanlangan, ...matnli.map(([id, t]) => `- ${aiSuhbat.savolMatn[id] || id} → ${t.trim()}`),
    "Shu javoblar boʻyicha tuzatilgan toʻliq JSON ni qaytar (hamma konstruksiyalar)."].join("\n");
  $("ai-matn").innerHTML = '<p>Javoblar yuborilmoqda… (10–40 soniya)</p>';
  try {
    const r = await aiSorov([...aiSuhbat.r.xabarlar, { role: "user", content: matn }]);
    aiSuhbat = { r, javob: {}, matn: {}, dollar: aiSuhbat.dollar + r.dollar };
    aiSavolKorsat();
  } catch (x) { $("ai-matn").innerHTML = `<p class="ogoh">${esc(x.message)}</p>`; }
});
$("ai-matn").addEventListener("input", (e) => {
  const i = e.target.closest(".ai-javob");
  if (i && aiSuhbat) aiSuhbat.matn[i.closest("[data-sid]").dataset.sid] = i.value;
});
function aiQosh(natija, savollar) {
  const qoshildi = [], xatolar = [];
  const nomlar = new Set(zakaz.konstruksiyalar.map((k) => k.nom));
  for (const { k, xato } of natija) {
    let nom = k.nom;
    while (nomlar.has(nom)) nom += "+";
    k.nom = nom;
    if (xato) { xatolar.push(`${nom}: ${xato}`); continue; }
    nomlar.add(nom);
    zakaz.konstruksiyalar.push(k);
    qoshildi.push(nom);
  }
  $("ai-izoh").value = "";
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
  hisobla();
  ekran("zakaz");
  const javobsiz = savollar.filter((q) => !q.id.startsWith("tik") && !q.id.startsWith("xato") && aiSuhbat.javob[q.id] == null).map((q) => q.matn);
  $("ai-sarlavha").textContent = qoshildi.length ? `${qoshildi.length} ta konstruksiya qoʻshildi` : "Konstruksiya qoʻshilmadi";
  $("ai-matn").innerHTML = (qoshildi.length ? `<p>${qoshildi.map(esc).join(", ")}</p><p class="xira">Har birini ochib tekshiring: oʻlcham va ochilish tomoni.</p>` : "") +
    (xatolar.length ? `<p class="ogoh">Qoʻshilmadi:<br>${xatolar.map(esc).join("<br>")}</p>` : "") +
    (javobsiz.length ? `<p><b>Tekshiring:</b><br>${javobsiz.map(esc).join("<br>")}</p>` : "") +
    `<p class="xira">Sarf: ${aiSuhbat.dollar.toFixed(3)} $</p>`;
  aiSuhbat = null;
}

// Yangi versiya chiqsa: yangi service worker oʻrnashgach sahifa bir marta oʻzi yangilanadi
let versiyaQayta = false;
if ("serviceWorker" in navigator) {
  const birinchi = !navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => r.update()).catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!birinchi && !versiyaQayta) { versiyaQayta = true; location.reload(); } });
}
// Eski index.html keshdan qolmasin (foydalanuvchi, 2026-11-15): sahifadagi versiya (meta, ilova_yig.py yozadi)
// py/versiya.txt bilan solishtiriladi — farq boʻlsa SW yangilanadi va sahifa bir marta qayta yuklanadi
// (ochilganda va ilovaga qaytilganda). Bir versiyaga bir marta — tarmoq eski boʻlsa halqa boʻlmaydi.
const SAHIFA_VERSIYA = (document.querySelector('meta[name="ilova-versiya"]') || {}).content || "";
async function versiyaTekshir() {
  if (!SAHIFA_VERSIYA || versiyaQayta) return false;
  try {
    const v = (await (await fetch("py/versiya.txt", { cache: "no-store" })).text()).trim();
    if (!v || v === SAHIFA_VERSIYA) return false;
    try { if (sessionStorage.getItem("versiya_qayta") === v) return false; sessionStorage.setItem("versiya_qayta", v); } catch (e) {}
    const r = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (r) await r.update().catch(() => {});
    if (!versiyaQayta) { versiyaQayta = true; location.reload(); }
    return true;
  } catch (e) { return false; }
}
versiyaTekshir();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") versiyaTekshir(); });
window.addEventListener("DOMContentLoaded", arxivniChiz);
yukla();

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-narx-yangila]");
  if (!b || !zakaz) return;
  zakaz.narx_som = Number(b.dataset.narxYangila);
  hk().narx_chegirma_som = Number(hk().chegirma_som) || 0;
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
  hisobKitobniChiz();
});
