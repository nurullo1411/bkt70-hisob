// Katalog (foydalanuvchi, 2026-11-09, Romchi kabi): papkalar — Oynalar, Akfa (keyin).
// Oynalar (foydalanuvchi, 2026-11-30, ProfOkna uslubi): bir qavatli oyna narxi tur × qalinlik (soʻm/m²), steklopaket xizmati
// (2 va 3 qavat), butil roʻyxati. Steklopaket narxi = qatlam oynalari + xizmat (hisob.oyna_som). Eski Sheets turlari
// ("Oq+oq") tanlovdan chiqdi, eski zakazlarda Sheets narxi bilan qoladi (faqat oʻqiladi).
// Saqlanadi: kirgan qurilma — serverda firma boʻyicha (0005_oyna_narx.sql; ega oʻzgartiradi, ishchi koʻradi; yozuv
// boʻlmasa — namuna); kirmagan — faqat shu qurilmada; hech biri boʻlmasa — narxlar.enc ichidagi namuna.

// Eski rahbar havolasi (…/#y=<kalit>) — havoladan tozalanadi (Sheets ga yozish endi yoʻq)
(function () {
  const m = location.hash.match(/y=([0-9a-f]{32,})/);
  if (!m) return;
  try { localStorage.setItem("katalog_kalit", m[1]); } catch (e) {}
  history.replaceState(null, "", location.pathname);
})();

let katalogPapka = "oyna";

// ---------- Oyna narxi: manba va server bilan almashish ----------
const oyJson = (k) => { try { return JSON.parse(ol(k) || "null"); } catch (e) { return null; } };
const oyUid = () => (typeof sbUid === "function" ? sbUid() : null);
function oynaServerNusxa() { const n = oyJson("oyna_narx_server"), u = oyUid(); return n && u && n.uid === u ? n : null; }
function oynaKutish() { const n = oyJson("oyna_yuklanmagan"), u = oyUid(); return n && u && n.uid === u ? n : null; }
function oynaZiddiyat() { const n = oyJson("oyna_ziddiyat"), u = oyUid(); return n && u && n.uid === u ? n : null; }
function oynaNarxMatn() {
  if (oyUid()) {
    const k = oynaKutish(); if (k) return k.matn;
    const s = oynaServerNusxa(); if (s && s.matn) return s.matn;
  } else if (ol("oyna_narx_mahalliy")) return ol("oyna_narx_mahalliy");
  return ol("oyna_narx_std");
}
function oynaNarx() { try { return JSON.parse(oynaNarxMatn() || "null"); } catch (e) { return null; } }
function oynaManbaMatn() {
  if (oyUid()) {
    if (oynaKutish()) return "serverga yuborilmoqda (internet kelganda)";
    const s = oynaServerNusxa();
    if (s && s.matn) return s.manba === "namuna" ? "namuna narxi (firma hali oʻzgartirmagan)" : `firma narxi${s.kim ? " · " + s.kim : ""}`;
  } else if (ol("oyna_narx_mahalliy")) return "shu qurilmada kiritilgan";
  return ol("oyna_narx_std") ? "namuna narxi" : "narx yoʻq";
}
function oynaRol() {
  if (!oyUid()) return "ega";
  const n = SB.nusxa && SB.nusxa();
  return n && n.men ? n.men.rol : null;
}
const oynaYozadi = () => oynaRol() === "ega";

let oynaOxirgi = null;
// Narx oʻzgargan boʻlsa — hisobga qayta beriladi va zakaz qayta hisoblanadi
function oynaQollash() {
  const m = oynaNarxMatn() || "";
  if (m === oynaOxirgi) return false;
  if (typeof HS !== "undefined" && HS && ol("narxlar")) { narxHSga(ol("narxlar")); if (zakaz) hisobla(); }
  oynaOxirgi = m;
  return true;
}

let oynaSorov = null;
function oynaServerdan() {
  if (!oyUid() || navigator.onLine === false) return Promise.resolve();
  if (!oynaSorov) oynaSorov = (async () => {
    const uid = oyUid();
    await oynaYukla();
    let j = null;
    try { j = await vaqtli(SB.rpc("oyna_narx_ol", { p_kalit: (oynaServerNusxa() || {}).kalit || "" }), 10000); }
    catch (e) {
      if (radEtildi(e)) { try { localStorage.removeItem("oyna_narx_server"); } catch (x) {} oynaQollash(); }
      return;
    }
    if (!j || oyUid() !== uid) return;
    if (!j.ozgarmadi) saqla("oyna_narx_server", JSON.stringify({ uid, kalit: j.kalit || "", versiya: j.versiya || 0, manba: j.manba || null,
      matn: j.matn || null, kim: j.kim || null, yangilandi: j.yangilandi || null }));
    if (oynaQollash() && !j.ozgarmadi && j.matn) holat("Oyna narxlari serverdan yangilandi");
    if (!$("e-katalog").hidden) katalogChiz();
  })().finally(() => { oynaSorov = null; });
  return oynaSorov;
}
// Ega saqlagan, serverga yetmagan narx: versiya — u koʻrgan server versiyasi (boshqa odam yozgan boʻlsa — ziddiyat)
async function oynaYukla() {
  const k = oynaKutish();
  if (!k || navigator.onLine === false) return;
  const tashla = () => { if ((oyJson("oyna_yuklanmagan") || {}).op === k.op) try { localStorage.removeItem("oyna_yuklanmagan"); } catch (e) {} };
  try {
    const r = await vaqtli(SB.rpc("oyna_narx_yoz", { p_matn: k.matn, p_versiya: k.versiya, p_op: k.op }), 15000);
    if (r.ziddiyat) {
      saqla("oyna_ziddiyat", JSON.stringify({ uid: k.uid, meniki: k.matn, kim: r.kim || null, yangilandi: r.yangilandi || null }));
      saqla("oyna_narx_server", JSON.stringify({ uid: k.uid, kalit: "f" + r.versiya, versiya: r.versiya, manba: "firma", matn: r.matn, kim: r.kim || null }));
      tashla();
      holat("Oyna narxini boshqa odam oʻzgartirgan — Oynalar boʻlimida tanlang");
      oynaQollash();
      return;
    }
    saqla("oyna_narx_server", JSON.stringify({ uid: k.uid, kalit: r.kalit, versiya: r.versiya, manba: "firma", matn: k.matn, kim: null }));
    tashla();
    holat("Oyna narxlari saqlandi");
  } catch (e) {
    const qayta = !e || !e.st || e.st >= 500 || [401, 408, 429].includes(e.st);
    if (!qayta) { tashla(); holat("Oyna narxi saqlanmadi: " + e.message); oynaQollash(); }
  }
}
function oynaSaqla(obj) {
  const matn = JSON.stringify(obj), uid = oyUid();
  if (!uid) saqla("oyna_narx_mahalliy", matn);
  else saqla("oyna_yuklanmagan", JSON.stringify({ uid, versiya: (oynaServerNusxa() || {}).versiya || 0, matn, op: crypto.randomUUID() }));
  oynaQollash();
  if (uid) oynaYukla().then(() => { oynaQollash(); katalogChiz(); });
}

// ---------- Ekran ----------
let oyTahrir = null, oyTasdiq = null;  // tahrir nusxasi: {oyna: {tur: {mm: matn}}, bor: Set("tur|mm"), xizmat, butil, yashirin}
const mmTartib = (a) => [...a].sort((x, z) => mmSon(x) - mmSon(z));
function oyUstunlar(n) {
  const s = new Set();
  for (const m of Object.values(n.oyna || {})) Object.keys(m || {}).forEach((x) => s.add(x));
  return mmTartib(s);
}
function oyTahrirBoshla() {
  const n = oynaNarx() || { oyna: {}, xizmat: {}, butil: BUTIL_STD };
  const oyna = {}, bor = new Set();
  for (const [t, m] of Object.entries(n.oyna || {})) {
    oyna[t] = {};
    for (const [mm, v] of Object.entries(m || {})) { oyna[t][mm] = v == null ? "" : String(v); bor.add(t + "|" + mm); }
  }
  oyTahrir = { oyna, bor, ustun: oyUstunlar(n), xizmat: { 2: String((n.xizmat || {})["2"] ?? ""), 3: String((n.xizmat || {})["3"] ?? "") },
    butil: (n.butil && n.butil.length ? n.butil : BUTIL_STD).map(String).join("; "), yashirin: new Set(n.yashirin || []) };
}
// Kiritilganini nusxaga oʻqish (qayta chizishdan oldin)
function oyYig() {
  if (!oyTahrir) return;
  for (const el of document.querySelectorAll("[data-oy-tur]")) {
    const t = el.dataset.oyTur, mm = el.dataset.oyMm;
    if (!oyTahrir.oyna[t]) continue;
    if (el.value.trim() === "" && !oyTahrir.bor.has(t + "|" + mm)) delete oyTahrir.oyna[t][mm];
    else oyTahrir.oyna[t][mm] = el.value.trim();
  }
  for (const q of ["2", "3"]) { const el = document.querySelector(`[data-oy-xizmat="${q}"]`); if (el) oyTahrir.xizmat[q] = el.value.trim(); }
  const b = document.querySelector("[data-oy-butil]");
  if (b) oyTahrir.butil = b.value;
}
function oyNatija() {
  oyYig();
  const T = oyTahrir, oyna = {}, son_ = (v) => Number(String(v).replace(/\s/g, "").replace(",", "."));
  for (const [t, m] of Object.entries(T.oyna)) {
    oyna[t] = {};
    for (const mm of mmTartib(Object.keys(m))) {
      const v = m[mm];
      if (v === "") { if (T.bor.has(t + "|" + mm)) oyna[t][mm] = null; continue; }
      if (!(son_(v) > 0)) throw new Error(`${t} ${mm} mm: narx musbat son boʻlishi kerak`);
      oyna[t][mm] = Math.round(son_(v));
    }
    if (!Object.keys(oyna[t]).length) throw new Error(`${t}: kamida bitta qalinlik narxini yozing`);
  }
  const xizmat = {};
  for (const q of ["2", "3"]) {
    if (T.xizmat[q] === "") continue;
    if (!(son_(T.xizmat[q]) >= 0)) throw new Error(`${q} qavat xizmati: son boʻlishi kerak`);
    xizmat[q] = Math.round(son_(T.xizmat[q]));
  }
  const butil = [];
  for (const x of String(T.butil).split(/[;\s]+/).filter(Boolean)) {
    const v = son_(x);
    if (!(v > 0 && v <= 30)) throw new Error(`Butil: ${x} — 1–30 mm boʻlishi kerak`);
    if (!butil.includes(mmMatn(v))) butil.push(mmMatn(v));
  }
  if (!butil.length) throw new Error("Butil roʻyxati boʻsh");
  return { oyna, xizmat, butil: mmTartib(butil), yashirin: [...T.yashirin].filter((t) => oyna[t]) };
}

function katalogChiz() {
  const papka = (id, nom, son_) => `<button data-kp="${id}" class="${katalogPapka === id ? "faol" : ""}">${nom}${son_ != null ? ` <span class="xira">${son_}</span>` : ""}</button>`;
  const n = oynaNarx() || { oyna: {}, xizmat: {} };
  const yash = new Set(n.yashirin || []), turlar = Object.keys(n.oyna || {});
  let s = `<div class="seg">${papka("oyna", "🪟 Oynalar", turlar.filter((t) => !yash.has(t)).length)}${papka("akfa", "🧱 Akfa")}</div>`;
  if (katalogPapka === "akfa") {
    $("katalog-ich").innerHTML = s + `<section class="karta"><p class="xira">Akfa papkasi keyingi bosqichda: profillar, aksessuar, furnitura va rezina narxlari shu yerda koʻrinadi.</p></section>`;
    return;
  }
  const z = oynaZiddiyat();
  if (z) s += `<section class="karta ogoh"><b>Oyna narxini ${esc(z.kim || "boshqa odam")} oʻzgartirgan.</b> Sizning oʻzgarishingiz saqlanmadi.
    <div class="tugmalar"><button class="tugma" data-oy="z-server">Serverdagisi qolsin</button><button class="tugma asosiy" data-oy="z-meniki">Meniki qolsin</button></div></section>`;
  if (oyUid() && ol("oyna_narx_mahalliy") && oynaYozadi()) s += `<section class="karta ogoh">Bu qurilmada kirishdan oldin kiritilgan oyna narxi bor.
    <div class="tugmalar"><button class="tugma" data-oy="m-tashla">Oʻchirish</button><button class="tugma asosiy" data-oy="m-yubor">Firmaga yuborish</button></div></section>`;
  const gulN = (t) => (t.toLowerCase().includes("gul") ? ";background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.55) 0 3px,transparent 3px 7px)" : "");
  const T = oyTahrir;
  if (!T) {
    const ust = oyUstunlar(n);
    const qator = (t) => `<tr${yash.has(t) ? ' class="yashirin"' : ""}><th><span class="namuna" style="background:${oynaRangi(t)}${gulN(t)}"></span>${esc(t)}</th>${ust.map((mm) => {
      const m = (n.oyna[t] || {});
      return `<td>${!(mm in m) ? "" : m[mm] == null ? '<span class="xira">?</span>' : esc(Math.round(m[mm]).toLocaleString("ru-RU"))}</td>`;
    }).join("")}</tr>`;
    s += `<section class="karta"><h2>Oyna narxi</h2><p class="xira">1 m² narxi, soʻm (bir qavat). Manba: ${esc(oynaManbaMatn())}.</p>
      <div class="oy-jadval"><table><thead><tr><th>Turi</th>${ust.map((mm) => `<th>${esc(mm)} mm</th>`).join("")}</tr></thead>
      <tbody>${turlar.filter((t) => !yash.has(t)).map(qator).join("") || `<tr><td colspan="${ust.length + 1}" class="xira">Roʻyxat boʻsh</td></tr>`}</tbody></table></div>
      ${yash.size ? `<details><summary>Yashirilgan (${yash.size}) — tanlovda chiqmaydi</summary><div class="oy-jadval"><table><tbody>${[...yash].filter((t) => n.oyna[t]).map(qator).join("")}</tbody></table></div></details>` : ""}
      <h3>Steklopaket xizmati (1 m²)</h3>
      <p>2 qavat: <b>${(n.xizmat || {})["2"] != null ? som(n.xizmat["2"]) : "—"}</b> · 3 qavat: <b>${(n.xizmat || {})["3"] != null ? som(n.xizmat["3"]) : "—"}</b></p>
      <p class="xira">Butil: ${esc((n.butil && n.butil.length ? n.butil : BUTIL_STD).join("; "))} mm</p>
      <p class="xira">Steklopaket narxi = qatlam oynalari + xizmat. Misol: 3,5 Oq gul / 12 / 3,5 Oq = Oq gul + Oq + 2 qavat xizmati. Arkali oynaga +5 000 soʻm/m².</p>
      ${oynaYozadi() ? `<button class="tugma asosiy" data-oy="tahrir">✏️ Narxlarni oʻzgartirish</button>`
        : `<p class="xira">Narxni firma egasi oʻzgartiradi.</p>`}
      ${typeof adminmi === "function" && adminmi() ? `<button class="tugma" data-oy="namuna">Namuna sifatida saqlash (yangi firmalar uchun)</button>` : ""}</section>`;
    $("katalog-ich").innerHTML = s;
    return;
  }
  const inp = (t, mm) => {
    const v = T.oyna[t][mm];
    return `<td><input data-oy-tur="${esc(t)}" data-oy-mm="${esc(mm)}" type="text" inputmode="numeric" value="${esc(v ?? "")}" placeholder="${T.bor.has(t + "|" + mm) ? "?" : "—"}"></td>`;
  };
  s += `<section class="karta"><h2>Oyna narxini oʻzgartirish</h2><p class="xira">1 m², soʻm. Boʻsh katak — bu qalinlik yoʻq (“?” — bor, narxi nomaʼlum).</p>
    <div class="oy-jadval tahrir"><table><thead><tr><th>Turi</th>${T.ustun.map((mm) => `<th>${esc(mm)} mm</th>`).join("")}<th></th></tr></thead><tbody>
    ${Object.keys(T.oyna).map((t) => `<tr${T.yashirin.has(t) ? ' class="yashirin"' : ""}><th><span class="namuna" style="background:${oynaRangi(t)}${gulN(t)}"></span>${esc(t)}</th>${T.ustun.map((mm) => inp(t, mm)).join("")}
      <td><button class="kichik-t" data-oy="${T.yashirin.has(t) ? "qaytar" : "yashir"}" data-nom="${esc(t)}">${T.yashirin.has(t) ? "Qaytarish" : "Yashirish"}</button></td></tr>`).join("")}
    </tbody></table></div>
    <div class="oy-qosh"><input id="oy-yangi-tur" type="text" maxlength="30" placeholder="Yangi tur (masalan Bronza)"><button class="tugma" data-oy="tur-qosh">+ Tur</button></div>
    <div class="oy-qosh"><input id="oy-yangi-mm" type="text" inputmode="decimal" maxlength="5" placeholder="Qalinlik, mm (masalan 5)"><button class="tugma" data-oy="mm-qosh">+ Qalinlik</button></div>
    <h3>Steklopaket xizmati (1 m², soʻm)</h3>
    <div class="kt-forma"><label>2 qavat<input data-oy-xizmat="2" type="text" inputmode="numeric" value="${esc(T.xizmat[2])}"></label>
      <label>3 qavat<input data-oy-xizmat="3" type="text" inputmode="numeric" value="${esc(T.xizmat[3])}"></label>
      <label>Butil (mm, ; bilan)<input data-oy-butil type="text" value="${esc(T.butil)}"></label></div>
    <div class="tugmalar"><button class="tugma" data-oy="bekor">Bekor</button><button class="tugma asosiy" data-oy="saqla">Saqlash</button></div></section>`;
  $("katalog-ich").innerHTML = s;
}

async function oyNamuna() {
  const matn = oynaNarxMatn();
  if (!matn) { xato("Oyna narxi yoʻq"); return; }
  if (oyTasdiq !== "namuna") { oyTasdiq = "namuna"; holat("Yana bir marta bosing: hozirgi narx hamma yangi firmalarga namuna boʻladi"); setTimeout(() => { oyTasdiq = null; }, 5000); return; }
  oyTasdiq = null;
  holat("Namuna saqlanmoqda…");
  try { await vaqtli(SB.rpc("oyna_namuna_yoz", { p_matn: matn, p_op: crypto.randomUUID() }), 15000); holat("Namuna saqlandi: yangi firmalar shu narxni oladi"); }
  catch (e) { holat("Tayyor"); xato("Namuna saqlanmadi: " + (e.message || e)); }
}

$("katalog-ich").addEventListener("click", (e) => {
  const kp = e.target.closest("[data-kp]");
  if (kp) { katalogPapka = kp.dataset.kp; katalogChiz(); return; }
  const b = e.target.closest("[data-oy]");
  if (!b) return;
  const amal = b.dataset.oy;
  if (amal === "tahrir") { if (!oynaYozadi()) return; oyTahrirBoshla(); katalogChiz(); return; }
  if (amal === "bekor") { oyTahrir = null; katalogChiz(); return; }
  if (amal === "namuna") { oyNamuna(); return; }
  if (amal === "z-server") { try { localStorage.removeItem("oyna_ziddiyat"); } catch (x) {} katalogChiz(); return; }
  if (amal === "z-meniki") {
    const z = oynaZiddiyat();
    try { localStorage.removeItem("oyna_ziddiyat"); } catch (x) {}
    if (z) oynaSaqla(JSON.parse(z.meniki));
    katalogChiz(); return;
  }
  if (amal === "m-tashla") { try { localStorage.removeItem("oyna_narx_mahalliy"); } catch (x) {} katalogChiz(); return; }
  if (amal === "m-yubor") {
    const m = ol("oyna_narx_mahalliy");
    try { localStorage.removeItem("oyna_narx_mahalliy"); } catch (x) {}
    if (m) oynaSaqla(JSON.parse(m));
    katalogChiz(); return;
  }
  if (!oyTahrir) return;
  if (amal === "yashir" || amal === "qaytar") {
    oyYig();
    if (amal === "yashir") oyTahrir.yashirin.add(b.dataset.nom); else oyTahrir.yashirin.delete(b.dataset.nom);
    katalogChiz(); return;
  }
  if (amal === "tur-qosh") {
    oyYig();
    const ism = $("oy-yangi-tur").value.trim().replace(/\s+/g, " ");
    if (!ism) { xato("Tur nomini yozing"); return; }
    if (/^\d/.test(ism) || ism.includes("/")) { xato("Nomi raqam bilan boshlanmaydi va “/” boʻlmaydi"); return; }
    if (Object.keys(oyTahrir.oyna).some((t) => t.toLowerCase() === ism.toLowerCase())) { xato(`“${ism}” allaqachon bor`); return; }
    oyTahrir.oyna[ism] = {};
    for (const mm of ism.toLowerCase().includes("gul") ? ["3,5"] : oyTahrir.ustun) oyTahrir.oyna[ism][mm] = "";
    if (ism.toLowerCase().includes("gul") && !oyTahrir.ustun.includes("3,5")) oyTahrir.ustun = mmTartib([...oyTahrir.ustun, "3,5"]);
    katalogChiz(); return;
  }
  if (amal === "mm-qosh") {
    oyYig();
    const v = mmSon($("oy-yangi-mm").value.trim());
    if (!(v > 0 && v <= 30)) { xato("Qalinlik 1–30 mm boʻlishi kerak"); return; }
    const mm = mmMatn(v);
    if (oyTahrir.ustun.includes(mm)) { xato(`${mm} mm allaqachon bor`); return; }
    oyTahrir.ustun = mmTartib([...oyTahrir.ustun, mm]);
    katalogChiz(); return;
  }
  if (amal === "saqla") {
    let natija;
    try { natija = oyNatija(); } catch (x) { xato(x.message); return; }
    oyTahrir = null;
    oynaSaqla(natija);
    holat(oyUid() ? "Oyna narxlari saqlanmoqda…" : "Oyna narxlari shu qurilmada saqlandi");
    katalogChiz();
  }
});
window.addEventListener("online", () => { oynaServerdan(); });
$("katalog-och").addEventListener("click", () => { oyTahrir = null; ekran("katalog"); katalogChiz(); oynaServerdan(); });
$("sklad-och").addEventListener("click", () => ekran("sklad"));
