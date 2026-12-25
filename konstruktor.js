// 2D konstruktor (Romchi uslubida): tepada asboblar, asbobni tanlab boʻlakka bosiladi,
// oʻlcham chiziqlari rasm atrofida, raqamga bosib oʻzgartiriladi. Natija — zakaz JSON (hisob.py formati).
// Daraxt: bolak = gluxoy | tabaqa (dvaynoy) | eshik | bolinish (yonalish, olchamlar, bolaklar).
// Faqat chizish uchun kalitlar: petlya_tomoni, aktiv (hisobga taʼsir qilmaydi).
"use strict";

const ESHIK_RUCHKA = ["Komfort dver ruchka", "Stublina 1177", "Stublina 1177 (Uz)", "Ruchka Dver (1076.92.28) (Qora)"];
const ZAMOKLAR = ["Zamok Dver (3147) (Otvetka) (Tr)", "TERMO Zamok Dvernoy GIESSE", "Stublina Serbia"];
const PETLYALAR = ["(A8060) 2SK TERMO Petlya (Tr)", "(A8060) 2SK TERMO Petlya (Uz)"];  // A9211.3 — rom petlyasi, eshikka emas

const nusxa = (x) => JSON.parse(JSON.stringify(x));
let tahrir = null;      // tahrirlanayotgan konstruksiya (nusxa)
let tahrirIndeks = -1;  // zakazdagi oʻrni, yangi boʻlsa -1
let tanlanganImpost = null;  // "yoʻl|i" — tanlangan impost yoki lapsha (🗑 bilan olinadi)
let tanlangan = "";     // tanlangan boʻlak yoʻli: "" ildiz, "1.0" ...
// Foydalanuvchi oʻzi bosib belgilagan boʻlak (avtomatik tanlov emas) — faqat shunda oʻngda uning ustuni alohida
// yotiq oʻlcham qatori boʻladi, aks holda bir xil ustunlar birga suriladi (foydalanuvchi, 2026-12-05)
let qoldaTanlangan = null;
let bolim = "impost";   // asboblar boʻlimi
let asbob = null;       // tanlangan asbob yoki null (tanlash rejimi)
let eshikOchilish = "ichkariga";
// Konstruksiyadagi hamma eshik (ochilishi ⚙ dagi eshik profilidan: Balkon Qanot — ichkariga, Balkon Oʻrta — tashqariga)
// Konstruksiyada nima bor (foydalanuvchi, 2026-11-28: tanlovlar konstruksiyaga qarab — furnitura ochiladigan tabaqa
// qoʻshilsa, fortochka tanlovi fortochka boʻlsa, ruchka ochiladigan boʻlsa, impost soedineli impost boʻlsa chiqadi)
function tarkib(n, t = { tabaqa: false, fortochka: false, impost: false }) {
  if (!n) return t;
  if (n.tur === "tabaqa") { if (n.fortochka) t.fortochka = true; else t.tabaqa = true; }
  if (n.tur === "bolinish" || n.tabaqa_impost) t.impost = true;
  for (const c of n.bolaklar || []) tarkib(c, t);
  return t;
}
function eshiklar(n, r = []) {
  if (!n) return r;
  if (n.tur === "eshik") r.push(n);
  for (const c of n.bolaklar || []) eshiklar(c, r);
  return r;
}
// Avtomatik nom (foydalanuvchi, 2026-11-09): eshik + yonida rom/oyna — Vitraj, eshik — Eshik,
// hamma boʻlak fortochka — Fortochka, qolgani — Rom. Eshik ustidagi framuga eshikligicha qoladi.
function konstruksiyaTuri(k) {
  const barg = [];
  let vitraj = k.tur === "lapshali";
  const yur = (n) => {
    if (!n) return false;
    if (!n.bolaklar) { barg.push(n); return n.tur === "eshik"; }
    const bor = n.bolaklar.map(yur);
    if (n.tur === "bolinish" && n.yonalish === "vertikal" && bor.some(Boolean) && !bor.every(Boolean)) vitraj = true;
    return bor.some(Boolean);
  };
  const eshik = yur(k.bolak);
  if (eshik) return vitraj ? "Vitraj" : "Eshik";
  if (barg.length && barg.every((b) => b.tur === "tabaqa" && b.fortochka)) return "Fortochka";
  return "Rom";
}
function avtoNom(k, boshqalar) {
  const tur = konstruksiyaTuri(k);
  const eski = String(k.nom || "");
  if ((eski === tur || /^\d+$/.test(eski.slice(tur.length + 1)) && eski.startsWith(tur + " ")) && !boshqalar.includes(eski)) return eski;
  if (!boshqalar.includes(tur)) return tur;
  let i = 2;
  while (boshqalar.includes(tur + " " + i)) i++;
  return tur + " " + i;
}
function joriyOchilish(k) { const e = eshiklar(k && k.bolak)[0]; return e ? e.ochilish : (k && k.tur === "lapshali" ? "tashqariga" : eshikOchilish); }
let orqaga = [], oldinga = [];
let oldindanTaymer = null;

const LAMBRI = "Lambri", LAMBRI_ENI = 10;  // hisob.LAMBRI, tasma eni sm
// Alyumin lambri 114 (foydalanuvchi, 2026-11-23): hisob.LAMBRI_ALU, tasma 8 sm
const LAMBRI_ALU = "Lambri alyumin", LAMBRI_ALU_ENI = 8;
// Yotiq lambri (foydalanuvchi, 2026-11-23): hisob.LAMBRI_YOTIQ, LAMBRI_ALU_YOTIQ — tasmalar eniga
const LAMBRI_YOTIQ = "Lambri yotiq", LAMBRI_ALU_YOTIQ = "Lambri alyumin yotiq";
// oyna_turi → [tasma eni, yotiq, yorliq]; tabaqa ichi tugmasi shu tartibda aylanadi
const LAMBRI_TUR = {
  [LAMBRI]: [LAMBRI_ENI, false, "Lambri PVX"], [LAMBRI_YOTIQ]: [LAMBRI_ENI, true, "Lambri PVX yotiq"],
  [LAMBRI_ALU]: [LAMBRI_ALU_ENI, false, "Lambri alyumin"], [LAMBRI_ALU_YOTIQ]: [LAMBRI_ALU_ENI, true, "Lambri alyumin yotiq"],
};
const lambrimi = (x) => Object.prototype.hasOwnProperty.call(LAMBRI_TUR, x || "");
function oynaTurlari() {
  // Katalogda yashirilgan turlar tanlovda chiqmaydi (eski zakazda qolgani narxi bilan hisoblanadi)
  try { const n = JSON.parse(ol("narxlar")), y = new Set(n.oyna_yashirin || []); return Object.keys(n.steklopaket_som || {}).filter((t) => !y.has(t)); } catch (e) { return ["Oq+oq"]; }
}

// ---------- Oyna tarkibi tanlovchisi (foydalanuvchi, 2026-11-30; ProfOkna uslubi) ----------
// Yozuv tashqaridan ichkariga: "3,5 Oq gul / 12 / 3,5 Oq" (hisob.oyna_tarkibi). Turlar va qalinliklar — Oynalar boʻlimidan.
const OYNA_CHEGARA = { 2: [18.5, 25], 3: [29, 32] };
const BUTIL_STD = ["6", "9", "10,5", "12", "13", "14", "15,5", "20", "22"];
const mmSon = (s) => Number(String(s).replace(",", "."));
const mmMatn = (x) => String(Number(x)).replace(".", ",");  // hisob._mm kabi: ortiqcha nolsiz, yaxlitlashsiz
const yangiOyna = (t) => /^\s*\d/.test(t || "");
function tkParse(t) {
  if (!yangiOyna(t)) return null;
  const q = String(t).split("/").map((s) => s.trim().replace(/\s+/g, " "));
  if (q.length % 2 === 0 || q.length > 5) return null;
  const oy = [], bt = [];
  for (let i = 0; i < q.length; i++) {
    if (i % 2) { const b = q[i].match(/^(\d+(?:[.,]\d+)?)\s*(?:mm)?$/); if (!b) return null; bt.push(mmMatn(mmSon(b[1]))); continue; }
    const m = q[i].match(/^(\d+(?:[.,]\d+)?)\s*(?:mm)?\s+(\S.*)$/);
    if (!m) return null;
    oy.push({ mm: mmMatn(mmSon(m[1])), tur: m[2] });
  }
  return { oy, bt };
}
const tkKalit = (h) => h.oy.map((o, i) => (i ? ` / ${h.bt[i - 1]} / ` : "") + `${o.mm} ${o.tur}`).join("");
const tkJami = (h) => Math.round((h.oy.reduce((s, o) => s + mmSon(o.mm), 0) + h.bt.slice(0, h.oy.length - 1).reduce((s, b) => s + mmSon(b), 0)) * 1000) / 1000;
function tkXato(h) {
  if (h.oy.length === 1) return "";
  const [a, b] = OYNA_CHEGARA[h.oy.length], j = tkJami(h);
  return j < a || j > b ? `${h.oy.length} qavatli oyna ${mmMatn(a)}–${mmMatn(b)} mm boʻladi (hozir ${mmMatn(j)} mm)` : "";
}
// Seriyada qaysi qavat bor: 1 — Aldoks va "yakka" li seriya (6000), 3 — 32 shtapikli seriya
const seriyaQavatlar = (rama) => [...(rama === "183" || (yangiSer(rama) || {}).yakka ? [1] : []), 2, ...(seriyaOynalar(rama).includes(32) ? [3] : [])];
const oynaTurkum = (rama, qavat) => (qavat === 3 ? 32 : Math.min(...seriyaOynalar(rama)));
function oynaStd(rama, qavat = 2) {
  if (qavat === 1) return "4 Oq";
  if (qavat === 3) return "3,5 Oq / 9 / 3,5 Oq / 10,5 / 3,5 Oq";
  return oynaTurkum(rama, 2) <= 20 ? "3,5 Oq / 12 / 3,5 Oq" : "3,5 Oq / 15,5 / 3,5 Oq";
}
// Oynalar boʻlimidagi turlar (yashirilgani — yoʻq) va butil roʻyxati
function oynaKatalog() {
  const n = (typeof oynaNarx === "function" && oynaNarx()) || {}, y = new Set(n.yashirin || []);
  const sort = (a) => [...a].sort((x, z) => mmSon(x) - mmSon(z));
  let turlar = Object.entries(n.oyna || {}).filter(([t]) => !y.has(t)).map(([nom, m]) => ({ nom, mm: sort(Object.keys(m || {})) })).filter((t) => t.mm.length);
  if (!turlar.length) turlar = [{ nom: "Oq", mm: ["3,5", "4", "6", "10"] }];
  return { turlar, butil: sort(n.butil && n.butil.length ? n.butil.map(String) : BUTIL_STD) };
}
// Tarkib oʻzgarsa ham turi roʻyxatda boʻlishi shart emas (eski zakaz) — tanlovda qoʻshib koʻrsatiladi
function tkTuzat(h) {
  const { turlar } = oynaKatalog();
  for (const o of h.oy) {
    const t = turlar.find((x) => x.nom === o.tur);
    if (t && !t.mm.includes(o.mm)) o.mm = t.mm.includes("4") && h.oy.length === 1 ? "4" : t.mm[0];
  }
  return h;
}
function tkQavat(h, q) {
  const tashqi = h.oy[0] || { tur: "Oq" }, s = tkParse(oynaStd(tkHolat._rama || "F702", q));
  s.oy[0].tur = tashqi.tur;
  return tkTuzat(s);
}
const tkHolat = {};  // id → {h, qavatlar, qolla, asl}
function tkBoshla(id, qiymat, rama, qavatlar, qolla) {
  const asl = `${rama}|${qiymat}|${qavatlar.join()}`;
  const eski = tkHolat[id];
  if (!eski || eski.asl !== asl) {
    tkHolat._rama = rama;
    let h = tkParse(qiymat);
    if (!h || !qavatlar.includes(h.oy.length)) h = tkParse(oynaStd(rama, qavatlar.includes(2) ? 2 : qavatlar[0]));
    tkHolat[id] = { h: tkTuzat(h), qavatlar, asl, rama };
  }
  tkHolat[id].qolla = qolla;
  return tkHtml(id);
}
function tkHtml(id) {
  const s = tkHolat[id], h = s.h, { turlar, butil } = oynaKatalog();
  const nom = ["Tashqi", "Oʻrta", "Ichki"], xato = tkXato(h);
  const opt = (v, faol, matn = v) => `<option value="${esc(v)}"${v === faol ? " selected" : ""}>${esc(matn)}</option>`;
  let q = `<div class="sz-seg">${s.qavatlar.map((n) => `<button data-tk="qavat" data-tk-id="${id}" data-v="${n}" class="${h.oy.length === n ? "faol" : ""}">${n} qavat</button>`).join("")}</div>`;
  h.oy.forEach((o, i) => {
    const t = turlar.find((x) => x.nom === o.tur), mmlar = t ? t.mm : [o.mm];
    const tn = turlar.map((x) => x.nom);
    if (!tn.includes(o.tur)) tn.push(o.tur);
    if (i) q += `<label class="tk-qator tk-butil"><span>Butil</span><select data-tk="bt" data-tk-id="${id}" data-i="${i - 1}">${[...new Set([...butil, h.bt[i - 1]])].map((b) => opt(b, h.bt[i - 1], b + " mm")).join("")}</select></label>`;
    q += `<div class="tk-qator"><span class="namuna" style="background:${oynaRangi(o.tur)}${o.tur.toLowerCase().includes("gul") ? ";background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.55) 0 3px,transparent 3px 7px)" : ""}"></span>
      <span>${h.oy.length === 1 ? "Oyna" : nom[h.oy.length === 2 && i === 1 ? 2 : i]}</span>
      <select data-tk="tur" data-tk-id="${id}" data-i="${i}">${tn.map((x) => opt(x, o.tur)).join("")}</select>
      <select data-tk="mm" data-tk-id="${id}" data-i="${i}">${mmlar.map((m) => opt(m, o.mm, m + " mm")).join("")}</select></div>`;
  });
  // "Qoʻllash" tugmasi yoʻq (foydalanuvchi, 2026-12-06: "tanlash kifoya") — har tanlov darhol qoʻllanadi (tkAvto)
  q += `<div class="tk-jami${xato ? " xato" : ""}">${esc(tkKalit(h))} · <b>${mmMatn(tkJami(h))} mm</b>${xato ? `<br>${esc(xato)}` : ""}</div>`;
  return `<div class="tk" id="tk-${id}">${q}</div>`;
}
function tkAvto(id) {
  const s = tkHolat[id];
  if (!s || tkXato(s.h)) { tkQayta(id); return; }
  const kalit = tkKalit(s.h);
  s.asl = null;  // keyingi chizishda yozuvdan qayta oʻqiladi
  s.qolla(kalit, oynaTurkum(s.rama, s.h.oy.length), true);
}
function tkQayta(id) { const el = document.getElementById("tk-" + id); if (el) el.outerHTML = tkHtml(id); }
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-tk]");
  if (!el || !tkHolat[el.dataset.tkId]) return;
  const id = el.dataset.tkId, s = tkHolat[id];
  e.stopPropagation();
  if (el.dataset.tk === "qavat") { tkHolat._rama = s.rama; s.h = tkQavat(s.h, +el.dataset.v); tkAvto(id); }
}, true);
document.addEventListener("change", (e) => {
  const el = e.target.closest("select[data-tk]");
  if (!el || !tkHolat[el.dataset.tkId]) return;
  const id = el.dataset.tkId, h = tkHolat[id].h, i = +el.dataset.i;
  e.stopPropagation();
  if (el.dataset.tk === "tur") { h.oy[i].tur = el.value; tkTuzat(h); }
  else if (el.dataset.tk === "mm") h.oy[i].mm = el.value;
  else if (el.dataset.tk === "bt") h.bt[i] = el.value;
  tkAvto(id);
}, true);
// Konstruksiya turkumi (boʻlak cheklovi): yangi yozuvda — qavatidan, eskisida — oyna_qalinligi
function konsTurkum(k) {
  const j = joriy(k), p = tkParse(j.oyna);
  return p ? oynaTurkum(j.rama, p.oy.length) : j.qal;
}
const bolakQavatlar = (k) => { const j = joriy(k), t = konsTurkum(k); return seriyaQavatlar(j.rama).filter((q) => q === 1 || oynaTurkum(j.rama, q) === t); };
// Seriya yoki konstruksiya oynasi oʻzgarsa: mos kelmaydigan boʻlak oynasi "konstruksiyadagidek" ga tushadi
function bolakOynaTuzat(k) {
  const ruxsat = bolakQavatlar(k);
  let soni = 0;
  const yur = (b) => {
    if (!b) return;
    const p = tkParse(b.oyna_turi);
    if (p && !ruxsat.includes(p.oy.length)) { delete b.oyna_turi; soni++; }
    (b.bolaklar || []).forEach(yur);
  };
  yur(k.bolak);
  return soni;
}

// yangiOyna (2026-11-30): ilovadagi yangi zakazda oyna yangi yozuvda; argumentsiz — eski "Oq+oq" (eski testlar natijasi oʻzgarmasin)
function yangiZakaz(yangiYozuv = false) {
  const z = {
    nom: "Yangi zakaz",
    umumiy: {
      rama: "F702", oyna_qalinligi: 24,
      // podokonnik standarti — yoʻq (foydalanuvchi, 2026-11-28; oldin 30 — 2026-11-15); faqat rom va fortochkaga, eshikda hisobot qoʻymaydi
      tanlov: { rang: "Laminatsiya", oyna_turi: "Oq+oq", ruchka: ESHIK_RUCHKA[0], zamok: ZAMOKLAR[0], montaj: false, podokonnik: null },
    },
    konstruksiyalar: [],
  };
  if (yangiYozuv) z.umumiy.tanlov.oyna_turi = oynaStd(z.umumiy.rama);
  return z;
}

// ---------- daraxt ----------
const yolQism = (p) => (p === "" ? [] : p.split(".").map(Number));
const bolaYoli = (p, i) => (p === "" ? String(i) : p + "." + i);
function tugun(ildiz, p) { let b = ildiz; for (const i of yolQism(p)) b = b.bolaklar[i]; return b; }
function ota(p) { const q = yolQism(p); return q.length ? { yol: q.slice(0, -1).join("."), i: q[q.length - 1] } : null; }
// Lapsha guruhi (foydalanuvchi, 2026-11-09): {tur: "bolinish", lapsha: true, yonalish, olchamlar, bolaklar, tekislash?} —
// har bolasi alohida rama, oraligʻi H702 lapsha 0,5 sm. Bola kaltaroq boʻlsa: vertikalda "boy", gorizontalda "en".
const LAPSHA_ENI = 0.5;
const lapshaKalit = (b) => (b && b.lapsha ? (b.yonalish === "vertikal" ? "boy" : "en") : null);
function almashtir(p, yangi) {
  if (p === "") { tahrir.bolak = yangi; return; }
  const o = ota(p);
  const otaB = tugun(tahrir.bolak, o.yol), eski = otaB.bolaklar[o.i], kal = lapshaKalit(otaB);
  if (kal && eski && eski !== yangi && eski[kal] != null) { if (yangi[kal] == null) yangi[kal] = eski[kal]; delete eski[kal]; }
  otaB.bolaklar[o.i] = yangi;
}
// Tabaqa kesish oʻlchami (hisob.py dan; foydalanuvchi, 2026-11-14): chizmada tabaqa profilining oʻzida taxtacha.
// Hamma tabaqa/eshik boʻlagi "_belgi" (yoʻli) bilan belgilanadi, bitta hisob: {yoʻl: [{joy, en, boy}]}
let tabOl = {};
// Profil ustidagi kesish uzunligi (foydalanuvchi, 2026-11-15): har tugunga "_yol", hisob.py "yozuvlar" qaytaradi
// → {rama: {p: [{nomi, uzunlik}]}, kosa: {p: [uzunlik…]}, imp: {"p|i": uzunlik}, ii: {"p|yol": [uzunlik…]}}
function chizmaMalumot(k) {
  const bosh = { tab: {}, yoz: { rama: {}, kosa: {}, imp: {}, ii: {}, shtulp: {}, kesik: {} } };
  if (typeof pyChizma !== "function" || !k || !k.bolak) return bosh;
  const c = nusxa(k), m = bosh.tab, y = bosh.yoz;
  const iiYol = (n, p, yol) => {
    if (!n || typeof n !== "object") return;
    n._yol = `${p}|${yol.join(".")}`;
    (n.bolaklar || []).forEach((x, j) => { if (x && x.olchamlar) iiYol(x, p, [...yol, j]); });
  };
  const yolla = (b, p) => {
    if (!b || typeof b !== "object") return;
    b._yol = p;
    if (b.tabaqa_impost) iiYol(b.tabaqa_impost, p, []);
    (b.bolaklar || []).forEach((x, i) => yolla(x, bolaYoli(p, i)));
  };
  yolla(c.bolak, "");
  for (const o of geometriya(c).barglar) if (o.b && (o.b.tur === "tabaqa" || o.b.tur === "eshik") && !o.u) tugun(c.bolak, o.p)._belgi = o.p;
  const n = pyChizma({ ...c, nom: c.nom || "K", soni: 1 });
  for (const t of n.belgilangan || []) (m[t.belgi] = m[t.belgi] || []).push(t);
  for (const z of n.yozuvlar || []) {
    const [tur, p, i] = z.belgi;
    if (tur === "rama") (y.rama[p] = y.rama[p] || []).push(z);
    else if (tur === "kosa") (y.kosa[p] = y.kosa[p] || []).push(z.uzunlik);
    else if (tur === "imp") y.imp[`${p}|${i}`] = z.uzunlik;
    else if (tur === "ii") (y.ii[p] = y.ii[p] || []).push(z.uzunlik);
    else if (tur === "shtulp") y.shtulp[p] = z.uzunlik;
    else if (tur === "kesik") { const [tomon, joy] = String(i).split(":"); (y.kesik[p] = y.kesik[p] || []).push({ tomon, joy: Number(joy), u: z.uzunlik }); }
  }
  return bosh;
}
const tabaqaOlchamlari = (k) => chizmaMalumot(k).tab;
const tabaqaOlchami = (p) => (tabaqaOlchamlari(tahrir)[p] || []);
// Taxtacha bosilsa: kesish eni/boʻyi kiritiladi, shu yoʻnalishdagi eng yaqin boʻlinishda boʻlak oʻlchami farq qadar
// oʻzgaradi (tabaqa = boʻlak − doimiy son); boʻlinish yoʻq — konstruksiya L / H. 2 tabaqali eshik eni — L1 orqali.
async function tabaqaOlchamiOzgartir(p, qaysi, l) {
  const ts = tabaqaOlchami(p);
  if (!ts.length) return;
  const b = tugun(tahrir.bolak, p), en = qaysi === "en";
  const ikki = b.tur === "eshik" && b.tabaqa_soni === 2;
  const t0 = (l && ts.find((t) => t.joy.endsWith(l))) || ts[0];
  const joriy = en ? t0.en : t0.boy;
  const nom = ikki ? (l === "L2" ? "Ikkinchi tabaqa" : "Ruchkali tabaqa") : "Tabaqa";
  const j = await soraSon(`${nom} kesish ${en ? "eni" : "boʻyi"}, sm`, joriy, false);
  if (!j || j.bosh || !(j.son > 0)) return;
  const d = Math.round((j.son - joriy) * 1000) / 1000;
  if (!d) return;
  tanlangan = p;
  await tekshirib(() => {
    saqlaTarix();
    if (en && ikki) {
      const g = geometriya(tahrir), o = g.barglar.find((x) => x.p === p), e = eshikTabaqalari(tahrir, g, o);
      b.L1 = Math.round((e.L1 + (l === "L2" ? -d : d)) * 1000) / 1000;
      yangila();
      return;
    }
    const yon = en ? "vertikal" : "gorizontal", g = geometriya(tahrir);
    let q = p;
    for (;;) {
      const o = ota(q);
      if (!o) break;
      const ob = tugun(tahrir.bolak, o.yol), bo = g.bolinishlar.find((x) => x.p === o.yol);
      if (ob.tur === "bolinish" && ob.yonalish === yon && !ob.egilgan && bo && ob.olchamlar.length > 1) {
        const i = o.i;
        ob.olchamlar[i] = Math.round((bo.s[i] + d) * 1000) / 1000;
        if (ob.olchamlar.every((x) => x != null)) {
          const k_ = ob.olchamlar.findIndex((x, m) => m !== i);
          ob.olchamlar[ob.olchamlar.length - 1 === i ? k_ : ob.olchamlar.length - 1] = null;
        }
        // chizmadagi oʻlcham taxminiy (≈) boʻlishi mumkin: hisob bilan tekshirib, farqni bir marta tuzatamiz
        const t2 = (tabaqaOlchami(p) || [])[0];
        const r = t2 ? Math.round((j.son - (en ? t2.en : t2.boy)) * 1000) / 1000 : 0;
        if (r) ob.olchamlar[i] = Math.round((ob.olchamlar[i] + r) * 1000) / 1000;
        yangila();
        return;
      }
      q = o.yol;
    }
    if (en) tahrir.L = Math.round((Number(tahrir.L) + d) * 1000) / 1000;
    else tahrir.H = Math.round((Number(tahrir.H) + d) * 1000) / 1000;
    xabar(`Boʻlinish yoʻq: konstruksiya ${en ? "eni" : "boʻyi"} ${yx(en ? tahrir.L : tahrir.H)} sm boʻldi`);
    yangila();
  });
}
// Chift Quloq (Aldoks 109; foydalanuvchi, 2026-11-14): ramani boʻladi — faqat eng yuqori boʻlinish.
// Ildiz shu yoʻnalishdagi chift boʻlsa, bosilgan boʻlak turgan qism ikkiga; aks holda butun rama yoniga yangi qism.
function chiftQosh(p, yonalish) {
  const r = tahrir.bolak, q = yolQism(p);
  if (r.tur === "bolinish" && !r.lapsha && !r.egilgan && r.yonalish === yonalish && q.length) {
    const i = q[0];
    chiftSplice(r, i, 0, true);
    r.bolaklar.splice(i + 1, 0, { tur: "gluxoy" });
    r.olchamlar.splice(i + 1, 0, null);
    if (r.olchamlar[i] != null) r.olchamlar[i] = null;
    return;
  }
  tahrir.bolak = { tur: "bolinish", chift: [true], yonalish, olchamlar: [null, null], bolaklar: [r, { tur: "gluxoy" }] };
}
// Har boʻlinish chizigʻi uchun: Chift Quloqmi ("chift": true — hammasi; roʻyxat — alohida)
const chiftMask = (b) => (b && b.chift ? (Array.isArray(b.chift) ? b.chift : b.olchamlar.slice(1).map(() => true)) : null);
// Boʻlinishga chiziq qoʻshilsa/olinsa chift roʻyxati ham (olchamlar oʻzgarishidan OLDIN chaqiriladi)
function chiftSplice(b, i, del, ...ins) {
  if (Array.isArray(b.impost_profil)) {
    const t = b.impost_profil.slice();
    t.splice(i, del, ...ins.map(() => null));
    if (t.some(Boolean)) b.impost_profil = t; else delete b.impost_profil;
  }
  if (Array.isArray(b.tashqi)) {
    const t = b.tashqi.slice();
    t.splice(i, del, ...ins.map(() => false));
    if (t.some(Boolean)) b.tashqi = t; else delete b.tashqi;
  }
  if (!b.chift) return;
  const m = chiftMask(b).slice();
  m.splice(i, del, ...ins);
  if (m.some(Boolean)) b.chift = m; else delete b.chift;
}
// Impost tashqi chetigacha (foydalanuvchi, 2026-11-14): chiftdek butun boʻyga, kosani boʻladi
function impostTashqi(ip, ii, tashqi) {
  const b = tugun(tahrir.bolak, ip), t = (Array.isArray(b.tashqi) ? b.tashqi : b.olchamlar.slice(1).map(() => false)).slice();
  t[ii - 1] = tashqi;
  if (t.some(Boolean)) b.tashqi = t; else delete b.tashqi;
}
// Aldoksda impost oʻrnidagi profil (foydalanuvchi, 2026-11-14): Urta 182 (standart), Qanot 181, Balkon Qanot 198, Balkon Urta 185
const IMPOST_TURLARI = [["", "Urta 182"], ["181", "Qanot 181"], ["198", "Balkon Qanot 198"], ["185", "Balkon Urta 185"]];
function impostProfil(ip, ii, kod) {
  const b = tugun(tahrir.bolak, ip), t = (b.impost_profil || b.olchamlar.slice(1).map(() => null)).slice();
  t[ii - 1] = kod || null;
  if (t.some(Boolean)) b.impost_profil = t; else delete b.impost_profil;
}
// Tanlangan impost — Urta ⇄ Chift Quloq (Romchi kabi, foydalanuvchi, 2026-11-14); ustun ichidagi impostda ham
// (foydalanuvchi, 2026-11-15: eshik ustidagi framuga) — kosaga tegadigan uchi kosani boʻladi, impostga tegadigani taqaladi
function chiftBolishiMumkin(ip) {
  const b = tugun(tahrir.bolak, ip);
  if (!(aldmi(seriyaRama()) && !joriy(tahrir).arka && b && b.tur === "bolinish" && !b.lapsha && !b.egilgan)) return false;
  // yoʻldagi hamma ota oddiy boʻlinish (lapsha / yoy / portal emas)
  let t = tahrir.bolak;
  for (const i of yolQism(ip)) { if (t.tur !== "bolinish" || t.lapsha || t.egilgan) return false; t = t.bolaklar[i]; }
  return true;
}
function impostTuri(ip, ii, chift) {
  const b = tugun(tahrir.bolak, ip), m = (chiftMask(b) || b.olchamlar.slice(1).map(() => false)).slice();
  m[ii - 1] = chift;
  if (m.some(Boolean)) b.chift = m; else delete b.chift;
}
// Barg yoʻlidan uning ramasi (lapsha guruhi bolasi yoki ildiz) yoʻli
function ramaYoli(p) {
  let q = p;
  for (;;) { const o = ota(q); if (!o) return q; if (tugun(tahrir.bolak, o.yol).lapsha) return q; q = o.yol; }
}
// Lapsha asbobi: bosilgan boʻlak ramasi yoniga (yoki ustiga/ostiga) yangi rama qoʻshiladi
function lapshaBolish(p, yonalish) {
  if (tahrir.arka) { xabar("Arkali konstruksiyada lapsha boʻlmaydi"); return false; }
  const rp = ramaYoli(p), o = ota(rp), otaB = o ? tugun(tahrir.bolak, o.yol) : null;
  if (otaB && otaB.lapsha && otaB.yonalish === yonalish) {
    const x = otaB.olchamlar[o.i];
    otaB.bolaklar.splice(o.i + 1, 0, { tur: "gluxoy" });
    otaB.olchamlar.splice(o.i + 1, 0, null);
    if (x != null && otaB.olchamlar.some((y, k) => y == null && k !== o.i + 1)) {
      const q = yaxlit((x - LAPSHA_ENI) / 2);
      otaB.olchamlar[o.i] = q; otaB.olchamlar[o.i + 1] = Math.round((x - LAPSHA_ENI - q) * 100) / 100;
    } else if (x != null) otaB.olchamlar[o.i] = null;
    return true;
  }
  almashtir(rp, { tur: "bolinish", yonalish, lapsha: true, olchamlar: [null, null], bolaklar: [tugun(tahrir.bolak, rp), { tur: "gluxoy" }] });
  return true;
}
// Eski yozuv (k.tur = "lapshali", chap / ong) — lapsha daraxtiga
function lapshaDaraxt(k) {
  if (!k || k.tur !== "lapshali") return k;
  const bolaklar = [k.bolak], olchamlar = [null];
  if (k.chap != null) { bolaklar.unshift({ tur: "gluxoy" }); olchamlar.unshift(Number(k.chap)); }
  if (k.ong != null) { bolaklar.push({ tur: "gluxoy" }); olchamlar.push(Number(k.ong)); }
  const n = { ...k, bolak: { tur: "bolinish", yonalish: "vertikal", lapsha: true, olchamlar, bolaklar } };
  delete n.tur; delete n.chap; delete n.ong;
  return n;
}
const yaxlit = (x) => Math.round(x * 10) / 10;

// Boʻlakni n qismga boʻladi. Ota xuddi shu yoʻnalishda boʻlsa, unga qoʻshiladi.
function bolish(p, yonalish, n = 2) {
  const b = tugun(tahrir.bolak, p);
  const o = ota(p);
  const otaB = o ? tugun(tahrir.bolak, o.yol) : null;
  if (otaB && otaB.tur === "bolinish" && otaB.yonalish === yonalish && !otaB.egilgan && !otaB.lapsha) {
    const x = otaB.olchamlar[o.i];
    const tq = x != null ? tengBolaklar(p, yonalish, Number(x), n) : null;  // splice dan oldin (geometriya eski)
    for (let j = 1; j < n; j++) { chiftSplice(otaB, o.i, 0, false); otaB.bolaklar.splice(o.i + j, 0, { tur: "gluxoy" }); otaB.olchamlar.splice(o.i + j, 0, null); }
    // oʻlchami qoʻlda berilgan boʻlak boʻlinsa — oʻz oʻrni ichida teng qismlar (oxirgisi qoldiq),
    // aks holda hamma oʻlchamsiz boʻlak teng boʻladi (Romchi kabi)
    if (x != null && otaB.olchamlar.some((y, k) => y == null && (k < o.i || k >= o.i + n))) {
      const q = yaxlit(x / n);
      for (let j = 0; j < n; j++) otaB.olchamlar[o.i + j] = tq ? tq[j] : j < n - 1 ? q : Math.round((x - q * (n - 1)) * 100) / 100;
    } else if (x != null) otaB.olchamlar[o.i] = null;
    return;
  }
  // Yangi boʻlinish: hamma boʻlak oʻlchamsiz — teng (ichki razmer boʻyicha) boʻlinadi
  const bolalar = [b, ...Array.from({ length: n - 1 }, () => ({ tur: "gluxoy" }))];
  almashtir(p, { tur: "bolinish", yonalish, olchamlar: Array(n).fill(null), bolaklar: bolalar });
}

// Impost (yoki lapsha) olinadi (foydalanuvchi, 2026-11-09): ikki qoʻshni boʻlak bittaga qoʻshiladi.
// Qoladigan boʻlak — chap/tepadagisi; u gluxoy, ikkinchisi gluxoy boʻlmasa — ikkinchisi.
function impostOl(p, i) {
  const b = tugun(tahrir.bolak, p);
  if (!b || b.tur !== "bolinish" || !(i > 0) || i >= b.bolaklar.length) return false;
  const a = b.bolaklar[i - 1], c = b.bolaklar[i], kal = lapshaKalit(b);
  const qol = a.tur === "gluxoy" && c.tur !== "gluxoy" ? c : a;
  const x = b.olchamlar[i - 1], y = b.olchamlar[i];
  const yangi = x != null && y != null ? Math.round((Number(x) + Number(y) + (b.lapsha ? LAPSHA_ENI : 0)) * 100) / 100 : null;
  if (kal) { const ka = a[kal], kc = c[kal]; delete qol[kal]; if (ka != null && kc != null) qol[kal] = Math.max(Number(ka), Number(kc)); }
  chiftSplice(b, i - 1, 1);
  b.bolaklar.splice(i - 1, 2, qol);
  b.olchamlar.splice(i - 1, 2, yangi);
  if (b.bolaklar.length === 1) {
    if (kal) delete qol[kal];
    almashtir(p, qol);
  } else if (b.olchamlar.every((z) => z != null)) b.olchamlar[b.olchamlar.length - 1] = null;
  return true;
}

function ochir(p) {
  const o = ota(p);
  if (!o) return false;
  const otaB = tugun(tahrir.bolak, o.yol);
  if (otaB.tur === "portal") { almashtir(o.yol, otaB.bolaklar[1]); tanlangan = o.yol; return true; }
  const [w, h] = olchamTaxmin(o.yol);
  chiftSplice(otaB, o.i > 0 ? o.i - 1 : 0, 1);
  otaB.bolaklar.splice(o.i, 1);
  otaB.olchamlar.splice(o.i, 1);
  if (otaB.bolaklar.length === 1) {
    const qol = otaB.bolaklar[0], kal = lapshaKalit(otaB);
    if (kal) delete qol[kal];
    almashtir(o.yol, qol); tanlangan = o.yol; return true;
  }
  if (otaB.egilgan && otaB.olchamlar[0] == null) otaB.olchamlar[0] = yaxlit((otaB.yonalish === "vertikal" ? w : h) / otaB.olchamlar.length);
  else if (otaB.olchamlar.every((x) => x != null)) otaB.olchamlar[otaB.olchamlar.length - 1] = null;
  tanlangan = bolaYoli(o.yol, Math.max(0, o.i - 1));
  return true;
}

// ---------- geometriya (faqat chizish uchun, taxminiy) ----------
function taqsimla(olchamlar, jami) {
  const berilgan = olchamlar.filter((x) => x != null).reduce((a, b) => a + Number(b), 0);
  const boshlar = olchamlar.filter((x) => x == null).length;
  const ulush = boshlar ? (jami - berilgan) / boshlar : 0;
  return olchamlar.map((x) => (x == null ? ulush : Number(x)));
}

// ---------- yoylar: rama arkasi va egilgan impost (foydalanuvchi, 2026-11-06) ----------
// Yoy: {cx, R, y0 (choʻqqi), c (chuqurlik), rama}. y oʻqi pastga. ich > 0 — ostidagi, < 0 — ustidagi konsentrik yoy.
function yoyYasa(cx, en, c, y0, rama = false) { return { cx, R: (en * en / 4 + c * c) / (2 * c), y0, c, rama }; }
function yoyY(yo, x, ich = 0) { const r = yo.R - ich; return yo.y0 + yo.R - Math.sqrt(Math.max(0, r * r - (x - yo.cx) ** 2)); }
function yoyChuqurligi(yo, x1, x2) {
  if (!yo) return 0;
  return Math.max(yoyY(yo, x1), yoyY(yo, x2)) - yoyY(yo, Math.min(Math.max(yo.cx, x1), x2));
}
// Egilgan impost chuqurligi: berilmasa tepadagi yoyga parallel (hisob.py bilan bir xil qoida)
function egilganChuqurlik(b, x, w, tY) {
  const eg = b.egilgan || {};
  const c = eg.chuqurlik != null ? Number(eg.chuqurlik) : tY ? yoyChuqurligi(tY, x, x + w) : w * 0.2;
  return Math.max(0.1, Math.min(c, w / 2));
}

// Barglar (boʻlaklar), impostlar va boʻlinishlar (oʻlcham zanjiri uchun). tY / pY — boʻlak tepasi / pasti yoy boʻlsa.
// Portal yon ustunlari: berilmasa uch teng, bittasi berilsa ikkinchisi unga teng (hisob.py bilan bir xil)
function portalEnlar(b, w) {
  const c = b.chap ?? b.ong, o = b.ong ?? c;
  return [c != null ? Number(c) : w / 3, o != null ? Number(o) : w / 3];
}

function joyla(b, x, y, w, h, p, g, chuqur = 0, tY = null, pY = null) {
  if (b.tur === "portal") {
    // Portal (foydalanuvchi, 2026-11-06): arkali oʻrta, atrofida U oyna, yon ustunlar pastida yotiq impost
    const [chap, ong] = portalEnlar(b, w), tepa = Number(b.tepa);
    const orta = Math.max(1, w - chap - ong);
    const c = Math.max(0.1, Math.min(b.chuqurlik != null ? Number(b.chuqurlik) : orta / 2, orta / 2));
    const xa = x + chap, xb = x + w - ong, ys = y + tepa + c;
    const yo = yoyYasa(xa + orta / 2, orta, c, y + tepa);
    const yl = b.chap_boy != null ? y + Number(b.chap_boy) : null, yr = b.ong_boy != null ? y + Number(b.ong_boy) : null;
    g.portallar.push({ p, x, y, w, h, xa, xb, tepa, c, ys, yl, yr, parallel: b.chuqurlik == null, chapAvto: b.chap == null, ongAvto: b.ong == null, b });
    g.impostlar.push({ portalTik: true, x: xa, y1: ys, y2: y + h }, { portalTik: true, x: xb, y1: ys, y2: y + h });
    g.impostlar.push({ yoy: yo, x1: xa, x2: xb, portalYoy: true });
    if (yl != null) g.impostlar.push({ x1: x, y1: yl, x2: xa, y2: yl });
    if (yr != null) g.impostlar.push({ x1: xb, y1: yr, x2: x + w, y2: yr });
    const ul = yl ?? y + h, ur = yr ?? y + h;
    const u = { xa, xb, yo, ys, ul, ur, ux: x, uw: w, tY };
    if (b.tepa_impost !== false) {
      // tepada tik impost: ramadan arka choʻqqisigacha, U oyna ikkiga boʻlinadi
      const cx = xa + orta / 2;
      g.impostlar.push({ portalTepa: true, x: cx, y1: tY ? Math.max(y, yoyY(tY, cx)) : y, y2: y + tepa });
      g.barglar.push({ b: b.bolaklar[0], x, y, w: cx - x, h: ul - y, p: bolaYoli(p, 0), tY, u: { ...u, yarim: "chap", cx } });
      g.barglar.push({ b: b.bolaklar[0], x: cx, y, w: x + w - cx, h: ur - y, p: bolaYoli(p, 0), tY, u: { ...u, yarim: "ong", cx } });
    } else g.barglar.push({ b: b.bolaklar[0], x, y, w, h: Math.max(ul, ur) - y, p: bolaYoli(p, 0), tY, u });
    joyla(b.bolaklar[1], xa, y + tepa, orta, h - tepa, bolaYoli(p, 1), g, chuqur + 1, yo, pY);
    if (yl != null && b.bolaklar[2]) joyla(b.bolaklar[2], x, yl, chap, y + h - yl, bolaYoli(p, 2), g, chuqur + 1, null, pY);
    if (yr != null && b.bolaklar[3]) joyla(b.bolaklar[3], xb, yr, ong, y + h - yr, bolaYoli(p, 3), g, chuqur + 1, null, pY);
    return;
  }
  if (b.tur === "bolinish" && b.lapsha) {
    const v = b.yonalish === "vertikal", n = b.bolaklar.length, kal = v ? "boy" : "en";
    const s = taqsimla(b.olchamlar, (v ? w : h) - LAPSHA_ENI * (n - 1));
    const tek = b.tekislash || (v ? "tepa" : "chap");
    g.bolinishlar.push({ p, v, x, y, w, h, s, olchamlar: b.olchamlar, chuqur, oraliq: LAPSHA_ENI });
    let q = v ? x : y, avvalgi = null;
    s.forEach((o, i) => {
      const c = b.bolaklar[i], toliq = v ? h : w;
      const ikk = Math.min(toliq, c[kal] != null ? Number(c[kal]) : toliq);
      const sur = tek === "orta" ? (toliq - ikk) / 2 : tek === "past" || tek === "ong" ? toliq - ikk : 0;
      const rr = v ? { x: q, y: y + sur, w: o, h: ikk } : { x: x + sur, y: q, w: ikk, h: o };
      if (avvalgi) {
        // lapsha tasmasi: qoʻshni ikki ramaning umumiy qismi
        const a0 = v ? Math.max(avvalgi.y, rr.y) : Math.max(avvalgi.x, rr.x);
        const a1 = v ? Math.min(avvalgi.y + avvalgi.h, rr.y + rr.h) : Math.min(avvalgi.x + avvalgi.w, rr.x + rr.w);
        g.lapshalar.push(v ? { x: q - LAPSHA_ENI, y: a0, w: LAPSHA_ENI, h: a1 - a0, p, i } : { x: a0, y: q - LAPSHA_ENI, w: a1 - a0, h: LAPSHA_ENI, p, i });
      }
      if (c[kal] != null) g.qisqalar.push({ ...rr, p: bolaYoli(p, i), kal });
      ramaJoyla(c, rr, bolaYoli(p, i), g, chuqur + 1, c[kal] != null ? kal : null, p);
      avvalgi = rr;
      q += o + LAPSHA_ENI;
    });
    return;
  }
  if (b.tur === "bolinish") {
    const v = b.yonalish === "vertikal";
    const s = taqsimla(b.olchamlar, v ? w : h);
    if (!v && b.egilgan && b.bolaklar.length === 2) {
      // egilgan impost: olchamlar[0] — tepadan choʻqqigacha; tepadagi boʻlak impost uchlarigacha
      const c = egilganChuqurlik(b, x, w, tY);
      const yo = yoyYasa(x + w / 2, w, c, y + s[0]);
      g.bolinishlar.push({ p, v, x, y, w, h, s, olchamlar: b.olchamlar, chuqur, egilgan: c, parallel: b.egilgan.chuqurlik == null, tY });
      g.impostlar.push({ yoy: yo, x1: x, x2: x + w, tY, pY });
      joyla(b.bolaklar[0], x, y, w, s[0] + c, bolaYoli(p, 0), g, chuqur + 1, tY, yo);
      joyla(b.bolaklar[1], x, y + s[0], w, h - s[0], bolaYoli(p, 1), g, chuqur + 1, yo, pY);
      return;
    }
    g.bolinishlar.push({ p, v, x, y, w, h, s, olchamlar: b.olchamlar, chuqur, tY });
    let q = v ? x : y;
    const oxiri = s.length - 1, cm = chiftMask(b), tm = Array.isArray(b.tashqi) ? b.tashqi : null;
    s.forEach((o, i) => {
      const chift = !!(cm && cm[i - 1]), tashqi = !chift && !!(tm && tm[i - 1]);
      if (i > 0) g.impostlar.push(v ? { x1: q, y1: y, x2: q, y2: y + h, tY, pY, p, i, chift, tashqi } : { x1: x, y1: q, x2: x + w, y2: q, tY, pY, p, i, chift, tashqi });
      if (v) joyla(b.bolaklar[i], q, y, o, h, bolaYoli(p, i), g, chuqur + 1, tY, pY);
      else joyla(b.bolaklar[i], x, q, w, o, bolaYoli(p, i), g, chuqur + 1, i === 0 ? tY : null, i === oxiri ? pY : null);
      q += o;
    });
  } else g.barglar.push({ b, x, y, w, h, p, tY, pY });
}

// Bitta rama: ichidagi barglar shu ramaga bogʻlanadi (ramaga tegadigan chet — r)
function ramaJoyla(b, rr, p, g, chuqur, qisqa = null, guruh = null) {
  if (b.tur === "bolinish" && b.lapsha) { joyla(b, rr.x, rr.y, rr.w, rr.h, p, g, chuqur); return; }
  const rama = { ...rr, p, qisqa, guruh, asosiy: p === "" };
  g.ramalar.push(rama);
  const i0 = g.barglar.length;
  joyla(b, rr.x, rr.y, rr.w, rr.h, p, g, chuqur, rama.asosiy ? g.ark : null, null);
  for (let i = i0; i < g.barglar.length; i++) g.barglar[i].rama = rama;
}

function geometriya(k) {
  k = lapshaDaraxt(k);
  const g = { barglar: [], impostlar: [], bolinishlar: [], portallar: [], ramalar: [], lapshalar: [], qisqalar: [], ark: arkaGeom(k) };
  ramaJoyla(k.bolak, { x: 0, y: 0, w: Number(k.L) || 0, h: Number(k.H) || 0 }, "", g, 0);
  return g;
}

// 2 tabaqali eshik: L1 (ruchkali) va L2. Eshik oʻrni: ramaga tegsa r, impostga tegsa 1,9 (laminatsiyada +0,08 / +0,04).
// Kosa r va impost yarmi (laminat bilan) — hisob.py RAMA_R / IMPOST_YARMI kabi
function kosaOff(k) {
  const tl = { ...umumiyTanlov(), ...(k.tanlov || {}) };
  const rama = k.rama ?? (typeof zakaz !== "undefined" && zakaz && zakaz.umumiy ? zakaz.umumiy.rama : null);
  const lam = tl.rang === "Laminatsiya" ? 0.08 : 0;
  const ald = rama === "183";  // Aldoks
  // yangi PVX (seriyalar.json): r, impost yarmi va 2 tabaqa qoʻshimchasi seriyadan, laminatda qoʻshimcha yoʻq (2026-11-26)
  const ps = typeof pvxSer === "function" ? pvxSer(rama) : null;
  const lamS = ps ? 0 : lam;
  const rr = ps ? Number(ps.r) : (rama === "F703" ? 5.8 : rama === "7051" ? 5.4 : ald ? 4.25 : 3.8) + lamS;
  const im = ps ? Number(ps.urta_yarmi) : (rama === "7051" ? 2.15 : ald ? 2.125 : 1.9) + lamS / 2;
  return { rama, ald, ps, rr, im };
}

// Oʻlchami berilgan boʻlak (x) n ga boʻlinsa — ichki oʻlcham teng (foydalanuvchi, 2026-12-25; hisob.py _olchamlar kabi):
// chetdagi qism kosaga tegsa r, impostga tegsa impost yarmi; ichki 0,01 gacha, qoldiq oxirgisida. Geometriya topilmasa — null
function tengBolaklar(p, yonalish, x, n) {
  const g = geometriya(tahrir), o = g.barglar.find((b) => b.p === p);
  if (!o || !o.rama) return null;
  const { rr, im } = kosaOff(tahrir), a = o.rama, v = yonalish === "vertikal", yaqin = (u, w) => Math.abs(u - w) < 0.01;
  const bosh = (v ? yaqin(o.x, a.x) : yaqin(o.y, a.y)) ? rr : im;
  const oxir = (v ? yaqin(o.x + o.w, a.x + a.w) : yaqin(o.y + o.h, a.y + a.h)) ? rr : im;
  const ichki = Math.round(((x - bosh - oxir - 2 * im * (n - 1)) / n) * 100 + 1e-9) / 100;
  if (!(ichki > 0)) return null;
  const q = Array.from({ length: n - 1 }, (_, j) => Math.round((ichki + (j === 0 ? bosh : im) + im) * 100) / 100);
  q.push(Math.round((x - q.reduce((s, y) => s + y, 0)) * 100) / 100);
  return q;
}

function eshikTabaqalari(k, g, o) {
  const { rama, ald, ps, rr, im } = kosaOff(k);
  const a = o.rama || g.ramalar[0], yaqin = (u, v) => Math.abs(u - v) < 0.01;
  const offC = yaqin(o.x, a.x) ? rr : im, offO = yaqin(o.x + o.w, a.x + a.w) ? rr : im;
  const ichki = o.w - offC - offO;
  // 2 tabaqa: L1 + L2 = ichki + 0,5 (Termo) / + 1 (Engelberg, foydalanuvchi 2026-11-11) / − 0,5 (Aldoks, 2026-11-14)
  const qo = ps && ps.toliq ? Number(ps.toliq.eshik_2_qoshimcha) : rama === "7051" ? 1 : ald ? -0.5 : 0.5;
  const jami = Math.round((ichki + qo) * 1000) / 1000;
  const L1 = o.b.L1 != null ? Number(o.b.L1) : Math.max(65, jami / 2);
  const aktiv = o.b.aktiv || "ong", dl = (ichki - jami) / 2;
  // chizma ostidagi oʻlcham: rama chetidan (yoki impost oʻqidan) ikki tabaqa tutashgan joygacha (foydalanuvchi, 2026-11-14)
  const A1 = (aktiv === "chap" ? offC : offO) + L1 + dl, A2 = o.w - A1;
  return { L1, L2: jami - L1, jami, avto: o.b.L1 == null, aktiv, A1, A2, dl, off1: aktiv === "chap" ? offC : offO };
}

function olchamTaxmin(p) {
  const g = geometriya(tahrir);
  const bor = g.barglar.find((o) => o.p === p) || g.bolinishlar.find((o) => o.p === p) || g.portallar.find((o) => o.p === p);
  return bor ? [bor.w, bor.h] : [Number(tahrir.L), Number(tahrir.H)];
}

// F1, C1, E1 belgilari (chapdan oʻngga, tepadan pastga)
function belgilar(barglar) {
  const sanoq = { F: 0, C: 0, E: 0 };
  const ramaTartib = new Map();
  for (const o of barglar) if (o.rama && !ramaTartib.has(o.rama)) ramaTartib.set(o.rama, ramaTartib.size);
  const ri = (o) => ramaTartib.get(o.rama) ?? 0;
  const tartib = [...barglar].sort((a, b) => ri(a) - ri(b) || (Math.abs(a.y - b.y) > 1 ? a.y - b.y : a.x - b.x));
  const nat = {};
  for (const o of tartib) {
    const h = o.b.tur === "gluxoy" ? "F" : o.b.tur === "eshik" ? "E" : "C";
    nat[o.p] = h + ++sanoq[h];
  }
  return nat;
}

// ---------- arka (foydalanuvchi, 2026-11-06; WinPro kabi) ----------
// k.arka = {balandlik: a}: tepasi aylana yoyi, a — yoy balandligi (yon devor tepasidan choʻqqigacha), sm.
// H — umumiy boʻy (choʻqqigacha). a = L/2 — yarim doira. Lapshali vitrajda arka yoʻq.
function arkaGeom(k) {
  if (!k || !k.arka || k.tur === "lapshali" || (k.bolak && k.bolak.lapsha)) return null;
  const L = Number(k.L) || 0, H = Number(k.H) || 0;
  const a = Math.min(Number(k.arka.balandlik) || 0, L / 2, H);
  if (!(a > 0) || !(L > 0)) return null;
  return { ...yoyYasa(L / 2, L, a, 0, true), a };
}

// ---------- rang: profil rom rangida, oyna oʻz turida (foydalanuvchi, 2026-11-07) ----------
// Chizmaga qarab profil va oyna rangini tez anglash uchun
function aralash(hex, bilan, p) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(bilan.slice(1), 16);
  const k = (x, y) => Math.round(x + (y - x) * p);
  const r = k(a >> 16, b >> 16), g = k((a >> 8) & 255, (b >> 8) & 255), bl = k(a & 255, b & 255);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}
function umumiyTanlov() { return (typeof zakaz !== "undefined" && zakaz && zakaz.umumiy && zakaz.umumiy.tanlov) || {}; }
// Profil rangi (hex) yoki null — oq (standart och rang qoladi)
function profilRangi(k) {
  const t = { ...umumiyTanlov(), ...(k.tanlov || {}) };
  const turkum = RANG_TURKUMLARI.find((r) => r[0] === t.rang);
  if (!turkum) return null;
  const r = turkum[2].find((x) => x[0] === t.rang_nomi) || turkum[2][0];
  return r[0] === "oq" ? null : r[2];
}
// Oyna turi boʻyicha gradient (boshi, oxiri, chiziq); oddiy oq oyna — null (standart koʻk)
function oynaTuslari(nom) {
  const tp = tkParse(nom);  // yangi yozuvda — tashqi qatlam (2026-11-30)
  const n = String(tp ? tp.oy[0].tur : nom || "").toLowerCase();
  if (n.includes("qora")) return ["#79828c", "#2c3137", "#22262b"];
  if (n.includes("koʻzgu") || n.includes("kozgu")) return ["#f4f7f9", "#9eabb6", "#6d7a85"];
  if (n.includes("yod")) return ["#f6d9a6", "#c8893c", "#9a6526"];
  return null;
}
// Boʻlakning oyna turi: oʻzida yoki eng yaqin ota boʻlakda, boʻlmasa konstruksiyaniki
function bargOynaTuri(k, p) {
  let ot = (k.tanlov && k.tanlov.oyna_turi) || umumiyTanlov().oyna_turi || "";
  let n = k.bolak;
  if (n && n.oyna_turi) ot = n.oyna_turi;
  for (const i of yolQism(p)) {
    n = n && n.bolaklar ? n.bolaklar[i] : null;
    if (n && n.oyna_turi) ot = n.oyna_turi;
  }
  return ot;
}

// ---------- SVG ----------
let svgSanoq = 0;  // har chizmaga alohida gradient id (yashirin chizmadagi gradient boshqasida ishlamaydi)
function chizmaSVG(k, opts = {}) {
  if (opts.mini) opts = { ...opts, kichik: true };  // mini — kichik + qalin chiziqlar (zakaz qatori)
  const gid = "g" + ++svgSanoq;
  const L = Number(k.L) || 1, H = Number(k.H) || 1;
  const M = Math.max(L, H);
  const t = Math.max(2.5, Math.min(7, Math.min(L, H) * 0.045));
  const g = geometriya(k);
  // Aldoks kichik profildan eshik (Qanot 181 / Urta 182) rom tabaqasidek ingichka, balkon eshigi qalin (2026-11-14)
  const kichikEshik = aldmi(k.rama ?? (typeof zakaz !== "undefined" && zakaz && zakaz.umumiy ? zakaz.umumiy.rama : null))
    && ({ ...umumiyTanlov(), ...(k.tanlov || {}) }).eshik_tur === "yengil";
  for (const o of g.barglar) if (o.b && o.b.tur === "eshik" && o.b.tabaqa_soni === 2) o.esh = eshikTabaqalari(k, g, o);
  // oyna turlari: har turga oʻz gradienti; gul — ustidan naqsh
  const turlar = [...new Set(g.barglar.map((o) => bargOynaTuri(k, o.p)))];
  const oynaGradlar = turlar.map((tur, i) => {
    const tus = oynaTuslari(tur);
    return tus ? `<linearGradient id="${gid}-oy${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${tus[0]}"/><stop offset="1" stop-color="${tus[1]}"/></linearGradient>` : "";
  }).join("");
  let oynaUslub = "", oynaGul = false, oynaLambri = false, oynaLambriTur = LAMBRI;
  const oynaTanla = (p) => {
    const tur = bargOynaTuri(k, p), i = turlar.indexOf(tur), tus = oynaTuslari(tur);
    oynaLambri = lambrimi(tur); oynaLambriTur = tur;
    oynaUslub = tus ? `style="fill:url(#${gid}-oy${i});stroke:${tus[2]}"` : "";
    oynaGul = String(tkParse(tur) ? tkParse(tur).oy[0].tur : tur).toLowerCase().includes("gul");
  };
  // profil rom rangida (oq — standart)
  const pr = profilRangi(k);
  // oq rom — qorongʻi mavzuda ham oppoq (foydalanuvchi, 2026-11-15: kulrang koʻrinardi)
  const prUslub = pr ? `;--rama-1:${aralash(pr, "#ffffff", 0.3)};--rama-2:${aralash(pr, "#000000", 0.12)};--rama-chiziq:${aralash(pr, "#000000", 0.5)}`
    : ";--rama:#ffffff;--rama-1:#ffffff;--rama-2:#f1f3f5;--rama-chiziq:#7d8893";
  const ark = g.ark;
  const shrift = M * 0.04;
  const qadam = M * 0.085;  // oʻlcham qatorlari orasidagi masofa
  const f = (v) => Math.round(v * 100) / 100;
  let s = "";
  const rect = (x, y, w, h, cls, qosh = "") => `<rect x="${f(x)}" y="${f(y)}" width="${f(Math.max(0, w))}" height="${f(Math.max(0, h))}" class="${cls}" ${qosh}/>`;
  const chiziq = (x1, y1, x2, y2, cls = "ch") => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" class="${cls}"/>`;
  const matn = (x, y, m, kat = 1, cls = "yoz", qosh = "") => `<text x="${f(x)}" y="${f(y)}" font-size="${f(shrift * kat)}" class="${cls}" text-anchor="middle" dominant-baseline="central" ${qosh}>${esc(m)}</text>`;

  // Yoy chegaralari: tepa — tY dan dT ichkarida, past — pY dan dB yuqorida (konsentrik). Yoʻq boʻlsa toʻgʻri chiziq.
  const tepaY = (tY, xx, y0, d) => (tY ? Math.max(y0, yoyY(tY, xx, d)) : y0);
  const pastY = (pY, xx, y1, d) => (pY ? Math.min(y1, yoyY(pY, xx, -d)) : y1);
  // Toʻrtburchak, yoylar bilan kesilgan qismi (dT, dB — yoydan ichkariga masofa)
  function shakl(x, y, w, h, dT, tY = null, pY = null, dB = dT) {
    w = Math.max(0, w); h = Math.max(0, h);
    if (!tY && !pY) return `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`;
    const n = Math.max(16, Math.ceil((w / L) * 128));
    const yt = (xx) => tepaY(tY, xx, y, dT), yb = (xx) => pastY(pY, xx, y + h, dB);
    let p = "";
    // chetlarda zichroq nuqta: tik yoy (yarim aylana burchagi) siniq chiqmasin
    const nx = (j) => x + (w * (1 - Math.cos((Math.PI * j) / n))) / 2;
    for (let j = 0; j <= n; j++) { const xx = nx(j); p += (j ? "L" : "M") + f(xx) + " " + f(Math.min(yt(xx), yb(xx))); }
    for (let j = n; j >= 0; j--) { const xx = nx(j); p += "L" + f(xx) + " " + f(Math.max(yt(xx), yb(xx))); }
    return p + "Z";
  }
  const yuza = (x, y, w, h, d, cls, qosh = "", tY = null, pY = null, dB = d) => `<path d="${shakl(x, y, w, h, d, tY, pY, dB)}" class="${cls}" ${qosh}/>`;

  // Portal U oynasi: tashqi chetdan, impost oʻqlaridan va arka oʻqidan d ichkarida
  // q — ramaga tegadigan tomonlarda qoʻshimcha ichkariga (oyna uchun t/2: oddiy gluxoydagidek ramadan t, impostdan t/2;
  // foydalanuvchi, 2026-12-05: "rama qalinligi ikki xil" — U oyna ramaga impostdagidek t/2 da yopishardi)
  function uYol(o, d, q = 0) {
    const { xa, xb, yo, ys, yarim, cx, tY, eL = 0, eR = 0, eT = 0, eBL = 0, eBR = 0 } = o.u;
    const ra = o.rama || g.ramalar[0], rY = ra.y || 0, rH = rY + (ra.h ?? H), yq = (a, b) => q && Math.abs(a - b) < 0.01;
    const kL = yq(o.u.ux, ra.x) ? q : 0, kR = yq(o.u.ux + o.u.uw, ra.x + ra.w) ? q : 0, kT = !tY && yq(o.y, rY) ? q : 0;
    const x = o.u.ux + eL + kL, w = o.u.uw - eL - eR - kL - kR, ul = o.u.ul - eBL - (yq(o.u.ul, rH) ? q : 0), ur = o.u.ur - eBR - (yq(o.u.ur, rH) ? q : 0);
    const y = o.y + eT + kT, n = 40;
    // arka boʻylab (2026-12-05): ustun chetigacha (xa − d / xb + d), uchida zich — oldin xa da toʻxtab, qiya chiziq bilan tushardi
    // yoyB — oxiri ustunda (x2 da zich), yoyBT — boshi ustunda (x1 da zich)
    const m = 64, yN = (xx) => `L${f(xx)} ${f(Math.min(ys, yoyY(yo, xx, -d)))}`;
    const yoyB = (x1, x2) => { let q = ""; for (let j = 0; j <= m; j++) q += yN(x1 + (x2 - x1) * Math.sin((Math.PI * j) / (2 * m))); return q; };
    const yoyBT = (x1, x2) => { let q = ""; for (let j = 0; j <= m; j++) q += yN(x1 + (x2 - x1) * (1 - Math.cos((Math.PI * j) / (2 * m)))); return q; };
    // tepa cheti: toʻgʻri yoki rama arkasi boʻylab (x1 dan x2 gacha)
    const tepaB = (x1, x2, bosh) => {
      if (!tY) return `${bosh ? "M" : "L"}${f(x1)} ${f(y + d)}L${f(x2)} ${f(y + d)}`;
      let q = ""; for (let j = 0; j <= n; j++) { const xx = x1 + ((x2 - x1) * j) / n; q += `${bosh && !j ? "M" : "L"}${f(xx)} ${f(tepaY(tY, xx, y, d + eT + (tY.rama ? q : 0)))}`; } return q;
    };
    if (yarim === "chap")
      return tepaB(x + d, cx - d, true) + yoyB(cx - d, xa - d) + `L${f(xa - d)} ${f(ys)}L${f(xa - d)} ${f(ul - d)}L${f(x + d)} ${f(ul - d)}Z`;
    if (yarim === "ong")
      return tepaB(cx + d, x + w - d, true) + `L${f(x + w - d)} ${f(ur - d)}L${f(xb + d)} ${f(ur - d)}L${f(xb + d)} ${f(ys)}` + yoyBT(xb + d, cx + d) + "Z";
    const qq = tepaB(x + d, x + w - d, true) + `L${f(x + w - d)} ${f(ur - d)}L${f(xb + d)} ${f(ur - d)}L${f(xb + d)} ${f(ys)}`;
    return qq + yoyBT(xb + d, (xa + xb) / 2) + yoyB((xa + xb) / 2, xa - d) + `L${f(xa - d)} ${f(ys)}L${f(xa - d)} ${f(ul - d)}L${f(x + d)} ${f(ul - d)}Z`;
  }

  // Lambri (foydalanuvchi, 2026-11-09): PVX, profil rangida, tik tasmalar 10 sm
  function lambriChiz(x, y, w, h, tur = LAMBRI) {
    const [en, yotiq] = LAMBRI_TUR[tur] || LAMBRI_TUR[LAMBRI];
    let q = rect(x, y, Math.max(w, 0), Math.max(h, 0), "lb");
    if (yotiq) for (let yy = y + en; yy < y + h - 0.5; yy += en) q += chiziq(x, yy, x + w, yy, "lb-ch");
    else for (let xx = x + en; xx < x + w - 0.5; xx += en) q += chiziq(xx, y, xx, y + h, "lb-ch");
    return q;
  }
  // Oyna: gradient va ikkita yaltiroq chiziq (faqat katta chizmada)
  function oyna(x, y, w, h, d, tY = null, pY = null) {
    if (oynaLambri && !tY && !pY) return lambriChiz(x, y, w, h, oynaLambriTur);
    const sh = opts.kichik ? 0 : t * 0.22;
    let q = sh ? yuza(x - sh, y - sh, w + 2 * sh, h + 2 * sh, d - sh, "sht", "", tY, pY) : "";
    q += yuza(x, y, w, h, d, "oy", oynaUslub, tY, pY);
    if (oynaGul) q += yuza(x, y, w, h, d, "gul", `style="fill:url(#${gid}-gul)"`, tY, pY);
    if (!opts.kichik && w > t * 3 && h > t * 3) {
      const yt = tepaY(tY, x + w * 0.5, y, d), yb = pastY(pY, x + w * 0.5, y + h, d);
      const hh = yb - yt;
      for (const [k1, k2] of [[0.18, 0.5], [0.3, 0.58]]) {
        q += chiziq(x + w * (k2 - 0.05), yt + hh * (k1 + 0.06), x + w * (k1 - 0.06), yt + hh * (k2 - 0.02), "nur");
      }
    }
    return q;
  }

  // d0 — boʻlak katagi chetidan tabaqa chetigacha masofa (arka chegarasi uchun)
  // tabaqa ichi impostlari (ichma-ich); har barg boʻlakka bosiladigan yashirin joy (data-ii — boʻlak yoʻli)
  function ichkiChiz(node, x, y, w, h, yol, p) {
    const v = node.yonalish === "vertikal", { ol, imp } = ichkiBolaklar(node, v ? w : h);
    let q = "", off = 0;
    for (const [a, b] of imp) q += v ? rect(x + a, y, b - a, h, "ra im") : rect(x, y + a, w, b - a, "ra im");
    // surish uchun kengroq yashirin joy (data-iimp: boʻlak | tugun yoʻli | chap/tepa boʻlak indeksi | jami)
    // kesish uzunligi impost ustida (hammasi bir xil boʻlsa; 2 tabaqali eshikda L1/L2 farq qilishi mumkin)
    const iv = p != null && opts.kesYoz ? opts.kesYoz.ii[`${p}|${yol.join(".")}`] : null;
    if (iv && iv.length && iv.every((u) => Math.abs(u - iv[0]) < 0.001))
      for (const [a, b] of imp) kesYozuv.push(kesMatn(v ? x + (a + b) / 2 : x + w / 2, v ? y + h / 2 : y + (a + b) / 2, iv[0], v));
    if (p != null) imp.forEach(([a, b], k) => {
      const kk = t * 2.4, m = (a + b) / 2, at = `data-p="${p}" data-iimp="${p}|${yol.join(".")}|${k}|${v ? w : h}"`;
      ichkiImpBos.push(v ? rect(x + m - kk / 2, y, kk, h, "impbos", at) : rect(x, y + m - kk / 2, w, kk, "impbos", at));
    });
    ol.forEach((len, j) => {
      const bola = (node.bolaklar || [])[j], yy = [...yol, j];
      const [bx, by, bw, bh] = v ? [x + off, y, len, h] : [x, y + off, w, len];
      // boʻlak oʻlchami chizmada (foydalanuvchi, 2026-11-09: "impostni 60 ga qanday qoʻyaman"): bosib kiritiladi
      if (p != null && !opts.kichik) {
        const yoz = (node.olchamlar[j] == null ? "≈" : "") + String(yx(len)).replace(".", ",");
        const pw = shrift * (0.6 + 0.5 * yoz.length), ph = shrift * 1.15;
        const mx = v ? bx + bw / 2 : bx + pw / 2 + shrift * 0.4, my = v ? by + bh * 0.85 : by + bh * 0.62;
        ichkiImpBos.push(rect(mx - pw / 2, my - ph / 2, pw, ph, "ol-fon bosiladi", `rx="${f(ph / 2)}"`) +
          matn(mx, my, yoz, 0.8, "yoz olch" + (node.olchamlar[j] == null ? " avto" : "")) +
          rect(mx - pw * 0.8, my - ph, pw * 1.6, ph * 2, "olbos", `data-ol="${p}|ii${yol.join(".")}:${j}"`));
      }
      if (bola && bola.olchamlar) q += ichkiChiz(bola, bx, by, bw, bh, yy, p);
      else {
        if (bola && lambrimi(bola.oyna_turi)) q += lambriChiz(bx, by, bw, bh, bola.oyna_turi);
        if (p != null) ichkiBos.push(rect(bx, by, Math.max(bw, 0.1), Math.max(bh, 0.1), "bos ii", `data-p="${p}" data-ii="${yy.join(".")}"`));
      }
      off += len + ICHKI_IMPOST;
    });
    return q;
  }
  const ichkiBos = [], ichkiImpBos = [], kesYozuv = [];
  // profil ustidagi kesish uzunligi — koʻzga tashlanmaydigan kichik yozuv (foydalanuvchi, 2026-11-15)
  const kesMatn = (x, y, u, tik) => matn(x, y, String(yx(u)).replace(".", ","), 0.5, "kes-yoz",
    tik ? `transform="rotate(-90 ${f(x)} ${f(y)})"` : "");
  function tabaqa(x, y, w, h, petlya, dvaynoy, ruchkaBor, fortochka, d0, tY = null, pY = null, eshik = false, ii = null) {
    // tabaqa rama/impost ichki chetidan kattaroq — ustiga kirib turadi (foydalanuvchi, 2026-11-08)
    // eshik tabaqasi (Balkon Oʻrta V707 / Qanot V708) rom tabaqasidan (V702) kengroq (foydalanuvchi, 2026-11-08)
    const i = -t * 0.15, ic = i + t * (eshik && !kichikEshik ? 1.3 : 0.8);
    // 2 tabaqali eshikda tabaqalar bir-biriga minmaydi: tutashgan tomonda chetga chiqmaydi, oraliq kichik
    // tirqish (foydalanuvchi, 2026-11-14, Romchi kabi)
    const tir = t * 0.08, il = ii && ii.tutash === "chap" ? tir : i, ir = ii && ii.tutash === "ong" ? tir : i;
    let q = yuza(x + il, y + i, w - il - ir, h - 2 * i, d0 + i, "tb", "", tY, pY) + oyna(x + ic, y + ic, w - 2 * ic, h - 2 * ic, d0 + ic, tY, pY);
    const x1 = x + ic, x2 = x + w - ic, xo = (x1 + x2) / 2;
    const tepa = (xx) => tepaY(tY, xx, y + ic, d0 + ic);  // oyna tepasi shu nuqtada
    const past = (xx) => pastY(pY, xx, y + h - ic, d0 + ic);  // oyna pasti
    // tabaqa ichidagi M702 impost (foydalanuvchi, 2026-11-09): boʻlaklar ichki chetdan impost chetigacha
    if (ii && ii.ii && !tY && !pY) q += ichkiChiz(ii.ii, x1, y + ic, x2 - x1, h - 2 * ic, [], opts.kichik ? null : ii.p);
    // kesish oʻlchami tabaqa profilining oʻzida (foydalanuvchi, 2026-11-14): eni — pastki profilda, boʻyi — yon profilda
    const tl = !opts.kichik && opts.tabOl && ii && ii.p != null ? opts.tabOl[ii.p] : null;
    if (tl && tl.length) {
      const tt = (ii.l && tl.find((z) => z.joy.endsWith(ii.l))) || tl[0];
      const taxta = (mx, my, qiymat, kalit) => {
        const yoz = String(yx(qiymat)).replace(".", ","), pw = shrift * (0.6 + 0.5 * yoz.length), ph = shrift * 1.15;
        return rect(mx - pw / 2, my - ph / 2, pw, ph, "ol-fon bosiladi tab-ol", `rx="${f(ph / 2)}"`) + matn(mx, my, yoz, 0.8, "yoz olch") +
          rect(mx - pw * 0.7, my - ph, pw * 1.4, ph * 2, "olbos", `data-tob="${kalit}"`);
      };
      const k_ = `${ii.p}|${ii.l || ""}`, yon = petlya === "ong" ? x + w - (i + ic) / 2 : x + (i + ic) / 2;
      ichkiImpBos.push(taxta(xo, y + h - (i + ic) / 2, tt.en, `${k_}|en`) +
        (fortochka ? "" : taxta(yon, y + ic + (h - 2 * ic) * 0.3, tt.boy, `${k_}|boy`)));
    }
    // mijoz PDF i (foydalanuvchi, 2026-11-16): tabaqa ichida qanot oʻlchami (hisob.py belgilangan) — kichik, kulrang, xira
    const qy = opts.qanotYoz && ii && ii.p != null ? opts.qanotYoz[ii.p] : null;
    if (qy && qy.length) {
      const tt = (ii.l && qy.find((z) => z.joy.endsWith(ii.l))) || qy[0];
      const yoz = `${String(yx(tt.en)).replace(".", ",")} × ${String(yx(tt.boy)).replace(".", ",")}`;
      const kat = Math.min(0.8, ((x2 - x1) * 0.8) / (shrift * 0.55 * yoz.length));
      q += matn(xo, (tepa(xo) + past(xo)) / 2, yoz, kat, "yoz qanot-ol");
    }
    if (!opts.kichik) {
      const ptL = ii && ii.p != null ? (opts.tabOl && opts.tabOl[ii.p]) || (opts.qanotYoz && opts.qanotYoz[ii.p]) : null;
      const ptT = ptL && ptL.length ? (ii.l && ptL.find((z) => z.joy.endsWith(ii.l))) || ptL[0] : null;
      const ptN = ptT && ptT.petlya > 0 ? ptT.petlya : 0;
      const pt = (px, py, pw, ph) => rect(px, py, pw, ph, "pt", `rx="${f(Math.min(pw, ph) * 0.3)}"`);
      const a = t * 0.32, b = t * 1.5;  // petlya qalinligi va uzunligi
      const joylar = (n, u1, u2) => Array.from({ length: n }, (_, j) => u1 + ((u2 - u1) * (n === 1 ? 0.5 : 0.1 + (0.8 * j) / (n - 1))));
      if (fortochka) {
        const n = ptN || (w > 100 ? 3 : 2), yy = petlya === "tepa" ? tepa(xo) - ic + i - a / 2 : past(xo) + ic - i - a / 2;
        for (const px of joylar(n, x1, x2)) q += pt(px - b / 2, yy, b, a);
      } else {
        // soni hisobdan (hisobot.tabaqa_petlya, pyChizma → tabOl / qanotYoz; foydalanuvchi, 2026-11-19); yoʻq boʻlsa — taxminiy
        // dvaynoy — doim 2 ta koʻrinadi (foydalanuvchi, 2026-12-05: "2 dona petle koʻrinadi, 3 ta emas"; hisobda komplekt)
        const n = dvaynoy && !eshik ? 2 : ptN || (eshik ? (h > 260 ? 4 : 3) : h < 90 ? 2 : 3);
        const xx = petlya === "ong" ? x + w - i - a / 2 : x + i - a / 2, ex = petlya === "ong" ? x2 : x1;
        for (const py of joylar(n, tepa(ex), past(ex))) q += pt(xx, py - b / 2, a, b);
      }
    }
    const ru = (rx, ry, rw, rh) => rect(rx, ry, rw, rh, "ru", `rx="${f(Math.min(rw, rh) / 2)}"`);
    if (fortochka) {
      // uchburchak uchi ruchka (chit-chit) tomonida, petlya qarama-qarshi tomonda (foydalanuvchi, 2026-11-05)
      if (petlya === "tepa") {
        q += chiziq(x1, tepa(x1), xo, past(xo)) + chiziq(x2, tepa(x2), xo, past(xo));
        return q + ru(x + w / 2 - t * 0.9, past(xo) + t * 0.2, t * 1.8, t * 0.38);
      }
      q += chiziq(x1, past(x1), xo, tepa(xo)) + chiziq(x2, past(x2), xo, tepa(xo));
      return q + ru(x + w / 2 - t * 0.9, tepa(xo) - t * 0.6, t * 1.8, t * 0.38);
    }
    // uchburchak uchi ruchka tomonida, petlya qarama-qarshi tomonda (foydalanuvchi, 2026-11-05)
    const ym = (tepa(xo) + past(xo)) / 2;
    if (petlya === "ong") q += chiziq(x2, tepa(x2), x1, ym) + chiziq(x2, past(x2), x1, ym);
    else q += chiziq(x1, tepa(x1), x2, ym) + chiziq(x1, past(x1), x2, ym);
    // dvaynoy: yon uchburchak + uchi TEPADAGI uchburchak (foydalanuvchi, 2026-12-05: "pastga emas tepaga qarasin uchi";
    // oldin 2026-11-05 namunasida uchi pastda edi) — pastki burchaklardan tepa oʻrtasiga
    if (dvaynoy) q += chiziq(x1, past(x1), xo, tepa(xo), "ch uz") + chiziq(x2, past(x2), xo, tepa(xo), "ch uz");
    if (ruchkaBor !== false && eshik && !opts.kichik) {
      // eshik ruchkasi (foydalanuvchi, 2026-11-08): plastina, tabaqa ichiga qaragan dastak, kalit teshigi
      const pw = t * 0.55, ph = t * 3.4, chapda = petlya === "ong";
      const px = chapda ? x + i + t * 0.2 : x + w - i - t * 0.2 - pw;
      const yr = Math.min(ym, past(chapda ? x1 : x2) - ph * 0.6);
      q += rect(px, yr - ph * 0.35, pw, ph, "ru-pl", `rx="${f(pw * 0.25)}"`);
      const dl = t * 2.8, dh = t * 0.42, cx = px + pw / 2;
      q += rect(chapda ? cx - dh / 2 : cx - dl + dh / 2, yr - dh / 2, dl, dh, "ru", `rx="${f(dh / 2)}"`);
      q += `<circle cx="${f(cx)}" cy="${f(yr - dh / 2)}" r="${f(dh * 0.75)}" class="ru"/>`;
      q += `<circle cx="${f(cx)}" cy="${f(yr + ph * 0.38)}" r="${f(pw * 0.22)}" class="ru-kt"/>` + rect(cx - pw * 0.07, yr + ph * 0.38, pw * 0.14, pw * 0.42, "ru-kt");
    } else if (ruchkaBor !== false) {
      const rx = petlya === "ong" ? x + i + t * 0.22 : x + w - i - t * 0.6;
      q += ru(rx, ym - t * 1.1, t * 0.38, t * 2.2);
    }
    return q;
  }

  s += `<defs>
    <linearGradient id="${gid}-ra" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--rama-1)"/><stop offset="1" style="stop-color:var(--rama-2)"/></linearGradient>
    <linearGradient id="${gid}-oy" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--oyna-1)"/><stop offset="1" style="stop-color:var(--oyna-2)"/></linearGradient>
    ${oynaGradlar}
    <pattern id="${gid}-gul" width="${f(t * 1.1)}" height="${f(t * 1.1)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${f(t * 0.16)}" height="${f(t * 1.1)}" fill="rgba(255,255,255,.5)"/></pattern>
  </defs>`;

  const rama = k.rama ?? (typeof zakaz !== "undefined" && zakaz && zakaz.umumiy ? zakaz.umumiy.rama : null);
  const eF = rama === "F703" || rama === "7051" || (typeof pvxToliq === "function" && pvxToliq(rama)) ? t * 0.45 : 0;
  if (eF) {
    const e = eF, yaqin = (u, v) => Math.abs(u - v) < 0.01;
    for (const o of g.barglar) {
      const a = o.rama || g.ramalar[0], aY = a.y || 0, aH = aY + (a.h ?? H);
      if (o.u) {
        // portal U oynasi: ramaga tegadigan tomonlari (chap, oʻng, tepa, past) e ichkariga
        const u = o.u;
        o.u = { ...u, eL: yaqin(u.ux, a.x) ? e : 0, eR: yaqin(u.ux + u.uw, a.x + a.w) ? e : 0, eT: yaqin(o.y, aY) ? e : 0,
          eBL: yaqin(u.ul, aH) ? e : 0, eBR: yaqin(u.ur, aH) ? e : 0 };
        continue;
      }
      if (yaqin(o.x, a.x)) { o.x += e; o.w -= e; }
      if (yaqin(o.x + o.w, a.x + a.w)) o.w -= e;
      if (!o.tY && yaqin(o.y, aY)) { o.y += e; o.h -= e; }
      // rama arkasiga tegsa: yoy e ichkariga (konsentrik) — yoyY(yangi, x, d) = yoyY(eski, x, d + e)
      if (o.tY && o.tY === g.ark) o.tY = { ...o.tY, R: o.tY.R - e, y0: o.tY.y0 + e };
      if (!o.pY && yaqin(o.y + o.h, aH)) o.h -= e;
    }
  }
  const belgi = opts.kichik ? {} : belgilar(g.barglar);
  for (const r of g.ramalar) {
    if (r.asosiy && ark) {
      // arkali rama: tashqi va ichki chegara orasidagi tasma
      s += `<path d="${shakl(0, 0, L, H, 0, ark)} ${shakl(t + eF, t + eF, L - 2 * (t + eF), H - 2 * (t + eF), t + eF, ark)}" class="ra" fill-rule="evenodd"/>`;
      continue;
    }
    // kosa ichki cheti ham chiziladi (halqa; foydalanuvchi, 2026-11-18 — impost kosaga taqalgani koʻrinsin)
    const ki = t + eF;
    s += r.w > 2 * ki && r.h > 2 * ki
      ? `<path d="M${f(r.x)} ${f(r.y)}h${f(r.w)}v${f(r.h)}h${f(-r.w)}Z M${f(r.x + ki)} ${f(r.y + ki)}h${f(r.w - 2 * ki)}v${f(r.h - 2 * ki)}h${f(-(r.w - 2 * ki))}Z" class="ra" fill-rule="evenodd"/>`
      : rect(r.x, r.y, r.w, r.h, "ra");
  }
  // Lapsha (H702): ramalar orasida alohida koʻrinadigan tasma, oʻrtasida uzuq chiziq (foydalanuvchi, 2026-11-09)
  for (const l of g.lapshalar) {
    const v = l.w < l.h, q = t * 0.9;
    s += v ? rect(l.x + l.w / 2 - q / 2, l.y, q, l.h, "lap") + chiziq(l.x + l.w / 2, l.y + q, l.x + l.w / 2, l.y + l.h - q, "lap-ch")
           : rect(l.x, l.y + l.h / 2 - q / 2, l.w, q, "lap") + chiziq(l.x + q, l.y + l.h / 2, l.x + l.w - q, l.y + l.h / 2, "lap-ch");
  }
  // impostlar tabaqadan oldin: tabaqa impost ustiga kirib turadi, petlya koʻrinadi
  // impost uchi: rama yoyidan t, impost yoyidan t/2 ichkarida
  const ichOf = (yo) => (yo ? (yo.rama ? t : t / 2) : t);
  // Haqiqatdagidek (foydalanuvchi, 2026-11-18): impost uchi kosaga tegsa kosa ichki chetidan (t), boshqa impostga tegsa
  // uning chetidan (t/2) boshlanadi — oldin har doim t edi, impostlar orasida boʻshliq qolardi
  const yaqin = (a, b) => Math.abs(a - b) < 0.01;
  const ramasi = (x, y) => { let r = null; for (const q of g.ramalar) if (x >= q.x - 0.01 && x <= q.x + q.w + 0.01 && y >= q.y - 0.01 && y <= q.y + q.h + 0.01) r = q; return r; };
  const uchOf = (yo, ramada) => (yo ? ichOf(yo) : ramada ? t + eF : t / 2);
  for (const c of g.impostlar) {
    if (c.portalTepa) { s += rect(c.x - t / 2, c.y1 + t, t, c.y2 - c.y1 - t - t / 2, "ra im"); continue; }
    if (c.portalTik) { s += rect(c.x - t / 2, c.y1, t, c.y2 - t - c.y1, "ra im"); continue; }
    if (c.yoy && c.portalYoy) {
      // Portal arkasi (foydalanuvchi, 2026-12-05: "tekis va chiroyli chizilmadi"): tasma ustunlarning tashqi chetidan
      // ichki chetigacha toʻliq (oldin x boʻyicha t/2 qisqa kesilib, ustun bilan orasida oq pona qolardi);
      // chetlarda nuqtalar zich (tik urinma joyida siniq chiqmasin), yoy ustun boshlanadigan ys gacha tushadi
      const ys = c.yoy.y0 + c.yoy.c, n = 72, nx = (x1, x2, j) => x1 + ((x2 - x1) * (1 - Math.cos((Math.PI * j) / n))) / 2;
      const ta = c.x1 - t / 2, tb = c.x2 + t / 2, ia = c.x1 + t / 2, ib = c.x2 - t / 2;
      let p = `M${f(ta)} ${f(ys)}`;
      for (let j = 0; j <= n; j++) { const xx = nx(ta, tb, j); p += "L" + f(xx) + " " + f(Math.min(ys, yoyY(c.yoy, xx, -t / 2))); }
      p += `L${f(tb)} ${f(ys)}L${f(ib)} ${f(ys)}`;
      for (let j = n; j >= 0; j--) { const xx = nx(ia, ib, j); p += "L" + f(xx) + " " + f(Math.min(ys, yoyY(c.yoy, xx, t / 2))); }
      s += `<path d="${p}L${f(ia)} ${f(ys)}Z" class="ra im"/>`;
      continue;
    }
    if (c.yoy) {
      // egilgan impost: yoy boʻylab t qalinlikdagi tasma
      const n = Math.max(12, Math.ceil(((c.x2 - c.x1) / L) * 64));
      const xa = c.x1 + t * 0.5, xb = c.x2 - t * 0.5;
      let p = "";
      for (let j = 0; j <= n; j++) { const xx = xa + ((xb - xa) * j) / n; p += (j ? "L" : "M") + f(xx) + " " + f(yoyY(c.yoy, xx, -t / 2)); }
      for (let j = n; j >= 0; j--) { const xx = xa + ((xb - xa) * j) / n; p += "L" + f(xx) + " " + f(yoyY(c.yoy, xx, t / 2)); }
      s += `<path d="${p}Z" class="ra im"/>`;
      continue;
    }
    if (c.tashqi) {
      // tashqi chetigacha impost: rama chetigacha boradi (kosa shu yerda boʻlinadi)
      s += c.x1 === c.x2 ? rect(c.x1 - t / 2, c.y1, t, c.y2 - c.y1, "ra") : rect(c.x1, c.y1 - t / 2, c.x2 - c.x1, t, "ra");
      continue;
    }
    if (c.chift) {
      // Chift Quloq: ramani boʻladi — tashqi chetgacha, ikki rama cheti va oʻrtada tirqish (Romchi kabi)
      const q = t * 0.12;
      s += c.x1 === c.x2
        ? rect(c.x1 - t / 2, c.y1, t, c.y2 - c.y1, "ra") + rect(c.x1 - q / 2, c.y1, q, c.y2 - c.y1, "chift-ch")
        : rect(c.x1, c.y1 - t / 2, c.x2 - c.x1, t, "ra") + rect(c.x1, c.y1 - q / 2, c.x2 - c.x1, q, "chift-ch");
      continue;
    }
    const rr = ramasi((c.x1 + c.x2) / 2, (c.y1 + c.y2) / 2);
    if (c.x1 === c.x2) {
      const a = uchOf(c.tY, !rr || yaqin(c.y1, rr.y)), b2 = uchOf(c.pY, !rr || yaqin(c.y2, rr.y + rr.h));
      s += yuza(c.x1 - t / 2, c.y1 + a, t, c.y2 - c.y1 - a - b2, a, "ra im", "", c.tY, c.pY, b2);
    } else {
      const a = !rr || yaqin(c.x1, rr.x) ? t + eF : t / 2, b2 = !rr || yaqin(c.x2, rr.x + rr.w) ? t + eF : t / 2;
      s += yuza(c.x1 + a, c.y1 - t / 2, c.x2 - c.x1 - a - b2, t, ichOf(c.tY), "ra im", "", c.tY, null);
    }
  }
  for (const o of g.barglar) {
    const d = t * 0.5;
    const x = o.x + d, y = o.y + d, w = o.w - 2 * d, h = o.h - 2 * d;
    const b = o.b, tY = o.tY, pY = o.pY;
    oynaTanla(o.p);
    if (o.u) {
      if (!opts.kichik) s += `<path d="${uYol(o, d + t * 0.08, t - d)}" class="sht"/>`;
      s += `<path d="${uYol(o, d + t * 0.3, t - d)}" class="oy" ${oynaUslub}/>`;
      if (oynaGul) s += `<path d="${uYol(o, d + t * 0.3, t - d)}" class="gul" style="fill:url(#${gid}-gul)"/>`;
      continue;
    }
    if (b.tur === "gluxoy") {
      // gluxoy oyna kosa ichki chetidan boshlanadi (kosa ustiga chiqmaydi; foydalanuvchi, 2026-11-18); impost yonida — t/2, yoyda — oldingidek
      // keng kosada (eF) barg allaqachon eF ichkariga surilgan
      const r = o.rama, yq = (a, b, ich) => r && (yaqin(a, b) || (eF && yaqin(a, b + ich * eF)));
      const ch = yq(o.x, r.x, 1) ? t : d, on = yq(o.x + o.w, r.x + r.w, -1) ? t : d;
      const tp = !tY && yq(o.y, r.y, 1) ? t : d, ps = !pY && yq(o.y + o.h, r.y + r.h, -1) ? t : d;
      const gx = o.x + ch, gy = o.y + tp, gw = o.w - ch - on, gh = o.h - tp - ps;
      s += oyna(gx + t * 0.3, gy + t * 0.3, gw - t * 0.6, gh - t * 0.6, d + t * 0.3, tY, pY);
    }
    else if (b.tur === "tabaqa") s += tabaqa(x, y, w, h, b.petlya_tomoni || (b.fortochka ? "past" : "chap"), b.dvaynoy, true, b.fortochka, d, tY, pY, false, { ii: b.tabaqa_impost, p: o.p });
    else if (b.tur === "eshik") {
      if (b.tabaqa_soni === 2) {
        const aktiv = b.aktiv || "ong", e = o.esh;
        // tabaqalar L1 / L2 nisbatida (ruchkali — L1)
        const wc = e && e.jami > 0 ? w * Math.min(0.9, Math.max(0.1, (aktiv === "chap" ? e.L1 : e.L2) / e.jami)) : w / 2;
        const shu = opts.kesYoz && opts.kesYoz.shtulp[o.p];
        if (shu != null) kesYozuv.push(kesMatn(x + wc, y + h * 0.75, shu, true));  // shtulp — tabaqalar tutashgan joyda
        s += tabaqa(x, y, wc, h, "chap", false, aktiv === "chap", false, d, tY, pY, true, { ii: b.tabaqa_impost, p: o.p, tutash: "ong", l: aktiv === "chap" ? "L1" : "L2" }) + tabaqa(x + wc, y, w - wc, h, "ong", false, aktiv === "ong", false, d, tY, pY, true, { ii: b.tabaqa_impost, p: o.p, tutash: "chap", l: aktiv === "ong" ? "L1" : "L2" });
      } else s += tabaqa(x, y, w, h, b.petlya_tomoni || "chap", false, true, false, d, tY, pY, true, { ii: b.tabaqa_impost, p: o.p });
    } else s += rect(x, y, w, h, "xt");
  }
  if (!opts.kichik) {
    for (const o of g.barglar) {
      // F1 / C1 / E1 — boʻlakning chap tepa burchagida mayda, xira (foydalanuvchi, 2026-11-15: xalaqit qilmasin)
      const bx = o.x + t * 1.6, by = tepaY(o.tY, bx, o.y, t) + t * 0.6 + shrift * 0.45;
      s += nishon(bx, by, belgi[o.p]);
      const bosCls = "bos" + (o.p === opts.tanlangan ? " tanl" : "");
      s += o.u ? `<path d="${uYol(o, 0)}" class="${bosCls}" data-p="${o.p}"/>` : yuza(o.x, o.y, o.w, o.h, 0, bosCls, `data-p="${o.p}"`, o.tY, o.pY);
    }
    if (opts.kesYoz) {
      const Y = opts.kesYoz, cT = (t + eF) / 2;
      for (const r of g.ramalar) {
        const lst = Y.rama[r.p] || [], top = (nm) => (lst.find((z) => z.nomi === nm) || {}).uzunlik;
        const eni = top("Rama eni"), boy = top("Rama boʻyi"), arka = top("Rama arka");
        const bol = g.impostlar.filter((c) => c.p === r.p && (c.chift || c.tashqi)), ks = Y.kosa[r.p];
        const tikBol = bol.length && bol[0].x1 === bol[0].x2;
        if (ks && bol.length) {
          // kosa chift / tashqi impost chizigʻida boʻlingan: har boʻlakka alohida
          const ch = [tikBol ? r.x : r.y, ...bol.map((c) => (tikBol ? c.x1 : c.y1)).sort((a, b) => a - b), tikBol ? r.x + r.w : r.y + r.h];
          ks.forEach((u, j) => {
            if (j + 1 >= ch.length) return;
            const m = (ch[j] + ch[j + 1]) / 2;
            kesYozuv.push(tikBol ? kesMatn(m, r.y + cT, u) + kesMatn(m, r.y + r.h - cT, u) : kesMatn(r.x + cT, m, u, true) + kesMatn(r.x + r.w - cT, m, u, true));
          });
        }
        // ustun ichidagi chift kesgan kosa boʻlaklari (foydalanuvchi, 2026-11-15) — shu tomonda butun uzunlik oʻrniga
        const kes = (Y.kesik || {})[r.p] || [], kesT = new Set(kes.map((z) => z.tomon));
        for (const z of kes) {
          if (z.tomon === "chap" || z.tomon === "ong") kesYozuv.push(kesMatn(z.tomon === "chap" ? r.x + cT : r.x + r.w - cT, r.y + z.joy, z.u, true));
          else kesYozuv.push(kesMatn(r.x + z.joy, z.tomon === "tepa" ? r.y + cT : r.y + r.h - cT, z.u));
        }
        if (eni && !(ks && tikBol)) {
          if (!kesT.has("past")) kesYozuv.push(kesMatn(r.x + r.w / 2, r.y + r.h - cT, eni));
          if (!(r.asosiy && ark) && !kesT.has("tepa")) kesYozuv.push(kesMatn(r.x + r.w / 2, r.y + cT, eni));
        }
        if (arka && r.asosiy && ark) kesYozuv.push(kesMatn(r.x + r.w / 2, r.y + cT, arka));
        if (boy && !(ks && bol.length && !tikBol)) {
          const my = r.asosiy && ark ? r.y + r.h * 0.7 : r.y + r.h / 2;
          if (!kesT.has("chap")) kesYozuv.push(kesMatn(r.x + cT, my, boy, true));
          if (!kesT.has("ong")) kesYozuv.push(kesMatn(r.x + r.w - cT, my, boy, true));
        }
      }
      for (const c of g.impostlar) {
        if (c.p == null || !c.i) continue;
        const u = Y.imp[`${c.p}|${c.i}`];
        if (u == null) continue;
        kesYozuv.push(c.x1 === c.x2 ? kesMatn(c.x1, (c.y1 + c.y2) / 2, u, true) : kesMatn((c.x1 + c.x2) / 2, c.y1, u));
      }
    }
    s += kesYozuv.join("") + ichkiBos.join("") + ichkiImpBos.join("");
  }
  // Impost va lapsha bosiladigan (tanlab 🗑 bilan olinadi): ingichka boʻlgani uchun kengroq yashirin joy
  if (!opts.kichik) {
    const k_ = t * 2.4;
    const bosq = (x, y, w, h, kal) => rect(x, y, w, h, "impbos" + (kal === opts.tanlanganImpost ? " tanl" : ""), `data-imp="${kal}"`);
    for (const c of g.impostlar) {
      if (c.p == null) continue;
      s += c.x1 === c.x2 ? bosq(c.x1 - k_ / 2, c.y1 + t, k_, c.y2 - c.y1 - 2 * t, `${c.p}|${c.i}`) : bosq(c.x1 + t, c.y1 - k_ / 2, c.x2 - c.x1 - 2 * t, k_, `${c.p}|${c.i}`);
    }
    for (const l of g.lapshalar) {
      const v = l.w < l.h, cx = l.x + l.w / 2, cy = l.y + l.h / 2;
      s += v ? bosq(cx - k_ / 2, l.y, k_, l.h, `${l.p}|${l.i}`) : bosq(l.x, cy - k_ / 2, l.w, k_, `${l.p}|${l.i}`);
    }
  }
  // F1 / C1 / E1 belgisi: mayda xira yozuv, bosishga xalaqit qilmaydi
  function nishon(x, y, m) {
    return `<text x="${f(x)}" y="${f(y)}" font-size="${f(shrift * 0.62)}" class="belgi-yoz" dominant-baseline="central">${esc(m)}</text>`;
  }

  // Oʻlcham chiziqlari: tik boʻlinishlar pastda, yotiqlari oʻngda; umumiy L pastda, H chapda.
  // Uchlari qiya chiziqcha (arxitektura uslubi), qiymat yumaloq taxtachada.
  let pastQator = 0, ongQator = 0, chapQator = 0;
  const olchamChizigi = (x1, y1, x2, y2, qiymat, avto, kalit, uzat, cls = "") => {
    const yot = y1 === y2;
    const uz = qadam * 0.16;
    let q = "";
    if (uzat != null) {
      q += yot ? chiziq(x1, uzat, x1, y1 + uz, "ol-uzat") + chiziq(x2, uzat, x2, y1 + uz, "ol-uzat")
               : chiziq(uzat, y1, x1 + uz, y1, "ol-uzat") + chiziq(uzat, y2, x1 + uz, y2, "ol-uzat");
    }
    q += chiziq(x1, y1, x2, y2, "ol") + chiziq(x1 - uz, y1 + uz, x1 + uz, y1 - uz, "ol qiya") + chiziq(x2 - uz, y2 + uz, x2 + uz, y2 - uz, "ol qiya");
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const yozuv = (avto ? "≈" : "") + String(yx(qiymat)).replace(".", ",");
    // yozuv oʻlcham chizigʻiga sigʻmasa — kichrayadi, qoʻshnisiga tegmaydi (foydalanuvchi, 2026-12-05: "≈127," kesilib qolardi)
    const uzun = Math.hypot(x2 - x1, y2 - y1), pw0 = shrift * (0.7 + 0.56 * yozuv.length);
    const kk = Math.max(0.45, Math.min(1, (uzun * 0.94) / pw0));
    const pw = pw0 * kk, ph = shrift * 1.3 * kk;
    const pill = rect(mx - pw / 2, my - ph / 2, pw, ph, "ol-fon" + (kalit ? " bosiladi" : "") + cls, `rx="${f(ph / 2)}"`) +
      matn(mx, my, yozuv, 0.9 * kk, "yoz olch" + (avto ? " avto" : "") + cls);
    q += yot ? pill : `<g transform="rotate(-90 ${f(mx)} ${f(my)})">${pill}</g>`;
    if (kalit) {
      q += yot ? rect(x1, my - qadam * 0.45, x2 - x1, qadam * 0.9, "olbos", `data-ol="${kalit}"`)
               : rect(mx - qadam * 0.45, y1, qadam * 0.9, y2 - y1, "olbos", `data-ol="${kalit}"`);
    }
    return q;
  };
  if (!opts.kichik) {
    const tik = g.bolinishlar.filter((b) => b.v).sort((a, b) => a.chuqur - b.chuqur);
    const yotiq = g.bolinishlar.filter((b) => !b.v).sort((a, b) => a.chuqur - b.chuqur);
    for (const b of tik) {
      const yy = H + qadam * (++pastQator);
      let q = b.x;
      b.s.forEach((o, i) => { s += olchamChizigi(q, yy, q + o, yy, o, b.olchamlar[i] == null, `${b.p}|${i}`, H + qadam * 0.2); q += o + (b.oraliq || 0); });
    }
    // Bir xil yotiq boʻlinishlar (ustunlarda bir xil balandlikda, bir xil oʻlcham) — bitta oʻlcham qatori
    // (foydalanuvchi, 2026-12-05: 8 ustunli vitrajda oʻngda "≈109 / 250" 8 marta yonma-yon chiqardi).
    // Bosilsa — hammasiga bitta qiymat (kalitlar ";" bilan).
    // Boʻlak foydalanuvchi oʻzi bosib belgilagan boʻlsa (foydalanuvchi, 2026-12-05: "oʻziga bosib belgilansa aynan oʻsha, boʻlmasa hammasi") —
    // uning ustunidagi (eng yaqin) yotiq boʻlinish alohida toʻq sariq qator: bosilsa faqat shu ustun oʻzgaradi.
    const tp = opts.ustunAjrat, ajrat = tp == null ? null : yotiq.filter((b) => b.p === "" || tp === b.p || String(tp).startsWith(b.p + "."))
      .sort((a, b) => yolQism(b.p).length - yolQism(a.p).length)[0];
    const yGuruh = new Map();
    for (const b of yotiq) {
      const kal = b === ajrat ? "t" + b.p : b.egilgan != null ? "e" + b.p
        : [yx(b.y), b.oraliq || 0, b.s.map(yx).join("/"), b.olchamlar.map((x) => (x == null ? "n" : "q")).join("")].join("|");
      if (!yGuruh.has(kal)) yGuruh.set(kal, []);
      yGuruh.get(kal).push(b);
    }
    for (const gr of yGuruh.values()) {
      const b = gr[0];
      const xx = L + qadam * (++ongQator);
      let q = b.y;
      const cls = b === ajrat && yotiq.length > 1 ? " tanl-ol" : "";
      b.s.forEach((o, i) => { s += olchamChizigi(xx, q, xx, q + o, o, b.olchamlar[i] == null, gr.map((x) => `${x.p}|${i}`).join(";"), L + qadam * 0.2, cls); q += o + (b.oraliq || 0); });
      if (b.egilgan != null) {
        // yoy impost chuqurligi: choʻqqidan uchlarigacha (≈ — arkaga parallel)
        const x2 = L + qadam * (++ongQator);
        s += olchamChizigi(x2, b.y + b.s[0], x2, b.y + b.s[0] + b.egilgan, b.egilgan, b.parallel, `${b.p}|yoy`);
      }
    }
    // 2 tabaqali eshik: L1 / L2 (tabaqa eni), bosib oʻzgartiriladi
    for (const o of g.barglar.filter((o) => o.esh)) {
      const e = o.esh, yy = H + qadam * (++pastQator), d = t * 0.5;
      const chap = e.aktiv === "chap" ? ["A1", e.A1] : ["A2", e.A2], ong = e.aktiv === "chap" ? ["A2", e.A2] : ["A1", e.A1];
      const xm = o.x + Math.min(o.w * 0.9, Math.max(o.w * 0.1, chap[1]));
      s += olchamChizigi(o.x, yy, xm, yy, chap[1], e.avto, `${o.p}|${chap[0]}`, H + qadam * 0.2) +
        olchamChizigi(xm, yy, o.x + o.w, yy, ong[1], e.avto, `${o.p}|${ong[0]}`, H + qadam * 0.2);
    }
    for (const pt of g.portallar) {
      const yy = H + qadam * (++pastQator);
      s += olchamChizigi(pt.x, yy, pt.xa, yy, pt.xa - pt.x, pt.chapAvto, `${pt.p}|chap`, H + qadam * 0.2) +
        olchamChizigi(pt.xa, yy, pt.xb, yy, pt.xb - pt.xa, true, null, H + qadam * 0.2) +
        olchamChizigi(pt.xb, yy, pt.x + pt.w, yy, pt.x + pt.w - pt.xb, pt.ongAvto, `${pt.p}|ong`, H + qadam * 0.2);
      let xx = L + qadam * (++ongQator);
      s += olchamChizigi(xx, pt.y, xx, pt.y + pt.tepa, pt.tepa, false, `${pt.p}|tepa`, L + qadam * 0.2) +
        olchamChizigi(xx, pt.y + pt.tepa, xx, pt.ys, pt.c, pt.parallel, `${pt.p}|yoy`);
      // yon yotiq impostlar (foydalanuvchi, 2026-12-06: "impost teng siljimasin"): teng boʻlsa bitta oʻlcham — ikkalasi birga;
      // pastki yon boʻlak bosib belgilangan boʻlsa — ikkala oʻlcham, belgilangani ajratilgan
      const tomon = portalTomon(pt.p, opts.ustunAjrat);
      const birga = pt.yl != null && pt.yl === pt.yr && !tomon;
      for (const [kal, yv] of birga ? [["chap_boy", pt.yl]] : [["chap_boy", pt.yl], ["ong_boy", pt.yr]]) {
        xx = L + qadam * (++ongQator);
        s += olchamChizigi(xx, pt.y, xx, yv ?? pt.y + pt.h, (yv ?? pt.y + pt.h) - pt.y, yv == null, `${pt.p}|${kal}`, undefined, tomon === kal ? " tanl-ol" : "");
      }
    }
    if (ark) {
      const xx = L + qadam * (++ongQator);
      s += olchamChizigi(xx, 0, xx, ark.a, ark.a, false, "arka");
    }
    // kalta ramalar: oʻz boʻyi (oʻngda) yoki eni (pastda), bosib oʻzgartiriladi
    for (const r of g.qisqalar.filter((r) => r.kal === "boy")) {
      if (r.x + r.w / 2 < L / 2) {
        const xx = -qadam * (2 + chapQator++);
        s += olchamChizigi(xx, r.y, xx, r.y + r.h, r.h, false, `${r.p}|boy`, r.x - qadam * 0.2);
      } else {
        const xx = L + qadam * (++ongQator);
        s += olchamChizigi(xx, r.y, xx, r.y + r.h, r.h, false, `${r.p}|boy`, r.x + r.w + qadam * 0.2);
      }
    }
    for (const r of g.qisqalar.filter((r) => r.kal === "en")) {
      const yy = H + qadam * (++pastQator);
      s += olchamChizigi(r.x, yy, r.x + r.w, yy, r.w, false, `${r.p}|en`, H + qadam * 0.2);
    }
    s += olchamChizigi(0, H + qadam * (++pastQator), L, H + qadam * pastQator, L, false, "L", H + qadam * 0.2);
    s += olchamChizigi(-qadam, 0, -qadam, H, H, false, "H", -qadam * 0.2);
  }
  const chap = opts.kichik ? t : qadam * (1.6 + chapQator), tepa = opts.kichik ? t : qadam * 0.6;
  const vb = `${f(-chap)} ${f(-tepa)} ${f(L + chap + (opts.kichik ? t : qadam * (ongQator + 0.7)))} ${f(H + tepa + (opts.kichik ? t : qadam * (pastQator + 0.7)))}`;
  // zakaz qatori kichik rasmi (foydalanuvchi, 2026-11-16): tashqi toʻq kulrang kontur — oq rom oq fonda ham aniq
  if (opts.mini) s += `<path d="${shakl(0, 0, L, H, 0, ark)}" class="kontur"/>`;
  return `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" class="chizma${opts.kichik ? " kichik" : ""}${opts.mini ? " mini" : ""}" style="--g-ra:url(#${gid}-ra);--g-oy:url(#${gid}-oy)${prUslub}" preserveAspectRatio="xMidYMid meet">${s}</svg>`;
}
const yx = (v) => Math.round(v * 10) / 10;

// ---------- asboblar ----------
const ik = (ichki) => `<svg viewBox="0 0 24 24" class="ik">${ichki}</svg>`;
const ramaIk = (x = 4, w = 16) => `<rect x="${x}" y="3" width="${w}" height="18" rx="1"/>`;
const ASBOBLAR = {
  impost: [
    ["tik", "Tik impost", ik('<line x1="12" y1="3" x2="12" y2="21" class="q"/>')],
    ["yotiq", "Yotiq impost", ik('<line x1="3" y1="12" x2="21" y2="12" class="q"/>')],
    ["tik3", "3 ga boʻlish", ik('<line x1="8" y1="3" x2="8" y2="21" class="q"/><line x1="16" y1="3" x2="16" y2="21" class="q"/>')],
    ["yotiq3", "3 ga boʻlish (yotiq)", ik('<line x1="3" y1="8" x2="21" y2="8" class="q"/><line x1="3" y1="16" x2="21" y2="16" class="q"/>')],
    ["lapsha", "Lapsha (tik): yoniga alohida rama", ik('<line x1="10" y1="3" x2="10" y2="21" class="q"/><line x1="14" y1="3" x2="14" y2="21" class="q"/><path d="M10 7h4M10 12h4M10 17h4"/>')],
    ["lapsha_y", "Lapsha (yotiq): ustiga/ostiga alohida rama", ik('<line x1="3" y1="10" x2="21" y2="10" class="q"/><line x1="3" y1="14" x2="21" y2="14" class="q"/><path d="M7 10v4M12 10v4M17 10v4"/>')],
    ["chift", "Chift Quloq (tik): ramani ikkiga boʻladi", ik('<line x1="12" y1="1" x2="12" y2="23" class="q"/><path d="M10 6h4M10 18h4"/>')],
    ["chift_y", "Chift Quloq (yotiq): ramani ikkiga boʻladi", ik('<line x1="1" y1="12" x2="23" y2="12" class="q"/><path d="M6 10v4M18 10v4"/>')],
    ["yoy", "Yoy impost (arkaga parallel yoki oʻz chuqurligi)", ik('<path d="M3 15q9-9 18 0" class="q"/>')],
    ["portal", "Portal: arkali oʻrta, atrofida U oyna", ik('<path d="M3 3h18v18H3z" class="q"/><path d="M8 21v-9a4 4 0 0 1 8 0v9"/>')],
    // "Shtulp" asbobi olib tashlandi (foydalanuvchi, 2026-11-08): 2 tabaqali eshik — Eshik boʻlimida
    ["ochir", "Impostni olib tashlash (yonidagi boʻlak bilan)", ik(ramaIk() + '<path d="M8 8l8 8M16 8l-8 8" class="x"/>')],
  ],
  tabaqa: [
    ["tab_chap", "Tabaqa, petlya chapda", ik(ramaIk() + '<path d="M6 5l12 7-12 7"/>')],
    ["tab_ong", "Tabaqa, petlya oʻngda", ik(ramaIk() + '<path d="M18 5L6 12l12 7"/>')],
    ["dv_chap", "Dvaynoy, petlya chapda", ik(ramaIk() + '<path d="M6 5l12 7-12 7"/><path d="M6 19l6-14 6 14" class="uz"/>')],
    ["dv_ong", "Dvaynoy, petlya oʻngda", ik(ramaIk() + '<path d="M18 5L6 12l12 7"/><path d="M6 19l6-14 6 14" class="uz"/>')],
    ["fortochka", "Fortochka, petlya pastda", ik(ramaIk() + '<path d="M5 19l7-14 7 14"/><path d="M10 4h4"/>')],
    ["fortochka_tepa", "Fortochka, petlya tepada", ik(ramaIk() + '<path d="M5 5l7 14 7-14"/><path d="M10 20h4"/>')],
    ["gluxoy", "Gluxoy", ik(ramaIk())],
  ],
  eshik: [
    ["esh1_chap", "1 tabaqa, petlya chapda", ik(ramaIk(6, 12) + '<path d="M8 5l8 7-8 7"/>')],
    ["esh1_ong", "1 tabaqa, petlya oʻngda", ik(ramaIk(6, 12) + '<path d="M16 5L8 12l8 7"/>')],
    // ruchkali (aktiv) tabaqa strelkasi boshqa rangda (foydalanuvchi, 2026-12-05): chapda — chap, oʻngda — oʻng strelka
    ["esh2_ong", "2 tabaqa, ruchka oʻngda", ik(ramaIk(3, 18) + '<line x1="12" y1="3" x2="12" y2="21"/><path d="M5 5l6 7-6 7"/><path d="M19 5l-6 7 6 7" class="akt"/><circle cx="14" cy="12" r="1"/>')],
    ["esh2_chap", "2 tabaqa, ruchka chapda", ik(ramaIk(3, 18) + '<line x1="12" y1="3" x2="12" y2="21"/><path d="M5 5l6 7-6 7" class="akt"/><path d="M19 5l-6 7 6 7"/><circle cx="10" cy="12" r="1"/>')],
    ["gluxoy", "Gluxoy", ik(ramaIk())],
  ],
  shakl: [
    ["togri", "Toʻgʻri burchak", ik(ramaIk())],
    ["arka_yarim", "Arka: yarim doira", ik('<path d="M4 21V12a8 8 0 0 1 16 0v9z"/>')],
    ["arka", "Arka: pologiy", ik('<path d="M4 21V9q8-6 16 0v12z"/>')],
    ["aylana", "Yarim aylana (yon devorsiz)", ik('<path d="M3 18a9 9 0 0 1 18 0z"/>')],
  ],
};
const BOLIMLAR = [
  ["impost", "Impost", ik('<line x1="12" y1="3" x2="12" y2="21" class="q"/>')],
  ["tabaqa", "Tabaqa", ik(ramaIk() + '<path d="M6 5l12 7-12 7"/>')],
  ["eshik", "Eshik", ik(ramaIk(6, 12) + '<circle cx="15" cy="12" r="1"/>')],
  ["shakl", "Shakl (arka)", ik('<path d="M5 21V12a7 7 0 0 1 14 0v9z"/>')],
];

// Tugma ostidagi qisqa nom (belgining oʻzi tushunarsiz boʻlmasin)
const QISQA = {
  tik: "Tik", yotiq: "Yotiq", yoy: "Yoy impost", portal: "Portal", tik3: "Tik 3 ga", yotiq3: "Yotiq 3 ga", lapsha: "Lapsha tik", lapsha_y: "Lapsha yotiq", chift: "Chift tik", chift_y: "Chift yotiq", ochir: "Impostni olish",
  tab_chap: "Chap", tab_ong: "Oʻng", dv_chap: "Dvaynoy chap", dv_ong: "Dvaynoy oʻng", fortochka: "Fortochka ↓", fortochka_tepa: "Fortochka ↑", gluxoy: "Gluxoy",
  esh1_chap: "1 tab. chap", esh1_ong: "1 tab. oʻng", esh2_ong: "2 tab. ruchka oʻng", esh2_chap: "2 tab. ruchka chap",
  togri: "Toʻgʻri", arka_yarim: "Yarim doira", arka: "Pologiy arka", aylana: "Yarim aylana",
};

// Shakl butun konstruksiyaga qoʻllanadi (boʻlakka emas)
function shaklId(k) {
  if (!k.arka) return "togri";
  if (Number(k.arka.balandlik) >= Number(k.H) - 0.05) return "aylana";
  return Number(k.arka.balandlik) >= Number(k.L) / 2 - 0.05 ? "arka_yarim" : "arka";
}
function shaklniQolla(id) {
  if (id !== "togri" && (tahrir.tur === "lapshali" || tahrir.bolak.lapsha)) { xabar("Lapsha bilan ulangan konstruksiyada arka boʻlmaydi"); return; }
  saqlaTarix();
  const L = Number(tahrir.L), H = Number(tahrir.H);
  if (id === "togri") {
    // yarim aylanadan toʻgʻriga: boʻy oʻzgarmaydi
    delete tahrir.arka;
  } else if (id === "aylana") {
    // Yarim aylana (foydalanuvchi, 2026-11-07): yon devor yoʻq, H = arka balandligi = L/2
    tahrir.H = yaxlit(L / 2);
    tahrir.arka = { balandlik: tahrir.H };
  } else {
    const a = id === "arka_yarim" ? L / 2 : yaxlit(L * 0.2);
    if (a >= H) { orqaga.pop(); xabar("Arka uchun boʻy yetmaydi: H arka balandligidan katta boʻlishi kerak (yon devorsiz — Yarim aylana)"); return; }
    tahrir.arka = { balandlik: yaxlit(a) };
  }
  yangila();
  if (id === "aylana") xabar("Yarim aylana: yon devor yoʻq, boʻyi = L/2. Eni oʻzgarsa boʻyi ham oʻzgaradi.");
  else if (id !== "togri") xabar("Arka balandligini oʻngdagi raqamga bosib oʻzgartiring. H — choʻqqigacha umumiy boʻy.");
}

// Seriyada hali yoʻq asbob va boʻlimlar panelda koʻrinmaydi (foydalanuvchi, 2026-11-14: dvaynoy Aldoksda yoʻq)
const YOQ_ASBOB = {
  "183": new Set(["lapsha", "lapsha_y", "dv_chap", "dv_ong"]),  // fortochka, arka, yoy impost, portal bor (2026-11-14)
};
const YOQ_BOLIM = {};
// yangi PVX: faqat rom (fortochka, dvaynoy, eshik, arka, lapsha, portal hozircha yoʻq)
const YANGI_PVX_YOQ = new Set(["lapsha", "lapsha_y", "yoy", "portal", "dv_chap", "dv_ong", "fortochka", "fortochka_tepa",
  "esh1_chap", "esh1_ong", "esh2_ong", "esh2_chap", "arka_yarim", "arka", "aylana"]);
const seriyaRama = () => (tahrir ? joriy(tahrir).rama : null);
// Chift Quloq faqat Aldoksda (foydalanuvchi, 2026-11-14)
const asbobBor = (id) => !(YOQ_ASBOB[seriyaRama()] || new Set()).has(id) && (!id.startsWith("chift") || aldmi(seriyaRama()));
const bolimBor = (id) => !(YOQ_BOLIM[seriyaRama()] || new Set()).has(id);
// Aldoksda ham PVX lambri (foydalanuvchi, 2026-11-14); yangi Termo seriyalarda hozircha yoʻq (2026-11-25, tasdiqlanmagan)
const lambriBor = () => !yangiTermo(seriyaRama());

function asboblarniChiz() {
  if (!bolimBor(bolim)) bolim = "impost";
  // faqat oʻzgarganda qayta chiziladi (foydalanuvchi, 2026-12-05: ↶ ↷ tez bosilganda qotardi — har bosishda tugma
  // almashib, keyingi bosish olib tashlangan eski tugmaga tushardi)
  const bolHtml = BOLIMLAR.filter(([id]) => bolimBor(id)).map(([id, nom, i]) => `<button data-bolim="${id}" class="${id === bolim ? "faol" : ""}" title="${nom}" aria-label="${nom}">${i}</button>`).join("") +
    `<button data-qalam class="${qalam ? "faol" : ""}" title="Qoʻlda chizish" aria-label="Qoʻlda chizish">✏️</button>` +
    `<button data-fason title="Fasonlar" aria-label="Fasonlar">${ik('<rect x="4" y="4" width="16" height="16" rx="1"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="4" y1="12" x2="20" y2="12"/>')}</button>` +
    `<span class="bosh"></span><button data-tarix="orqaga" aria-label="Orqaga">↶</button><button data-tarix="oldinga" aria-label="Oldinga">↷</button>`;
  if ($("k-bolimlar").dataset.html !== bolHtml) { $("k-bolimlar").innerHTML = bolHtml; $("k-bolimlar").dataset.html = bolHtml; }
  $("k-bolimlar").querySelector("[data-tarix=orqaga]").disabled = !orqaga.length;
  $("k-bolimlar").querySelector("[data-tarix=oldinga]").disabled = !oldinga.length;
  const faolId = bolim === "shakl" ? shaklId(tahrir) : asbob;
  let html = ASBOBLAR[bolim].filter(([id]) => asbobBor(id)).map(([id, nom, i]) => `<button data-asbob="${id}" class="nomli${id === faolId ? " faol" : ""}" title="${nom}" aria-label="${nom}">${i}</button>`).join("");
  $("k-asboblar").innerHTML = html;
  const nom = asbob ? (ASBOBLAR[bolim].find((a) => a[0] === asbob) || [])[1] : null;
  $("k-chizma").classList.toggle("qalam", qalam);
  qalamTugma().hidden = !qalam || $("konstruktor").hidden;
  if (qalam) { $("k-maslahat").textContent = QALAM_MASLAHAT; return; }
  if (bolim === "shakl") { $("k-maslahat").textContent = "Shakl butun konstruksiyaga qoʻllanadi. Arka balandligi oʻngda, H — choʻqqigacha boʻy."; return; }
  $("k-maslahat").textContent = asbob === "ochir" ? "Impostni olib tashlash: impost yonidagi boʻlakka bosing — shu boʻlak va uning chap/tepa impost(i) olinadi, joyi qoʻshnisiga oʻtadi"
    : nom ? `${nom}: rasmdagi boʻlakka bosing` : "";  // umumiy maslahat olib tashlandi (foydalanuvchi, 2026-11-28: "bu yozuv kerak emas")
  kSigdir();
}

// Tabaqa ichi impost joylari (hisob.py _tabaqa_ichi kabi): jami — ichki oʻlcham; boʻsh boʻlaklar teng
const ICHKI_IMPOST = 3.8;
function ichkiBolaklar(ii, jami) {
  const o = ii.olchamlar || [], n = o.length, ber = o.filter((x) => x != null).map(Number);
  const bosh = n - ber.length, qol = jami - ICHKI_IMPOST * (n - 1) - ber.reduce((a, b) => a + b, 0);
  const ol = o.map((x) => (x != null ? Number(x) : bosh ? qol / bosh : 0));
  const imp = [];
  let q = 0;
  for (let i = 0; i < n - 1; i++) { q += ol[i]; imp.push([q, q + ICHKI_IMPOST]); q += ICHKI_IMPOST; }
  return { ol, imp };
}
// Tabaqa ichi daraxti: tugun {yonalish, olchamlar, bolaklar?}; boʻlak yoʻli — indekslar roʻyxati ([] — butun tabaqa)
const iiYol = (str) => (str === "" || str == null ? [] : String(str).split(".").map(Number));
function iiTugun(b, yol) { let t = b.tabaqa_impost; for (const j of yol) t = t && t.bolaklar && t.bolaklar[j]; return t; }
// Tik/yotiq asbob tabaqa ichidagi boʻlakka: ota tugun shu yoʻnalishda boʻlsa unga qoʻshiladi, aks holda boʻlak boʻlinadi
function ichkiImpostQosh(b, yol, yonalish, n) {
  const yangi = () => ({ yonalish, olchamlar: Array(n).fill(null), bolaklar: Array(n).fill(null) });
  if (!yol.length) {
    const t = b.tabaqa_impost;
    if (t && t.yonalish === yonalish) {
      if (!t.bolaklar) t.bolaklar = t.olchamlar.map(() => null);
      for (let j = 1; j < n; j++) { t.olchamlar.push(null); t.bolaklar.push(null); }
    } else if (t) b.tabaqa_impost = { yonalish, olchamlar: Array(n).fill(null), bolaklar: [t, ...Array(n - 1).fill(null)] };
    else b.tabaqa_impost = yangi();
    return;
  }
  const ota_ = iiTugun(b, yol.slice(0, -1)), j = yol[yol.length - 1];
  if (!ota_.bolaklar) ota_.bolaklar = ota_.olchamlar.map(() => null);
  if (ota_.yonalish === yonalish) {
    const x = ota_.olchamlar[j];
    for (let k = 1; k < n; k++) { ota_.olchamlar.splice(j + k, 0, null); ota_.bolaklar.splice(j + k, 0, null); }
    if (x != null) ota_.olchamlar[j] = null;
  } else ota_.bolaklar[j] = yangi();
}
function ichkiImpostOl(b, yol) {
  if (!yol.length) { delete b.tabaqa_impost; return; }
  iiTugun(b, yol.slice(0, -1)).bolaklar[yol[yol.length - 1]] = null;
}

// Oʻlcham yoki impost konstruksiyaga sigʻmasa — oʻzgarish qabul qilinmaydi (foydalanuvchi, 2026-11-09:
// 45 oʻrniga 450 yozilsa ham chizildi). Hamma boʻlak va boʻlinish rama ichida, kamida BOLAK_MIN sm boʻlishi kerak.
const BOLAK_MIN = 10;
function olchamXatosi(k) {
  const g = geometriya(k), L = Number(k.L), H = Number(k.H), e = 0.01;
  for (const o of [...g.barglar, ...g.bolinishlar]) {
    if (!(o.x >= -e && o.y >= -e && o.x + o.w <= L + e && o.y + o.h <= H + e)) return "Boʻlaklar konstruksiyadan katta chiqdi";
    if (!(o.w >= BOLAK_MIN && o.h >= BOLAK_MIN)) return `Boʻlak juda kichik chiqdi (${yx(Math.min(o.w, o.h))} sm; kamida ${BOLAK_MIN} sm)`;
    const ii = o.b && (o.b.tur === "eshik" || o.b.tur === "tabaqa") && o.b.tabaqa_impost;
    if (ii) {
      // taxminiy tabaqa ichki oʻlchami (eshik ≈ 22 sm, rom tabaqasi ≈ 16 sm kam); aniq tekshiruv hisob.py da
      const kam = o.b.tur === "eshik" ? 22 : 16, w = o.w / (o.b.tabaqa_soni === 2 ? 2 : 1) - kam, h = o.h - kam;
      const tekshir = (t, w, h) => {
        const v = t.yonalish === "vertikal", { ol } = ichkiBolaklar(t, v ? w : h);
        return ol.every((x, j) => x >= BOLAK_MIN && (!(t.bolaklar || [])[j] || tekshir(t.bolaklar[j], v ? x : w, v ? h : x)));
      };
      if (!tekshir(ii, w, h)) return "Tabaqa ichidagi boʻlak sigʻmaydi";
    }
  }
  return null;
}
// Oʻzgarishdan keyin tekshiradi: oldin toʻgʻri boʻlib, endi sigʻmasa — eski holatga qaytaradi.
// (Eski zakaz allaqachon notoʻgʻri boʻlsa, tuzatish uchun oʻzgarishga ruxsat.)
function tekshirib(amal) {
  const eskiJ = JSON.stringify(tahrir), eskiXato = olchamXatosi(tahrir);
  const r = amal();
  const qayt = () => {
    if (eskiXato || JSON.stringify(tahrir) === eskiJ) return;
    const x = olchamXatosi(tahrir);
    if (!x) return;
    if (orqaga.length && JSON.stringify(orqaga[orqaga.length - 1]) === eskiJ) orqaga.pop();
    tahrir = JSON.parse(eskiJ);
    try { if (!tugun(tahrir.bolak, tanlangan)) throw 0; } catch (_) { tanlangan = geometriya(tahrir).barglar[0].p; }
    yangila();
    xabar(x + " — oʻzgarish qabul qilinmadi");
  };
  if (r && r.then) return r.then(qayt);
  qayt();
}

// tanlangan yoʻl chizmadagi boʻlakmi (bolinish yoki portal tugunining oʻzi emas; 2026-12-05: portal qoʻyilganda panel yiqilardi)
function bargmi(p) { try { return !!tugun(tahrir.bolak, p) && geometriya(tahrir).barglar.some((x) => x.p === p); } catch (_) { return false; } }
function saqlaTarix() { orqaga.push(nusxa(tahrir)); if (orqaga.length > 50) orqaga.shift(); oldinga = []; }

function asbobniQolla(p) {
  tekshirib(() => asbobniQollaIchki(p));
}

function asbobniQollaIchki(kalit) {
  const [p, iiYol_] = String(kalit).includes("#") ? String(kalit).split("#") : [kalit, null];
  if (asbob === "lapsha" || asbob === "lapsha_y") {
    saqlaTarix();
    if (!lapshaBolish(p, asbob === "lapsha" ? "vertikal" : "gorizontal")) orqaga.pop();
    if (!bargmi(tanlangan)) tanlangan = geometriya(tahrir).barglar[0].p;
    yangila();
    return;
  }
  if (asbob === "chift" || asbob === "chift_y") {
    if (joriy(tahrir).arka) { xabar("Chift Quloq arkali romda boʻlmaydi"); return; }
    saqlaTarix();
    chiftQosh(p, asbob === "chift" ? "vertikal" : "gorizontal");
    yangila();
    return;
  }
  const b = tugun(tahrir.bolak, p);
  // Portal U oynasi faqat gluxoy (shakli impostlardan chiqadi)
  const o_ = ota(p);
  if (o_ && o_.i === 0 && tugun(tahrir.bolak, o_.yol).tur === "portal" && asbob === "tik") {
    const pt = tugun(tahrir.bolak, o_.yol);
    saqlaTarix();
    if (pt.tepa_impost === false) delete pt.tepa_impost; else pt.tepa_impost = false;
    xabar(pt.tepa_impost === false ? "Tepadagi impost olindi: U oyna bitta" : "Tepada impost: U oyna ikkiga boʻlindi");
    yangila();
    return;
  }
  if (o_ && o_.i === 0 && tugun(tahrir.bolak, o_.yol).tur === "portal" && asbob !== "ochir" && asbob !== "gluxoy") {
    xabar("Portal atrofidagi U oyna faqat gluxoy boʻladi");
    return;
  }
  // eshikka (har doim) yoki tabaqa ichidagi boʻlakka tik/yotiq — impost tabaqa ichiga (foydalanuvchi, 2026-11-09)
  if (b && (b.tur === "eshik" || (b.tur === "tabaqa" && iiYol_ != null)) && ["tik", "yotiq", "tik3", "yotiq3"].includes(asbob)) {
    saqlaTarix();
    ichkiImpostQosh(b, iiYol(iiYol_ || ""), asbob.startsWith("tik") ? "vertikal" : "gorizontal", asbob.endsWith("3") ? 3 : 2);
    yangila();
    return;
  }
  saqlaTarix();
  const tabaqa = (petlya, dv) => ({ tur: "tabaqa", petlya_tomoni: petlya, ...(dv ? { dvaynoy: true } : {}) });
  switch (asbob) {
    case "tik": bolish(p, "vertikal"); break;
    case "yotiq": bolish(p, "gorizontal"); break;
    case "tik3": bolish(p, "vertikal", 3); break;
    case "yotiq3": bolish(p, "gorizontal", 3); break;
    case "yoy": {
      // egilgan impost: tepada lenta (gluxoy), pastda boʻlakning oʻzi; tepada yoy boʻlsa unga parallel
      const o = geometriya(tahrir).barglar.find((x) => x.p === p);
      if (!o) { orqaga.pop(); return; }
      const c = o.tY ? yoyChuqurligi(o.tY, o.x, o.x + o.w) : yaxlit(o.w * 0.2);
      const s0 = yaxlit(Math.max(10, (o.h - c) * 0.3));
      if (s0 + c >= o.h - 10) { orqaga.pop(); xabar("Yoy impost uchun boʻy yetmaydi"); return; }
      almashtir(p, { tur: "bolinish", yonalish: "gorizontal", egilgan: o.tY ? {} : { chuqurlik: c }, olchamlar: [s0, null], bolaklar: [{ tur: "gluxoy" }, b] });
      break;
    }
    case "portal": {
      const o = geometriya(tahrir).barglar.find((x) => x.p === p);
      if (!o) { orqaga.pop(); return; }
      if (o.pY) { orqaga.pop(); xabar("Portal ostida yoy boʻlmaydi"); return; }
      const chap = null, orta = o.w / 3, c = orta / 2;
      let tepa = Math.max(10, Math.min(30, o.h * 0.13));
      if (o.tY) {
        // rama arkasi ostida: portal arkasi rama arkasiga tegmasin
        const xa = o.x + o.w / 3, xb = o.x + (o.w * 2) / 3, tt = 5.8;
        tepa = Math.max(tepa, yoyY(o.tY, o.x + o.w / 2, tt) - o.y + 15, yoyY(o.tY, xa, tt) - o.y + 8 - c, yoyY(o.tY, xb, tt) - o.y + 8 - c);
      }
      tepa = yaxlit(Math.ceil(tepa));
      if (tepa + c > o.h * 0.6 || orta < 30) { orqaga.pop(); xabar("Portal uchun joy yetmaydi"); return; }
      const yb = yaxlit(tepa + c + (o.h - tepa - c) * 0.25);
      almashtir(p, { tur: "portal", chap, ong: chap, tepa, chuqurlik: null, chap_boy: yb, ong_boy: yb,
        bolaklar: [{ tur: "gluxoy" }, b, { tur: "gluxoy" }, { tur: "gluxoy" }] });
      xabar("Oʻlchamlarni raqamlarga bosib kiriting: ustun enlari pastda, arka va yon impostlar oʻngda");
      break;
    }
    case "shtulp":
      almashtir(p, { tur: "eshik", tabaqa_soni: 2, ochilish: b.tur === "eshik" ? b.ochilish : joriyOchilish(tahrir), aktiv: b.aktiv || "ong" }); break;
    case "ochir": if (!ochir(p)) { orqaga.pop(); xabar("Bitta boʻlakni oʻchirib boʻlmaydi"); return; } break;
    case "tab_chap": almashtir(p, tabaqa("chap")); break;
    case "tab_ong": almashtir(p, tabaqa("ong")); break;
    case "dv_chap": almashtir(p, tabaqa("chap", true)); break;
    case "dv_ong": almashtir(p, tabaqa("ong", true)); break;
    case "fortochka": almashtir(p, { tur: "tabaqa", fortochka: true }); break;
    case "fortochka_tepa": almashtir(p, { tur: "tabaqa", fortochka: true, petlya_tomoni: "tepa" }); break;
    case "gluxoy": almashtir(p, { tur: "gluxoy" }); break;
    case "esh1_chap": case "esh1_ong":
      almashtir(p, { tur: "eshik", tabaqa_soni: 1, ochilish: joriyOchilish(tahrir), petlya_tomoni: asbob.endsWith("chap") ? "chap" : "ong" }); break;
    case "esh2_chap": case "esh2_ong":
      almashtir(p, { tur: "eshik", tabaqa_soni: 2, ochilish: joriyOchilish(tahrir), aktiv: asbob.endsWith("chap") ? "chap" : "ong" }); break;
    default: orqaga.pop(); return;
  }
  if (asbob !== "ochir") tanlangan = tugun(tahrir.bolak, p) ? p : "";
  if (!bargmi(tanlangan)) tanlangan = geometriya(tahrir).barglar[0].p;
  yangila();
}

function xabar(m) { $("k-maslahat").textContent = m; kSigdir(); }

// ---------- oʻlcham kiritish: oʻz raqam klaviaturasi (Romchi kabi) ----------
// Eski qiymat kulrang koʻrinadi; birinchi bosilgan raqam uning oʻrniga yoziladi.
function soraSon(sarlavha, qiymat, boshMumkin) {
  return new Promise((hal) => {
    let matn = "", yangi = true;
    const eski = qiymat == null ? "" : String(yx(Number(qiymat))).replace(".", ",");
    const korsat = () => {
      $("son-qiymat").textContent = yangi ? (eski || "0") : (matn || "0");
      $("son-qiymat").classList.toggle("eski", yangi);
    };
    $("son-sarlavha").textContent = sarlavha;
    $("son-teng").hidden = !boshMumkin;
    $("son-oyna").hidden = false;
    korsat();
    const tugat = (natija) => {
      $("son-oyna").hidden = true;
      $("son-oyna").onclick = null;
      document.removeEventListener("keydown", klav);
      hal(natija);
    };
    const bos = (k) => {
      if (k === "del") { if (yangi) { matn = eski; yangi = false; } matn = matn.slice(0, -1); }
      else if (k === ",") { if (yangi) { matn = "0"; yangi = false; } if (!matn.includes(",")) matn += ","; }
      else { if (yangi) { matn = ""; yangi = false; } if (matn.length < 7) matn = matn === "0" ? k : matn + k; }
      korsat();
    };
    const saqlash = () => {
      const x = yangi ? sonOl(eski) : sonOl(matn);
      if (x == null || x <= 0) { if (yangi && !eski && boshMumkin) tugat({ bosh: true }); return; }
      tugat({ son: x });
    };
    $("son-oyna").onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) { if (e.target.id === "son-oyna") tugat(null); return; }
      if (b.dataset.k) bos(b.dataset.k);
      else if (b.id === "son-ok") saqlash();
      else if (b.id === "son-teng") tugat({ bosh: true });
      else if (b.id === "son-bekor") tugat(null);
    };
    function klav(e) {
      if (/^[0-9]$/.test(e.key)) bos(e.key);
      else if (e.key === "," || e.key === ".") bos(",");
      else if (e.key === "Backspace") bos("del");
      else if (e.key === "Enter") saqlash();
      else if (e.key === "Escape") tugat(null);
      else return;
      e.preventDefault();
    }
    document.addEventListener("keydown", klav);
  });
}

async function olchamniOzgartir(kalit) {
  await tekshirib(() => olchamniOzgartirIchki(kalit));
}

async function olchamniOzgartirIchki(kalit) {
  if (kalit === "arka") {
    const j = await soraSon(`Arka balandligi, sm (yarim doira = ${yx(Number(tahrir.L) / 2)})`, tahrir.arka.balandlik, false);
    if (!j) return;
    const a = Math.min(j.son, Number(tahrir.L) / 2);
    if (a > Number(tahrir.H)) { xabar("Arka balandligi H dan katta boʻlmaydi"); return; }
    saqlaTarix();
    tahrir.arka = { balandlik: yaxlit(a) };
    if (a < j.son) { yangila(); xabar("Arka L/2 dan baland boʻlmaydi: yarim doira qilindi"); return; }
  } else if (kalit === "L" || kalit === "H" || kalit === "chap" || kalit === "ong") {
    const nom = { L: "Umumiy eni (L), sm", H: "Umumiy boʻyi (H), sm", chap: "Chap yon oyna eni, sm", ong: "Oʻng yon oyna eni, sm" }[kalit];
    const j = await soraSon(nom, tahrir[kalit], false);
    if (!j) return;
    saqlaTarix();
    const aylana = shaklId(tahrir) === "aylana";
    tahrir[kalit] = j.son;
    if (aylana && kalit === "L") { tahrir.H = yaxlit(j.son / 2); tahrir.arka = { balandlik: tahrir.H }; }
    if (tahrir.arka && kalit === "H" && Number(tahrir.arka.balandlik) > j.son) tahrir.arka = { balandlik: yaxlit(j.son) };
    if (tahrir.arka && Number(tahrir.arka.balandlik) > Number(tahrir.L) / 2) tahrir.arka = { balandlik: yaxlit(Number(tahrir.L) / 2) };
  } else if (kalit.includes(";")) {
    // birlashtirilgan oʻlcham qatori: bir xil ustunlarning hammasiga bitta qiymat
    const kl = kalit.split(";").map((k) => k.split("|")), [p0, i0] = kl[0];
    const j = await soraSon(`Boʻlak boʻyi, sm (chetdan impost oʻrtasigacha) — ${kl.length} ta ustunga`, tugun(tahrir.bolak, p0).olchamlar[+i0], true);
    if (!j) return;
    saqlaTarix();
    for (const [p, i] of kl) {
      const b = tugun(tahrir.bolak, p);
      if (j.bosh) b.olchamlar[+i] = null;
      else {
        b.olchamlar[+i] = j.son;
        if (b.olchamlar.every((x) => x != null)) b.olchamlar[+i === b.olchamlar.length - 1 ? 0 : b.olchamlar.length - 1] = null;
      }
    }
  } else {
    const [p, i] = kalit.split("|");
    const b = tugun(tahrir.bolak, p);
    if (b.tur === "portal") { await portalOlchami(p, b, i); return; }
    if ((b.tur === "eshik" || b.tur === "tabaqa") && i.startsWith("ii")) {
      const [y_, js_] = i.slice(2).split(":"), j_ = +js_, ii = iiTugun(b, iiYol(y_));
      const j = await soraSon(`Tabaqa ichi boʻlagi, ichki chetdan impost chetigacha, sm (Teng — avtomatik)`, ii.olchamlar[j_], true);
      if (!j) return;
      saqlaTarix();
      ii.olchamlar[j_] = j.bosh ? null : j.son;
      if (ii.olchamlar.every((x) => x != null)) ii.olchamlar[j_ === ii.olchamlar.length - 1 ? 0 : ii.olchamlar.length - 1] = null;
      yangila();
      return;
    }
    if (b.tur === "eshik" && (i === "A1" || i === "A2")) {
      // tashqi oʻlcham: chetdan tabaqalar tutashgan joygacha → L1
      const g = geometriya(tahrir), o = g.barglar.find((x) => x.p === p), e = eshikTabaqalari(tahrir, g, o);
      const j = await soraSon(i === "A1" ? "Ruchkali tomon: chetdan tabaqalar tutashgan joygacha, sm (Teng — avtomatik)" : "Ikkinchi tomon: chetdan tabaqalar tutashgan joygacha, sm (Teng — avtomatik)", i === "A1" ? e.A1 : e.A2, true);
      if (!j) return;
      const A1 = i === "A1" ? j.son : o.w - j.son, L1 = A1 - e.off1 - e.dl;
      if (!j.bosh && !(L1 > 0 && e.jami - L1 > 0)) { xabar("Bunday oʻlchamda tabaqa sigʻmaydi"); return; }
      saqlaTarix();
      if (j.bosh) delete b.L1; else b.L1 = Math.round(L1 * 1000) / 1000;
      yangila();
      return;
    }
    if (b.tur === "eshik") {
      const g = geometriya(tahrir), o = g.barglar.find((x) => x.p === p), e = eshikTabaqalari(tahrir, g, o);
      const j = await soraSon(i === "L1" ? "Ruchkali tabaqa eni L1, sm (Teng — avtomatik)" : "Ikkinchi tabaqa eni L2, sm (Teng — avtomatik)", i === "L1" ? e.L1 : e.L2, true);
      if (!j) return;
      const L1 = i === "L1" ? j.son : e.jami - j.son;
      if (!j.bosh && !(L1 > 0 && e.jami - L1 > 0)) { xabar(`Ikki tabaqaga jami ${yx(e.jami)} sm: L1 shundan kichik boʻlishi kerak`); return; }
      saqlaTarix();
      if (j.bosh) delete b.L1; else b.L1 = Math.round(L1 * 100) / 100;
      yangila();
      return;
    }
    if (i === "boy" || i === "en") {
      const o = ota(p), guruh = tugun(tahrir.bolak, o.yol), gb = geometriya(tahrir).bolinishlar.find((x) => x.p === o.yol);
      const toliq = i === "boy" ? gb.h : gb.w;
      const j = await soraSon(`Shu rama ${i === "boy" ? "boʻyi" : "eni"}, sm (Teng — toʻliq ${yx(toliq)})`, b[i] ?? null, true);
      if (!j) return;
      saqlaTarix();
      if (j.bosh || j.son >= toliq - 0.001) delete b[i];
      else if (j.son <= 0) { orqaga.pop(); return; }
      else b[i] = j.son;
      if (!guruh.lapsha) delete b[i];
      yangila();
      return;
    }
    if (i === "yoy") {
      const bo = geometriya(tahrir).bolinishlar.find((x) => x.p === p);
      const j = await soraSon(bo.tY ? "Yoy impost chuqurligi, sm (Teng — arkaga parallel)" : "Yoy impost chuqurligi, sm", b.egilgan.chuqurlik ?? bo.egilgan, !!bo.tY);
      if (!j) return;
      saqlaTarix();
      if (j.bosh) b.egilgan = {};
      else {
        const c = Math.min(j.son, bo.w / 2);
        if (b.olchamlar[0] != null && Number(b.olchamlar[0]) + c >= bo.h - 5) { orqaga.pop(); xabar("Bu chuqurlikka boʻy yetmaydi"); return; }
        b.egilgan = { chuqurlik: yaxlit(c) };
        if (c < j.son) xabar("Chuqurlik eni yarmidan katta boʻlmaydi");
      }
      yangila();
      return;
    }
    const v = b.yonalish === "vertikal";
    const j = await soraSon(`Boʻlak ${v ? "eni" : "boʻyi"}, sm (chetdan impost oʻrtasigacha)`, b.olchamlar[+i], true);
    if (!j) return;
    saqlaTarix();
    if (j.bosh) {
      const eski = b.olchamlar[+i];
      b.olchamlar[+i] = null;
      if (b.egilgan && b.olchamlar.every((x) => x == null)) { b.olchamlar[+i] = eski; orqaga.pop(); xabar("Hech boʻlmasa bitta oʻlcham berilishi kerak"); }
    } else {
      b.olchamlar[+i] = j.son;
      // hammasi berilgan boʻlsa, oxirgi boʻsh qolmasa yigʻindi mos kelmaydi: boshqa birini avtomatik qilamiz
      if (b.olchamlar.every((x) => x != null)) b.olchamlar[+i === b.olchamlar.length - 1 ? 0 : b.olchamlar.length - 1] = null;
    }
  }
  yangila();
}

// portal pastki yon boʻlagi bosib belgilangan boʻlsa — "chap_boy" / "ong_boy", aks holda null
function portalTomon(p, tanl) {
  if (tanl == null) return null;
  const t = String(tanl);
  for (const [i, kal] of [[2, "chap_boy"], [3, "ong_boy"]]) { const y = bolaYoli(p, i); if (t === y || t.startsWith(y + ".")) return kal; }
  return null;
}
async function portalOlchami(p, b, i) {
  const nomlar = {
    chap: "Chap ustun eni, sm (Teng — uchga teng)", ong: "Oʻng ustun eni, sm (Teng — chapga teng)", tepa: "Tepadan arka choʻqqisigacha, sm",
    yoy: "Arka chuqurligi, sm (Teng — yarim doira)", chap_boy: "Chap yotiq impost, tepadan, sm (Teng — impost yoʻq)",
    ong_boy: "Oʻng yotiq impost, tepadan, sm (Teng — impost yoʻq)",
  };
  const kal = i === "yoy" ? "chuqurlik" : i;
  const pt = geometriya(tahrir).portallar.find((x) => x.p === p);
  const avtoQiymat = i === "yoy" ? pt.c : i === "chap" ? pt.xa - pt.x : i === "ong" ? pt.x + pt.w - pt.xb : null;
  const ikkala = (i === "chap_boy" || i === "ong_boy") && b.chap_boy != null && b.chap_boy === b.ong_boy
    && !portalTomon(p, qoldaTanlangan === tanlangan ? tanlangan : null);
  const j = await soraSon(ikkala ? "Yon yotiq impostlar (chap va oʻng birga), tepadan, sm (Teng — impost yoʻq)" : nomlar[i], b[kal] ?? avtoQiymat, true);
  if (!j) return;
  if (j.bosh && i === "tepa") { xabar("Tepadan arkagacha oʻlcham kerak"); return; }
  const eski = nusxa(b);
  saqlaTarix();
  // yon impostlar teng boʻlsa va yon boʻlak belgilanmagan boʻlsa — ikkalasi birga oʻzgaradi
  const yonlar = ikkala ? ["chap_boy", "ong_boy"] : [kal];
  for (const k of yonlar) {
    if (j.bosh) {
      b[k] = null;
      if (k === "chap_boy") b.bolaklar[2] = null;
      if (k === "ong_boy") b.bolaklar[3] = null;
    } else {
      b[k] = j.son;
      if (k === "chap_boy" && !b.bolaklar[2]) b.bolaklar[2] = { tur: "gluxoy" };
      if (k === "ong_boy" && !b.bolaklar[3]) b.bolaklar[3] = { tur: "gluxoy" };
    }
  }
  // chegaralar (hisob.py bilan bir xil): oʻrta tor emas, arka sigʻadi, yon impost arka boshlanishidan pastda
  const [ec, eo] = portalEnlar(b, pt.w);
  const orta = pt.w - ec - eo;
  const c = b.chuqurlik != null ? Number(b.chuqurlik) : orta / 2;
  let xato = null;
  if (orta < 20) xato = "Oʻrta juda tor qoldi";
  else if (c > orta / 2) xato = "Arka chuqurligi oʻrta eni yarmidan katta boʻlmaydi";
  else if (Number(b.tepa) + c >= pt.h - 10) xato = "Arka boʻyga sigʻmaydi";
  else for (const yb of [b.chap_boy, b.ong_boy]) if (yb != null && (yb <= Number(b.tepa) + c || yb >= pt.h - 10)) xato = "Yon impost arka boshlanishidan pastda boʻlishi kerak";
  if (xato) { Object.keys(b).forEach((k) => delete b[k]); Object.assign(b, eski); orqaga.pop(); xabar(xato); return; }
  yangila();
}
function almashtirIchida(ildiz, p, yangi) {
  const o = ota(p);
  if (!o) { ildiz.bolak = yangi; return; }
  tugun(ildiz.bolak, o.yol).bolaklar[o.i] = yangi;
}

// ---------- tahrirlash oynasi ----------
// Yangi konstruksiya oldingisining seriyasi, rangi va oynasini oladi (foydalanuvchi, 2026-11-28: tanlov standart
// "faqat shu" boʻlgani uchun — aks holda har yangi konstruksiya zakazning umumiy seriyasiga qaytardi).
// Faqat oldingisining oʻziga yozilgan (zakazdan farqli) qiymatlar koʻchadi; qolgani — zakazning umumiysidan.
function oldingidan(k) {
  const ol_ = (zakaz.konstruksiyalar || [])[zakaz.konstruksiyalar.length - 1];
  if (!ol_) return;
  for (const kalit of ["rama", "oyna_qalinligi"]) if (ol_[kalit] != null) k[kalit] = ol_[kalit];
  const t = {};
  for (const kalit of ["rang", "rang_nomi", "oyna_turi"]) if (ol_.tanlov && ol_.tanlov[kalit] != null) t[kalit] = ol_.tanlov[kalit];
  if (Object.keys(t).length) k.tanlov = t;
}
function konstruktorniOch(i) {
  tahrirIndeks = i;
  tahrir = i >= 0 ? lapshaDaraxt(nusxa(zakaz.konstruksiyalar[i])) : { nom: "", soni: 1, L: 150, H: 150, bolak: { tur: "gluxoy" } };
  if (i < 0) oldingidan(tahrir);
  tanlangan = geometriya(tahrir).barglar[0].p;
  asbob = null;
  faqatShu = true;  // standart "Faqat shu konstruksiyaga" (foydalanuvchi, 2026-11-28); butun zakazga — ⚙ da
  orqaga = []; oldinga = [];
  kZoom = 1; qoldaTanlangan = null;
  $("asosiy").hidden = true;
  $("konstruktor").hidden = false;
  history.pushState({ ekran: "konstruktor" }, "");
  window.scrollTo(0, 0);
  yangila();
}

function konstruktorniYop(saqlansin, tarixdan) {
  // Tugma bilan yopilsa konstruktorning tarix yozuvini olib tashlaymiz (popstate e'tiborsiz qoldiriladi)
  if (!tarixdan && history.state && history.state.ekran === "konstruktor") { ichkiOrqaga = true; history.back(); }
  if (saqlansin) {
    const nomlar = zakaz.konstruksiyalar.filter((_, j) => j !== tahrirIndeks).map((k) => k.nom);
    tahrir.nom = avtoNom(tahrir, nomlar);
    // rang_id tahrir nusxasida (qoralamada ham) keladi; yoʻqolgan boʻlsa eski konstruksiyadan, yangisiga — birinchi boʻsh
    if (tahrirIndeks >= 0 && tahrir.rang_id == null) tahrir.rang_id = zakaz.konstruksiyalar[tahrirIndeks].rang_id;
    if (tahrirIndeks >= 0) zakaz.konstruksiyalar[tahrirIndeks] = tahrir;
    else { delete tahrir.rang_id; zakaz.konstruksiyalar.push(tahrir); }
    rangBer(zakaz.konstruksiyalar);
    saqla("oxirgi_zakaz", JSON.stringify(zakaz));
  }
  tahrir = null;
  try { localStorage.removeItem("qoralama"); } catch (e) {}
  sozlamaYop();
  $("konstruktor").hidden = true;
  viewportQoy(false);
  qalam = false; qalamTugma().hidden = true;
  { const fo = document.getElementById("fason-oyna"); if (fo) fo.hidden = true; }
  $("asosiy").hidden = false;
  if (zakaz) ekran("zakaz", joriyEkran !== "zakaz");
  hisoblaKeyin();
}

// Chala chizma har oʻzgarishda saqlanadi: sahifa yangilansa yoki ilova yopilsa, joyidan davom etadi
function qoralamaniTikla() {
  let q = null;
  // Oldingi tiklash tugamagan boʻlsa (ilova qotib qolgan) — chizma tiklanmaydi, alohida saqlanadi
  // (foydalanuvchi, 2026-11-15: qotgan chizma har ochilishda qayta tiklanib, ilovadan chiqib boʻlmadi)
  if (ol("qoralama_tiklash") === "1") {
    try { localStorage.setItem("qoralama_buzuq", ol("qoralama") || ""); localStorage.removeItem("qoralama"); localStorage.removeItem("qoralama_tiklash"); } catch (e) {}
    qoralamaBuzildi = !!ol("qoralama_buzuq");
    return false;
  }
  try { q = JSON.parse(ol("qoralama")); } catch (e) { q = null; }
  if (!q || !q.tahrir || !zakaz) return false;
  try { localStorage.setItem("qoralama_tiklash", "1"); } catch (e) {}
  setTimeout(() => { try { localStorage.removeItem("qoralama_tiklash"); } catch (e) {} }, 6000);
  tahrirIndeks = q.indeks < zakaz.konstruksiyalar.length ? q.indeks : -1;
  tahrir = q.tahrir;
  faqatShu = true;
  orqaga = q.orqaga || []; oldinga = [];
  kZoom = 1; qoldaTanlangan = null;
  tanlangan = geometriya(tahrir).barglar[0].p;
  asbob = null;
  ekran("zakaz");
  $("asosiy").hidden = true;
  $("konstruktor").hidden = false;
  history.pushState({ ekran: "konstruktor" }, "");
  yangila();
  xabar("Chala chizma tiklandi");
  return true;
}

function yangila() {
  saqla("qoralama", JSON.stringify({ tahrir, indeks: tahrirIndeks, orqaga: orqaga.slice(-20) }));
  $("k-nom").innerHTML = `<span class="k-nom-q">${kRaqamHtml(tahrir.rang_id != null ? tahrir : { rang_id: keyingiRang(zakaz.konstruksiyalar) })}<b>${esc(tahrir.nom || "")}</b></span><span>${yx(Number(tahrir.L))} × ${yx(Number(tahrir.H))} sm${(tahrir.soni ?? 1) > 1 ? " · " + tahrir.soni + " dona" : ""}</span>`;
  asboblarniChiz();
  jadvalChiz();
  let kesYoz = null;
  try { const cm = chizmaMalumot(tahrir); tabOl = cm.tab; kesYoz = cm.yoz; } catch (_) { tabOl = {}; }
  $("k-chizma").innerHTML = chizmaSVG(tahrir, { tanlangan: asbob || tanlanganImpost ? null : tanlangan, tanlanganImpost, tabOl, kesYoz,
    ustunAjrat: !asbob && !tanlanganImpost && qoldaTanlangan === tanlangan ? tanlangan : null });
  panelniChiz();
  oldindanHisobla();
  kSigdir();
  kZoomQolla(); lupaTugma(); viewportQoy(true);
}

// Planshet (keng yotiq ekran; foydalanuvchi, 2026-11-28): sahifa surilmaydi — oʻng ustun (narx, tanlov jadvali,
// boʻlak paneli) ekranga sigʻadi va oʻzi ichida suriladi, chizma qolgan balandlikni toʻliq egallaydi.
const K_KENG = matchMedia("(min-width: 900px) and (orientation: landscape)");
function kSigdir() {
  const ong = $("k-ong"), kc = $("k-chizma"), svg = kc.querySelector(".chizma");
  if (!K_KENG.matches || $("konstruktor").hidden) { ong.style.maxHeight = ""; if (svg) svg.style.maxHeight = ""; return; }
  const past = 24, yuq = (el) => el.getBoundingClientRect().top + scrollY;
  ong.style.maxHeight = Math.max(320, innerHeight - yuq(ong) - past) + "px";
  if (svg) {
    const ich = kc.offsetHeight - kc.clientHeight + (parseFloat(getComputedStyle(kc).paddingTop) || 0) * 2;
    svg.style.maxHeight = Math.max(240, innerHeight - yuq(kc) - past - ich) + "px";
  }
}
addEventListener("resize", () => { if (tahrir) kSigdir(); });

// Kattalashtirish (foydalanuvchi, 2026-12-05): butun sahifa kattalashsa asbobni sudrab qoʻyish ishlamay qolardi.
// Konstruktorda sahifa kattalashmaydi — faqat chizmaning oʻzi ikki barmoq bilan (ichida bir barmoq bilan suriladi).
// 🔍 tugmasi — eski usul: butun sahifani kattalashtirish (baʼzan kerak), tanlov eslab qolinadi.
let kZoom = 1;
const VIEWPORT_ASL = "width=device-width, initial-scale=1, viewport-fit=cover";
const sahifaZoom = () => ol("sahifa_zoom") === "1";
function viewportQoy(konstruktorda) {
  const m = document.querySelector('meta[name="viewport"]');
  if (!m) return;
  const v = konstruktorda && !sahifaZoom() ? VIEWPORT_ASL + ", maximum-scale=1, user-scalable=no" : VIEWPORT_ASL;
  if (m.getAttribute("content") !== v) m.setAttribute("content", v);
}
function lupaTugma() {
  let b = document.getElementById("k-lupa");
  if (!b) {
    b = document.createElement("button");
    b.id = "k-lupa"; b.className = "dumaloq"; b.textContent = "🔍";
    $("k-sozlama").before(b);
    b.addEventListener("click", () => {
      saqla("sahifa_zoom", sahifaZoom() ? "0" : "1");
      kZoom = 1; kZoomQolla(); viewportQoy(true); lupaTugma();
      xabar(sahifaZoom() ? "🔍 Butun sahifani kattalashtirish yoqildi (sudrab qoʻyishda xalaqit qilishi mumkin)"
        : "🔍 Oʻchirildi: faqat chizma kattalashadi (ikki barmoq bilan)");
    });
  }
  const yon = sahifaZoom();
  b.classList.toggle("faol", yon);
  b.setAttribute("aria-label", yon ? "Sahifani kattalashtirish yoqilgan" : "Sahifani kattalashtirish");
  b.title = yon ? "Butun sahifa kattalashadi — bosib oʻchiring" : "Butun sahifani kattalashtirishni yoqish";
  $("k-chizma").classList.toggle("sahifa-zoom", yon);
  return b;
}
function kZoomQolla() {
  const kc = $("k-chizma"), svg = kc.querySelector(".chizma");
  kc.classList.toggle("zoomli", kZoom > 1.01);
  if (svg) svg.style.width = kZoom > 1.01 ? kZoom * 100 + "%" : "";
}
{
  const kc = $("k-chizma");
  let d0 = 0, z0 = 1, nuqta = null;
  const masofa = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  kc.addEventListener("touchstart", (e) => {
    if (!tahrir || sahifaZoom() || e.touches.length !== 2) return;
    e.preventDefault();
    const r = kc.getBoundingClientRect(), cx = (e.touches[0].clientX + e.touches[1].clientX) / 2, cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    d0 = masofa(e.touches); z0 = kZoom;
    // barmoqlar orasidagi nuqta (ekranda va chizmada) — kattalashganda joyida qoladi
    nuqta = { ex: cx - r.left, ey: cy - r.top, fx: (kc.scrollLeft + cx - r.left) / kc.scrollWidth, fy: (kc.scrollTop + cy - r.top) / kc.scrollHeight };
  }, { passive: false });
  kc.addEventListener("touchmove", (e) => {
    if (!d0 || e.touches.length !== 2) return;
    e.preventDefault();
    kZoom = Math.min(5, Math.max(1, z0 * masofa(e.touches) / d0));
    kZoomQolla();
    kc.scrollLeft = nuqta.fx * kc.scrollWidth - nuqta.ex;
    kc.scrollTop = nuqta.fy * kc.scrollHeight - nuqta.ey;
  }, { passive: false });
  kc.addEventListener("touchend", (e) => { if (e.touches.length < 2) d0 = 0; });
  kc.addEventListener("touchcancel", () => { d0 = 0; });
}

const tugmalar = (amal, qiymat, variantlar) => `<div class="seg">${variantlar.map(([v, y]) => `<button data-amal="${amal}" data-v="${esc(JSON.stringify(v))}" class="${JSON.stringify(v) === JSON.stringify(qiymat) ? "faol" : ""}">${esc(y)}</button>`).join("")}</div>`;

// Boʻlak oynasi tugmalari (panel va bosib turganda chiqadigan oyna uchun)
function oynaTugmalari(b, attr) {
  const asosiy = bargOynaTuri({ ...tahrir, bolak: { ...tahrir.bolak, oyna_turi: undefined } }, "") || "Oq+oq";
  const oz = b.oyna_turi || "";
  const gul = (o) => ((tkParse(o) ? tkParse(o).oy[0].tur : o).toLowerCase().includes("gul") ? ";background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.55) 0 3px,transparent 3px 7px)" : "");
  const tug = (v, nom, rang) => `<button data-${attr}="oyna_turi" data-v="${esc(JSON.stringify(v))}" class="sz-oyna${oz === v ? " faol" : ""}"><span class="namuna" style="background:${oynaRangi(rang)}${gul(rang)}"></span>${esc(nom)}</button>`;
  const tashqi = (o) => (tkParse(o) ? tkParse(o).oy[0].tur : o);
  const eski = oz && !yangiOyna(oz) && !lambrimi(oz) ? tug(oz, oz + " (eski)", oz) : "";
  return tug("", "Konstruksiyadagidek", tashqi(asosiy)) + eski + (!lambriBor() ? "" :
    Object.entries(LAMBRI_TUR).map(([v, [en, yotiq, nom]]) => `<button data-${attr}="oyna_turi" data-v='"${v}"' class="sz-oyna${oz === v ? " faol" : ""}">` +
      `<span class="namuna lambri-namuna${en === LAMBRI_ALU_ENI ? " lambri-alu" : ""}${yotiq ? " lambri-yotiq" : ""}"></span>${nom}</button>`).join("")) +
    `<div class="tk-sarlavha">Boshqa oyna</div>` +
    tkBoshla("b" + attr, yangiOyna(oz) ? oz : asosiy, joriy(tahrir).rama, bolakQavatlar(tahrir), (kalit) => {
      const bb = tugun(tahrir.bolak, tanlangan);
      if (!bb) return;
      saqlaTarix();
      bb.oyna_turi = kalit;
      yangila();
    });
}
function oynaSarlavha(p) {
  const ot = bargOynaTuri(tahrir, p) || "Oq+oq";
  if (yangiOyna(ot)) { const p = tkParse(ot); return p ? `${tkKalit(p)} · ${mmMatn(tkJami(p))} mm` : ot; }
  if (oynaTurlari().includes(ot) || lambrimi(ot)) return ot;
  let bor = false;
  try { bor = ot in (JSON.parse(ol("narxlar")).steklopaket_som || {}); } catch (e) {}
  return ot + (bor ? " (katalogda yashirilgan)" : " (roʻyxatda yoʻq — boshqasini tanlang)");
}

// Oyna ustiga bosib turilsa (foydalanuvchi, 2026-11-09: 2 soniya) — oyna tanlovi qalqib chiqadi, tanlangach yopiladi
const OYNA_BOSIB_MS = 2000;
let bosibTaymer = null, bosibTurildi = false;
function oynaQalqib(p) {
  const b = tugun(tahrir.bolak, p);
  if (!b || b.tur === "bolinish" || b.tur === "portal") return;
  tanlangan = p; tanlanganImpost = null;
  yangila();
  $("oq-sarlavha").textContent = `${belgilar(geometriya(tahrir).barglar)[p] || ""} oynasi · ${oynaSarlavha(p)}`;
  $("oq-tugmalar").innerHTML = oynaTugmalari(b, "oq");
  $("oyna-qalqib").hidden = false;
  try { navigator.vibrate && navigator.vibrate(30); } catch (e) {}
}
$("oyna-qalqib").addEventListener("click", (e) => {
  const el = e.target.closest("[data-oq]");
  if (el) {
    const b = tugun(tahrir.bolak, tanlangan), v = JSON.parse(el.dataset.v);
    saqlaTarix();
    if (v) b.oyna_turi = v; else delete b.oyna_turi;
    $("oyna-qalqib").hidden = true;
    yangila();
    return;
  }
  if (e.target.id === "oyna-qalqib" || e.target.closest("[data-oq-yop]")) $("oyna-qalqib").hidden = true;
});
$("k-chizma").addEventListener("pointerdown", (e) => {
  clearTimeout(bosibTaymer); bosibTurildi = false;
  const r = e.target.closest("[data-p]");
  if (!r || asbob || e.target.closest("[data-imp]") || e.target.closest("[data-iimp]") || e.target.closest("[data-ol]")) return;
  const x0 = e.clientX, y0 = e.clientY, p = r.dataset.p;
  const bekor = () => { clearTimeout(bosibTaymer); document.removeEventListener("pointermove", sur); document.removeEventListener("pointerup", bekor); document.removeEventListener("pointercancel", bekor); };
  const sur = (m) => { if (Math.hypot(m.clientX - x0, m.clientY - y0) > 10) bekor(); };
  document.addEventListener("pointermove", sur); document.addEventListener("pointerup", bekor); document.addEventListener("pointercancel", bekor);
  bosibTaymer = setTimeout(() => { bekor(); bosibTurildi = true; oynaQalqib(p); }, OYNA_BOSIB_MS);
});
$("k-chizma").addEventListener("contextmenu", (e) => e.preventDefault());

// Impostni surish (foydalanuvchi, 2026-11-09: "impostni xohlagan joyimga sura olishim kerak"): impostni bosib
// barmoq bilan suriladi, qoʻshni ikki boʻlak oʻlchami oʻzgaradi (0,5 sm qadam), qolganlari joyida qoladi.
// Oddiy impost (data-imp) va tabaqa ichidagi impost (data-iimp). Sigʻmasa — eski holat (tekshirib).
const SURISH_QADAM = 0.5;
let impSurildi = false;
function svgNuqta(e) {
  const svg = $("k-chizma").querySelector("svg"), m = svg && svg.getScreenCTM();
  if (!m) return null;
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  return pt.matrixTransform(m.inverse());
}
// olchamlar — oʻzgaradigan roʻyxat, s — haqiqiy oʻlchamlar, i — chap/tepa boʻlak, d — siljish (sm)
// ---------- qoʻlda chizish (foydalanuvchi, 2026-11-15): chiziq tanilib, tekis konstruksiyaga aylanadi (qalam.js) ----------
let qalam = false, qalamYutish = false, qalamIz = null;
const QALAM_MASLAHAT = "✏️ Qoʻlda chizing: tik / yotiq chiziq — impost (chizilgan joyida), > < — tabaqa (uchi — ruchka tomoni), " +
  "Λ — fortochka, V — fortochka (petlya tepada), > (yoki <) va V (yoki Λ) bitta boʻlakka — dvaynoy, O — oddiy oyna. Toʻxtatish — ✏️ ni yana bosing.";
$("k-chizma").addEventListener("pointerdown", (e) => {
  if (!qalam || e.button > 0) return;
  // ikkinchi barmoq — chizish bekor (ikki barmoq bilan kattalashtirish / surish uchun)
  if (!e.isPrimary || qalamIz) { if (qalamIz) qalamIz.bekor(); return; }
  const svg = $("k-chizma").querySelector("svg"), n0 = svgNuqta(e);
  if (!svg || !n0) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const pts = [n0], iz = document.createElementNS("http://www.w3.org/2000/svg", "path");
  iz.setAttribute("class", "qalam-iz");
  svg.appendChild(iz);
  const chiz = () => iz.setAttribute("d", "M" + pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join("L"));
  const sur = (m) => { m.preventDefault(); const q = svgNuqta(m); if (q) { pts.push(q); chiz(); } };
  const toxta = () => {
    document.removeEventListener("pointermove", sur); document.removeEventListener("pointerup", tugat); document.removeEventListener("pointercancel", bekor);
    iz.remove(); qalamIz = null;
    qalamYutish = true; setTimeout(() => { qalamYutish = false; }, 400);  // chizmadagi "click" boʻlak tanlamasin
  };
  const bekor = () => toxta();
  const tugat = (m) => {
    if (m && m.pointerId !== e.pointerId) return;
    toxta();
    try { qalamQolla(qalamTani(pts, Math.min(Number(tahrir.L), Number(tahrir.H)))); }
    catch (x) { xabar("✏️ Xato: " + (x && x.message || x)); }
  };
  qalamIz = { bekor };
  document.addEventListener("pointermove", sur, { passive: false }); document.addEventListener("pointerup", tugat); document.addEventListener("pointercancel", bekor);
}, true);
// Tugma va qalam.js sahifada boʻlmasa (telefonda eski index.html keshdan kelsa) oʻzi yaratiladi —
// aks holda xato butun konstruktorni toʻxtatadi (foydalanuvchi, 2026-11-15: "qotib qoldi")
function qalamTugma() {
  let b = document.getElementById("qalam-tugat");
  if (!b) {
    b = document.createElement("button");
    b.id = "qalam-tugat"; b.className = "qalam-tugat"; b.hidden = true; b.textContent = "✓ Chizib boʻldim";
    document.body.appendChild(b);
  }
  if (!b.dataset.ulandi) { b.dataset.ulandi = "1"; b.addEventListener("click", () => { qalam = false; yangila(); }); }
  return b;
}
if (typeof qalamTani === "undefined") {
  const sc = document.createElement("script");
  sc.src = "qalam.js";
  document.head.appendChild(sc);
}
$("k-chizma").addEventListener("click", (e) => { if (qalam || qalamYutish) { e.stopPropagation(); e.preventDefault(); } }, true);

function qalamQolla(r) {
  if (!r.tur) { xabar(`✏️ ${r.sabab}. ` + QALAM_MASLAHAT); return; }
  const g = geometriya(tahrir);
  const o = g.barglar.find((b) => !b.u && r.x >= b.x && r.x <= b.x + b.w && r.y >= b.y && r.y <= b.y + b.h);
  if (!o) { xabar("✏️ Chiziq konstruksiya ichida boʻlishi kerak"); return; }
  const b = o.b;
  if (r.tur === "tik" || r.tur === "yotiq") {
    const v = r.tur === "tik", yon = v ? "vertikal" : "gorizontal", d = (v ? r.x - o.x : r.y - o.y), jami = v ? o.w : o.h;
    if (d < BOLAK_MIN || jami - d < BOLAK_MIN) { xabar(`✏️ Impost chetga juda yaqin (boʻlak kamida ${BOLAK_MIN} sm)`); return; }
    if (b.tur === "eshik") {
      // eshikka chiziq — tabaqa ichiga impost (asbobdagidek, teng)
      tekshirib(() => { saqlaTarix(); ichkiImpostQosh(b, [], yon, 2); });
      xabar(`✏️ Eshik tabaqasi ichiga ${v ? "tik" : "yotiq"} impost (teng) — oʻlchamini taxtachaga bosib kiriting`);
      yangila();
      return;
    }
    tekshirib(() => {
      saqlaTarix();
      const op = ota(o.p), otaB = op ? tugun(tahrir.bolak, op.yol) : null;
      const qoshiladi = !!(otaB && otaB.tur === "bolinish" && otaB.yonalish === yon && !otaB.egilgan && !otaB.lapsha);
      bolish(o.p, yon);
      const yol = qoshiladi ? op.yol : o.p, i = qoshiladi ? op.i : 0;
      const bl = geometriya(tahrir).bolinishlar.find((x) => x.p === yol), node = tugun(tahrir.bolak, yol);
      const ol = node.olchamlar.slice(), q = bl && ikkiBolak(ol, bl.s, i, d - bl.s[i]);
      if (q) { node.olchamlar = ol; xabar(`✏️ ${v ? "Tik" : "Yotiq"} impost: ${v ? "chap" : "tepa"} ${yx(q[0])} · ${v ? "oʻng" : "past"} ${yx(q[1])} sm`); }
      tanlangan = bolaYoli(yol, i);
      // avval tik impost (foydalanuvchi qoidasi): qatorlarda bir joydagi tik impostlar — butun boʻyga
      if (typeof tikBirinchi === "function") {
        const eski = JSON.stringify(tahrir.bolak), iz = [];
        tahrir.bolak = tikBirinchi(tahrir.bolak, Number(tahrir.L), iz);
        if (JSON.stringify(tahrir.bolak) !== eski) {
          tanlangan = geometriya(tahrir).barglar[0].p;
          xabar("✏️ Tik impost butun boʻyga qoʻyildi (avval tik, keyin yotiq)" + (iz.length ? " — pastdagi joyi tepadagiga tekislandi" : ""));
        }
      }
    });
    yangila();
    return;
  }
  if (b.tur === "eshik") {
    if (r.tur.startsWith("fortochka") || r.tur === "gluxoy") { xabar("✏️ Eshikda fortochka va gluxoy yoʻq: eshikni Eshik boʻlimidan oʻzgartiring"); return; }
    saqlaTarix();
    if (b.tabaqa_soni === 2) b.aktiv = r.tur === "tab_chap" ? "ong" : "chap";  // uchi — ruchkali tabaqa tomoni
    else b.petlya_tomoni = r.tur === "tab_chap" ? "chap" : "ong";
    xabar(`✏️ Eshik: ${b.tabaqa_soni === 2 ? "ruchkali tabaqa " + (b.aktiv === "chap" ? "chapda" : "oʻngda") : "petlya " + (b.petlya_tomoni === "chap" ? "chapda" : "oʻngda")}`);
    yangila();
    return;
  }
  // dvaynoy = yon uchburchak + Λ (yoki V) bir boʻlakda, istalgan tartibda (foydalanuvchi chizish qoidasi)
  let tur = r.tur;
  const yon = r.tur === "tab_chap" || r.tur === "tab_ong", tepa = r.tur.startsWith("fortochka");
  if (b.tur === "tabaqa" && ((tepa && !b.fortochka) || (yon && (b.fortochka || b.dvaynoy)))) {
    tur = yon ? (r.tur === "tab_chap" ? "dv_chap" : "dv_ong") : (b.petlya_tomoni === "ong" ? "dv_ong" : "dv_chap");
    if (!asbobBor(tur)) { xabar("✏️ Bu seriyada dvaynoy yoʻq"); return; }
  }
  if (!asbobBor(tur)) { xabar("✏️ Bu seriyada fortochka yoʻq"); return; }
  const eski = asbob;
  asbob = tur;
  try { tekshirib(() => asbobniQollaIchki(o.p)); } finally { asbob = eski; }
  xabar(`✏️ ${{ tab_chap: "Tabaqa, petlya chapda", tab_ong: "Tabaqa, petlya oʻngda", fortochka: "Fortochka (petlya pastda)",
    fortochka_tepa: "Fortochka (petlya tepada)", gluxoy: "Oddiy oyna (gluxoy)", dv_chap: "Dvaynoy, petlya chapda", dv_ong: "Dvaynoy, petlya oʻngda" }[tur]}`);
}

// ---------- Fasonlar (foydalanuvchi, 2026-11-15): tayyor shakllar, roʻyxat ilova/fasonlar.js da ----------
let fasonTab = "oyna";
function fasonOyna() {
  // oyna JS da yasaladi: telefonda eski index.html keshdan kelsa ham ishlaydi
  let d = document.getElementById("fason-oyna");
  if (d) return d;
  d = document.createElement("div");
  d.id = "fason-oyna"; d.className = "parda"; d.hidden = true;
  d.innerHTML = `<div class="oyna-quti fason-quti"><div class="klav-bosh"><span class="sarlavha-katta">Fasonlar</span><button data-fason-yop class="yop" aria-label="Yopish">✕</button></div>
    <div class="fason-tablar"></div><div class="fason-savol" hidden></div><div class="fason-tor"></div></div>`;
  document.body.appendChild(d);
  d.addEventListener("click", (e) => {
    if (e.target === d || e.target.closest("[data-fason-yop]")) { d.hidden = true; return; }
    const t = e.target.closest("[data-ftab]");
    if (t) { fasonTab = t.dataset.ftab; fasonChiz(); return; }
    const ha = e.target.closest("[data-fason-ha]");
    if (ha) { fasonQolla(+ha.dataset.fasonHa); return; }
    if (e.target.closest("[data-fason-yoq]")) { d.querySelector(".fason-savol").hidden = true; return; }
    const f = e.target.closest("[data-fi]");
    if (f) {
      const i = +f.dataset.fi;
      const b = tahrir.bolak, bor = tahrir.arka || (b && b.tur !== "gluxoy" && b.tur !== "tabaqa" && b.tur !== "eshik") || (b && b.tabaqa_impost);
      if (!bor) { fasonQolla(i); return; }
      const sv = d.querySelector(".fason-savol");
      sv.innerHTML = `<b>Joriy chizma almashtirilsinmi?</b> <span class="xira">(${esc(FASONLAR[i].nom)})</span>
        <span class="fason-savol-t"><button class="tugma yashil" data-fason-ha="${i}">Ha</button><button class="tugma" data-fason-yoq>Yoʻq</button></span>`;
      sv.hidden = false;
    }
  });
  return d;
}
function fasonOch() {
  if (typeof FASONLAR === "undefined") { xabar("Fasonlar yuklanmadi — ilovani yopib qayta oching"); return; }
  qalam = false; asbob = null;
  fasonOyna().hidden = false;
  fasonChiz();
}
function fasonChiz() {
  const d = fasonOyna();
  d.querySelector(".fason-tablar").innerHTML = FASON_TABLAR.filter(([id]) => id !== "arka" || bolimBor("shakl"))
    .map(([id, nom]) => `<button data-ftab="${id}" class="${id === fasonTab ? "faol" : ""}">${nom}</button>`).join("");
  d.querySelector(".fason-savol").hidden = true;
  // Aldoksda lapsha yoʻq — alohida ramali (lapshali) fasonlar koʻrinmaydi
  const ald = aldmi(seriyaRama()), mos = (f) => !ald || !JSON.stringify(fasonYasa(f, 250, 220, { ochilish: "ichkariga", aldoks: true }).bolak).includes('"lapsha":true');
  d.querySelector(".fason-tor").innerHTML = FASONLAR.map((f, i) => [f, i]).filter(([f]) => f.tab === fasonTab && mos(f))
    .map(([f, i]) => `<button class="fason" data-fi="${i}">${fasonChizma(f)}<span>${esc(f.nom)}</span></button>`).join("");
}
// Fason rasmi — konstruktor chizmasining oʻzi (kichik rejim): rom rangi, ochilish uchburchagi, petlya, ruchka
// (foydalanuvchi, 2026-11-15: Romchiga oʻxshamasin, ilovaning oʻz uslubida)
function fasonChizma(f) {
  const [L, H] = f.rasm || (f.tab === "eshik" ? [100, 220] : f.tab === "arka" ? [150, 200] : [150, 150]);
  try {
    const r = fasonYasa(f, L, H, { ochilish: joriyOchilish(tahrir), aldoks: aldmi(seriyaRama()) });
    const k = { L, H, bolak: r.bolak, ...(r.arka ? { arka: r.arka } : {}), ...(tahrir.tanlov ? { tanlov: tahrir.tanlov } : {}), ...(tahrir.rama ? { rama: tahrir.rama } : {}) };
    const g = geometriya(k);
    for (const o of g.barglar.filter((x) => x.b._k65)) {
      delete o.b._k65;
      const e = eshikTabaqalari(k, g, o);
      if (e && e.jami - 65 > 65) o.b.L1 = Math.round((e.jami - 65) * 100) / 100;
    }
    return chizmaSVG(k, { kichik: true }).replace('class="chizma kichik"', 'class="chizma kichik fason-rasm"');
  } catch (e) { return fasonRasm(f); }
}
function fasonQolla(i) {
  const f = FASONLAR[i], L = Number(tahrir.L), H = Number(tahrir.H);
  const r = fasonYasa(f, L, H, { ochilish: joriyOchilish(tahrir), aldoks: aldmi(seriyaRama()) });
  if (r.arka && Number(r.arka.balandlik) >= H) { xabar(`Arka uchun boʻy yetmaydi: boʻyi ${yx(r.arka.balandlik)} sm dan katta boʻlishi kerak`); fasonOyna().hidden = true; return; }
  tekshirib(() => {
    saqlaTarix();
    delete tahrir.tur; delete tahrir.chap; delete tahrir.ong;
    tahrir.bolak = r.bolak;
    if (r.arka) tahrir.arka = r.arka; else delete tahrir.arka;
    // katta + kichik: ruchkasiz tabaqa 65 sm, "Ikkinchisi 65" tugmasidek
    const g = geometriya(tahrir);
    for (const o of g.barglar.filter((x) => x.b._k65)) {
      delete o.b._k65;
      const e = eshikTabaqalari(tahrir, g, o);
      if (e && e.jami - 65 > 65) o.b.L1 = Math.round((e.jami - 65) * 100) / 100;
    }
    tanlangan = geometriya(tahrir).barglar[0].p;
  });
  fasonOyna().hidden = true;
  yangila();
  xabar(`Fason: ${f.nom}. Oʻlchamni raqamga bosib oʻzgartiring, ↶ — qaytarish.`);
}

function ikkiBolak(olchamlar, s, i, d) {
  const jami = s[i] + s[i + 1], a = Math.round((s[i] + d) / SURISH_QADAM) * SURISH_QADAM;
  if (a < BOLAK_MIN || jami - a < BOLAK_MIN) return false;
  olchamlar[i] = a;
  const boshqaBosh = olchamlar.some((x, j) => j !== i && j !== i + 1 && x == null);
  olchamlar[i + 1] = boshqaBosh ? Math.round((jami - a) * 100) / 100 : null;
  return [a, jami - a];
}
// Oʻchirildi (foydalanuvchi, 2026-12-05: "qoʻyilgan impostni qoʻlda surish imkoni boʻlmasin") — impost joyi faqat
// oʻlcham kiritib oʻzgaradi; impostga bosib tanlash va 🗑 bilan olish qoladi. Qaytarish uchun true.
const IMPOST_SURISH = false;
$("k-chizma").addEventListener("pointerdown", (e) => {
  if (!IMPOST_SURISH || asbob || e.button > 0) return;
  const el = e.target.closest("[data-imp]") || e.target.closest("[data-iimp]");
  if (!el) return;
  const nuqta0 = svgNuqta(e);
  if (!nuqta0) return;
  const asl = nusxa(tahrir), x0 = e.clientX, y0 = e.clientY;
  let qoll = null, v = true, boshlandi = false;
  if (el.dataset.imp) {
    const [ip, ii] = el.dataset.imp.split("|"), i = +ii - 1;
    const bl = geometriya(tahrir).bolinishlar.find((b) => b.p === ip);
    const b = tugun(tahrir.bolak, ip);
    if (!bl || !b || b.lapsha || b.egilgan || !b.olchamlar) return;
    v = bl.v;
    const s = bl.s.slice();
    qoll = (d) => { const o = b.olchamlar.slice(), r = ikkiBolak(o, s, i, d); if (r) tugun(tahrir.bolak, ip).olchamlar = o; return r; };
  } else {
    const [p, y, k, jami] = el.dataset.iimp.split("|"), yol = iiYol(y), i = +k;
    const node0 = iiTugun(tugun(asl.bolak, p), yol);
    if (!node0) return;
    v = node0.yonalish === "vertikal";
    const s = ichkiBolaklar(node0, +jami).ol;
    qoll = (d) => { const o = node0.olchamlar.slice(), r = ikkiBolak(o, s, i, d); if (r) iiTugun(tugun(tahrir.bolak, p), yol).olchamlar = o; return r; };
  }
  const sur = (m) => {
    if (!boshlandi) {
      if (Math.hypot(m.clientX - x0, m.clientY - y0) < 8) return;
      boshlandi = true; impSurildi = true; clearTimeout(bosibTaymer);
    }
    m.preventDefault();
    const n = svgNuqta(m);
    if (!n) return;
    tahrir = nusxa(asl);
    const r = qoll(v ? n.x - nuqta0.x : n.y - nuqta0.y);
    if (r) xabar(`${v ? "Chap" : "Tepa"} ${yx(r[0])} sm · ${v ? "oʻng" : "past"} ${yx(r[1])} sm`);
    $("k-chizma").innerHTML = chizmaSVG(tahrir, { tanlangan: null, tanlanganImpost });  // surishda taxtachasiz
    kZoomQolla();
  };
  const tugat = () => {
    document.removeEventListener("pointermove", sur); document.removeEventListener("pointerup", tugat); document.removeEventListener("pointercancel", tugat);
    if (!boshlandi) return;
    const yangi = tahrir;
    tahrir = asl;
    if (JSON.stringify(yangi) !== JSON.stringify(asl)) tekshirib(() => { saqlaTarix(); tahrir = yangi; });
    yangila();
  };
  document.addEventListener("pointermove", sur, { passive: false }); document.addEventListener("pointerup", tugat); document.addEventListener("pointercancel", tugat);
});

// Tabaqa ichi impostlari paneli: har tugun — yoʻnalishi, boʻlak oʻlchamlari (bosib kiritiladi), olish
function ichkiPanel(b, bosh) {
  if (!b.tabaqa_impost) return bosh ? `<div class="xira">${bosh}</div>` : "";
  let q = `<div class="sarlavha">Tabaqa ichida impost · ichki oʻlcham, impost chetigacha · boʻlakka yana asbob surish mumkin</div>`;
  const yur = (t, yol, nom) => {
    const v = t.yonalish === "vertikal", y = yol.join(".");
    q += `<div class="xira">${nom}${v ? "tik" : "yotiq"} (${v ? "chapdan" : "tepadan"})</div><div class="tugmalar">${t.olchamlar.map((x, j) =>
      `<button class="tugma" data-ol="${tanlangan}|ii${y}:${j}">${j + 1}: ${x != null ? yx(Number(x)) : "teng"}</button>`).join("")}
      <button class="tugma" data-amal="ii_ol" data-v='${JSON.stringify(y)}'>Olish</button></div>`;
    const barglar = t.olchamlar.map((_, j) => j).filter((j) => !(t.bolaklar && t.bolaklar[j] && t.bolaklar[j].olchamlar));
    q += `<div class="tugmalar">${barglar.map((j) => {
      const ot = t.bolaklar && t.bolaklar[j] && t.bolaklar[j].oyna_turi, lb = lambrimi(ot);
      if (!lambriBor()) return "";
      return `<button class="tugma${lb ? " faol" : ""}" data-amal="ii_lambri" data-v='${JSON.stringify(y + ":" + j)}'>${j + 1}: ${lb ? LAMBRI_TUR[ot][2] + " ✓" : "Oyna"}</button>`;
    }).join("")}</div>`;
    (t.bolaklar || []).forEach((c, j) => { if (c && c.olchamlar) yur(c, [...yol, j], `${nom}${j + 1}-boʻlak ichida → `); });
  };
  yur(b.tabaqa_impost, [], "");
  return q;
}

function panelniChiz() {
  if (tanlanganImpost) {
    const [ip, ii] = tanlanganImpost.split("|"), ib = tugun(tahrir.bolak, ip), lap = ib?.lapsha;
    const ch = !!(chiftMask(ib) || [])[ii - 1], kod = ch ? "109" : ((ib?.impost_profil || [])[ii - 1] || "");
    const turlar = [...IMPOST_TURLARI, ...(chiftBolishiMumkin(ip) ? [["109", "Chift Quloq 109"]] : [])];
    const tur = aldmi(seriyaRama()) && !lap && !ib?.egilgan
      ? `<div class="sarlavha">Turi</div><div class="tugmalar">${turlar.map(([v, n]) => `<button data-imptur="${v}" class="${v === kod ? "faol" : ""}">${n}</button>`).join("")}</div>`
        + (ip === "" && chiftBolishiMumkin(ip) && !ch
          ? `<div class="sarlavha">Uzunligi</div><div class="tugmalar"><button data-imptash="0" class="${(ib.tashqi || [])[ii - 1] ? "" : "faol"}">Ichki (kosa orasida)</button><button data-imptash="1" class="${(ib.tashqi || [])[ii - 1] ? "faol" : ""}">Tashqi chetigacha</button></div>`
          : "")
      : "";
    $("k-panel").innerHTML = `<div class="panel-bosh"><b>${lap ? "Lapsha" : ch ? "Chift Quloq" : "Impost"} tanlandi</b></div>${tur}
      <div class="xira">🗑 bosing — ${lap ? "lapsha" : ch ? "chift quloq" : "impost"} olinadi, ikki ${lap ? "rama" : "boʻlak"} bittaga qoʻshiladi (↶ bilan qaytariladi).</div>`;
    $("k-panel").querySelectorAll("[data-imptash]").forEach((t) => t.addEventListener("click", () => {
      saqlaTarix(); impostTashqi(ip, +ii, t.dataset.imptash === "1"); yangila();
    }));
    $("k-panel").querySelectorAll("[data-imptur]").forEach((t) => t.addEventListener("click", () => {
      saqlaTarix();
      const v = t.dataset.imptur;
      if (chiftMask(ib) || v === "109") impostTuri(ip, +ii, v === "109");
      impostProfil(ip, +ii, v === "109" ? "" : v);
      yangila();
    }));
    return;
  }
  const b = tugun(tahrir.bolak, tanlangan);
  if (!b || b.tur === "bolinish") { $("k-panel").innerHTML = ""; return; }
  const g = geometriya(tahrir);
  const belgi = belgilar(g.barglar)[tanlangan] || "";
  const o = g.barglar.find((x) => x.p === tanlangan);
  if (!o) { $("k-panel").innerHTML = ""; return; }
  const turNomi = { gluxoy: "gluxoy", tabaqa: b.fortochka ? "fortochka" : b.dvaynoy ? "dvaynoy tabaqa" : "tabaqa", eshik: "eshik" }[b.tur];
  let p = `<div class="panel-bosh"><b>${belgi}</b> · ${turNomi} · ≈ ${yx(o.w)} × ${yx(o.h)} sm</div>`;
  if (b.tur === "tabaqa") {
    const turi = b.fortochka ? "fortochka" : b.dvaynoy ? "dvaynoy" : "oddiy";
    const turlar = [["oddiy", "Oddiy"], ["dvaynoy", "Dvaynoy"], ["fortochka", "Fortochka"]].filter(([v]) => v === "oddiy" || asbobBor(v === "dvaynoy" ? "dv_chap" : "fortochka"));
    if (turlar.length > 1) p += `<div class="sarlavha">Turi</div>${tugmalar("turi", turi, turlar)}`;
    p += b.fortochka
      ? `<div class="sarlavha">Petlya</div>${tugmalar("petlya_tomoni", b.petlya_tomoni || "past", [["past", "Pastda"], ["tepa", "Tepada"]])}
         ${pvxmi(joriy(tahrir).rama) ? "" : `<div class="sarlavha">Yopilishi</div>${tugmalar("ruchka", !!b.ruchka, [[false, "Chit-chit"], [true, "Ruchka"]])}`}`
      : "";
    p += b.tabaqa_impost ? ichkiPanel(b, "")
      : `<div class="sarlavha">Tabaqa ichiga impost</div><div class="tugmalar"><button class="tugma" data-amal="ii_qosh" data-v='"gorizontal"'>Yotiq</button><button class="tugma" data-amal="ii_qosh" data-v='"vertikal"'>Tik</button></div>`;
  } else if (b.tur === "eshik") {
    const ich = b.ochilish !== "tashqariga", sr = seriyaRama();
    const prof = sr === "183" ? (aldYengil(tahrir) ? (ich ? "Qanot 181" : "Urta 182") : (ich ? "Balkon Qanot 198" : "Balkon Urta 185"))
      : pvxToliq(sr) ? eshikProfilYorliq(sr, ich) : pvxmi(sr) ? (ich ? "Balkon Kanot 7055" : "Balkon Urta 7054") : (ich ? "Balkon Qanot V708" : "Balkon Oʻrta V707");
    p += `<div class="xira">${prof} (${ich ? "ichkariga" : "tashqariga"}) — ⚙ sozlamada almashtiriladi. Tabaqa soni va ruchka tomoni tepadagi asboblarda.</div>`;
    // 2 tabaqa: eni tez tanlash (foydalanuvchi, 2026-11-14) — teng / kichik tabaqa 65 / qoʻlda
    if (b.tabaqa_soni === 2 && o) {
      const e = eshikTabaqalari(tahrir, g, o), tur = b.L1 == null ? "teng" : Math.abs(e.L2 - 65) < 0.01 ? "l2" : Math.abs(e.L1 - 65) < 0.01 ? "l1" : "boshqa";
      p += `<div class="sarlavha">Tabaqa eni · ruchkali ${yx(e.L1)} · ikkinchisi ${yx(e.L2)}</div>`
        + tugmalar("esh_en", tur, [["teng", "Teng"], ["l2", "Ikkinchisi 65"], ["l1", "Ruchkalisi 65"], ["boshqa", "Boshqa…"]]);
    }
    p += ichkiPanel(b, "Tabaqa ichiga impost: tik yoki yotiq asbobni eshikka suring.");
  } else p += `<div class="xira k-tur-maslahat">Turini almashtirish uchun tepadan asbob tanlab, boʻlakka bosing.</div>`;
  // Lapsha bilan ulangan rama: oʻlchami, kalta qilish va tekislash
  const rm = o.rama;
  if (rm && rm.guruh != null) {
    const gr = tugun(tahrir.bolak, rm.guruh), v = gr.yonalish === "vertikal", kal = v ? "boy" : "en";
    p += `<div class="sarlavha">Rama (lapsha bilan) · ${yx(rm.w)} × ${yx(rm.h)} sm</div>
      <div class="tugmalar"><button class="tugma" data-ol="${rm.p}|${kal}">Shu rama ${v ? "boʻyi" : "eni"}ni kiritish</button></div>
      ${gr.bolaklar.some((c) => c[kal] != null) ? `<div class="sarlavha">Kalta ramalar tekislanishi</div>${tugmalar("tekislash", gr.tekislash || (v ? "tepa" : "chap"),
        v ? [["tepa", "Tepaga"], ["orta", "Oʻrtaga"], ["past", "Pastga"]] : [["chap", "Chapga"], ["orta", "Oʻrtaga"], ["ong", "Oʻngga"]])}` : ""}`;
  }
  // Shu boʻlak oynasi (foydalanuvchi, 2026-11-09: bitta konstruksiyada har xil oyna boʻladi)
  p += `<div class="sarlavha">Shu boʻlak oynasi · ${esc(oynaSarlavha(tanlangan))}</div>
      <div class="sz-oynalar">${oynaTugmalari(b, "amal")}</div>`;
  $("k-panel").innerHTML = p;
}

// Konstruktor narxi = zakaz kartasidagi narx (foydalanuvchi, 2026-11-15): konstruksiya narxi yolgʻiz narx
// (chegara, skladsiz, 1 dona) — boshqa konstruksiyaga bogʻliq emas, shuning uchun faqat shu konstruksiya hisoblanadi.
// Har bosishda emas — 0,5 s toʻxtagandan keyin; kutish paytida eski narx kulrang "≈" bilan turadi.
const OLDINDAN_KUTISH = 500;
function oldindanHisobla() {
  clearTimeout(oldindanTaymer);
  const h = $("k-holat"), narx = h.querySelector(".k-narx");
  if (narx) { narx.classList.add("eskirgan"); const b = narx.querySelector("b"); if (b && !/^≈/.test(b.textContent)) b.textContent = "≈ " + b.textContent; }
  else { h.textContent = "Hisoblanmoqda…"; h.className = "xira"; }
  oldindanTaymer = setTimeout(() => {
    if (!tahrir) return;
    const d = pyTannarx({ umumiy: zakaz.umumiy, konstruksiyalar: [{ ...tahrir, nom: tahrir.nom || "K", soni: 1 }] }, true);
    if (d.xato) {
      const m = d.xato.replace(/^[^:]*: /, "");
      h.innerHTML = `<span class="ogoh">${esc(m)}</span>` +
        (/lapshali/.test(m) ? '<br><span class="xira">Impost qatoridagi Lapsha asbobi bilan yon oynani alohida ramaga ajrating.</span>' : "");
      h.className = "";
      return;
    }
    const k = d.ok.konstruksiyalar[0];
    const oy = d.ok.oynalar.map((o) => `${o.joy} ${son(o.en, 2)}×${son(o.boy, 2)}${o.soni > 1 ? " ×" + o.soni : ""}`).join("; ");
    // Mijoz rejimida — mijozga narx soʻmda, taxminiy (otxod tuzatmasi butun zakazda hisoblanadi)
    const narxM = mijozRejim() ? `mijozga 1 dona <b>≈ ${som(k.bir_dona_usd * ustamaKoefOqi(k.seriya) * d.ok.kurs)}</b>` : `1 dona <b>${usd(k.bir_dona_usd)}</b>`;
    h.innerHTML = `<span class="k-narx">${narxM}</span>${k.izoh ? `<br><span class="ogoh">${esc(k.izoh)}</span>` : ""}${d.ok.narx_yoq.length ? `<br><span class="ogoh">Narxi yoʻq: ${esc(d.ok.narx_yoq.join(", "))}</span>` : ""}<br><span class="xira">Oynalar: ${esc(oy)}</span>`;
    h.className = "";
  }, OLDINDAN_KUTISH);
}

function sonOl(v) { const x = parseFloat(String(v).replace(",", ".")); return Number.isFinite(x) ? x : null; }

// ---------- sozlamalar oynasi (⚙) ----------
function tanlov(nom, qiymat, variantlar) {
  return `<select data-m="${nom}">${variantlar.map(([v, y]) => `<option value="${esc(JSON.stringify(v))}"${JSON.stringify(v) === JSON.stringify(qiymat) ? " selected" : ""}>${esc(y)}</option>`).join("")}</select>`;
}

// Romchi uslubidagi sozlama oynasi: seriya, oyna, rama, rang — katta tugma va namunalar bilan.
// Tanlov shu konstruksiyaga yoziladi; zakazning umumiy qiymatiga teng boʻlsa, alohida yozilmaydi.
const RANG_TURKUMLARI = [
  ["Oq", "Oq", [["oq", "Oq", "#ffffff"]]],
  ["Svetnoy (kraska)", "Kraska", [["306g", "306g", "#2c2d30"]]],
  ["Laminatsiya", "Laminatsiya", [["grey", "Grey", "#6b7178"], ["z/d", "Z/D", "#b8742f"], ["d/m", "D/M", "#6e4a33"], ["sh/d", "Sh/D", "#4a3328"], ["alux", "Alux", "#4b4d50"]]],
  ["Anod", "Anod", [["anod", "Anod", "#c3c7cc"]]],
];
const RAMALAR = [["F702", "Kosa (Sredniy)", "F702 · r = 3,8"], ["F703", "Kosa Shirokaya", "F703 · r = 5,8"]];
// PVX Engelberg 7000 (foydalanuvchi, 2026-11-08): seriya rama kodidan; hozircha faqat rom, rang Oq yoki Laminatsiya
const PVX_RAMALAR = [["7051", "Kosa 7051", "Engelberg · r = 5,4"]];
// Yangi PVX seriyalar (foydalanuvchi, 2026-11-25): maʼlumot py/seriyalar.json da (hisob.py bilan bitta fayl), ilova boshida
// yuklanadi. Hozircha faqat rom: gluxoy, oddiy tabaqa, impost; rang Oq yoki Laminatsiya; furnitura Fornax 13 / 9.
// Yangi Termo seriyalar (BKT-57, EWDT-70, EWDT-80; foydalanuvchi, 2026-11-25): shu fayldagi "termo"; faqat rom.
let PVX_SERIYALAR = [], TERMO_SERIYALAR = [];
async function pvxYukla() {
  try { const j = await (await fetch("py/seriyalar.json")).json(); PVX_SERIYALAR = j.pvx || []; TERMO_SERIYALAR = j.termo || []; }
  catch (e) { PVX_SERIYALAR = []; TERMO_SERIYALAR = []; }
  // "toliq" (6000 Trio, 2026-11-26): hamma asbob bor — Engelberg dagidek
  for (const s of [...PVX_SERIYALAR, ...TERMO_SERIYALAR]) YOQ_ASBOB[s.kosa] = s.toliq ? new Set() : YANGI_PVX_YOQ;
}
const pvxSer = (rama) => PVX_SERIYALAR.find((s) => s.kosa === rama) || null;
const termoSer = (rama) => TERMO_SERIYALAR.find((s) => s.kosa === rama) || null;
const yangiTermo = (rama) => !!termoSer(rama);
const yangiSer = (rama) => pvxSer(rama) || termoSer(rama);
// Seriyada bor rang turkumlari (yangi PVX — Oq, Laminatsiya; Aldoks — anodsiz; json rang_yoq)
const seriyaRangBor = (rama, turkum) => (!pvxmi(rama) || turkum === "Oq" || turkum === "Laminatsiya")
  && (!aldmi(rama) || turkum !== "Anod") && !((termoSer(rama) || {}).rang_yoq || []).includes(turkum);
// Rang nomi (grey, z/d …) AKFA da bormi: yangi Termo — kosa, qanot, urta, shtapik nomlarining hammasida boʻlsa
const seriyaRangNomiBor = (rama, rn) => { const s = termoSer(rama); return !s || Object.values(s.nom || {}).every((x) => x && x[rn]); };
const yangiPvx = (rama) => !!pvxSer(rama);
const pvxToliq = (rama) => !!(pvxSer(rama) || {}).toliq;  // yangi PVX, eshik va hamma konstruksiya bilan (6000 Trio)
// Eshik qanoti yorligʻi: "Balkon qanot 6034" (seriyalar.json kisqa)
const eshikProfilYorliq = (rama, ich) => {
  const s = pvxSer(rama), kod = s.toliq.eshik_profili[ich ? "ichkariga" : "tashqariga"];
  return `${(s.kisqa || {})[kod] || "Eshik qanoti"} ${kod}`;
};
const pvxmi = (rama) => rama === "7051" || yangiPvx(rama);  // PVX guruhi (rang, soedinitel, furnitura paneli)
const engmi = (rama) => rama === "7051";                     // faqat Engelberg 7000: eshik, arka, Roto, metall
// Seriya oyna qalinliklari: yangi PVX — shtapigi bor qalinliklar, Aldoks 20, qolgani 24 / 32
const seriyaOynalar = (rama) => (yangiSer(rama) ? Object.keys(yangiSer(rama).shtapik).map(Number)
  : rama === "183" ? [20] : [24, 32]);
const seriyaOynaStd = (rama) => (yangiSer(rama) ? yangiSer(rama).oyna_standart : rama === "183" ? 20 : 24);
// Seriya almashsa rang shu seriyada boʻlmasa — birinchi ruxsat etilgan turkum va rang nomi (EWDT da Oq yoʻq)
function seriyaRangTuzat(rama, ornatFn, j) {
  const t = RANG_TURKUMLARI.find((r) => r[0] === j.rang);
  if (t && seriyaRangBor(rama, t[0]) && seriyaRangNomiBor(rama, j.rangNomi ?? t[2][0][0])) return;
  for (const [tk, , nomlar] of RANG_TURKUMLARI) {
    if (!seriyaRangBor(rama, tk)) continue;
    const rn = nomlar.find(([v]) => seriyaRangNomiBor(rama, v));
    if (rn) { ornatFn("t", "rang", tk); ornatFn("t", "rang_nomi", rn[0]); return; }
  }
}
// Aldoks (alyumin; foydalanuvchi, 2026-11-11): kosa 183, oyna faqat 20 mm, hozircha faqat rom
const aldmi = (rama) => rama === "183";

function oynaRangi(nom) {
  const tp = tkParse(nom);
  const n = (tp ? tp.oy[0].tur : nom || "").toLowerCase();
  if (n.includes("qora")) return "#34383d";
  if (n.includes("koʻzgu") || n.includes("kozgu")) return "#a9b4bd";
  if (n.includes("yod")) return "#e59a3a";
  return "#5bd3f7";
}

// Engelberg rom tabaqasi furniturasi (hisobot.py: eng_mexanizm, eng_petlya, eng_ruchka)
const ENG_RUCHKALAR = [["Ruchka Okon (ROTO LUX) (Oq) (Uz)", "Roto Lux oq Uz"], ["Ruchka Okon (ROTO LUX) (Oq) (Tr)", "Roto Lux oq Tr"],
  ["Ruchka Okon (ROTO LUX) (Bronza) (Tr)", "Roto Lux bronza"], ["Ruchka Okon (ROTO LUX) (Tem Kor) (Tr)", "Roto Lux toʻq jigarrang"],
  ["Ruchka Okon HOPPE NY (Oq) (Tr)", "Hoppe oq"], ["Ruchka Okon HOPPE NY (Seriy) (Tr)", "Hoppe kulrang"],
  ["Ruchka Okon HOPPE NY (Bronza) (Tr)", "Hoppe bronza"], ["Ruchka Okon HOPPE NY (Tem Kor) (Tr)", "Hoppe toʻq jigarrang"]];
function engFurnituraHtml(k, faol, yangi = false) {
  const t = k.tanlov || {}, ut = zakaz.umumiy.tanlov || {};
  const v = (kalit, std) => t[kalit] ?? ut[kalit] ?? std;
  const seg = (kalit, std, royxat) => `<div class="sz-seg">${royxat.map(([q, y]) => `<button data-sz="t:${kalit}" data-v="${esc(JSON.stringify(q))}" class="${faol(v(kalit, std) === q)}">${esc(y)}</button>`).join("")}</div>`;
  // faqat konstruksiyada bori (foydalanuvchi, 2026-11-28): tabaqa — tabaqa furniturasi, fortochka — fortochka, ikkalasidan biri — ruchka
  const t_ = tarkib(k.bolak), ruchkaBor = t_.tabaqa || t_.fortochka;
  if (yangi) return `${!t_.tabaqa ? "" : `<div class="sz-bolim">Tabaqa furniturasi <span class="xira">(Fornax)</span></div>
    ${seg("eng_petlya", "prostoe", [["prostoe", "Prostoe Otkr komplekt"], ["100", "Petlya 100 mm (2–3 ta)"]])}`}
    ${yangi === "toliq" && t_.fortochka ? `<div class="sz-bolim">Fortochka <span class="xira">(doim ruchka bilan)</span></div>
    ${seg("eng_fortochka_petlya", "ogranichitel", [["ogranichitel", "Ogranichitel"], ["100", "Petlya 100 mm × 2 + Aldoks ogranichiteli"]])}
    ${seg("eng_ogranichitel", "Uz", [["Uz", "Ogranichitel Uz"], ["Kinglong", "Ogranichitel Kinglong"]])}` : ""}
    ${!ruchkaBor ? "" : `<div class="sz-bolim">Ruchka</div>
    ${seg("eng_ruchka", ENG_RUCHKALAR[0][0], ENG_RUCHKALAR)}`}`;
  return `<div class="sz-bolim">Metall <span class="xira">(armatura, Romchi kabi)</span></div>
    ${seg("eng_metall", "1.5", [["1.5", "1,5 mm"], ["2", "2 mm"]])}
    ${!t_.tabaqa ? "" : `<div class="sz-bolim">Tabaqa furniturasi <span class="xira">(Engelberg)</span></div>
    ${seg("eng_mexanizm", "fornax", [["fornax", "Fornax"], ["roto", "Roto"]])}
    ${seg("eng_petlya", "prostoe", [["prostoe", "Prostoe Otkr komplekt"], ["100", "Petlya 100 mm (2–3 ta)"]])}`}
    ${!t_.fortochka ? "" : `<div class="sz-bolim">Fortochka <span class="xira">(doim ruchka bilan)</span></div>
    ${seg("eng_fortochka_petlya", "ogranichitel", [["ogranichitel", "Ogranichitel"], ["100", "Petlya 100 mm × 2 + Aldoks ogranichiteli"]])}
    ${seg("eng_ogranichitel", "Uz", [["Uz", "Ogranichitel Uz"], ["Kinglong", "Ogranichitel Kinglong"]])}`}
    ${!ruchkaBor ? "" : `<div class="sz-bolim">Ruchka <span class="xira">(dvaynoyda petlya qopqogʻi shu rangda)</span></div>
    ${seg("eng_ruchka", ENG_RUCHKALAR[0][0], ENG_RUCHKALAR)}`}`;
}

// Engelberg eshigi (hisobot.py: eng_eshik_zamok, eng_eshik_ruchka, eng_eshik_petlya; foydalanuvchi, 2026-11-11)
const ENG_ESHIK_RUCHKALAR = [["Ruchka Dvernaya PVH (Oq) (Uz)", "PVH oq"], ["Ruchka Dvernaya PVH (2894) (Uz)", "PVH jigarrang (2894)"],
  ["Ruchka Dver (ROTO) (Oq) (Tr)", "Roto oq"], ["Ruchka Dver (ROTO) (Bronza) (Tr)", "Roto bronza"], ["Ruchka Dver (ROTO) (Tem Kor) (Tr)", "Roto toʻq jigarrang"]];
const ENG_ESHIK_PETLYALAR = [["Petlya Dvernaya PVH (Oq) (40sht) (Uz)", "PVH oq"], ["Petlya Dvernaya PVH (2894) (Uz)", "PVH 2894"],
  ["Petlya Dvernaya PVH (Zol Dub) (Uz)", "PVH Zol Dub"], ["Petlya Dvernaya 3D (Oq) (Uz)", "3D oq"], ["Petlya Dver JOCKER (17.5mm) (Oq) (Uz)", "Jocker oq"]];
function engEshikHtml(k, faol) {
  const t = k.tanlov || {}, ut = zakaz.umumiy.tanlov || {};
  const v = (kalit, std) => t[kalit] ?? ut[kalit] ?? std;
  const seg = (kalit, std, royxat) => `<div class="sz-seg sz-fur">${royxat.map(([q, y]) => `<button data-sz="t:${kalit}" data-v="${esc(JSON.stringify(q))}" class="${faol(v(kalit, std) === q)}">${esc(y)}</button>`).join("")}</div>`;
  const sn = (pvxSer(String(k.rama || zakaz.umumiy.rama)) || {}).nomi || "Engelberg";
  return `<div class="sz-sarlavha">Eshik furniturasi <span class="xira">(${esc(sn)})</span></div>
    <div class="sz-bolim">Zamok <span class="xira">(oʻlchami qanot boʻyiga qarab)</span></div>
    ${seg("eng_eshik_zamok", "fornax", [["fornax", "Fornax"], ["roto", "Roto"], ["gu", "GU"]])}
    <div class="sz-bolim">Ruchka</div>
    ${seg("eng_eshik_ruchka", ENG_ESHIK_RUCHKALAR[0][0], ENG_ESHIK_RUCHKALAR)}
    <div class="sz-bolim">Petlya</div>
    ${seg("eng_eshik_petlya", ENG_ESHIK_PETLYALAR[0][0], ENG_ESHIK_PETLYALAR)}`;
}

// Aldoks eshigi (hisobot.py: ald_eshik_zamok, ald_eshik_ruchka, ald_eshik_petlya; foydalanuvchi, 2026-11-14).
// Rangi rom rangiga qarab avtomatik (oq — Oq, laminat — 9005, 306g — SW306G)
const ALD_ESHIK_ZAMOKLAR = [["Zamok S Tsilindrom 153/23/35 (Tr)", "153/23/35 (balkon)"], ["Zamok S Tsilindrom 153/23/25 (Tr)", "153/23/25"],
  ["Zamok S Tsilindrom 153/23/35 Rolik (DWG) (Tr)", "153/23/35 rolik"], ["Zamok S Tsilindrom 153/23/25 Rolik (DWG) (Tr)", "153/23/25 rolik"]];
const ALD_ESHIK_RUCHKALAR = [["Comfort 1077", "Comfort 1077"], ["Stublina 1177", "Stublina 1177"], ["Hi-Tech", "Hi-Tech"], ["Fornax", "Fornax"]];
// Aldoks eshigi balkon profilidan (standart) yoki kichik profildan — tanlov.eshik_tur (foydalanuvchi, 2026-11-14)
const aldYengil = (k) => ((k.tanlov || {}).eshik_tur ?? (zakaz.umumiy.tanlov || {}).eshik_tur) === "yengil";
function aldEshikHtml(k, faol) {
  const t = k.tanlov || {}, ut = zakaz.umumiy.tanlov || {};
  const v = (kalit, std) => t[kalit] ?? ut[kalit] ?? std;
  const seg = (kalit, std, royxat) => `<div class="sz-seg sz-fur">${royxat.map(([q, y]) => `<button data-sz="t:${kalit}" data-v="${esc(JSON.stringify(q))}" class="${faol(v(kalit, std) === q)}">${esc(y)}</button>`).join("")}</div>`;
  const yengil = aldYengil(k);
  return `<div class="sz-sarlavha">Eshik furniturasi <span class="xira">(Aldoks, rangi romga qarab)</span></div>
    <div class="sz-bolim">Zamok</div>
    ${seg("ald_eshik_zamok", ALD_ESHIK_ZAMOKLAR[yengil ? 1 : 0][0], ALD_ESHIK_ZAMOKLAR)}
    <div class="sz-bolim">Ruchka</div>
    ${seg("ald_eshik_ruchka", ALD_ESHIK_RUCHKALAR[0][0], ALD_ESHIK_RUCHKALAR)}
    <div class="sz-bolim">Petlya</div>
    ${seg("ald_eshik_petlya", "rom", [["rom", "Rom petlyasi (Aldoks)"], ["dvernaya", "Dvernaya alyumin"]])}`;
}

function joriy(k) {
  const u = zakaz.umumiy, t = k.tanlov || {}, ut = u.tanlov || {};
  return {
    rama: k.rama ?? u.rama, qal: Number(k.oyna_qalinligi ?? u.oyna_qalinligi ?? 24),
    rang: t.rang ?? ut.rang, rangNomi: t.rang_nomi ?? ut.rang_nomi, oyna: t.oyna_turi ?? ut.oyna_turi,
    pod: t.podokonnik ?? ut.podokonnik ?? null,
    soed: t.impost_soedinitel ?? ut.impost_soedinitel ?? "ugol", sht: t.vertikal_shtapik ?? ut.vertikal_shtapik ?? "R",
    montaj: !!(t.montaj ?? ut.montaj), ald: t.ald_tur ?? ut.ald_tur ?? "ADT",
  };
}

// ⚙ tanlovi (foydalanuvchi, 2026-11-09): odatda butun zakazga yoziladi va hamma konstruksiyadagi
// shu kalitning alohida qiymati olib tashlanadi; "faqat shu konstruksiyaga" belgisi bilan — faqat shu konstruksiyaga.
let faqatShu = false;
function ornat(joy, kalit, qiymat) {
  if (!faqatShu) {
    const u = zakaz.umumiy, ut = u.tanlov || (u.tanlov = {});
    const obj = joy === "s" ? u : ut;
    if (qiymat == null) delete obj[kalit]; else obj[kalit] = qiymat;
    for (const k of [tahrir, ...zakaz.konstruksiyalar]) {
      if (joy === "s") delete k[kalit];
      else if (k.tanlov) { delete k.tanlov[kalit]; if (!Object.keys(k.tanlov).length) delete k.tanlov; }
    }
    saqla("oxirgi_zakaz", JSON.stringify(zakaz));
    return;
  }
  const k = tahrir, u = zakaz.umumiy;
  if (joy === "s") {
    if (qiymat === u[kalit]) delete k[kalit]; else k[kalit] = qiymat;
  } else {
    k.tanlov = { ...(k.tanlov || {}) };
    if (qiymat == null || qiymat === (u.tanlov || {})[kalit]) delete k.tanlov[kalit]; else k.tanlov[kalit] = qiymat;
    if (!Object.keys(k.tanlov).length) delete k.tanlov;
  }
}

// Eshik furniturasi (foydalanuvchi, 2026-11-07): konstruksiyaga alohida; tanlanmasa — zakazning standarti
function eshikFurnitura(k) {
  const t = k.tanlov || {}, ut = zakaz.umumiy.tanlov || {};
  const bolim = (nom, kalit, royxat, asos) => {
    const std = ut[kalit] ?? asos;
    if (!faqatShu) return `<div class="sz-bolim">${nom}</div>
    <div class="sz-seg sz-fur">${royxat.map((x) => `<button data-sz="t:${kalit}" data-v="${esc(JSON.stringify(x))}" class="${(t[kalit] ?? std) === x ? " faol" : ""}">${esc(x)}</button>`).join("")}</div>`;
    return `<div class="sz-bolim">${nom}</div>
    <div class="sz-seg sz-fur">${[[null, `Zakazdagidek <small>${esc(std || "—")}</small>`], ...royxat.map((x) => [x, esc(x)])]
      .map(([v, y]) => `<button data-sz="t:${kalit}" data-v="${esc(JSON.stringify(v))}" class="${(v == null ? t[kalit] == null : t[kalit] === v) ? " faol" : ""}">${y}</button>`).join("")}</div>`;
  };
  return `<div class="sz-sarlavha">Eshik furniturasi</div>` +
    bolim("Ruchka", "ruchka", ESHIK_RUCHKA, ESHIK_RUCHKA[0]) +
    bolim("Zamok", "zamok", ZAMOKLAR, ZAMOKLAR[0]) +
    bolim("Petlya", "petlya", PETLYALAR, PETLYALAR[0]);
}

// ---------- tanlov jadvali (foydalanuvchi, 2026-11-15): chizma ostida har tanlov bir qatorda, standart qiymati bilan;
// bosilsa ⚙ oynasining faqat shu boʻlimi ochiladi. Qatorlar ⚙ HTML idan olinadi — seriyaga qarab oʻzi oʻzgaradi.
let szFokus = null, szBitta = false;
function szBloklar(root) {
  const bl = [];
  let cur = null, old = "";
  for (const el of root.children) {
    if (el.matches(".sz-rejim, .sz-izoh, [data-sz-asosiy]")) continue;
    if (el.matches(".sz-sarlavha")) { cur = null; old = /eshik/i.test(el.textContent) ? "Eshik " : ""; continue; }
    if (el.matches(".sz-bolim")) {
      const n = (el.firstChild ? el.firstChild.textContent : el.textContent).trim();
      cur = { nom: old ? old + n.toLowerCase() : n, els: [el] }; bl.push(cur); continue;
    }
    if (!cur) { if (!bl.length && el.matches(".sz-seg")) { cur = { nom: "Seriya", els: [el] }; bl.push(cur); } continue; }
    cur.els.push(el);
  }
  for (const b of bl) {
    const q = [];
    for (const el of b.els) {
      const c = el.querySelector && el.querySelector("input[type=checkbox]");
      if (c) q.push((el.textContent.trim().split(/\s+/)[0] || "") + (c.checked ? " ✓" : " ✕"));
      for (const f of el.querySelectorAll ? el.querySelectorAll("button.faol") : []) {
        const bb = f.querySelector("b");
        q.push((bb ? bb.textContent : f.textContent).trim());
      }
    }
    b.qiymat = q.join(" · ");
    b.guruh = b.els.filter((el) => el.querySelector && el.querySelector("button, input")).length;
    // faqat 2 ta tanlov boʻlsa jadvalda yonma-yon tugma (foydalanuvchi, 2026-11-15)
    // oyna tarkibi (select bor) — juft emas, bosilsa tanlovchi ochiladi ("Qoʻllash" olingach 2 ta qavat tugmasi qolgan, 2026-12-06)
    const tg = b.guruh === 1 && !b.els.some((el) => el.querySelector("input, select")) ? [...b.els.find((el) => el.querySelector("button")).querySelectorAll("button")] : [];
    b.juft = tg.length === 2 ? tg : null;
  }
  return bl;
}
const alohidami = (k) => !!(k.rama != null || k.oyna_qalinligi != null || (k.tanlov && Object.keys(k.tanlov).length));
const JADVAL_TURLARI = [["gluxoy", "Gluxoy (ochilmaydi)"], ["tabaqa", "Rom tabaqasi"], ["eshik1", "Eshik · 1 tabaqa"], ["eshik2", "Eshik · 2 tabaqa"]];
function jadvalChiz() {
  const el = $("k-jadval");
  if (!el) return;
  const tmp = document.createElement("div");
  try { tmp.innerHTML = sozlamaHtml(); } catch (_) { el.innerHTML = ""; return; }
  const esh = eshiklar(tahrir.bolak), barg = !tahrir.bolak.bolaklar;
  const qator = (nom, qiymat, at, bos = true) => `<button class="jq${bos ? "" : " jq-yoq"}" ${at}><span class="jq-nom">${esc(nom)}</span><span class="jq-q">${esc(qiymat || "—")}</span>${bos ? '<span class="jq-ok">›</span>' : ""}</button>`;
  const juft = (nom, tugmalar) => `<div class="jq jq-juft"><span class="jq-nom">${esc(nom)}</span><span class="jq-tg">${tugmalar}</span></div>`;
  // Jadval saralandi (foydalanuvchi, 2026-11-28): "Tanlov" (butun zakaz / faqat shu) — ⚙ da, standart "faqat shu";
  // Oʻlcham — chizmada; PVX / Termo / Alyuminiy — bitta "Seriya" qatori, guruh bosilsa seriyalari oyna tanlovidek qalqib chiqadi
  // "Turi" qatori yoʻq (foydalanuvchi, 2026-11-28): tur chizishda oʻzgaradi — tabaqa qoʻshilsa rom, eshik qoʻshilsa eshik tanlovlari chiqadi
  let h = "";
  const bloklar = szBloklar(tmp), GURUHLAR = [["PVX", "PVX"], ["Termo", "Termo"], ["Alyuminiy", "Alyumin"]];
  h += juft("Seriya", GURUHLAR.map(([g, y]) => {
    const b = bloklar.find((x) => x.nom === g), q = b ? b.qiymat : "";
    return b ? `<button class="jb${q ? " faol" : ""}" data-jser="${g}">${y}${q ? `<small>${esc(q)}</small>` : ""}</button>` : "";
  }).join("")).replace('class="jq jq-juft"', 'class="jq jq-juft jq-ser"');
  for (const b of bloklar) {
    if (GURUHLAR.some(([g]) => g === b.nom)) continue;
    if (b.nom.startsWith("Eshik") && !esh.length) continue;
    if (b.juft) {
      const tg = b.juft.map((t) => {
        const c = t.cloneNode(true), bb = c.querySelector("b");
        if (bb) c.textContent = bb.textContent;
        c.className = "jb" + (t.classList.contains("faol") ? " faol" : "");
        return c.outerHTML;
      }).join("");
      h += juft(b.nom, tg);
    } else h += qator(b.nom, b.qiymat, `data-jq="${esc(b.nom)}"`);
    if (b.nom === "Eshik profili" && esh.length) {
      const e = esh[0], ikki = e.tabaqa_soni === 2, tom = ikki ? (e.aktiv || "ong") : (e.petlya_tomoni || "chap");
      h += juft(ikki ? "Ruchkali tabaqa" : "Petlya tomoni", [["chap", "Chap"], ["ong", "Oʻng"]].map(([v, y]) => `<button class="jb${tom === v ? " faol" : ""}" data-jtom="${v}">${y}</button>`).join(""));
    }
  }
  if (alohidami(tahrir)) h += `<p class="xira sz-izoh">Bu konstruksiyada zakazdan farqli tanlov bor.</p><button data-sz-asosiy class="tugma keng">Shu tanlovni butun zakaz uchun asosiy qilish</button>`;
  el.innerHTML = h;
}

function sozlamaOynasi() {
  const sar = $("sozlama-oyna").querySelector(".sarlavha-katta");
  if (szFokus === "__tur") {
    const b = tahrir.bolak, joriyT = b.tur === "eshik" ? "eshik" + (b.tabaqa_soni === 2 ? 2 : 1) : b.tur;
    $("k-maydon").innerHTML = `<div class="sz-seg sz-fur">${JADVAL_TURLARI.map(([v, y]) => `<button data-jt="${v}" class="${joriyT === v ? " faol" : ""}">${y}</button>`).join("")}</div>`;
    sar.textContent = "Konstruksiya turi";
    szKorinish(true);
    $("sozlama-oyna").hidden = false;
    return;
  }
  $("k-maydon").innerHTML = sozlamaHtml();
  const b = szFokus != null ? szBloklar($("k-maydon")).find((x) => x.nom === szFokus) : null;
  if (b) {
    for (const el of $("k-maydon").children) el.style.display = b.els.includes(el) ? "" : "none";
    // sarlavha takrorlanmasin ("Oyna / Oyna"; foydalanuvchi, 2026-12-06): oyna sarlavhasi bilan bir xil birinchi boʻlim nomi yashiriladi
    const bs = b.els[0];
    if (bs && bs.classList.contains("sz-bolim") && bs.textContent.trim() === b.nom) bs.style.display = "none";
    sar.textContent = b.nom;
    szBitta = b.guruh === 1;
  } else { szFokus = null; sar.textContent = "Konstruksiya sozlamalari"; }
  szKorinish(szFokus != null && szBitta);
  $("sozlama-oyna").hidden = false;
}
// bitta tanlov oynasi oyna tanlovidek oʻrtada qalqib chiqadi (tanlangach yopiladi, "Tayyor" kerak emas)
function szKorinish(bitta) {
  $("sozlama-oyna").classList.toggle("markaz", szFokus != null);
  $("sozlama-yop").style.display = bitta ? "none" : "";
}
function sozlamaYop() { $("sozlama-oyna").hidden = true; szFokus = null; }
// ⚙ oyna tarkibi qoʻllandi: tur va turkum (oyna_qalinligi) birga yoziladi, mos kelmaydigan boʻlak oynalari tozalanadi
function szOynaQolla(kalit, turkum, avto) {
  saqlaTarix();
  ornat("t", "oyna_turi", kalit);
  ornat("s", "oyna_qalinligi", turkum);
  zakazBolakOynaTuzat();
  // darhol qoʻllashda oyna yopilmaydi (keyingi qatlamni ham tanlash mumkin), surilgan joyi saqlanadi
  const quti = $("sozlama-oyna").querySelector(".oyna-quti"), st = quti ? quti.scrollTop : 0;
  if (szFokus != null && szBitta && !avto) sozlamaYop(); else sozlamaOynasi();
  if (quti) quti.scrollTop = st;
  yangila();
}
function zakazBolakOynaTuzat() {
  let soni = 0;
  for (const k of new Set([tahrir, ...zakaz.konstruksiyalar])) if (k && k.bolak) soni += bolakOynaTuzat(k);
  if (soni) holat(`${soni} ta boʻlak oynasi konstruksiya oynasiga qaytarildi (qalinligi mos emas edi)`);
}

function sozlamaHtml() {
  const k = tahrir;
  const j = joriy(k);
  const faol = (shart) => (shart ? " faol" : "");
  const turkum = RANG_TURKUMLARI.find((r) => r[0] === j.rang) || RANG_TURKUMLARI[2];
  const alohida = k.rama != null || k.oyna_qalinligi != null || (k.tanlov && Object.keys(k.tanlov).length);
  const gul = (o) => ((tkParse(o) ? tkParse(o).oy[0].tur : o).toLowerCase().includes("gul") ? ";background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.55) 0 3px,transparent 3px 7px)" : "");
  return `
    <label class="belgi sz-rejim"><input type="checkbox" data-sz-faqat ${faqatShu ? "checked" : ""}> Faqat shu konstruksiyaga</label>
    <p class="xira sz-izoh">${faqatShu ? "Tanlov faqat shu konstruksiyaga yoziladi." : "Tanlov butun zakazga (hamma konstruksiyaga) yoziladi."}</p>
    <div class="sz-bolim">PVX</div>
    <div class="sz-seg sz-seriyalar"><button data-sz="s:rama" data-v='"7051"' class="${faol(engmi(j.rama))}">Engelberg 7000</button>${PVX_SERIYALAR.map((s) => `<button data-sz="s:rama" data-v="${esc(JSON.stringify(s.kosa))}" class="${faol(j.rama === s.kosa)}">${esc(s.nomi)}</button>`).join("")}</div>
    <div class="sz-bolim">Termo</div>
    <div class="sz-seg"><button data-sz="s:rama" data-v='"F702"' class="${faol(!pvxmi(j.rama) && !aldmi(j.rama) && !yangiTermo(j.rama))}">Termo 70 (BKT 70)</button>${TERMO_SERIYALAR.map((s) => `<button data-sz="s:rama" data-v="${esc(JSON.stringify(s.kosa))}" class="${faol(j.rama === s.kosa)}">${esc(s.nomi)}</button>`).join("")}</div>
    <div class="sz-bolim">Alyuminiy</div>
    <div class="sz-seg"><button data-sz="s:rama" data-v='"183"' class="${faol(j.rama === "183")}">Aldoks</button></div>
    ${engmi(j.rama) ? `<div class="xira">Engelberg: rom, fortochka, dvaynoy (Fornax / Roto), eshik, arka, portal, lambri.</div>` : ""}
    ${pvxToliq(j.rama) ? `<div class="xira">${esc(pvxSer(j.rama).nomi)}: rom, fortochka, dvaynoy (Fornax ${esc(pvxSer(j.rama).fornax)}), tabaqa ichida impost, eshik, arka, portal, lapsha, lambri; oyna ${seriyaOynaStd(j.rama)} mm.</div>` : ""}
    ${yangiPvx(j.rama) && !pvxToliq(j.rama) ? `<div class="xira">${esc(pvxSer(j.rama).nomi)}: hozircha faqat rom (gluxoy, tabaqa, impost); Fornax ${esc(pvxSer(j.rama).fornax)}; oyna ${seriyaOynaStd(j.rama)} mm.</div>` : ""}
    ${yangiTermo(j.rama) ? `<div class="xira">${esc(termoSer(j.rama).nomi)}: hozircha faqat rom (gluxoy, tabaqa, impost); oyna ${seriyaOynaStd(j.rama)} mm.</div>` : ""}
    ${aldmi(j.rama) ? `<div class="xira">Aldoks: rom, fortochka, eshik, arka, portal, lambri (PVX); oyna 20 mm.</div>` : ""}

    <div class="sz-bolim">Oyna</div>
    <div class="sz-tarkib">${yangiOyna(j.oyna) ? "" : `<p class="xira">Hozir: ${esc(j.oyna || "—")} · ${j.qal} mm (eski yozuv, narxi Sheets dan). Yangisini tanlang — darhol qoʻllanadi.</p>`}${tkBoshla("sz", j.oyna, j.rama, seriyaQavatlar(j.rama), szOynaQolla)}</div>

    ${pvxmi(j.rama) || aldmi(j.rama) || yangiTermo(j.rama) ? "" : `<div class="sz-bolim">Rama profili</div>
    <div class="sz-ramalar">${(pvxmi(j.rama) ? PVX_RAMALAR : RAMALAR).map(([v, y, iz]) => `<button data-sz="s:rama" data-v="${esc(JSON.stringify(v))}" class="sz-rama${faol(j.rama === v)}"><svg viewBox="0 0 40 40" class="ik"><path d="M6 34V6h28" fill="none" stroke="currentColor" stroke-width="${v === "F703" ? 6 : 3.5}"/></svg><b>${y}</b><span>${iz}</span></button>`).join("")}</div>`}

    <div class="sz-bolim">Rang</div>
    <div class="sz-seg">${RANG_TURKUMLARI.filter((t) => seriyaRangBor(j.rama, t[0])).map(([v, y]) => `<button data-sz="t:rang" data-v="${esc(JSON.stringify(v))}" class="${faol(j.rang === v)}">${y}</button>`).join("")}</div>
    <div class="sz-ranglar">${turkum[2].filter(([v]) => seriyaRangNomiBor(j.rama, v)).map(([v, y, c]) => `<button data-sz="t:rang_nomi" data-v="${esc(JSON.stringify(v))}" class="sz-rang${faol((j.rangNomi ?? turkum[2][0][0]) === v)}"><span class="namuna" style="background:${c}"></span>${y}</button>`).join("")}</div>

    ${eshiklar(k.bolak).length ? "" : `<div class="sz-bolim">Podokonnik <span class="xira">(faqat rom va fortochka; uzunligi L + 15 sm, rangi rom rangida)</span></div>
    <div class="sz-seg sz-pod">${[[null, "Yoʻq"], ...[15, 20, 25, 30, 35, 40, 45].map((v) => [v, String(v)])].map(([v, y]) => `<button data-sz="t:podokonnik" data-v="${JSON.stringify(v)}" class="${faol(j.pod === v)}">${y}</button>`).join("")}</div>`}

    ${pvxmi(j.rama) || aldmi(j.rama) || yangiTermo(j.rama) ? "" : `${!tarkib(k.bolak).impost ? "" : `<div class="sz-bolim">Impost soedineli</div>
    <div class="sz-seg">${[["ugol", "01.553 ugol"], ["J01+J05", "236 J01 + J05"]].map(([v, y]) => `<button data-sz="t:impost_soedinitel" data-v="${esc(JSON.stringify(v))}" class="${faol(j.soed === v)}">${y}</button>`).join("")}</div>`}
    <div class="sz-bolim">Vertikal shtapik</div>
    <div class="sz-seg">${[["R", "G…-R (ovalniy)"], ["oddiy", "oddiy G"]].map(([v, y]) => `<button data-sz="t:vertikal_shtapik" data-v="${esc(JSON.stringify(v))}" class="${faol(j.sht === v)}">${y}</button>`).join("")}</div>`}
    <div class="sz-bolim">Montaj <span class="xira">(montajli — pena + medved samorez)</span></div>
    <div class="sz-seg">${[[false, "Montajsiz"], [true, "Montajli"]].map(([v, y]) => `<button data-sz="t:montaj" data-v="${v}" class="${faol(j.montaj === v)}">${y}</button>`).join("")}</div>

    ${pvxmi(j.rama) ? engFurnituraHtml(k, faol, pvxToliq(j.rama) ? "toliq" : yangiPvx(j.rama)) : ""}
    ${(yangiPvx(j.rama) && !pvxToliq(j.rama)) || yangiTermo(j.rama) ? "" : `<div class="sz-bolim">Eshik profili <span class="xira">(ochilishi shundan)</span></div>
    ${aldmi(j.rama) ? `<label class="belgi"><input type="checkbox" data-sz-balkon ${aldYengil(k) ? "" : "checked"}> Balkon <span class="xira">(belgi olinsa — kichik profildan: ichkariga Qanot 181, tashqariga Urta 182)</span></label>` : ""}
    <div class="sz-seg">${(aldmi(j.rama) ? (aldYengil(k) ? [["ichkariga", "Qanot 181 · ichkariga"], ["tashqariga", "Urta 182 · tashqariga"]]
      : [["ichkariga", "Balkon Qanot 198 · ichkariga"], ["tashqariga", "Balkon Urta 185 · tashqariga"]])
      : pvxToliq(j.rama) ? [["ichkariga", `${eshikProfilYorliq(j.rama, true)} · ichkariga`], ["tashqariga", `${eshikProfilYorliq(j.rama, false)} · tashqariga`]]
      : pvxmi(j.rama) ? [["ichkariga", "Balkon Kanot 7055 · ichkariga"], ["tashqariga", "Balkon Urta 7054 · tashqariga"]]
      : [["ichkariga", "Balkon Qanot V708 · ichkariga"], ["tashqariga", "Balkon Oʻrta V707 · tashqariga"]]).map(([v, y]) => `<button data-sz-esh="${v}" class="${faol(joriyOchilish(k) === v)}">${y}</button>`).join("")}</div>`}
    ${!eshiklar(k.bolak).length ? "" : pvxmi(j.rama) ? engEshikHtml(k, faol) : aldmi(j.rama) ? aldEshikHtml(k, faol) : eshikFurnitura(k)}

    <p class="xira sz-izoh">${alohida ? "Bu konstruksiyada zakazdan farqli tanlov bor." : "Hamma tanlov zakazning umumiy tanlovi bilan bir xil."}</p>
    <button data-sz-asosiy class="tugma keng"${alohida ? "" : " disabled"}>Shu tanlovni butun zakaz uchun asosiy qilish</button>`;
}

$("k-maydon").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b && !b.disabled) szBos(b);
});
// ⚙ oynasi yoki jadvaldagi tanlov tugmasi bosildi
function szBos(b) {
  if (b.dataset.jt) {
    // jadvaldagi "Turi": bitta boʻlakli konstruksiya turini almashtirish
    const v = b.dataset.jt, e = tahrir.bolak;
    saqlaTarix();
    tahrir.bolak = v === "gluxoy" ? { tur: "gluxoy" } : v === "tabaqa" ? { tur: "tabaqa", petlya_tomoni: e.petlya_tomoni || "chap" }
      : v === "eshik1" ? { tur: "eshik", tabaqa_soni: 1, ochilish: joriyOchilish(tahrir), petlya_tomoni: e.petlya_tomoni || "chap" }
      : { tur: "eshik", tabaqa_soni: 2, ochilish: joriyOchilish(tahrir), aktiv: e.aktiv || "ong" };
    tanlangan = "";
    sozlamaYop(); yangila();
    return;
  }
  if (b.dataset.szEsh) {
    saqlaTarix();
    eshikOchilish = b.dataset.szEsh;
    for (const e of eshiklar(tahrir.bolak)) e.ochilish = eshikOchilish;
  } else if (b.dataset.szAsosiy != null) {
    // Shu konstruksiya tanlovini umumiyga koʻchiramiz, boshqalardagi bir xil qiymatlarni tozalaymiz
    const k = tahrir, u = zakaz.umumiy;
    for (const kalit of ["rama", "oyna_qalinligi"]) if (k[kalit] != null) { u[kalit] = k[kalit]; delete k[kalit]; }
    if (k.tanlov) { u.tanlov = { ...u.tanlov, ...k.tanlov }; delete k.tanlov; }
    for (const boshqa of zakaz.konstruksiyalar) {
      for (const kalit of ["rama", "oyna_qalinligi"]) if (boshqa[kalit] === u[kalit]) delete boshqa[kalit];
      if (boshqa.tanlov) {
        for (const [a, v] of Object.entries(boshqa.tanlov)) if (u.tanlov[a] === v) delete boshqa.tanlov[a];
        if (!Object.keys(boshqa.tanlov).length) delete boshqa.tanlov;
      }
    }
    saqla("oxirgi_zakaz", JSON.stringify(zakaz));
  } else if (b.dataset.sz) {
    saqlaTarix();
    const [joy, kalit] = b.dataset.sz.split(":");
    const v = JSON.parse(b.dataset.v);
    const eskiRama = joriy(tahrir).rama;
    ornat(joy, kalit, v);
    // Aldoks oynasi faqat 20 mm, boshqa seriyada 20 mm yoʻq
    if (kalit === "rama") {
      const q = joriy(tahrir).qal;
      if (!seriyaOynalar(v).includes(q)) ornat("s", "oyna_qalinligi", seriyaOynaStd(v));
      const ot = tkParse(joriy(tahrir).oyna);
      if (ot) {
        const qv = seriyaQavatlar(v).includes(ot.oy.length) ? ot.oy.length : 2;
        if (qv !== ot.oy.length) { ornat("t", "oyna_turi", oynaStd(v, qv)); holat(`Bu seriyada ${ot.oy.length} qavatli oyna yoʻq — standart oyna qoʻyildi`); }
        // butil standarti (foydalanuvchi, 2026-12-06): 20 mm li seriya (Aldoks, 6000 QVT/Trio, BKT-57) — 12, kattasi — 15,5;
        // oyna oldingi seriya standartida boʻlsa yangisinikiga almashadi, qoʻlda tanlangani oʻzgarmaydi
        else if (joriy(tahrir).oyna === oynaStd(eskiRama, qv) && oynaStd(v, qv) !== oynaStd(eskiRama, qv)) ornat("t", "oyna_turi", oynaStd(v, qv));
        ornat("s", "oyna_qalinligi", oynaTurkum(v, qv));
      }
      zakazBolakOynaTuzat();
      seriyaRangTuzat(v, (t_, k_, x_) => ornat(t_, k_, x_), joriy(tahrir));
    }
    // rang turkumi almashsa, rang nomi shu turkumning birinchisi boʻladi
    if (kalit === "rang") ornat("t", "rang_nomi", RANG_TURKUMLARI.find((r) => r[0] === v)[2][0][0]);
  } else return;
  if ($("sozlama-oyna").hidden) { /* jadvaldagi yonma-yon tugma */ } else if (szFokus != null && szBitta) sozlamaYop(); else sozlamaOynasi();
  yangila();
}

function maydonOzgardi(e) {
  const el = e.target.closest("[data-m]");
  if (!el) return;
  const m = el.dataset.m;
  const k = tahrir;
  if (m === "nom") k.nom = el.value;
  else if (m === "soni") k.soni = Math.max(1, parseInt(el.value) || 1);
  else if (m === "L" || m === "H" || m === "chap" || m === "ong") {
    const x = sonOl(el.value);
    if (x == null || x <= 0) { if (m === "chap" || m === "ong") delete k[m]; else return; } else k[m] = x;
  } else if (m === "lapsha") {
    if (el.checked) { k.tur = "lapshali"; k.chap = k.chap ?? 50; k.ong = k.ong ?? 50; delete k.arka; }
    else { delete k.tur; delete k.chap; delete k.ong; }
    sozlamaOynasi();
  }
  yangila();
}

// ---------- hodisalar ----------
$("k-maydon").addEventListener("change", (e) => {
  if (e.target.matches("[data-sz-faqat]")) { faqatShu = e.target.checked; sozlamaOynasi(); jadvalChiz(); return; }
  if (e.target.matches("[data-sz-balkon]")) {
    saqlaTarix(); ornat("t", "eshik_tur", e.target.checked ? "balkon" : "yengil"); sozlamaOynasi(); yangila(); return;
  }
  saqlaTarix(); maydonOzgardi(e);
});
$("k-sozlama").addEventListener("click", () => {
  szFokus = null;
  sozlamaOynasi();
});
$("sozlama-yop").addEventListener("click", sozlamaYop);
$("sozlama-oyna").addEventListener("click", (e) => { if (e.target === e.currentTarget && szFokus != null) sozlamaYop(); });
($("k-jadval") || document.createElement("div")).addEventListener("click", (e) => {
  const ol_ = e.target.closest("[data-jol]");
  if (ol_) { olchamniOzgartir(ol_.dataset.jol); return; }
  const tm = e.target.closest("[data-jtom]");
  if (tm) {
    // chap / oʻng: 1 tabaqali eshikda petlya tomoni, 2 tabaqalida ruchkali tabaqa — hamma eshikka
    saqlaTarix();
    for (const x of eshiklar(tahrir.bolak)) {
      if (x.tabaqa_soni === 2) x.aktiv = tm.dataset.jtom; else x.petlya_tomoni = tm.dataset.jtom;
    }
    yangila();
    return;
  }
  const js = e.target.closest("[data-jser]");
  if (js) { szFokus = js.dataset.jser; sozlamaOynasi(); return; }
  const jf = e.target.closest("[data-jfaqat]");
  if (jf) { faqatShu = jf.dataset.jfaqat === "true"; jadvalChiz(); return; }
  const as = e.target.closest("[data-sz-asosiy]");
  if (as) { szBos(as); jadvalChiz(); return; }
  const jb = e.target.closest("button.jb");
  if (jb) { szBos(jb); return; }
  const q = e.target.closest("[data-jq]");
  if (!q || q.classList.contains("jq-yoq")) return;
  szFokus = q.dataset.jq;
  sozlamaOynasi();
});
$("k-bolimlar").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.fason != null) { fasonOch(); return; }
  if (b.dataset.qalam != null) {
    if (typeof qalamTani === "undefined") { xabar("✏️ Qoʻlda chizish yuklanmadi — ilovani yopib qayta oching"); return; }
    qalam = !qalam; asbob = null; yangila(); return;
  }
  if (b.dataset.bolim) { bolim = b.dataset.bolim; asbob = null; }
  else if (b.dataset.tarix === "orqaga" && orqaga.length) { oldinga.push(nusxa(tahrir)); tahrir = orqaga.pop(); }
  else if (b.dataset.tarix === "oldinga" && oldinga.length) { orqaga.push(nusxa(tahrir)); tahrir = oldinga.pop(); }
  else return;
  if (!bargmi(tanlangan)) tanlangan = geometriya(tahrir).barglar[0].p;
  yangila();
});
$("k-asboblar").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (surildi) { surildi = false; return; }  // surib tashlangandan keyingi "click" hisoblanmaydi
  if (bolim === "shakl" && b.dataset.asbob) { shaklniQolla(b.dataset.asbob); return; }
  if (b.dataset.ochilish != null) eshikOchilish = eshikOchilish === "ichkariga" ? "tashqariga" : "ichkariga";
  else if (b.dataset.asbob) {
    // Faqat surib qoʻllanadi (foydalanuvchi, 2026-11-09): tanlab, chizmaga tegib ketganda tasodifan qoʻshilmasin
    asbob = null;
    xabar("Asbobni bosib turing va kerakli boʻlakka surib olib boring");
  }
  yangila();
});
$("k-chizma").addEventListener("click", (e) => {
  if (bosibTurildi) { bosibTurildi = false; return; }
  if (impSurildi) { impSurildi = false; return; }
  const tob = e.target.closest("[data-tob]");
  if (tob) { const [tp, tl, tq] = tob.dataset.tob.split("|"); tabaqaOlchamiOzgartir(tp, tq, tl); return; }
  const ol_ = e.target.closest("[data-ol]");
  if (ol_) { olchamniOzgartir(ol_.dataset.ol); return; }
  const im = e.target.closest("[data-imp]");
  if (im && (!asbob || asbob === "ochir")) {
    const [ip, ii] = im.dataset.imp.split("|");
    if (asbob === "ochir") { saqlaTarix(); impostOl(ip, +ii); tanlanganImpost = null; tanlanganniTuzat(); yangila(); return; }
    tanlanganImpost = tanlanganImpost === im.dataset.imp ? null : im.dataset.imp;
    if (tanlanganImpost) xabar("Impost tanlandi: 🗑 bosing — olinadi");
    yangila();
    return;
  }
  const r = e.target.closest("[data-p]");
  // konstruksiyadan tashqariga bosilsa — belgi olinadi, oʻngdagi yotiq oʻlcham yana hammasiga
  if (!r) { if (qoldaTanlangan != null && !asbob) { qoldaTanlangan = null; yangila(); } return; }
  tanlanganImpost = null;
  if (asbob) { asbobniQolla(r.dataset.p); return; }
  tanlangan = r.dataset.p; qoldaTanlangan = tanlangan;
  yangila();
});
$("k-panel").addEventListener("change", (e) => {
  const el = e.target.closest("[data-maydon-oyna]");
  if (!el) return;
  const b = tugun(tahrir.bolak, tanlangan);
  saqlaTarix();
  if (el.value) b.oyna_turi = el.value; else delete b.oyna_turi;
  yangila();
});
$("k-panel").addEventListener("click", (e) => {
  const ol_ = e.target.closest("[data-ol]");
  if (ol_) { olchamniOzgartir(ol_.dataset.ol); return; }
  const el = e.target.closest("[data-amal]");
  if (!el) return;
  const b = tugun(tahrir.bolak, tanlangan);
  saqlaTarix();
  const v = JSON.parse(el.dataset.v);
  if (el.dataset.amal === "ii_ol") ichkiImpostOl(b, iiYol(v));
  else if (el.dataset.amal === "ii_lambri") {
    // tabaqa ichi boʻlagi: Oyna → PVX → PVX yotiq → alyumin → alyumin yotiq → Oyna (foydalanuvchi, 2026-11-09; alyumin, yotiq 2026-11-23)
    const [y_, j_] = v.split(":"), t = iiTugun(b, iiYol(y_)), j = +j_;
    if (!t.bolaklar) t.bolaklar = t.olchamlar.map(() => null);
    const ot = t.bolaklar[j] && t.bolaklar[j].oyna_turi;
    const tartib = [null, ...Object.keys(LAMBRI_TUR)], keyin = tartib[(tartib.indexOf(lambrimi(ot) ? ot : null) + 1) % tartib.length];
    t.bolaklar[j] = keyin ? { oyna_turi: keyin } : null;
  }
  else if (el.dataset.amal === "ii_qosh") ichkiImpostQosh(b, [], v, 2);
  else if (el.dataset.amal === "esh_en") {
    const g = geometriya(tahrir), o = g.barglar.find((x) => x.p === tanlangan), e = o && eshikTabaqalari(tahrir, g, o);
    if (v === "teng") delete b.L1;
    else if (v === "l2" && e) b.L1 = Math.round((e.jami - 65) * 100) / 100;
    else if (v === "l1") b.L1 = 65;
    else if (v === "boshqa") { orqaga.pop(); olchamniOzgartir(`${tanlangan}|L2`); return; }
  }
  else if (el.dataset.amal === "tekislash") {
    const o = geometriya(tahrir).barglar.find((x) => x.p === tanlangan);
    tugun(tahrir.bolak, o.rama.guruh).tekislash = v;
  } else if (el.dataset.amal === "turi") {
    delete b.dvaynoy; delete b.fortochka; delete b.ruchka; delete b.petlya_tomoni;
    if (v === "dvaynoy") b.dvaynoy = true;
    if (v === "fortochka") b.fortochka = true;
  } else if (el.dataset.amal === "ruchka") { if (v) b.ruchka = true; else delete b.ruchka; }
  else if (el.dataset.amal === "oyna_turi") { if (v) b.oyna_turi = v; else delete b.oyna_turi; }
  else b[el.dataset.amal] = v;
  yangila();
});
$("k-saqla").addEventListener("click", () => konstruktorniYop(true));
$("k-bekor").addEventListener("click", () => konstruktorniYop(false));
function tanlanganniTuzat() {
  if (!bargmi(tanlangan)) tanlangan = geometriya(tahrir).barglar[0].p;
}
// 🗑 (foydalanuvchi, 2026-11-09): tanlangan impost yoki lapsha olinadi (impost/lapshaga bosib tanlanadi);
// impost tanlanmagan boʻlsa — ikki marta bosib hammasini tozalash
$("k-tozala").addEventListener("click", () => {
  const b = $("k-tozala");
  if (tanlanganImpost) {
    const [ip, ii] = tanlanganImpost.split("|");
    saqlaTarix();
    if (impostOl(ip, +ii)) xabar("Impost olindi (↶ bilan qaytariladi)"); else orqaga.pop();
    tanlanganImpost = null;
    tanlanganniTuzat();
    yangila();
    return;
  }
  if (!b.classList.contains("tasdiq")) { b.classList.add("tasdiq"); setTimeout(() => b.classList.remove("tasdiq"), 3000); xabar("Impostni olish: avval impostning oʻziga bosing, keyin 🗑. Hammasini tozalash — yana 🗑"); return; }
  b.classList.remove("tasdiq");
  saqlaTarix();
  tahrir.bolak = { tur: "gluxoy" };
  delete tahrir.tur; delete tahrir.chap; delete tahrir.ong;
  tanlangan = "";
  yangila();
});

// ---------- umumiy tanlovlar ----------
function sozlamaniChiz() {
  const u = zakaz.umumiy, t = u.tanlov || (u.tanlov = {});
  // tanlanmasa standart (foydalanuvchi, 2026-11-07)
  if (t.ruchka == null) t.ruchka = ESHIK_RUCHKA[0];
  if (t.zamok == null) t.zamok = ZAMOKLAR[0];
  // Umumiy tanlovlar ⚙ ga koʻchirildi (foydalanuvchi, 2026-11-09): bu yerda faqat zakaz nomi
  $("sozlama").innerHTML = `<label>Zakaz nomi<input data-s="nom" value="${esc(zakaz.nom || "")}"></label>
    <p class="xira">Rama, rang, oyna va furnitura — konstruksiya ichida ⚙ da (butun zakazga yoki faqat shu konstruksiyaga).</p>`;
}

$("sozlama").addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.s === "nom") zakaz.nom = el.value;
  else if (el.dataset.m) {
    const [joy, kalit] = el.dataset.m.split(":");
    const v = JSON.parse(el.value);
    const obj = joy === "s" ? zakaz.umumiy : zakaz.umumiy.tanlov;
    if (v == null) delete obj[kalit]; else obj[kalit] = v;
  } else return;
  saqla("oxirgi_zakaz", JSON.stringify(zakaz));
  hisobla();
});

// ---------- surib chizish (Romchi kabi): asbobni bosib turib boʻlakka olib borish ----------
// Barmoq ostidagi boʻlak yashil boʻladi, impost asbobida uning tushadigan joyi chiziq bilan koʻrinadi.
let surish = null, surildi = false;

function nishonniTozala() {
  document.querySelectorAll("#k-chizma .nishon").forEach((el) => el.classList.remove("nishon"));
  document.querySelectorAll("#k-chizma .korinish").forEach((el) => el.remove());
}

function nishonniKorsat(p, id) {
  nishonniTozala();
  if (p == null) return;
  if (String(p).includes("#")) {
    // tabaqa ichidagi boʻlak: faqat shu boʻlak yashil
    const [bp, ii] = String(p).split("#");
    const el = document.querySelector(`#k-chizma [data-p="${bp}"][data-ii="${ii}"]`);
    if (el) el.classList.add("nishon");
    return;
  }
  const rect = document.querySelector(`#k-chizma [data-p="${p}"]`);
  if (!rect) return;
  rect.classList.add("nishon");
  const o = geometriya(tahrir).barglar.find((x) => x.p === p);
  if (!o) return;
  const svg = document.querySelector("#k-chizma svg");
  const chiz = (x1, y1, x2, y2) => {
    const l = document.createElementNS("http://www.w3.org/2000/svg", "line");
    Object.entries({ x1, y1, x2, y2 }).forEach(([k, v]) => l.setAttribute(k, v));
    l.setAttribute("class", "korinish");
    svg.appendChild(l);
  };
  const n = id === "tik3" || id === "yotiq3" ? 3 : 2;
  for (let j = 1; j < n; j++) {
    if (id === "tik" || id === "tik3" || id === "shtulp") chiz(o.x + (o.w * j) / n, o.y, o.x + (o.w * j) / n, o.y + o.h);
    if (id === "yotiq" || id === "yotiq3") chiz(o.x, o.y + (o.h * j) / n, o.x + o.w, o.y + (o.h * j) / n);
  }
}

// Impostning bosiladigan yashirin joyi (kengroq) ostidagi boʻlakni toʻsmasin: past qatlamlardan birinchi boʻlak
// (foydalanuvchi, 2026-11-09: past framugaga tik impost tushmasdi — impost zonasi framuganing yarmini egallardi)
function barmoqOstidagiBolak(x, y) {
  for (const el of document.elementsFromPoint(x, y)) {
    const r = el.closest && el.closest("#k-chizma [data-p]");
    if (r) return r.dataset.ii != null ? r.dataset.p + "#" + r.dataset.ii : r.dataset.p;
  }
  return null;
}

$("k-asboblar").addEventListener("pointerdown", (e) => {
  const b = e.target.closest("button[data-asbob]");
  if (!b || !tahrir || bolim === "shakl") return;
  surish = { id: b.dataset.asbob, x0: e.clientX, y0: e.clientY, kochdi: false, soya: null, p: null, tugma: b };
});

document.addEventListener("pointermove", (e) => {
  if (!surish) return;
  if (!surish.kochdi) {
    if (Math.hypot(e.clientX - surish.x0, e.clientY - surish.y0) < 8) return;
    surish.kochdi = true;
    const soya = document.createElement("div");
    soya.className = "surish-soya";
    soya.innerHTML = surish.tugma.innerHTML;
    document.body.appendChild(soya);
    surish.soya = soya;
    try { surish.tugma.releasePointerCapture(e.pointerId); } catch (_) {}
  }
  e.preventDefault();
  surish.soya.style.transform = `translate(${e.clientX - 28}px, ${e.clientY - 72}px)`;
  // soya barmoq ustida (tepada) turadi, boʻlak barmoq uchidan aniqlanadi
  const p = barmoqOstidagiBolak(e.clientX, e.clientY);
  if (p !== surish.p) { surish.p = p; nishonniKorsat(p, surish.id); }
}, { passive: false });

function surishniTugat(qollansin) {
  if (!surish) return;
  const s_ = surish;
  surish = null;
  if (s_.soya) s_.soya.remove();
  nishonniTozala();
  if (!s_.kochdi) return;
  surildi = true;
  setTimeout(() => { surildi = false; }, 400);
  if (qollansin && s_.p != null) {
    const avvalgi = asbob;
    asbob = s_.id;
    asbobniQolla(s_.p);
    asbob = avvalgi;
    yangila();
  }
}
document.addEventListener("pointerup", () => surishniTugat(true));
// sahifa kattalashtirilgan boʻlsa brauzer qoʻyib yuborishni "bekor" deb yuborishi mumkin — oxirgi yashil boʻlakka qoʻyiladi
document.addEventListener("pointercancel", () => surishniTugat(sahifaZoom()));
