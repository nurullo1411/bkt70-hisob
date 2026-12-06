// Kassa (hisobot tizimining 1-qadami, 2026-11-08). Maʼlumot Dodorom_Baza_2026 (Apps Script, baza_skript.gs) da.
// Har yozuv oʻz valyutasida va oʻsha kun kursi bilan. Yozuv oʻchirilmaydi, "bekor" teskari yozuv qoʻshadi.
// Internet yoʻqda yozuv navbatga tushadi ("kassa_navbat"), keyin yuboriladi; uuid takrorni toʻsadi.
"use strict";

const KASSA_KODLAR = [[1, "Mijozlar uchun"], [2, "Ishxona uchun"], [3, "Shovroom"], [4, "Rahbar"], [5, "Akfa diller uchun"],
  [6, "Oyna uchun"], [7, "Bank uchun"], [8, "Xodim m²"], [9, "Sklad boʻlimi"], [10, "Savdo boʻlimi"], [11, "Mijozlar uchun qarz"],
  [15, "Akfa diller uchun qarz"], [16, "Oyna uchun qarz"], [20, "Servis"], [30, "Marketing"], [40, "Sherik (hayriya fondi)"],
  [44, "Rahbar investitsiya"], [80, "Boʻlim boshligʻi"], [85, "Zapas 1"], [90, "Zapas 2"]];
const KASSA_NOMLAR = { naqd_usd: ["Naqd $", "USD"], naqd_som: ["Naqd soʻm", "UZS"], karta: ["Karta", "UZS"], hisob: ["Hisob raqam", "UZS"] };
let kassaHolat = null; // serverdan: {qoldiq, kurs, ism, rol, ruxsat}
let kassaHarakat = []; // sinx natijasi
let kassaForma = null; // "kirim" | "chiqim" | "ayirboshlash" | null
let kassaBekor = null; // bekor qilinayotgan uuid

// Kirish havolasi: …/#b=<kalit>&u=<deployment id>. Kalit telefonda qoladi, havoladan oʻchiriladi.
function bazaHavola(matn) {
  const m = String(matn).match(/b=([0-9a-f]{20,})&u=([A-Za-z0-9_-]{20,})/);
  if (!m) return false;
  try { localStorage.setItem("baza_kalit", m[1]); localStorage.setItem("baza_url", `https://script.google.com/macros/s/${m[2]}/exec`); } catch (e) {}
  return true;
}
if (bazaHavola(location.hash)) history.replaceState(null, "", location.pathname);
function kXabar(m) { const e = $("kassa-xabar"); if (!e) return; e.textContent = m; e.hidden = !m; clearTimeout(kXabar.t); kXabar.t = setTimeout(() => { e.hidden = true; }, 4000); }
// Apps Script kaliti yoki server rejimi (Baza serverga koʻchgan firma — baza_server.js)
const bazaUlangan = () => !!(ol("baza_kalit") && ol("baza_url")) || (typeof bazaServerda === "function" && bazaServerda());
const kassaPul = (x, v) => v === "USD" ? usd(x) : som(x);
const bugun = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const yangiUuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

async function baza(amal, d = {}) {
  if (typeof bazaServerda === "function" && bazaServerda() && !/^kochir_/.test(amal)) return bsBaza(amal, d);
  const javob = await fetch(ol("baza_url"), { method: "POST", headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ k: ol("baza_kalit"), amal, ...d }) });
  const j = await javob.json();
  if (j.kochirildi && j.xato && !/^kochir_/.test(amal)) {
    // Baza serverga koʻchgan: kirgan boʻlsa server rejimiga oʻtadi, aks holda aniq xabar
    if (typeof SB !== "undefined" && SB.kirgan()) {
      // serverda ham koʻchgan boʻlsagina (Sheets qulflangan, baza_kochir bitmagan oraliqda boʻsh serverga yozilmasin)
      let h = null;
      try { h = await SB.rpc("baza_holat", {}); } catch (e) {}
      if (h && h.kochirildi) { try { localStorage.setItem("baza_server", "1"); } catch (e) {} return bsBaza(amal, d); }
      throw new Error("Baza serverga koʻchirilmoqda — biroz kuting va qayta urining");
    }
    throw new Error("Baza serverga koʻchdi — Sklad → ☁ Serverga kiring (firma aʼzosi boʻling)");
  }
  if (j.xato) throw new Error(j.xato);
  return j;
}
function navbat() { try { return JSON.parse(ol("kassa_navbat") || "[]"); } catch (e) { return []; } }
function navbatYoz(n) { try { localStorage.setItem("kassa_navbat", JSON.stringify(n)); } catch (e) {} }

async function navbatniYubor() {
  const n = navbat();
  if (!n.filter((y) => !y._xato).length) return;
  const j = await baza("qosh", { yozuvlar: n.filter((y) => !y._xato) });
  // Qabul qilingan va takrorlar navbatdan chiqadi; rad etilgani xatosi bilan qoladi — foydalanuvchi koʻradi va oʻchiradi (pul yozuvi jim yoʻqolmasin)
  const xato = Object.fromEntries(j.natija.filter((r) => r.xato).map((r) => [r.uuid, r.xato]));
  navbatYoz(navbat().filter((y) => y._xato || xato[y.uuid] || !j.natija.some((r) => r.uuid === y.uuid)).map((y) => (xato[y.uuid] ? { ...y, _xato: xato[y.uuid] } : y)));
  if (Object.keys(xato).length) kXabar("Yozilmadi: " + Object.values(xato).join("; "));
}

async function kassaYangila() {
  if (typeof bazaRejim === "function") await bazaRejim();
  if (!bazaUlangan()) { kassaniChiz(); return; }
  $("kassa-holat").textContent = "Yangilanmoqda…";
  try {
    await navbatniYubor();
    kassaHolat = await baza("holat");
    if (kassaHolat.ruxsat.includes("kassa_kor")) kassaHarakat = (await baza("sinx")).harakatlar;
    try { localStorage.setItem("kassa_kesh", JSON.stringify({ kassaHolat, kassaHarakat })); } catch (e) {}
    await yukNavbatniYubor();
    if (kassaHolat.ruxsat.includes("hisobot")) await hisobotYangila();
    if (!bsKochir && typeof bsKochirishKerakmi === "function" && await bsKochirishKerakmi()) bsKochir = { holat: "tayyor" };
    $("kassa-holat").textContent = "Yangilandi " + new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  } catch (e) {
    try { ({ kassaHolat, kassaHarakat } = JSON.parse(ol("kassa_kesh") || "{}")); } catch (x) {}
    $("kassa-holat").textContent = navigator.onLine === false ? "Internet yoʻq — oxirgi maʼlumot" : "Xato: " + e.message;
  }
  kassaniChiz();
  hbChiz();
}

function kassaniChiz() {
  const q = $("kassa-ich");
  if (!bazaUlangan()) {
    q.innerHTML = `<section class="karta"><h2>Bazaga ulanmagan</h2><p class="xira">Rahbar bergan kirish havolasini shu yerga qoʻying (yoki ilova oʻrnatilgan brauzerda oching).</p>
      <div class="kassa-qator"><input id="kb-havola" type="text" autocomplete="off" placeholder="https://…#b=…"><button id="kb-ulash" class="tugma asosiy">Ulash</button></div></section>`;
    return;
  }
  if (!kassaHolat) { q.innerHTML = `<p class="xira">Yuklanmoqda…</p>`; return; }
  // Koʻchirish bloki va ☁ belgisi tablar ustida (qaysi tab ochiq boʻlsa ham koʻrinadi)
  const bj = document.getElementById("bs-joy");
  if (bj) bj.innerHTML = (typeof bsKochirHtml === "function" ? bsKochirHtml() : "") +
    (kassaHolat.server ? `<p class="xira bs-belgi">☁ Server${kassaHolat.ism ? " · " + esc(kassaHolat.ism) + " (" + esc(kassaHolat.rol) + ")" : ""}</p>` : "");
  if (!kassaHolat.ruxsat.includes("kassa_kor")) {
    q.innerHTML = `<section class="karta"><p>${esc(kassaHolat.ism)} (${esc(kassaHolat.rol)}): kassani koʻrishga ruxsat yoʻq.</p></section>`;
    return;
  }
  const n = navbat();
  const qol = { ...kassaHolat.qoldiq };
  for (const y of n.filter((x) => !x._xato)) { // yuborilmagan yozuvlar ham qoldiqda koʻrinsin
    if (y.tur === "ayirboshlash") { qol[y.kassa] -= y.summa; qol[y.kassa2] += y.summa2; }
    else qol[y.kassa] += y.tur === "chiqim" ? -y.summa : y.summa;
  }
  const kurs = (kassaHolat.kurs && kassaHolat.kurs.kurs) || Number(ol("kurs")) || 0;
  const jamiSom = Object.entries(qol).reduce((s, [k, x]) => s + (KASSA_NOMLAR[k][1] === "USD" ? x * kurs : x), 0);
  const yoz = kassaHolat.ruxsat.includes("kassa_yoz");
  let s = `<div class="kassa-plitkalar">${Object.entries(KASSA_NOMLAR).map(([k, [nom, v]]) =>
    `<div class="kassa-p${qol[k] < 0 ? " manfiy" : ""}"><span>${nom}</span><b>${kassaPul(qol[k] || 0, v)}</b></div>`).join("")}</div>
    <div class="kassa-jami"><span>Jami (AKFA kursi ${kurs ? som(kurs).replace(" soʻm", "") : "—"})</span><b>${kurs ? som(jamiSom) : "kurs kiriting"}</b></div>
    ${n.filter((y) => !y._xato).length ? `<p class="kassa-navbat">⏳ ${n.filter((y) => !y._xato).length} ta yozuv internet kutmoqda</p>` : ""}
    ${n.filter((y) => y._xato).map((y) => `<p class="kassa-navbat ogoh">✗ Yozilmadi: ${esc(KASSA_NOMLAR[y.kassa] ? KASSA_NOMLAR[y.kassa][0] : y.kassa)} ${kassaPul(y.summa, (KASSA_NOMLAR[y.kassa] || [])[1])} (${esc(y.sana)}) — ${esc(y._xato)}
      <button data-knav-ochir="${esc(y.uuid)}" class="kichik-t">Oʻchirish</button></p>`).join("")}`;
  if (yoz) {
    s += `<div class="kassa-amal">${[["kirim", "+ Kirim"], ["chiqim", "− Chiqim"], ["ayirboshlash", "⇄ Almashtirish"], ["yuk", "📦 Yuk"]].map(([t, y]) =>
      `<button data-kforma="${t}" class="tugma${kassaForma === t ? " asosiy" : ""}">${y}</button>`).join("")}</div>`;
    if (kassaForma) s += kassaFormaHtml(kurs) + zakazRoyxatHtml();
    s += `<details class="karta kassa-kurs"><summary>Bugungi AKFA kursi: ${kassaHolat.kurs ? `${som(kassaHolat.kurs.kurs)} (${esc(kassaHolat.kurs.sana)})` : "kiritilmagan"}</summary>
      <div class="kassa-qator"><input id="kk-kurs" type="number" inputmode="decimal" placeholder="masalan 12050"><button id="kk-kurs-saqla" class="tugma asosiy">Saqlash</button></div></details>`;
  }
  s += `<h3 class="kassa-sar">Harakatlar</h3>` + kassaRoyxat(yoz) + yukRoyxat(yoz);
  q.innerHTML = s;
  if ($("kf-tarkib") && kfTarkib.length) kassaTarkibSumma();   // qayta chizilganda summa tarkibdan (1d)
}

function kassaFormaHtml(kurs) {
  const opt = (k) => Object.entries(KASSA_NOMLAR).map(([id, [nom]]) => `<option value="${id}"${id === k ? " selected" : ""}>${nom}</option>`).join("");
  if (kassaForma === "ayirboshlash") {
    return `<section class="karta kassa-forma">
      <label>Qayerdan<select id="kf-kassa">${opt("naqd_usd")}</select></label>
      <label>Summa<input id="kf-summa" type="number" inputmode="decimal"></label>
      <label>Qayerga<select id="kf-kassa2">${opt("naqd_som")}</select></label>
      <label>Kurs<input id="kf-kurs" type="number" inputmode="decimal" value="${kurs || ""}"></label>
      <label>Tushgan summa<input id="kf-summa2" type="number" inputmode="decimal" placeholder="avtomatik"></label>
      <label>Sana<input id="kf-sana" type="date" value="${bugun()}"></label>
      <label class="keng">Izoh<input id="kf-izoh" type="text" autocomplete="off"></label>
      <button id="kf-saqla" class="tugma asosiy keng">Saqlash</button></section>`;
  }
  if (kassaForma === "yuk") {
    const yet = Object.entries(YETKAZUVCHILAR).map(([k, [nom]]) => `<option value="${k}">${nom}</option>`).join("");
    return `<section class="karta kassa-forma">
      <p class="keng xira">Yuk — yetkazib beruvchidan olingan material (nakladnoy). Zakaz materiali boʻladi va qarzni oshiradi. Vazvrat — qaytarilgan narsa: materialni ham, qarzni ham kamaytiradi (Akfa $ da, oʻsha kun kursi). Toʻlov — kassadan chiqim (Akfa kod 5, oyna kod 6). Bozor va boshqa joydan olingani — kod 1 chiqim.</p>
      <label>Kimdan<select id="kf-yet">${yet}</select></label>
      <label>Turi<select id="kf-ytur">${Object.entries({ yuk: "Yuk", kam: "Kam narsa", vazvrat: "Vazvrat" }).map(([k, y]) => `<option value="${k}"${k === kfYukTur ? " selected" : ""}>${y}</option>`).join("")}</select></label>
      <label>Zakaz ID<input id="kf-zakaz" type="number" inputmode="numeric" list="zakaz-royxat" placeholder="tanlang"></label>
      <label>Summa<input id="kf-summa" type="number" inputmode="decimal"></label>
      <label>Valyuta<select id="kf-val"><option value="USD">$</option><option value="UZS">soʻm</option></select></label>
      <label>Kurs (shu kun)<input id="kf-kurs" type="number" inputmode="decimal" value="${kurs || ""}"></label>
      <label>Sana<input id="kf-sana" type="date" value="${bugun()}"></label>
      <label class="keng">Izoh (nakladnoy №)<input id="kf-izoh" type="text" autocomplete="off"></label>
      <div class="keng kt-blok"><b>Tarkibi</b> <small class="xira">nomi, soni, birligi, 1 birlik narxi (yuk valyutasida). Hamma qatorda narx boʻlsa — summa oʻzi hisoblanadi</small>
        <div id="kf-tarkib">${kassaTarkibHtml(true)}</div></div>
      <button id="kf-saqla" class="tugma asosiy keng">Saqlash</button></section>`;
  }
  const kodlar = KASSA_KODLAR.map(([k, y]) => `<option value="${k}"${(kassaForma === "kirim" ? 1 : 2) === k ? " selected" : ""}>${k} · ${y}</option>`).join("");
  return `<section class="karta kassa-forma">
    <label>Kassa<select id="kf-kassa">${opt("naqd_som")}</select></label>
    <label>Summa<input id="kf-summa" type="number" inputmode="decimal"></label>
    <label>Kod<select id="kf-kod">${kodlar}</select></label>
    <label>Kurs (shu kun)<input id="kf-kurs" type="number" inputmode="decimal" value="${kurs || ""}"></label>
    <label>Zakaz ID<input id="kf-zakaz" type="number" inputmode="numeric" list="zakaz-royxat" placeholder="tanlang"></label>
    <label>Sana<input id="kf-sana" type="date" value="${bugun()}"></label>
    <label class="keng" id="kf-diller-q" hidden><span id="kf-diller-y">Kimga</span><select id="kf-diller"></select></label>
    <label class="keng">Kimga / kimdan<input id="kf-kimga" type="text" autocomplete="off"></label>
    <label class="keng">Izoh<input id="kf-izoh" type="text" autocomplete="off"></label>
    ${kassaForma === "chiqim" ? `<details class="keng kt-blok"${kfTarkib.length ? " open" : ""}><summary>Tarkibi (ixtiyoriy): nomi, soni, narxi</summary><div id="kf-tarkib">${kassaTarkibHtml(false)}</div></details>` : ""}
    <button id="kf-saqla" class="tugma asosiy keng">Saqlash</button></section>`;
}

// ---------- Tarkib (1d, 2026-12-06): yuk, kam narsa, vazvrat va kod 1 chiqim qatorlari ----------
let kfTarkib = [], kfYukTur = "yuk";
function kassaTarkibBosh(tur) { kfTarkib = []; kfYukTur = tur || "yuk"; }
const ktSon = (v) => { const x = Number(String(v ?? "").replace(/\s/g, "").replace(",", ".")); return String(v ?? "").trim() !== "" && Number.isFinite(x) ? x : null; };
// Saqlanadigan shakl: nomli qatorlar, soni/narx son
function kassaTarkib() {
  return kfTarkib.filter((q) => String(q.nom || "").trim()).map((q) => {
    const sn = ktSon(q.soni);
    const r = { nom: String(q.nom).trim(), soni: sn === null ? null : sonYaxlit(sn, 3), birlik: String(q.birlik || "").trim() };
    const n = ktSon(q.narx);
    if (n !== null) r.narx = n;
    return r;
  });
}
function kassaTarkibHtml(yuk) {
  const t = kassaTarkib(), s = tarkibSumma(t);
  return `${kfTarkib.map((q, i) => `<div class="kt-q"><input data-kt="nom" data-i="${i}" value="${esc(q.nom || "")}" placeholder="Nomi" autocomplete="off" aria-label="Nomi">
      <input data-kt="soni" data-i="${i}" value="${esc(q.soni ?? "")}" inputmode="decimal" placeholder="Soni" aria-label="Soni">
      <input data-kt="birlik" data-i="${i}" value="${esc(q.birlik || "")}" placeholder="dona" aria-label="Birlik">
      <input data-kt="narx" data-i="${i}" value="${esc(q.narx ?? "")}" inputmode="decimal" placeholder="Narx" aria-label="Narx">
      <button data-kt-ochir="${i}" class="kichik-t" aria-label="Oʻchirish">🗑</button></div>`).join("")}
    <div class="kt-tugmalar"><button data-kt-qosh="1" class="kichik-t">+ Qator</button>
      ${yuk ? `<button data-kt-toldir="1" class="kichik-t">Roʻyxatdan toʻldirish</button>` : ""}
      ${yuk && kfYukTur === "vazvrat" ? `<button data-kt-umumiy="1" class="kichik-t">Umumiy vazvrat</button>` : ""}</div>
    <p id="kt-jami" class="xira">${s != null ? `Jami narxlardan: <b>${s}</b>` : kfTarkib.length ? "Narx hamma qatorda emas — summani qoʻlda yozing" : ""}</p>`;
}
function kassaTarkibChiz(fokus) {
  const q = $("kf-tarkib");
  if (!q) return;
  q.innerHTML = kassaTarkibHtml(kassaForma === "yuk");
  kassaTarkibSumma();
  if (fokus) { const el = q.querySelector(fokus); if (el) el.focus(); }
}
// Narx toʻliq boʻlsa summa tarkibdan (server ham shu formula, 0012)
function kassaTarkibSumma() {
  const s = tarkibSumma(kassaTarkib()), el = $("kf-summa"), j = $("kt-jami");
  if (el) { if (s != null) el.value = s; el.readOnly = s != null; }
  if (j) j.innerHTML = s != null ? `Jami narxlardan: <b>${s}</b>` : kfTarkib.length ? "Narx hamma qatorda emas — summani qoʻlda yozing" : "";
}
// "Roʻyxatdan toʻldirish": zakaz telefonda boʻlsa — dillerga roʻyxat (Akfa) yoki oyna roʻyxati (tahrir bilan)
function kassaTarkibToldir() {
  const raqam = String((($("kf-zakaz") || {}).value || "")).trim();
  if (!raqam) return kXabar("Avval zakaz ID ni yozing");
  const hz = ((typeof hbMalumot !== "undefined" && hbMalumot && hbMalumot.zakazlar) || []).find((z) => String(z.id) === raqam);
  const zl = arxivOl().find((x) => (hz && x.id === hz.uid) || String(x.baza_id || "") === raqam);
  const k = zl && typeof regKerak === "function" ? regKerak(zl, $("kf-yet").value === "oyna" ? "oyna" : "akfa") : null;
  if (k && k.xato) return kXabar("Roʻyxat hisoblanmadi: " + k.xato);
  if (!k || !k.qatorlar.length) return kXabar(`Zakaz ${raqam} roʻyxati shu telefonda yoʻq — qatorlarni qoʻlda yozing`);
  kfTarkib = k.qatorlar.map((q) => ({ nom: q.nomi, soni: q.soni, birlik: q.birlik || "" }));
  kassaTarkibChiz();
  kXabar(`${k.qatorlar.length} qator qoʻyildi (${k.izoh}). Kelmaganini oʻchiring, sonini tuzating`);
}
document.addEventListener("input", (e) => {
  const el = e.target;
  if (!el.dataset || !el.dataset.kt || !el.closest("#kf-tarkib")) return;
  const q = kfTarkib[Number(el.dataset.i)];
  if (q) { q[el.dataset.kt] = el.value; kassaTarkibSumma(); }
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || !b.closest("#kf-tarkib")) return;
  e.preventDefault();
  if (b.dataset.ktQosh) { kfTarkib.push({ nom: "", soni: 1, birlik: "dona" }); kassaTarkibChiz(`[data-kt="nom"][data-i="${kfTarkib.length - 1}"]`); }
  else if (b.dataset.ktOchir != null) { kfTarkib.splice(Number(b.dataset.ktOchir), 1); kassaTarkibChiz(); }
  else if (b.dataset.ktToldir) kassaTarkibToldir();
  else if (b.dataset.ktUmumiy) {
    const s = Math.abs(ktSon(($("kf-summa") || {}).value) || 0);
    kfTarkib = [{ nom: "Umumiy vazvrat", soni: 1, birlik: "", narx: s || "" }];
    kassaTarkibChiz(`[data-kt="narx"][data-i="0"]`);
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id !== "kf-ytur") return;
  kfYukTur = e.target.value;
  kassaTarkibChiz();
});
// Tarkib qatorlari toʻgʻrimi (nomli qatorda soni > 0, narx ≥ 0)
function kassaTarkibXato(t) {
  for (const [i, q] of t.entries()) {
    if (!(q.soni > 0)) return `Tarkib ${i + 1}-qator (${q.nom}): soni musbat boʻlsin`;
    if (q.narx !== undefined && !(q.narx >= 0)) return `Tarkib ${i + 1}-qator (${q.nom}): narx notoʻgʻri`;
  }
  if (t.length > 300) return "Tarkib 300 qatordan oshmasin";
  const s = tarkibSumma(t);
  if (s !== null && !(s > 0)) return "Tarkib narxlari jami 0 — narx yozing yoki narxsiz qoldiring";
  return "";
}

function kassaRoyxat(yoz) {
  const bekorQilingan = new Set(kassaHarakat.filter((h) => h.bekor_qilgan).map((h) => h.bekor_qilgan));
  const qatorlar = kassaHarakat.filter((h) => h.kassa !== "eski" && !String(h.uuid).endsWith("#2") && !String(h.uuid).startsWith("bekor:"))
    .slice().reverse().slice(0, 100);
  if (!qatorlar.length) return `<p class="xira">Hali yozuv yoʻq.</p>`;
  const kodNomi = (k) => (KASSA_KODLAR.find((x) => String(x[0]) === String(k)) || [k, k])[1];
  return qatorlar.map((h) => {
    const juft = h.juft ? kassaHarakat.find((x) => x.uuid === h.juft) : null;
    const v = KASSA_NOMLAR[h.kassa] ? KASSA_NOMLAR[h.kassa][1] : h.valyuta;
    const bekor = bekorQilingan.has(h.uuid);
    const sarlavha = h.tur === "ayirboshlash" && juft
      ? `${KASSA_NOMLAR[h.kassa][0]} → ${KASSA_NOMLAR[juft.kassa][0]}`
      : `${esc(KASSA_NOMLAR[h.kassa] ? KASSA_NOMLAR[h.kassa][0] : h.kassa)} · ${esc(kodNomi(h.kod))}`;
    const summa = h.tur === "ayirboshlash" && juft
      ? `${kassaPul(-h.summa, v)} → ${kassaPul(Number(juft.summa), KASSA_NOMLAR[juft.kassa][1])}`
      : `${h.summa > 0 ? "+" : "−"} ${kassaPul(Math.abs(h.summa), v)}`;
    let amal = "";
    if (yoz && !bekor) {
      amal = kassaBekor === h.uuid
        ? `<div class="kassa-qator"><input id="kb-sabab" type="text" placeholder="Bekor sababi" autocomplete="off"><button data-kbekor-ha="${esc(h.uuid)}" class="kichik-t ha">Bekor qilish</button><button data-kbekor-yoq="1" class="kichik-t">Yoʻq</button></div>`
        : `<button data-kbekor="${esc(h.uuid)}" class="kichik-t orqa">Bekor</button>`;
    }
    return `<div class="kassa-h${bekor ? " bekor" : ""} ${h.tur === "ayirboshlash" ? "ayir" : h.summa > 0 ? "kirim" : "chiqim"}">
      <div class="kassa-h1"><b>${sarlavha}</b><span class="kassa-s">${summa}</span></div>
      <div class="kassa-h2 xira">${esc(h.sana)}${h.zakaz ? ` · ID ${esc(h.zakaz)}` : ""}${h.kimga ? ` · ${esc(h.kimga)}` : ""}${h.izoh ? ` · ${esc(h.izoh)}` : ""} · kurs ${esc(h.kurs)} · ${esc(h.kim)}${bekor ? " · BEKOR QILINGAN" : ""}</div>
      ${amal}</div>`;
  }).join("");
}

// Kurs bugungidan > 10 % farq qilsa — birinchi bosishda ogohlantirish, ikkinchisida yoziladi (qaror 2, 2026-12-06)
let kursOgohQiymat = null;
function kursOgoh(k) {
  if (typeof bazaServerda === "function" && bazaServerda() && !bsKursYaroqli(k)) { kXabar("Kurs 1 000 – 100 000 oraligʻida boʻlishi kerak"); return true; }
  const bugungi = kassaHolat && kassaHolat.kurs && kassaHolat.kurs.kurs;
  const farq = typeof bsKursFarq === "function" ? bsKursFarq(k, bugungi) : false;
  if (!farq || kursOgohQiymat === k) { kursOgohQiymat = null; return false; }
  kursOgohQiymat = k;
  kXabar(`Kurs ${k} bugungi ${bugungi} dan ${Math.round(Math.abs(k - bugungi) / bugungi * 100)} % farq qiladi. Toʻgʻri boʻlsa — yana Saqlash ni bosing`);
  return true;
}
async function kassaSaqla() {
  const n = (id) => Number(String(($(id) || {}).value || "").replace(",", "."));
  const t = (id) => (($(id) || {}).value || "").trim();
  if (kassaForma === "yuk") return yukSaqla(n, t);
  const y = { uuid: yangiUuid(), tur: kassaForma, sana: t("kf-sana"), kassa: t("kf-kassa"), summa: n("kf-summa"), kurs: n("kf-kurs"), izoh: t("kf-izoh") };
  if (kassaForma === "chiqim") {
    const tk = kassaTarkib(), xato = kassaTarkibXato(tk);
    if (xato) return kXabar(xato);
    if (tk.length) { y.tarkib = tk; const s = tarkibSumma(tk); if (s !== null) y.summa = s; }
  }
  if (!(y.summa > 0)) return kXabar("Summani kiriting");
  if (!(y.kurs > 0)) return kXabar("Shu kun kursini kiriting");
  if (kursOgoh(y.kurs)) return;
  if (kassaForma === "ayirboshlash") {
    y.kassa2 = t("kf-kassa2");
    if (y.kassa2 === y.kassa) return kXabar("Ikki xil kassani tanlang");
    const v1 = KASSA_NOMLAR[y.kassa][1], v2 = KASSA_NOMLAR[y.kassa2][1];
    y.summa2 = n("kf-summa2") || (v1 === v2 ? y.summa : v1 === "USD" ? Math.round(y.summa * y.kurs) : Math.round(y.summa / y.kurs * 100) / 100);
  } else {
    y.kod = Number(t("kf-kod"));
    if (t("kf-zakaz")) y.zakaz = Number(t("kf-zakaz"));
    if (y.zakaz && typeof bazaServerda === "function" && bazaServerda() && bsOxirgiOz && !bsOxirgiOz.zakazlar.some((z) => z.raqam === y.zakaz)) {
      let bor = navigator.onLine === false;  // internetsiz — yuborishda tekshiriladi
      if (!bor) { try { bor = (await bsOz(true)).zakazlar.some((z) => z.raqam === y.zakaz); } catch (e) { bor = true; } }
      if (!bor) return kXabar(`Zakaz ID ${y.zakaz} serverda yoʻq`);
    }
    if (t("kf-kimga")) y.kimga = t("kf-kimga");
    if (KIMGA_TANLOV_F()[y.kod] && (y.tur === "chiqim" || y.kod === 5)) {
      if (!t("kf-diller")) return kXabar(KIMGA_TANLOV_F()[y.kod][0] + "ni tanlang");
      y.kimga = t("kf-diller");
    }
  }
  navbatYoz([...navbat(), y]);
  kassaForma = null; kassaTarkibBosh();
  kassaniChiz();
  kXabar("Saqlandi");
  kassaYangila();
}

document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b || !b.closest("#e-kassa")) return;
  if (b.dataset.kforma) { kassaForma = kassaForma === b.dataset.kforma ? null : b.dataset.kforma; kassaTarkibBosh(); kassaniChiz(); return; }
  if (b.id === "kf-saqla") { kassaSaqla(); return; }
  if (b.id === "kassa-yangila") { kassaYangila(); return; }
  if (b.id === "kb-ulash") {
    if (!bazaHavola($("kb-havola").value)) return kXabar("Havola notoʻgʻri");
    kassaYangila();
    return;
  }
  if (b.dataset.knavOchir) { navbatYoz(navbat().filter((y) => y.uuid !== b.dataset.knavOchir)); kassaniChiz(); return; }
  if (b.dataset.kbekor) { kassaBekor = b.dataset.kbekor; kassaniChiz(); return; }
  if (b.dataset.kbekorYoq) { kassaBekor = null; kassaniChiz(); return; }
  if (b.dataset.kbekorHa) {
    const sabab = ($("kb-sabab").value || "").trim();
    if (!sabab) return kXabar("Sababini yozing");
    try { await baza("bekor", { uuid: b.dataset.kbekorHa, sabab }); kassaBekor = null; kXabar("Bekor qilindi"); }
    catch (x) { kXabar("Bekor qilinmadi: " + x.message); }
    kassaYangila();
    return;
  }
  if (b.id === "kk-kurs-saqla") {
    const k = Number(String($("kk-kurs").value).replace(",", "."));
    if (!(k > 0)) return kXabar("Kursni kiriting");
    try { await baza("kurs", { sana: bugun(), kurs: k }); kXabar("Kurs saqlandi"); } catch (x) { kXabar("Saqlanmadi: " + x.message); }
    kassaYangila();
  }
});
// Ayirboshlashda tushgan summa avtomatik (qoʻlda oʻzgartirsa boʻladi)
document.addEventListener("input", (e) => {
  if (!["kf-summa", "kf-kurs", "kf-kassa", "kf-kassa2"].includes(e.target.id) || !$("kf-summa2")) return;
  const s = Number($("kf-summa").value), k = Number($("kf-kurs").value);
  const v1 = KASSA_NOMLAR[$("kf-kassa").value][1], v2 = KASSA_NOMLAR[$("kf-kassa2").value][1];
  $("kf-summa2").placeholder = s > 0 && k > 0 ? String(v1 === v2 ? s : v1 === "USD" ? Math.round(s * k) : Math.round(s / k * 100) / 100) : "avtomatik";
});
window.addEventListener("online", () => { if (navbat().length) kassaYangila(); });

// ---------- yuk (2026-11-08): Akfa 1 / Akfa 2 / oyna nakladnoyi, zakaz ID bilan ----------
function yukNavbat() { try { return JSON.parse(ol("yuk_navbat") || "[]"); } catch (e) { return []; } }
async function yukNavbatniYubor() {
  const n = yukNavbat();
  if (!n.filter((y) => !y._xato).length) return;
  const j = await baza("yuk_qosh", { yozuvlar: n.filter((y) => !y._xato) });
  const xato = Object.fromEntries(j.natija.filter((r) => r.xato).map((r) => [r.uuid, r.xato]));
  try { localStorage.setItem("yuk_navbat", JSON.stringify(yukNavbat().filter((y) => y._xato || xato[y.uuid] || !j.natija.some((r) => r.uuid === y.uuid))
    .map((y) => (xato[y.uuid] ? { ...y, _xato: xato[y.uuid] } : y)))); } catch (e) {}
  if (Object.keys(xato).length) kXabar("Yuk yozilmadi: " + Object.values(xato).join("; "));
}
function yukSaqla(n, t) {
  const y = { uuid: yangiUuid(), sana: t("kf-sana"), yetkazuvchi: t("kf-yet"), summa: n("kf-summa"), valyuta: t("kf-val"), kurs: n("kf-kurs"), izoh: t("kf-izoh") };
  if (t("kf-zakaz")) y.zakaz = Number(t("kf-zakaz"));
  // 1d: tur va tarkib; vazvrat manfiy summa bilan (faqat serverda — eski Baza uni bilmaydi)
  const tur = t("kf-ytur") || "yuk", tk = kassaTarkib(), xato = kassaTarkibXato(tk);
  if (xato) return kXabar(xato);
  if (tk.length) { y.tarkib = tk; const s = tarkibSumma(tk); if (s !== null) y.summa = s; }
  if (tur === "vazvrat" && !(typeof bazaServerda === "function" && bazaServerda())) return kXabar("Vazvrat faqat server rejimida yoziladi");
  if (tur !== "yuk") y.tur = tur;
  if (!(y.summa > 0)) return kXabar("Summani kiriting");
  if (tur === "vazvrat") y.summa = -y.summa;
  if (!(y.kurs > 0)) return kXabar("Shu kun kursini kiriting");
  if (kursOgoh(y.kurs)) return;
  try { localStorage.setItem("yuk_navbat", JSON.stringify([...yukNavbat(), y])); } catch (e) {}
  kassaForma = null; kassaTarkibBosh();
  kXabar(tur === "vazvrat" ? "Vazvrat saqlandi" : y.zakaz ? "Yuk saqlandi" : "Yuk saqlandi (zakazsiz — umumiy)");
  kassaYangila();
}
let yukBekorId = null;
function yukRoyxat(yoz) {
  const yuk = (hbMalumot && hbMalumot.yuklar) || [];
  const bekor = new Set(yuk.filter((x) => x.bekor_qilgan).map((x) => x.bekor_qilgan));
  const t = yuk.filter((x) => !x.bekor_qilgan).slice().reverse().slice(0, 50);
  const nav = yukNavbat().filter((y) => !y._xato).length;
  if (!t.length && !nav) return "";
  return `<h3 class="kassa-sar">Yuklar</h3>${nav ? `<p class="kassa-navbat">⏳ ${nav} ta yuk internet kutmoqda</p>` : ""}` +
    yukNavbat().filter((y) => y._xato).map((y) => `<p class="kassa-navbat ogoh">✗ Yuk yozilmadi: ${esc(y.sana)} ${kassaPul(y.summa, y.valyuta)} — ${esc(y._xato)} <button data-kynav-ochir="${esc(y.uuid)}" class="kichik-t">Oʻchirish</button></p>`).join("") + t.map((x) => {
    const b = bekor.has(x.uuid);
    const amal = yoz && !b ? (yukBekorId === x.uuid
      ? `<div class="kassa-qator"><input id="kyb-sabab" type="text" placeholder="Bekor sababi" autocomplete="off"><button data-kyb-ha="${esc(x.uuid)}" class="kichik-t ha">Bekor qilish</button><button data-kyb-yoq="1" class="kichik-t">Yoʻq</button></div>`
      : `<button data-kyb="${esc(x.uuid)}" class="kichik-t orqa">Bekor</button>`) : "";
    const tn = x.tur === "kam" ? " · kam narsa" : x.tur === "vazvrat" ? " · vazvrat" : "";
    return `<div class="kassa-h yuk${b ? " bekor" : ""}"><div class="kassa-h1"><b>${x.tur === "vazvrat" ? "↩" : "📦"} ${esc(YETKAZUVCHILAR[x.yetkazuvchi] ? YETKAZUVCHILAR[x.yetkazuvchi][0] : x.yetkazuvchi)}${tn}${x.zakaz ? " · ID " + esc(x.zakaz) : " · umumiy"}${(x.tarkib || []).length ? ` · ${x.tarkib.length} qator` : ""}</b><span class="kassa-s">${kassaPul(Number(x.summa), x.valyuta)}</span></div>
      <div class="kassa-h2 xira">${esc(x.sana)} · kurs ${esc(x.kurs)}${x.izoh ? " · " + esc(x.izoh) : ""} · ${esc(x.kim)}${b ? " · BEKOR QILINGAN" : ""}</div>${amal}</div>`;
  }).join("");
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b || !b.closest("#e-kassa")) return;
  if (b.dataset.kynavOchir) { try { localStorage.setItem("yuk_navbat", JSON.stringify(yukNavbat().filter((y) => y.uuid !== b.dataset.kynavOchir))); } catch (x) {} kassaniChiz(); }
  else if (b.dataset.kyb) { yukBekorId = b.dataset.kyb; kassaniChiz(); }
  else if (b.dataset.kybYoq) { yukBekorId = null; kassaniChiz(); }
  else if (b.dataset.kybHa) {
    const sabab = ($("kyb-sabab").value || "").trim();
    if (!sabab) return kXabar("Sababini yozing");
    try { await baza("yuk_bekor", { uuid: b.dataset.kybHa, sabab }); yukBekorId = null; kXabar("Yuk bekor qilindi"); }
    catch (x) { kXabar("Bekor qilinmadi: " + x.message); }
    kassaYangila();
  }
});
// Yuk valyutasi yetkazib beruvchiga qarab (Akfa $, oyna soʻm); kod 5 da diller tanlovi
document.addEventListener("change", (e) => {
  if (e.target.id === "kf-kod") kimgaTanlov();
  if (e.target.id === "kf-yet" && $("kf-val")) $("kf-val").value = YETKAZUVCHILAR[e.target.value][1];
});

// Kod 5 — qaysi Akfa diller, kod 8 — qaysi guruh / montajchi (xodim qarzi shundan ayriladi)
const KIMGA_TANLOV_F = () => ({ 5: ["Diller", ["Akfa 1", "Akfa 2"]], 8: ["Guruh / montajchi", [...GRUXLAR, ...MANTAJCHILAR]] });
function kimgaTanlov() {
  const q = $("kf-diller-q"), kod = $("kf-kod");
  if (!q || !kod) return;
  // kod 5 kirimda ham (Akfa vazvrat pulini naqd qaytardi — server "Akfa 1/2" ni aynan talab qiladi)
  const x = (kassaForma === "chiqim" || (kassaForma === "kirim" && kod.value === "5")) && KIMGA_TANLOV_F()[kod.value];
  q.hidden = !x;
  if (!x) return;
  $("kf-diller-y").textContent = x[0];
  $("kf-diller").innerHTML = `<option value="">— tanlang —</option>` + x[1].map((v) => `<option>${v}</option>`).join("");
}
