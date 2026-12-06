// Zakazlar bazada (Dodorom_Baza_2026 → Zakazlar), 2026-11-08.
// Telefon — tezkor nusxa (localStorage "zakazlar"), baza — asosiy. Saqlanganda zakaz bazaga yuboriladi (3 s kutib),
// internet yoʻqda navbatda turadi ("zakaz_navbat"). Ochilganda bazadagi yangiroq versiyalar olinadi.
// Holat bazada oʻzgaradi: "Shartnoma tuzildi" da shartnoma ID (1087…) beriladi, shuning uchun internet kerak.
"use strict";

// Server rejimida ruxsat kassa ochilmasdan ham maʼlum (bazaRejim saqlaydi); nomaʼlum boʻlsa — yozilmaydi
const zakazBazaRuxsat = (r) => {
  if (!bazaUlangan()) return false;
  if (kassaHolat) return (kassaHolat.ruxsat || []).includes(r);
  if (typeof bazaServerda === "function" && bazaServerda()) { const x = bsRuxsatlar(); return !!x && x.includes(r); }
  return true;
};
// buxgalter (summa_ozgar): server faqat summa va Exclusive/dona narxini oladi
const zakazYuboradi = () => zakazBazaRuxsat("zakaz_yoz") || zakazBazaRuxsat("summa_ozgar");
function zNavbat() { try { return JSON.parse(ol("zakaz_navbat") || "[]"); } catch (e) { return []; } }
function zNavbatYoz(n) { try { localStorage.setItem("zakaz_navbat", JSON.stringify(n)); } catch (e) {} }
let zYuborTaymer = null;

// saqla("oxirgi_zakaz") → arxivga → shu yer: zakaz navbatga, 3 s dan keyin yuboriladi
function zakazNavbatga(id) {
  if (!bazaUlangan() || !id || !zakazYuboradi()) return;  // pulsiz rol (ishchi, nachalnik) zakazni yozmaydi
  const zz = (typeof arxivOl === "function" ? arxivOl() : []).find((x) => x.id === id) || (zakaz && zakaz.id === id ? zakaz : null);
  if (zz && servisTuri(zz) === "kafolat" && !(Number((zz.ish || {}).asl) > 0)) return;   // kafolat: asl ID kiritilguncha yuborilmaydi
  const n = zNavbat();
  if (!n.includes(id)) { n.push(id); zNavbatYoz(n); }
  clearTimeout(zYuborTaymer);
  zYuborTaymer = setTimeout(zakazlarniYubor, 3000);
}

// Servis zakazi (0011, foydalanuvchi 2026-12-06): z.ish.servis = "pullik" | "kafolat" (asl — asl zakaz ID); yoʻq — oddiy
const servisTuri = (z) => { const s = z && z.ish && z.ish.servis; return s === "pullik" || s === "kafolat" ? s : ""; };
function shartnomaSumma(z) {
  if (servisTuri(z) === "kafolat") return { summa: 0, valyuta: "UZS" };   // kafolat — bepul
  const s = z.shartnoma || {};
  if (Number(s.summa) > 0) return { summa: Number(s.summa), valyuta: s.valyuta === "USD" ? "USD" : "UZS" };
  return { summa: Number(z.narx_som) || 0, valyuta: "UZS" };
}
// Nachalnik maydonlari (2026-12-06): m² seriya boʻyicha (ish.seriyalar [{nom, guruh, m2}]) → guruh jami (m2_termo, m2_engelberg, …), guruh, montajchi, bitish.
// ish.seriyalar yoʻq: guruh m² qoʻlda/koʻchgan (m2_*) boʻlsa — oʻsha; boʻlmasa konstruktordan avto (seriya ramadan).
const ISH_M2 = ["m2_termo", "m2_engelberg", "m2_pvx", "m2_aldoks", "m2_exclusive"];
function seriyaRamadan(rama) {
  if (typeof SERIYA_NOMI !== "undefined" && SERIYA_NOMI[rama]) return SERIYA_NOMI[rama];
  if (typeof yangiSer === "function") { const s = yangiSer(rama); if (s && s.nomi) return s.nomi; }
  return "";
}
function seriyaM2Avto(z) {
  const u = (z.umumiy && z.umumiy.rama) || "", m = new Map();
  for (const k of z.konstruksiyalar || []) {
    const nom = seriyaRamadan(k.rama || u) || "Nomaʼlum seriya";
    m.set(nom, (m.get(nom) || 0) + (Number(k.L) || 0) * (Number(k.H) || 0) / 10000 * (k.soni ?? 1));
  }
  return [...m].map(([nom, m2]) => ({ nom, guruh: seriyaGuruh(nom), m2: Math.round(m2 * 100) / 100 })).filter((x) => x.m2 > 0);
}
function ishSeriyalar(z) {
  const i = z.ish || {};
  if (servisTuri(z)) return { seriyalar: [], avto: false };   // servisda m² avto yoʻq — xodim haqi dona (qoʻlda)
  if (Array.isArray(i.seriyalar)) return { seriyalar: i.seriyalar, avto: false };
  // 0008 dan oldingi telefon: avto Termo m² (= konstruktor yuzasi) belgisiz yuborilgan — avto deb olinadi
  const eskiAvto = (z.konstruksiyalar || []).length && ISH_M2.every((k) => k === "m2_termo" || !Number(i[k])) && Math.abs(Number(i.m2_termo) - zakazM2(z)) < 0.01;
  if (!eskiAvto && ISH_M2.some((k) => i[k] != null)) return { seriyalar: null, avto: false };
  return { seriyalar: seriyaM2Avto(z), avto: true };
}
function ishMaydonlari(z) {
  const i = z.ish || {}, s = ishSeriyalar(z);
  const r = { dona: i.dona, grux: i.grux || "", mantajchi: i.mantajchi || "", bitish: (z.mijoz && z.mijoz.muddat) || "",
    servis: servisTuri(z) || "oddiy", ...(servisTuri(z) === "kafolat" ? { asl: Number(i.asl) || null } : {}) };
  for (const k of ["exclusive_sex", "exclusive_montaj", "dona_sex", "dona_montaj"]) r[k] = i[k];
  if (s.seriyalar) { Object.assign(r, Object.fromEntries(ISH_M2.map((k) => [k, 0])), guruhM2(s.seriyalar)); r.seriyalar = s.seriyalar; if (s.avto) r.m2_avto = true; }
  else for (const k of ISH_M2) r[k] = i[k];
  return r;
}
function zakazM2(z) {
  return (z.konstruksiyalar || []).reduce((a, k) => a + (Number(k.L) || 0) * (Number(k.H) || 0) / 10000 * (k.soni ?? 1), 0);
}

let zYuborilmoqda = false;
async function zakazlarniYubor() {
  if (zYuborilmoqda || !zakazYuboradi()) return;
  zYuborilmoqda = true;
  try {
    for (const id of zNavbat()) {
      const a = arxivOl();
      const z = a.find((x) => x.id === id);
      if (!z) { zNavbatYoz(zNavbat().filter((x) => x !== id)); continue; }
      const sh = shartnomaSumma(z);
      let r;
      try {
        r = await baza("zakaz_yoz", { zakaz: { uid: z.id, versiya: z.versiya || 0, summa: sh.summa, valyuta: sh.valyuta,
          holat: holatOl(z), kurs: Number(ol("kurs")) || "", m2: Math.round(zakazM2(z) * 100) / 100, montaj: montajBor(z),
          ...ishMaydonlari(z), zakaz: z } });
      } catch (e) {
        // Server rad etdi (4xx, sessiya emas): shu zakaz navbatdan chiqadi, qolganlari yuboriladi; tuzatib saqlansa yana navbatga tushadi
        if (!(e.st >= 400 && e.st < 500 && e.st !== 401)) throw e;
        zNavbatYoz(zNavbat().filter((x) => x !== id));
        holat(`Zakaz “${(z.mijoz && z.mijoz.ism) || z.nom || id}” serverga yozilmadi: ${e.message}`);
        continue;
      }
      if (r.ziddiyat) {
        // Sex belgilari ikki telefonda: kesildi birlashtiriladi va qayta yuboriladi (foydalanuvchi, 2026-11-16)
        const birga = r.server && r.server.zakaz && (z.kesildi || r.server.zakaz.kesildi) ? kesildiBirlashtir(r.server.zakaz.kesildi, z.kesildi) : null;
        const qayta = birga && JSON.stringify(birga) !== JSON.stringify(r.server.zakaz.kesildi || {});
        if (birga) r.server.zakaz.kesildi = birga;
        // Dillerga roʻyxat tahriri: keyinroq qilingani qoladi (foydalanuvchi, 2026-11-16)
        let dt = null, dtQayta = false;
        if (r.server && r.server.zakaz && typeof dtBirlashtir === "function" && (z.diller_tahrir || r.server.zakaz.diller_tahrir)) {
          dt = dtBirlashtir(r.server.zakaz.diller_tahrir, z.diller_tahrir);
          dtQayta = JSON.stringify(dt || null) !== JSON.stringify(r.server.zakaz.diller_tahrir || null);
          if (dt) r.server.zakaz.diller_tahrir = dt;
        }
        // Oyna roʻyxati tahriri (1d) — xuddi shunday, keyinroq qilingani
        let ot = null, otQayta = false;
        if (r.server && r.server.zakaz && typeof dtBirlashtir === "function" && (z.oyna_tahrir || r.server.zakaz.oyna_tahrir)) {
          ot = dtBirlashtir(r.server.zakaz.oyna_tahrir, z.oyna_tahrir);
          otQayta = JSON.stringify(ot || null) !== JSON.stringify(r.server.zakaz.oyna_tahrir || null);
          if (ot) r.server.zakaz.oyna_tahrir = ot;
        }
        // Dillerga roʻyxat surati (kerak): yangirogʻi
        let dk = null, dkQayta = false;
        if (r.server && r.server.zakaz && (z.diller_kerak || r.server.zakaz.diller_kerak)) {
          dk = dtBirlashtir(r.server.zakaz.diller_kerak, z.diller_kerak);
          dkQayta = JSON.stringify(dk || null) !== JSON.stringify(r.server.zakaz.diller_kerak || null);
          if (dk) r.server.zakaz.diller_kerak = dk;
        }
        bazadanQoy(r.server, true);
        zNavbatYoz(zNavbat().filter((x) => x !== id));
        if (qayta || dtQayta || otQayta || dkQayta) {
          zakazgaYoz(id, { ...(qayta ? { kesildi: birga } : {}), ...(dtQayta ? { diller_tahrir: dt } : {}), ...(otQayta ? { oyna_tahrir: ot } : {}),
            ...(dkQayta ? { diller_kerak: dk } : {}) });
          zakazNavbatga(id);
        }
        continue;
      }
      else {
        if (r.holat && r.holat !== holatOl(z) && !(holatOl(z) === "hisoblangan")) holat(`Zakaz holati bazada “${r.holat}” — kerak boʻlsa qayta oʻtkazing`);
        zakazgaYoz(id, { versiya: r.versiya, baza_id: r.id, holat: r.holat });
      }
      zNavbatYoz(zNavbat().filter((x) => x !== id));
    }
  } catch (e) {
    // internet yoʻq yoki xato — navbat qoladi, keyin yana urinadi
  } finally { zYuborilmoqda = false; }
}

// Arxivdagi (va ochiq) zakazga maydonlarni yozadi, bazaga qayta yubormasdan
function zakazgaYoz(id, maydon) {
  const a = arxivOl();
  const z = a.find((x) => x.id === id);
  if (z) { Object.assign(z, maydon); arxivYoz(a); }
  if (zakaz && zakaz.id === id) {
    Object.assign(zakaz, maydon);
    try { localStorage.setItem("oxirgi_zakaz", JSON.stringify(zakaz)); } catch (e) {}
  }
}

function bazadanQoy(r, ziddiyat) {
  if (!r || !r.zakaz) return;
  const yangi = { ...r.zakaz, id: r.uid, versiya: r.versiya, baza_id: r.id, holat: r.holat, montaj: r.montaj, tolangan: r.tolangan };
  const a = arxivOl().filter((x) => x.id !== r.uid);
  if (!yangi.ochirilgan) a.unshift(yangi);
  a.sort((x, y) => String(y.sana || "").localeCompare(String(x.sana || "")) || (y.raqam || 0) - (x.raqam || 0));
  arxivYoz(a);
  if (zakaz && zakaz.id === r.uid) {
    if (yangi.ochirilgan) return;
    const eskiHisob = JSON.stringify([zakaz.umumiy, zakaz.konstruksiyalar]);
    zakaz = yangi;
    try { localStorage.setItem("oxirgi_zakaz", JSON.stringify(zakaz)); } catch (e) {}
    const hisobUchun = (x) => JSON.stringify([x.umumiy, x.konstruksiyalar]);
    if (ziddiyat) holat("Boshqa qurilmada oʻzgargan — baza nusxasi olindi");
    // hisob maʼlumoti oʻzgarmagan (masalan faqat Sex belgilari) — qayta hisob (Pyodide) kerak emas, varoqlar yangilanadi
    if (eskiHisob === hisobUchun(zakaz)) {
      // yengil yangilash: zakaz nomi/roʻyxat va Sex varoqlari (tanlangan manba saqlanadi)
      if (typeof varoqZakaz !== "undefined") varoqZakaz = zakaz;
      if (typeof royxatniChiz === "function") royxatniChiz();
      if (typeof varoqlarniChiz === "function") varoqlarniChiz(true);
    }
    else if (ziddiyat) hisobla();
  }
}

// Oʻchirilgan zakaz serverda ham oʻchiriladi (foydalanuvchi, 2026-12-06: "oʻchmayapti" — sinxron server nusxasini qaytarardi).
// Internetsiz — navbatda (ochir_navbat [{id, versiya}]); navbatdagi zakaz serverdan qayta olinmaydi.
function ochNavbat() { try { const a = JSON.parse(ol("ochir_navbat") || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function ochNavbatYoz(a) { try { localStorage.setItem("ochir_navbat", JSON.stringify(a)); } catch (e) {} }
// true — serverda oʻchdi; Error("shartnoma") — server rad etdi (shartnoma tuzilgan); boshqa xato — internet, navbat qoladi
async function serverdaOchir(x) {
  let v = x.versiya || 0;
  for (let i = 0; i < 3; i++) {
    const r = await baza("zakaz_yoz", { zakaz: { uid: x.id, versiya: v, summa: 0, valyuta: "UZS", zakaz: { ...(x.zakaz || {}), id: x.id, ochirilgan: true } } });
    if (!r.ziddiyat) return true;
    const s = r.server || {};
    if (s.zakaz && s.zakaz.ochirilgan) return true;
    if (s.holat && s.holat !== "hisoblangan") throw new Error("shartnoma");
    v = s.versiya;   // boshqa qurilmada oʻzgargan — oʻchirish niyati qoladi
  }
  throw new Error("ziddiyat");
}
async function ochirNavbatYubor() {
  for (const x of ochNavbat()) {
    try { await serverdaOchir(x); ochNavbatYoz(ochNavbat().filter((y) => y.id !== x.id)); }
    catch (e) {
      if (e.message === "shartnoma" || /Shartnoma tuzilgan/.test(e.message)) {
        ochNavbatYoz(ochNavbat().filter((y) => y.id !== x.id));
        holat("Shartnoma tuzilgan zakaz oʻchirilmaydi — serverdan qaytarildi");
      } else return;   // internet yoʻq — keyin
    }
  }
}
// Telefondan olib tashlangan zakaz (z — oxirgi nusxasi): serverda boʻlsa, u yerda ham oʻchiriladi
function zakazniServerdaOchir(z) {
  if (!z || !z.id) return;
  zNavbatYoz(zNavbat().filter((x) => x !== z.id));
  if (!z.versiya || !bazaUlangan()) return;
  const { konstruksiyalar, ...qolgan } = z;
  ochNavbatYoz([...ochNavbat().filter((y) => y.id !== z.id), { id: z.id, versiya: z.versiya, zakaz: qolgan }]);
  ochirNavbatYubor();
}

let zOlinmoqda = false;
async function zakazlarniOl() {
  if (zOlinmoqda || !zakazBazaRuxsat("zakaz_kor")) return;
  zOlinmoqda = true;
  try {
    await zakazlarniYubor();
    await ochirNavbatYubor();
    const r = await baza("zakazlar");
    const navbatda = new Set(zNavbat()), ochirilmoqda = new Set(ochNavbat().map((x) => x.id));
    for (const s of r.zakazlar) {
      if (ochirilmoqda.has(s.uid)) continue;
      const l = arxivOl().find((x) => x.id === s.uid);
      if (!l || (s.versiya > (l.versiya || 0) && !navbatda.has(s.uid))) bazadanQoy(s);
      else zakazgaYoz(s.uid, { tolangan: s.tolangan, baza_id: s.id, holat: s.holat, montaj: s.montaj });
    }
    // Lokal zakaz bazada boʻlmasa (bazaga ulanishdan oldin yaratilgan) — yuboriladi
    const bazada = new Set(r.zakazlar.map((s) => s.uid));
    for (const z of arxivOl()) if (!bazada.has(z.id) && !z.versiya) zakazNavbatga(z.id);
    if (joriyEkran !== "zakaz") arxivniChiz();
    else if (natija) hisobKitobniChiz();
  } catch (e) {
    // oflayn — telefondagi nusxa bilan ishlanadi
  } finally { zOlinmoqda = false; }
}

// Holatni oʻzgartirish: bazaga ulangan boʻlsa avval bazada (ID shu yerda beriladi)
async function holatniOzgartir(id, yangi) {
  const z = arxivOl().find((x) => x.id === id) || (zakaz && zakaz.id === id ? zakaz : null);
  if (!z) return;
  const yozadi = zakazBazaRuxsat("zakaz_yoz");
  // nachalnik, servis: zakazni yozmaydi va pulni koʻrmaydi — holat toʻgʻridan, summa tekshiruvi serverda
  if (bazaUlangan() && !yozadi) {
    // Shartnoma narxi muzlatiladi — pulsiz rol narxni koʻrmaydi, shuning uchun shartnomaga oʻtkazmaydi va undan qaytarmaydi (foydalanuvchi qarori kutilmoqda, 2026-12-06)
    if (yangi === "shartnoma" || (yangi === "hisoblangan" && holatOl(z) === "shartnoma")) { holat("Shartnomani firma egasi tuzadi (narx muzlatiladi)"); return; }
    holat("Bazaga yozilmoqda…");
    try { const r = await baza("holat_ozgar", { uid: id, yangi }); zakazgaYoz(id, { holat: r.holat, baza_id: r.id, versiya: r.versiya }); holat(r.id && yangi === "shartnoma" ? `Shartnoma ID: ${r.id}` : "Holat oʻzgardi"); }
    catch (e) { holat("Holat oʻzgarmadi: " + (navigator.onLine === false ? "internet yoʻq" : e.message)); }
    return;
  }
  if (yangi === "shartnoma" && servisTuri(z) === "kafolat" && !(Number((z.ish || {}).asl) > 0)) { holat("Kafolat: asl zakaz ID sini kiriting"); return; }
  if (yangi === "shartnoma" && servisTuri(z) !== "kafolat" && !(shartnomaSumma(z).summa > 0)) { holat("Avval shartnoma summasini kiriting"); return; }
  // Seriya boʻyicha m² (yoki dona) majburiy — yil oxirida qaysi seriyadan necha m² (foydalanuvchi, 2026-12-06)
  if (yangi === "shartnoma" && holatOl(z) === "hisoblangan" && !servisTuri(z)) {
    const im = ishMaydonlari(z);
    if (!(ishJamiM2(im) > 0 || Number(im.dona) > 0)) { holat("Seriya va m² ni kiriting (Ish boʻlimida)"); return; }
  }
  const mz = muzlatHolatda(z, yangi);  // shartnoma narxi (foydalanuvchi, 2026-11-30) — holatdan oldin bazaga
  if (!mz) { holat("Holat oʻzgarmadi: narx yuklanmagan — shartnoma narxini muzlatib boʻlmaydi"); return; }
  if (!bazaUlangan()) { zakazgaYoz(id, { holat: yangi, ...mz }); if (zakaz && zakaz.id === id) hisobla(); return; }
  const oldingi = { muzlatilgan: z.muzlatilgan ?? null };
  holat("Bazaga yozilmoqda…");
  try {
    if (Object.keys(mz).length) zakazgaYoz(id, mz);
    zakazNavbatga(id);
    clearTimeout(zYuborTaymer);
    await zakazlarniYubor();
    if (zNavbat().includes(id)) throw new Error("zakaz bazaga yuborilmadi");
    const yozilgan = arxivOl().find((x) => x.id === id) || {};  // ziddiyatda baza nusxasi qoʻyiladi — muzlatish yoʻqolishi mumkin
    if ("muzlatilgan" in mz && JSON.stringify(yozilgan.muzlatilgan ?? null) !== JSON.stringify(mz.muzlatilgan))
      throw new Error("zakaz bazada oʻzgargan ekan — yangilandi, qayta urinib koʻring");
    const r = await baza("holat_ozgar", { uid: id, yangi });
    zakazgaYoz(id, { holat: r.holat, baza_id: r.id, versiya: r.versiya });
    // Avans 50 % dan kam — ogohlantirish, taqiq emas (foydalanuvchi, 2026-12-06: "har doim ham iloji yoʻq")
    const sh = shartnomaSumma(z), tol = Number(z.tolangan) || 0;
    const avans = yangi === "shartnoma" && sh.summa > 0 && tol < sh.summa * 0.5 ? ` · ⚠ avans ${Math.round(tol / sh.summa * 100)} % (50 % dan kam)` : "";
    holat((r.id && yangi === "shartnoma" ? `Shartnoma ID: ${r.id}` : "Holat oʻzgardi") + avans);
  } catch (e) {
    if (Object.keys(mz).length) {  // holat oʻzgarmadi — muzlatish ham oldingidek
      const hozir = arxivOl().find((x) => x.id === id) || {};
      if (JSON.stringify(hozir.muzlatilgan ?? null) === JSON.stringify(mz.muzlatilgan)) { zakazgaYoz(id, oldingi); zakazNavbatga(id); }
    }
    holat("Holat oʻzgarmadi: " + (navigator.onLine === false ? "internet yoʻq" : e.message));
  }
}

window.addEventListener("online", () => { if (zNavbat().length) zakazlarniYubor(); });
