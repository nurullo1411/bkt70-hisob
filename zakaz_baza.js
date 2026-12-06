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
function zNavbat() { try { return JSON.parse(ol("zakaz_navbat") || "[]"); } catch (e) { return []; } }
function zNavbatYoz(n) { try { localStorage.setItem("zakaz_navbat", JSON.stringify(n)); } catch (e) {} }
let zYuborTaymer = null;

// saqla("oxirgi_zakaz") → arxivga → shu yer: zakaz navbatga, 3 s dan keyin yuboriladi
function zakazNavbatga(id) {
  if (!bazaUlangan() || !id || !zakazBazaRuxsat("zakaz_yoz")) return;  // pulsiz rol (ishchi, nachalnik) zakazni yozmaydi
  const n = zNavbat();
  if (!n.includes(id)) { n.push(id); zNavbatYoz(n); }
  clearTimeout(zYuborTaymer);
  zYuborTaymer = setTimeout(zakazlarniYubor, 3000);
}

function shartnomaSumma(z) {
  const s = z.shartnoma || {};
  if (Number(s.summa) > 0) return { summa: Number(s.summa), valyuta: s.valyuta === "USD" ? "USD" : "UZS" };
  return { summa: Number(z.narx_som) || 0, valyuta: "UZS" };
}
// Nachalnik maydonlari: m² 5 tur (Termo — qoʻlda kiritilmasa konstruktordan), guruh, montajchi, bitish (Muddat)
function ishMaydonlari(z) {
  const i = z.ish || {};
  return { m2_termo: i.m2_termo ?? Math.round(zakazM2(z) * 100) / 100, m2_pvx: i.m2_pvx, m2_aldoks: i.m2_aldoks, m2_exclusive: i.m2_exclusive,
    dona: i.dona, grux: i.grux || "", mantajchi: i.mantajchi || "", bitish: (z.mijoz && z.mijoz.muddat) || "" };
}
function zakazM2(z) {
  return (z.konstruksiyalar || []).reduce((a, k) => a + (Number(k.L) || 0) * (Number(k.H) || 0) / 10000 * (k.soni ?? 1), 0);
}

let zYuborilmoqda = false;
async function zakazlarniYubor() {
  if (zYuborilmoqda || !zakazBazaRuxsat("zakaz_yoz")) return;
  zYuborilmoqda = true;
  try {
    for (const id of zNavbat()) {
      const a = arxivOl();
      const z = a.find((x) => x.id === id);
      if (!z) { zNavbatYoz(zNavbat().filter((x) => x !== id)); continue; }
      const sh = shartnomaSumma(z);
      const r = await baza("zakaz_yoz", { zakaz: { uid: z.id, versiya: z.versiya || 0, summa: sh.summa, valyuta: sh.valyuta,
        holat: holatOl(z), kurs: Number(ol("kurs")) || "", m2: Math.round(zakazM2(z) * 100) / 100, montaj: montajBor(z),
        ...ishMaydonlari(z), zakaz: z } });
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
        bazadanQoy(r.server, true);
        zNavbatYoz(zNavbat().filter((x) => x !== id));
        if (qayta || dtQayta) { zakazgaYoz(id, { ...(qayta ? { kesildi: birga } : {}), ...(dtQayta ? { diller_tahrir: dt } : {}) }); zakazNavbatga(id); }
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

let zOlinmoqda = false;
async function zakazlarniOl() {
  if (zOlinmoqda || !zakazBazaRuxsat("zakaz_kor")) return;
  zOlinmoqda = true;
  try {
    await zakazlarniYubor();
    const r = await baza("zakazlar");
    const navbatda = new Set(zNavbat());
    for (const s of r.zakazlar) {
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
  if (yangi === "shartnoma" && !(shartnomaSumma(z).summa > 0)) { holat("Avval shartnoma summasini kiriting"); return; }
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
