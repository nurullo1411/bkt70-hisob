// narx_sheets.py ning JS nusxasi (2026-11-29): Sheets qatorlari → narxlar. Qoidalar — narx_sheets.py da.
import { ValueErr, get, pyFloat, pyRoundInt, pyS } from "./py.js";

export const MANBA = "Google Sheets 'bkt 70 hisoblash' (Narxlar, Malumot, Hisob!F5)";

export function son(x) {
  const s = pyS(x ?? "").replace(/[\s  $]/g, "").replace(/,/g, ".");
  if (!s) return null;
  try { return pyFloat(s); } catch (e) { if (e instanceof ValueErr) return null; throw e; }
}

const _q = (qator, i) => (i < qator.length && qator[i] !== null && qator[i] !== undefined ? pyS(qator[i]).trim() : "");

export function _vaqt(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2})(?::?(\d{2})(?::?(\d{2})(?:[.,]\d+)?)?)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)?$/.exec(pyS(iso));
  if (!m) return "?";
  const [, y, mo, d, h = "0", mi = "0", s = "0"] = m;
  const asl = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  if (asl.getUTCMonth() !== +mo - 1 || asl.getUTCDate() !== +d || +h > 23 || +mi > 59 || +s > 59) return "?";
  const t = new Date(asl.getTime() + 5 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`;
}

export function tuz(manba) {
  const narxlar_q = get(manba, "Narxlar") || [];
  const malumot_q = get(manba, "Malumot") || [];

  const narx = {};
  for (const q of narxlar_q.slice(2)) {
    const kalit = _q(q, 1), qiymat = son(_q(q, 4));
    if (kalit && qiymat !== null) narx[kalit] = qiymat;
  }
  const sarlavha = narxlar_q.length > 1 ? narxlar_q[1] : [];
  const qalinlik = new Map();
  for (const j of [8, 9, 10, 11, 12, 13, 14]) { const v = son(_q(sarlavha, j)); if (v) qalinlik.set(j, String(Math.trunc(v))); }
  const stekl = {}, yashirin = [];
  let k188_g = null, k188_narx = null;
  for (const q of narxlar_q.slice(2)) {
    const nom = _q(q, 7);
    if (!nom) continue;
    if (nom.toLowerCase().startsWith("k188 tuba og")) k188_g = son(_q(q, 8));
    else if (nom.toLowerCase().startsWith("k188 tuba narx")) k188_narx = son(_q(q, 8));
    else {
      const qiymatlar = {};
      for (const [j, qal] of qalinlik) { const v = son(_q(q, j)); if (v !== null) qiymatlar[qal] = pyRoundInt(v); }
      if (Object.keys(qiymatlar).length) {
        stekl[nom] = qiymatlar;
        if (_q(q, 15).toLowerCase().startsWith("yashirin")) yashirin.push(nom);
      }
    }
  }
  const turkumlar = malumot_q.length ? [1, 2, 3, 4].map((j) => _q(malumot_q[0], j)) : [];
  const profil = {};
  let hivich_m = null;
  for (const q of malumot_q.slice(1)) {
    const nom = _q(q, 0);
    if (nom.startsWith("BKT70 ")) {
      const d = {};
      turkumlar.forEach((t, j) => { const v = son(_q(q, j + 1)); if (t && v !== null) d[t] = v; });
      profil[nom] = d;
    } else if (nom.toLowerCase().startsWith("hivich uzunligi")) hivich_m = son(_q(q, 1));
  }
  for (const [kalit, qiymat] of Object.entries(narx)) {
    const m = /^((?:ENG|BKT70|ALD|PVX|TERMO) \S+) \| (.+)$/.exec(kalit);
    if (m) (profil[m[1]] ||= {})[m[2]] = qiymat;
  }
  const xato = [["narx", narx], ["profil", profil], ["steklopaket", stekl]].filter(([, v]) => !Object.keys(v).length).map(([n]) => n);
  if (xato.length || !hivich_m || !k188_g || !k188_narx) throw new ValueErr("Sheets narxlari toʻliq emas: " + (xato.length ? xato : ["hivich/K188"]).join(", "));
  return {
    manba: `${MANBA}, ${_vaqt(get(manba, "vaqt"))} dagi holat`,
    hivich_m, k188_tuba_g: k188_g, k188_tuba_narx: k188_narx,
    profil_hivich: profil, narx,
    kurs: son(get(manba, "kurs")) || 12000,
    steklopaket_som: stekl,
    oyna_yashirin: yashirin,
    steklopaket_m2: Object.fromEntries(Object.keys(stekl).map((t) => [t, Object.fromEntries([...qalinlik.values()].map((q) => [q, null]))])),
  };
}
