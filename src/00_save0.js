'use strict';
/* ===== (batch 109) THE OWNER'S SAVE, carried over to this page =====
   The owner's progress lived in the cloud save of the old artifact page, which this page cannot read (each page has its own database). Their exported save
   (assets/save/save0.json: every racer.* key, saved 2026-12-07 19:13 UTC: story chapter 4, four cars, $92,245, garages, upgrades, event records, tokens) is embedded by build.py
   and written into browser storage ONCE, the first time the game opens in a browser, before anything reads the save. 'racer.save0' marks it done, so later progress is never
   overwritten. The tests (window.__testK1 / __noAudio) and ?nosave0=1 skip it. */
const SAVE0 = {
  /*SAVE0*/
};
(function () {
  try {
    if (window.__testK1 || window.__noAudio || /(^|&)nosave0=1(&|$)/.test(location.search.slice(1))) return;
    const ls = window.localStorage;
    if (!ls || ls.getItem('racer.save0') == 'v1' || !Object.keys(SAVE0).length) return;
    for (const k in SAVE0) if (k.indexOf('racer.') == 0 && typeof SAVE0[k] == 'string') ls.setItem(k, SAVE0[k]);
    ls.setItem('racer.save0', 'v1');
  } catch (e) {}
})();
