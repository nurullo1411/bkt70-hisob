// Hisob mantigʻi (JS, 2026-11-29): ilova shu bitta moduldan oladi. Python (loyiha papkasi) — etalon, testlar solishtiradi.
import { seriyalarniYukla as _yukla } from "./hisob.js";
import { raskroyTayyor } from "./raskroy.js";
export { jsonLoads, pyRoundInt } from "./py.js";
export { seriyalarYuklandi, hisobla, HisobXato, PVX_XATOLAR } from "./hisob.js";
// seriyalar.json: hisob va raskroy jadvallari (OTXOD_CHEGARA, TARTIB …) bir yoʻla toʻldiriladi
export function seriyalarniYukla(malumot) { _yukla(malumot); raskroyTayyor(); }
export { tabaqa_petlya, narxlarniQoy } from "./hisobot.js";
export { _birlashtir } from "./zakaz.js";
export { tannarx, yolgizKeshTozala } from "./tannarx.js";
export { kesish_chizmasi, detallarni_yig, rang_guruhlari, sklad_ranglari, sklad_rejasi, hivich, _k, OTXOD_CHEGARA, raskroyTayyor, _zapas, _kesim_asosi } from "./raskroy.js";
export { diller_royxati, diller_jadvali, oyna_royxati, oyna_guruhlari, oyna_yaxlit } from "./diller.js";
export { tuz as narx_tuz } from "./narx_sheets.js";
