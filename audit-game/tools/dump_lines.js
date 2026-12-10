// 列出遊戲中所有要配音的台詞（JSON：[{who,text,key}]），供 build_voice.py 使用
const fs = require("fs"), path = require("path"), vm = require("vm");
const DIR = path.resolve(__dirname, "..", "js", "data");
const sb = {}; sb.window = sb; vm.createContext(sb);
for (const f of ["core.js", ...fs.readdirSync(DIR).filter((f) => /^p\d\d\.js$/.test(f)).sort()]) vm.runInContext(fs.readFileSync(path.join(DIR, f), "utf8"), sb);
const vkey = (who, text) => { let h = 2166136261; const s = who + "|" + text; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const out = new Map();
const add = (who, text) => text && out.set(vkey(who, text), { who, text, key: vkey(who, text) });
const opts = (os) => os.forEach((o) => { if (o.followup) { add("allan", o.followup.ask); opts(o.followup.options); } else add("allan", o.reply); });
for (const p of sb.AUDIT.processes) {
  [...p.intro, ...(p.outro || [])].forEach((l) => add(l.who, l.text));
  for (const s of p.steps) { add("allan", s.ask); add("arale", s.hint); if (s.options) opts(s.options); }
}
// 引擎內建台詞
["很好，這部分我沒有問題。", "符合要求。我另外提一個建議給你們參考。", "目前還不到不符合，不過我會列為觀察項目，下次稽核再追蹤。", "這裡有落差，我會開立一項次要缺失。", "這個問題比較嚴重，我必須開立重大缺失。", "這個流程面我看到這裡，來整理一下稽核發現。"].forEach((t) => add("allan", t));
["太強了吧！全部過關，Allan 老師都挑不出毛病！", "過關！建議項目記下來，下次就更完美了。", "還行還行，觀察項目要趕快補強，不然下次會變缺失喔。", "哎呀，被開缺失了。沒關係，照矯正方向補起來就好！", "嗚…重大缺失。先看報告找出根本原因，再挑戰一次吧！"].forEach((t) => add("arale", t));
console.log(JSON.stringify([...out.values()]));
