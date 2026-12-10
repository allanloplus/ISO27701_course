#!/usr/bin/env node
// 檢查稽核遊戲內容：格式正確、每個要求事項（本文條款＋附錄 A 78 項）都真的被某個互動題測到。
// 用法：node audit-game/tools/validate.js [P05 P06 ...]   （不給參數＝檢查全部並要求 13 個單元齊全）
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const DIR = path.resolve(__dirname, "..", "js", "data");
const sandbox = {}; sandbox.window = sandbox; vm.createContext(sandbox);
const load = (f) => vm.runInContext(fs.readFileSync(path.join(DIR, f), "utf8"), sandbox, { filename: f });
load("core.js");
for (const f of fs.readdirSync(DIR).filter((f) => /^p\d\d\.js$/.test(f)).sort()) load(f);
const A = sandbox.AUDIT;

const only = process.argv.slice(2);
const errs = [], warns = [];
const GR = ["ok", "ofi", "obs", "minor", "major"];
const EXPR = { allan: ["smile", "laugh", "think", "confused", "surprised", "point", "wink", "talk"],
               arale: ["laugh", "think", "surprised", "confused", "talk", "sad", "thumb", "excited"] };
const PROPS = ["monitor", "laptop", "sticky", "papers", "cabinet", "printer", "whiteboard", "usb", "bin", "shredder",
               "door", "rack", "phone", "badge", "poster", "safe", "camera", "tape", "box", "tablet"];

function checkRefs(where, refs, covers) {
  if (!Array.isArray(refs) || !refs.length) return errs.push(`${where}: refs 必填`);
  for (const r of refs) {
    if (!A.reqs[r]) errs.push(`${where}: 不存在的要求事項 ${r}`);
    else if (!covers.includes(r)) errs.push(`${where}: ${r} 不屬於本單元 covers`);
  }
}
function checkOpt(where, o, covers) {
  if (!o.text) errs.push(`${where}: option.text 必填`);
  if (o.followup) {
    if (!o.followup.ask || !Array.isArray(o.followup.options) || o.followup.options.length < 2) errs.push(`${where}: followup 需 ask 與至少 2 個 options`);
    else { o.followup.options.forEach((x, i) => checkOpt(`${where}>追問${i + 1}`, x, covers));
      if (!o.followup.options.some((x) => x.grade === "ok")) errs.push(`${where}: followup 至少要有一個 ok 選項`); }
    return;
  }
  if (!GR.includes(o.grade)) errs.push(`${where}: grade 必須是 ${GR.join("/")}`);
  if (!o.reply) errs.push(`${where}: reply（Allan 的回應）必填`);
  if (o.grade !== "ok") {
    if (!o.finding) errs.push(`${where}: 非 ok 選項必須有 finding（稽核發現陳述）`);
    if (!o.fix) errs.push(`${where}: 非 ok 選項必須有 fix（矯正方向）`);
    if (o.ref && !covers.includes(o.ref)) errs.push(`${where}: option.ref ${o.ref} 不屬於本單元`);
  }
}
function checkLevels(where, s, n) {
  const L = s.levels || {};
  for (const k of Object.keys(L)) if (!["ofi", "obs", "minor", "major"].includes(k)) errs.push(`${where}: levels 的鍵只能是 ofi/obs/minor/major`);
  const F = s.findings || {};
  for (const k of Object.keys(L)) if (!F[k]) errs.push(`${where}: levels 有 ${k} 就必須有 findings.${k}`);
  if (!Object.keys(L).length) errs.push(`${where}: levels 必填（錯幾個→哪個等級）`);
  if (!s.fix) errs.push(`${where}: fix 必填`);
  const vals = Object.values(L);
  if (vals.some((v) => v < 1 || v > n)) errs.push(`${where}: levels 的門檻需介於 1 與項目數 ${n}`);
}

const tested = {};
const byId = Object.fromEntries(A.processes.map((p) => [p.id, p]));
const plan = only.length ? A.plan.filter((p) => only.includes(p.id)) : A.plan;
for (const pl of plan) {
  const p = byId[pl.id];
  if (!p) { errs.push(`${pl.id}: 尚未建立（js/data/${pl.id.toLowerCase()}.js）`); continue; }
  const W = p.id;
  if (!p.role) errs.push(`${W}: role（玩家在本單元扮演的角色）必填`);
  if (!Array.isArray(p.intro) || p.intro.length < 2) errs.push(`${W}: intro 至少 2 句`);
  (p.intro || []).concat(p.outro || []).forEach((l, i) => {
    if (!EXPR[l.who]) errs.push(`${W}: 對話 ${i} who 必須是 allan/arale`);
    else if (l.e && !EXPR[l.who].includes(l.e)) errs.push(`${W}: 對話 ${i} 表情 ${l.e} 不存在`);
    if (!l.text) errs.push(`${W}: 對話 ${i} text 必填`);
  });
  if (!Array.isArray(p.steps) || p.steps.length < 5) errs.push(`${W}: steps 至少 5 題`);
  const types = new Set();
  (p.steps || []).forEach((s, i) => {
    const w = `${W} 第${i + 1}題(${s.type})`;
    types.add(s.type);
    checkRefs(w, s.refs, pl.covers);
    (s.refs || []).forEach((r) => (tested[r] = (tested[r] || 0) + 1));
    if (!s.ask) errs.push(`${w}: ask 必填`);
    if (!s.hint) errs.push(`${w}: hint（阿拉蕾的提示）必填`);
    if (s.exhibit && (!s.exhibit.title || !Array.isArray(s.exhibit.lines))) errs.push(`${w}: exhibit 需 title 與 lines[]`);
    if (s.type === "choice") {
      if (!Array.isArray(s.options) || s.options.length < 3) errs.push(`${w}: 至少 3 個選項`);
      (s.options || []).forEach((o, j) => checkOpt(`${w} 選項${j + 1}`, o, pl.covers));
      const flat = (s.options || []).flatMap((o) => (o.followup ? o.followup.options : [o]));
      if (!flat.some((o) => o.grade === "ok")) errs.push(`${w}: 至少要有一個 ok 選項`);
      if (!flat.some((o) => o.grade === "minor" || o.grade === "major")) warns.push(`${w}: 沒有任何缺失等級的選項`);
    } else if (s.type === "multi") {
      if (!Array.isArray(s.items) || s.items.length < 4) errs.push(`${w}: 至少 4 個項目`);
      (s.items || []).forEach((it, j) => { if (!it.text || typeof it.correct !== "boolean" || !it.why) errs.push(`${w} 項目${j + 1}: 需 text、correct(boolean)、why`); });
      if (!(s.items || []).some((it) => it.correct)) errs.push(`${w}: 至少一個 correct:true`);
      checkLevels(w, s, (s.items || []).length);
    } else if (s.type === "match") {
      if (!Array.isArray(s.buckets) || s.buckets.length < 2) errs.push(`${w}: 至少 2 個 buckets`);
      const ids = (s.buckets || []).map((b) => b.id);
      if (!Array.isArray(s.items) || s.items.length < 4) errs.push(`${w}: 至少 4 個項目`);
      (s.items || []).forEach((it, j) => { if (!it.text || !ids.includes(it.bucket) || !it.why) errs.push(`${w} 項目${j + 1}: 需 text、bucket（須為 buckets 的 id）、why`); });
      checkLevels(w, s, (s.items || []).length);
    } else if (s.type === "order") {
      if (!Array.isArray(s.items) || s.items.length < 4) errs.push(`${w}: 至少 4 個步驟`);
      if (!s.why) errs.push(`${w}: why（正確順序的說明）必填`);
      checkLevels(w, s, (s.items || []).length);
    } else if (s.type === "scene") {
      if (!Array.isArray(s.spots) || s.spots.length < 5) errs.push(`${w}: 至少 5 個 spots`);
      (s.spots || []).forEach((sp, j) => {
        if (!PROPS.includes(sp.prop)) errs.push(`${w} spot${j + 1}: prop 必須是 ${PROPS.join("/")}`);
        if (!sp.label || !sp.look || typeof sp.issue !== "boolean" || !sp.why) errs.push(`${w} spot${j + 1}: 需 label、look、issue(boolean)、why`);
        if (sp.issue && sp.ref && !pl.covers.includes(sp.ref)) errs.push(`${w} spot${j + 1}: ref ${sp.ref} 不屬於本單元`);
      });
      if (!(s.spots || []).some((sp) => sp.issue) || !(s.spots || []).some((sp) => !sp.issue)) errs.push(`${w}: spots 需同時有 issue:true 與 issue:false`);
      checkLevels(w, s, (s.spots || []).length);
    } else errs.push(`${w}: 不支援的 type`);
  });
  if (types.size < 3) errs.push(`${W}: 至少要用 3 種不同題型（目前 ${[...types].join(",")}）`);
  for (const r of pl.covers) if (!(p.steps || []).some((s) => (s.refs || []).includes(r))) errs.push(`${W}: 要求事項 ${r}（${A.reqs[r]}）沒有任何題目測到`);
  const txt = JSON.stringify(p);
  const bad = (txt.match(/A\.\d(?:\.\d+)+|(?<![\d.A])\b(?:[4-9]|10)\.\d(?:\.\d)?\b/g) || []).filter((r) => /^A\./.test(r) && !A.reqs[r]);
  if (bad.length) errs.push(`${W}: 文字中出現不存在的控制措施編號 ${[...new Set(bad)].join("、")}`);
}

if (!only.length) {
  const missing = Object.keys(A.reqs).filter((r) => !tested[r]);
  if (missing.length) errs.push(`未被任何題目測到的要求事項：${missing.join("、")}`);
}
for (const p of plan.map((pl) => byId[pl.id]).filter(Boolean))
  console.log(`${p.id} ${p.steps.length} 題｜題型 ${[...new Set(p.steps.map((s) => s.type))].join(",")}｜涵蓋 ${new Set(p.steps.flatMap((s) => s.refs)).size} 項`);
warns.forEach((w) => console.log("WARN " + w));
if (errs.length) { errs.forEach((e) => console.log("ERROR " + e)); process.exit(1); }
console.log(`OK：${plan.length} 個單元通過檢查` + (only.length ? "" : `，${Object.keys(tested).length}/${Object.keys(A.reqs).length} 項要求事項皆有題目涵蓋`));
