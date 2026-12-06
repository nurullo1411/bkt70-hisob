// Registratsiya va zakaz kartasi (1-qadam, foydalanuvchi 2026-12-06). Hisob — hisobot.js (regQatorlar, regNatija).
// Hisob-kitob ekranining birinchi tabi. Hisobot ruxsati bor rol — server hisobot maʼlumoti (pul, xarajat, toʻlov, natija);
// boshqa rol — telefondagi zakazlar (pulsiz rolga summa yoʻq). Yuk va xarajat kartadan: kassa formasi zakaz ID bilan ochiladi.
"use strict";

let regF = { tur: "", holat: "", oy: "", qarzdor: false, qidiruv: "" };
let regOchiq = null, regKartaTab = "chizma";
const regRejaKesh = {};
const regPul = () => !!hbMalumot;

function regManba() {
  if (hbMalumot) { const h = hisobotTuz(hbMalumot, {}); return { h, zakazlar: h.zakazlar }; }
  const pul = zakazBazaRuxsat("zakaz_pul");
  const zakazlar = arxivOl().filter((x) => x.baza_id && !x.ochirilgan).map((x) => {
    const sh = shartnomaSumma(x), m = x.mijoz || {};
    return { uid: x.id, id: x.baza_id, mijoz: m.ism || x.nom || "", btb: !!m.btb, holat: holatOl(x), montaj: montajBor(x), sana: x.sana || "",
      shartnoma_sana: x.shartnoma_sana || "", bitish: m.muddat || "", servis: servisTuri(x), asl: (x.ish && x.ish.asl) || null,
      summa: pul ? sh.summa : null, valyuta: sh.valyuta, qarz: pul ? sh.summa - (Number(x.tolangan) || 0) : null };
  });
  return { h: null, zakazlar };
}

const regSana = (s) => (s ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(2, 4)}` : "—");
const regTeg = { BTB: "rt-btb", BTC: "rt-btc", Servis: "rt-servis", Kafolat: "rt-kafolat" };

function regChiz() {
  const { h, zakazlar } = regManba();
  if (regOchiq) { const z = zakazlar.find((x) => x.uid === regOchiq); if (z) return regKarta(z, h); regOchiq = null; }
  const pul = zakazlar.some((z) => z.summa != null);
  const qator = regQatorlar(zakazlar, { ...regF, bugun: bugun() });   // mahalliy sana (kassa.js)
  const oylar = [...new Set(zakazlar.map((z) => String(z.shartnoma_sana || z.sana || "").slice(0, 7)).filter(Boolean))].sort().reverse().slice(0, 18);
  const seg = [["", "Hammasi"], ["btb", "BTB"], ["btc", "BTC"], ["servis", "Servis"]]
    .map(([k, y]) => `<button data-regtur="${k}" class="${regF.tur === k ? "faol" : ""}">${y}</button>`).join("");
  const q = qator.map((x) => `<div class="reg-q${x.kechikdi ? " kech" : ""}" data-reg="${esc(x.uid)}" role="button" tabindex="0">
      <div class="reg-1"><b class="id-teg">${x.id}</b><span class="reg-ism">${esc(x.mijoz || "—")}</span><span class="reg-teg ${regTeg[x.tur]}">${x.tur}</span></div>
      <div class="reg-2 xira">${regSana(x.olingan)} → ${regSana(x.bitish)}${x.kechikdi ? " ⚠ kechikdi" : ""} · ${esc(holatNomi(x.holat))}${x.asl ? ` · asl ${x.asl}` : ""}</div>
      ${x.summa != null && x.servis === "kafolat" ? `<div class="reg-3"><span class="xira">bepul (kafolat)</span></div>` : x.summa != null ? `<div class="reg-3"><span>${hbPul(x.summa, x.valyuta)}</span>${hbSon(x.qarz) > 0.009 ? `<span class="ogoh-t">qarz ${hbPul(x.qarz, x.valyuta)}</span>` : `<span class="xira">toʻlangan</span>`}</div>` : ""}
    </div>`).join("");
  return `<div class="reg-filtr">
      <div class="seg">${seg}</div>
      <div class="reg-f2">
        <select id="reg-holat"><option value="">Hamma holat</option><option value="jarayonda"${regF.holat === "jarayonda" ? " selected" : ""}>Jarayonda</option><option value="bitgan"${regF.holat === "bitgan" ? " selected" : ""}>Bitgan</option></select>
        <select id="reg-oy"><option value="">Hamma oy</option>${oylar.map((o) => `<option value="${o}"${regF.oy === o ? " selected" : ""}>${hbOyNomi(o)} ${o.slice(0, 4)}</option>`).join("")}</select>
        ${pul ? `<label class="reg-qarz"><input id="reg-qarzdor" type="checkbox"${regF.qarzdor ? " checked" : ""}> Qarzdorlar</label>` : ""}
      </div>
      <input id="reg-qidiruv" type="search" placeholder="Mijoz yoki ID" value="${esc(regF.qidiruv)}" autocomplete="off">
    </div>
    <p class="xira">${qator.length} ta zakaz · shartnoma tuzilganlar. Bitish sanasi oʻtgan, ish bitmagan — qizil, eng tepada.</p>
    <div class="reg-royxat">${q || '<p class="xira">Zakaz topilmadi.</p>'}</div>`;
}

function regKarta(z, h) {
  const pul = !!h;
  const tablar = [["chizma", "Chizma"], ...(pul ? [["xarajat", "Xarajat"], ["tolov", "Toʻlov"], ["natija", "Natija"]] : [])];
  if (!tablar.some((t) => t[0] === regKartaTab)) regKartaTab = "chizma";
  const tur = regTuri(z);
  const bosh = `<div class="reg-karta-tepa"><button data-regorqa class="kichik-t">← Roʻyxat</button>
      <div><b class="id-teg">${z.id}</b> <b>${esc(z.mijoz || "—")}</b> <span class="reg-teg ${regTeg[tur]}">${tur}</span>${z.asl ? ` <span class="xira">asl ${z.asl}</span>` : ""}</div>
      <div class="xira">${esc(holatNomi(z.holat))} · olingan ${regSana(z.shartnoma_sana || z.sana)} · bitish ${regSana(z.bitish)}</div></div>
    <div class="seg reg-tab">${tablar.map(([k, y]) => `<button data-regtab="${k}" class="${regKartaTab === k ? "faol" : ""}">${y}</button>`).join("")}</div>`;
  const ich = { chizma: () => regChizma(z), xarajat: () => regXarajat(z, h), tolov: () => regTolov(z), natija: () => regNatijaHtml(z, h) }[regKartaTab]();
  return bosh + ich;
}

function regChizma(z) {
  const zl = arxivOl().find((x) => x.id === z.uid);
  const k = (zl && zl.konstruksiyalar) || [];
  if (!k.length) return `<p class="xira">Bu zakazda konstruktor chizmasi yoʻq (eski yoki qoʻlda kiritilgan). Rasm yoki PDF yuklash — keyingi bosqichda.</p>`;
  return `<table class="hb-jad"><tr class="xira"><td>Konstruksiya</td><td class="son">L × H, sm</td><td class="son">Soni</td></tr>
    ${k.map((x, i) => `<tr><td>${esc(x.nom || "K" + (i + 1))}</td><td class="son">${son(x.L, 1)} × ${son(x.H, 1)}</td><td class="son">${x.soni ?? 1}</td></tr>`).join("")}</table>
    <button data-regoch class="tugma asosiy keng">🪟 Chizmani ochish</button>`;
}

const regYozadi = (r) => zakazBazaRuxsat(r);
function regXarajat(z, h) {
  const yet = (k) => (YETKAZUVCHILAR[k] || [k])[0];
  const q = (z.xarajatlar || []).map((x) => x.yetkazuvchi
    ? `<tr><td>${esc(yet(x.yetkazuvchi))} · ${regSana(x.sana)}${x.izoh ? ` · ${esc(x.izoh)}` : ""}</td><td class="son">${hbPul(x.summa, x.valyuta)}</td></tr>`
    : `<tr><td>Boshqa · ${regSana(x.sana)}${x.izoh ? ` · ${esc(x.izoh)}` : ""}${x.kimga ? ` · ${esc(x.kimga)}` : ""}</td><td class="son">${hbPul(-x.summa, x.valyuta)}</td></tr>`).join("");
  const xh = zakazXodimHaqi(z, (hbMalumot && hbMalumot.stavkalar) || {});
  const n = regNatija(z, h, hbMalumot, {});
  const tugma = z.id ? [regYozadi("yuk_yoz") ? `<button data-regyoz="akfa1" class="tugma">+ Akfa yuki</button><button data-regyoz="oyna" class="tugma">+ Oyna</button>` : "",
    regYozadi("kassa_yoz") ? `<button data-regyoz="boshqa" class="tugma">+ Boshqa xarajat</button>` : ""].join("") : "";
  return `<table class="hb-jad">${q || '<tr><td class="xira">Material yozilmagan</td></tr>'}
      <tr class="qalin"><td>Material jami</td><td class="son">${som(z.xarajat_som || 0)}</td></tr>
      <tr><td>Xodim haqi (sex ${som(xh.sex)}, montaj ${som(xh.montaj)})</td><td class="son">${som(xh.sex + xh.montaj)}</td></tr>
      ${n.kafolatlar.map((k) => `<tr><td>Kafolat ${k.id} (${esc(holatNomi(k.holat))})</td><td class="son">${som(k.som)}</td></tr>`).join("")}</table>
    ${(xh.ogoh || []).length ? `<p class="ogoh-t">⚠ ${esc(xh.ogoh.join("; "))}</p>` : ""}
    ${tugma ? `<div class="reg-tugmalar">${tugma}</div><p class="xira">Forma Kassa tabida ochiladi, zakaz ID ${z.id} oʻzi qoʻyiladi.</p>` : ""}`;
}

function regTolov(z) {
  const q = (z.tolovlar || []).map((x) => `<tr><td>${regSana(x.sana)} · ${esc((KASSA_NOMLAR[x.kassa] || [x.kassa])[0] || "")}${x.izoh ? ` · ${esc(x.izoh)}` : ""}</td><td class="son">${hbPul(x.summa, x.valyuta)}</td></tr>`).join("");
  return `<table class="hb-jad"><tr><td>Shartnoma</td><td class="son">${hbPul(z.summa, z.valyuta)}</td></tr>
      ${q || '<tr><td class="xira">Toʻlov yoʻq</td></tr>'}
      <tr class="qalin"><td>Toʻlangan</td><td class="son">${hbPul(z.tolangan || 0, z.valyuta)}</td></tr>
      <tr class="qalin ${hbSon(z.qarz) > 0.009 ? "manfiy" : ""}"><td>Qarz</td><td class="son">${hbPul(Math.max(0, z.qarz || 0), z.valyuta)}</td></tr></table>
    ${regYozadi("kassa_yoz") ? `<div class="reg-tugmalar"><button data-regyoz="tolov" class="tugma asosiy">+ Toʻlov</button></div>` : ""}`;
}

// Reja tannarx — telefondagi zakaz konstruksiyalaridan, straxovkasiz material, faqat shartnomada muzlatilgan narx, kurs va otxod usuli bilan.
// Muzlatilmagan (eski) zakazda reja "—": bugungi narx/sklad bilan solishtirish notoʻgʻri ⚠ beradi.
function regReja(uid) {
  const zl = arxivOl().find((x) => x.id === uid);
  if (!zl || !(zl.konstruksiyalar || []).length || !zl.muzlatilgan || zl.muzlatilgan.taxminiy || typeof pyTannarx !== "function" || !HS) return null;
  const kalit = uid + "|" + (zl.versiya || 0) + "|" + JSON.stringify(zl.muzlatilgan ? zl.muzlatilgan.sana : null);
  if (!(kalit in regRejaKesh)) {
    const d = pyTannarx(zl, true);   // chegara usuli, skladsiz (sklad holatiga bogʻliq emas); narx va kurs — muzlatilgan
    regRejaKesh[kalit] = d && d.ok ? Math.round(d.ok.materiallar_usd * d.ok.kurs) : null;
  }
  return regRejaKesh[kalit];
}
function regNatijaHtml(z, h) {
  const n = regNatija(z, h, hbMalumot, { reja_som: regReja(z.uid) });
  const f = (x) => (x == null ? "—" : hbFoiz(x));
  return `<table class="hb-jad">
      <tr><td>Shartnoma</td><td class="son">${som(n.shartnoma_som)}</td><td></td></tr>
      <tr><td>Reja material <small class="xira">(${n.reja_som == null ? "shartnomada muzlatilgan narx yoʻq" : "ilova hisobi, straxovkasiz"})</small></td><td class="son">${n.reja_som == null ? "—" : som(n.reja_som)}</td><td></td></tr>
      <tr class="${n.reja_ogoh ? "manfiy" : ""}"><td>Haqiqiy material${n.reja_ogoh ? " ⚠" : ""}</td><td class="son">${som(n.material_som)}</td><td class="son">${n.farq == null ? "" : (n.farq > 0 ? "+" : "") + hbFoiz(n.farq)}</td></tr>
      <tr class="qalin"><td>1. Material ustamasi</td><td class="son">${som(n.ustama_som)}</td><td class="son">${f(n.ustama_marja)}</td></tr>
      <tr><td>Xodim haqi</td><td class="son">− ${som(n.xodim_som)}</td><td></td></tr>
      <tr class="qalin"><td>2. Ish marjasi</td><td class="son">${som(n.ish_som)}</td><td class="son">${f(n.ish_marja)}</td></tr>
      <tr><td>Korxona ulushi${n.korxona_taxminiy ? " <small class='xira'>(taxminiy)</small>" : ""}</td><td class="son">− ${som(n.korxona_som)}</td><td></td></tr>
      <tr class="qalin ${n.ogoh ? "manfiy" : ""}"><td>3. Sof foyda${n.ogoh ? " ⚠" : ""}</td><td class="son">${som(n.sof_som)}</td><td class="son">${f(n.sof_marja)}</td></tr>
      ${n.kafolatlar.length ? `<tr><td>Kafolat xarajati (${n.kafolatlar.map((k) => k.id).join(", ")})</td><td class="son">− ${som(n.kafolat_som)}</td><td></td></tr>
      <tr class="qalin"><td>Sof, kafolat bilan</td><td class="son">${som(n.sof_kafolat_som)}</td><td class="son">${f(n.sof_kafolat_marja)}</td></tr>` : ""}
    </table>
    ${n.ogohlar.length ? `<p class="ogoh-t">⚠ ${esc(n.ogohlar.join(" · "))}</p>` : ""}
    <p class="xira hb-izoh">Material rejadan ${Math.round(REJA_CHEGARA * 100)} % dan koʻp boʻlsa ⚠. Sof marja chegarasi: ${z.btb ? "BTB" : "oddiy"} ${n.chegara} %. Kafolat xarajati hisobotda kafolat bitgan oyida.</p>`;
}

// Kartadan yozish: Kassa tabida forma, zakaz ID qoʻyilgan va qulflangan
function regYoz(t) {
  const z = regManba().zakazlar.find((x) => x.uid === regOchiq);
  if (!z || !z.id) return;
  hbTab = "kassa"; try { localStorage.setItem("hb_tab", hbTab); } catch (e) {}
  kassaForma = t === "akfa1" || t === "oyna" ? "yuk" : t === "tolov" ? "kirim" : "chiqim";
  hbChiz(); kassaniChiz();
  const qoy = (id, v) => { const el = $(id); if (el) { el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); } };
  qoy("kf-zakaz", z.id);
  if ($("kf-zakaz")) $("kf-zakaz").readOnly = true;
  if (kassaForma === "yuk") { qoy("kf-yet", t); if (t === "oyna") qoy("kf-val", "UZS"); }
  else qoy("kf-kod", "1");
  const f = document.querySelector(".kassa-forma");
  if (f) { f.insertAdjacentHTML("afterbegin", `<p class="keng reg-izoh">Zakaz <b>${z.id}</b> · ${esc(z.mijoz || "")} — saqlangach Registratsiya tabida kartaga qayting.</p>`); f.scrollIntoView({ block: "start" }); }
}

document.addEventListener("click", (e) => {
  const ich = $("hb-ich");
  if (!ich || !ich.contains(e.target) || hbTab !== "reg") return;
  const t = e.target.closest("[data-reg],[data-regtur],[data-regorqa],[data-regtab],[data-regoch],[data-regyoz]");
  if (!t) return;
  const d = t.dataset;
  if (d.regyoz) { regYoz(d.regyoz); return; }
  if (d.regoch !== undefined) { const zl = arxivOl().find((x) => x.id === regOchiq); if (zl) zakazniOch(JSON.stringify(zl)); return; }
  if (d.reg) { regOchiq = d.reg; regKartaTab = "chizma"; }
  else if (d.regtur !== undefined) regF.tur = d.regtur;
  else if (d.regorqa !== undefined) regOchiq = null;
  else if (d.regtab) regKartaTab = d.regtab;
  hbChiz();
  window.scrollTo(0, 0);
});
document.addEventListener("keydown", (e) => {
  const k = e.target.closest && e.target.closest("[data-reg]");
  if (k && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); k.click(); }
});
document.addEventListener("change", (e) => {
  const id = e.target.id;
  if (id === "reg-holat") regF.holat = e.target.value;
  else if (id === "reg-oy") regF.oy = e.target.value;
  else if (id === "reg-qarzdor") regF.qarzdor = e.target.checked;
  else return;
  hbChiz();
});
let regQidTaymer = null;
document.addEventListener("input", (e) => {
  if (e.target.id !== "reg-qidiruv") return;
  regF.qidiruv = e.target.value;
  clearTimeout(regQidTaymer);
  regQidTaymer = setTimeout(() => { hbChiz(); const el = $("reg-qidiruv"); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 300);
});
