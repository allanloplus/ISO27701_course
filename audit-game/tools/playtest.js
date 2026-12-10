// 自動試玩測試：node audit-game/tools/playtest.js <截圖資料夾> [best|worst] [P01 P02 ...]
// 以 file:// 開啟遊戲，自動作答每個流程面，檢查 JS 錯誤與判定結果。
const path = require("path");
const { chromium } = require("playwright");
const URL = "file://" + path.resolve(__dirname, "..", "index.html");
const OUT = process.argv[2] || ".", MODE = process.argv[3] || "best", ONLY = process.argv.slice(4);
const RANK = { ok: 0, ofi: 1, obs: 2, minor: 3, major: 4 };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/ERR_FILE_NOT_FOUND/.test(m.text())) errors.push(m.text()); });
  await page.goto(URL); await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/title.png` });
  if (process.env.AUD) await page.click(`#pickAud .pcard[data-k="${process.env.AUD}"]`);
  if (process.env.CHAR) await page.click(`#pickChar .pcard[data-k="${process.env.CHAR}"]`);
  await page.screenshot({ path: `${OUT}/title.png`, fullPage: true });
  await page.fill("#pn", "王小明"); await page.click("#go"); await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/map0.png` });
  const procs = await page.evaluate(() => Game.PROCS.filter((p) => p.ready).map((p) => p.id));
  for (const id of procs.filter((x) => !ONLY.length || ONLY.includes(x))) {
    await page.evaluate((id) => { Game.play(Game.PROCS.find((p) => p.id === id)); }, id);
    let shot = false, guard = 0;
    while (!(await page.$(".stamp")) && guard++ < 400) {
      if (await page.$("#next")) { await page.click("#next"); continue; }
      if (await page.$("#bubble .more")) { await page.click("#bubble"); await page.click("#bubble").catch(() => {}); await page.waitForTimeout(30); continue; }
      const s = await page.evaluate(() => Game.cur);
      if (!s || !(await page.$("#askArale")) || (await page.$("#panel .opt:disabled, #askArale:disabled"))) { await page.waitForTimeout(60); continue; }
      if (!shot && s.type !== "choice") { await page.click("#askArale"); await page.waitForTimeout(200); }
      const best = MODE === "best";
      if (s.type === "choice") {
        const texts = await page.$$eval("#panel .opt span:last-child", (els) => els.map((e) => e.textContent));
        const pool = (await page.$("#panel h3")) && (await page.$eval("#panel h3", (e) => e.textContent)).includes("追問") ? s.options.find((o) => o.followup && texts.includes(o.followup.options[0].text)).followup.options : s.options;
        const score = (o) => (o.followup ? Math[best ? "min" : "max"](...o.followup.options.map((x) => RANK[x.grade])) : RANK[o.grade]);
        const pick = pool.slice().sort((a, b) => (best ? score(a) - score(b) : score(b) - score(a)))[0];
        await page.click(`#panel .opt >> nth=${texts.indexOf(pick.text)}`);
      } else if (s.type === "multi") {
        const texts = await page.$$eval("#panel .opt span:last-child", (els) => els.map((e) => e.textContent));
        for (const it of s.items) if (it.correct === best) await page.click(`#panel .opt >> nth=${texts.indexOf(it.text)}`);
        await page.click("#submit");
      } else if (s.type === "match") {
        for (let k = 0; k < s.items.length; k++) {
          const it = s.items[k];
          const b = best ? it.bucket : s.buckets.find((x) => x.id !== it.bucket).id;
          await page.click(`#pool .item[data-i="${k}"]`);
          await page.click(`.bucket[data-b="${b}"]`);
        }
        await page.click("#submit");
      } else if (s.type === "order") {
        if (best) for (let pass = 0; pass < s.items.length; pass++) for (let k = 0; k < s.items.length - 1; k++) {
          const cur = await page.$$eval(".orow span", (els) => els.map((e) => e.textContent));
          if (s.items.indexOf(cur[k]) > s.items.indexOf(cur[k + 1])) await page.click(`.orow >> nth=${k} >> button[data-d="1"]`);
        }
        await page.click("#submit");
      } else if (s.type === "scene") {
        for (let i = 0; i < s.spots.length; i++) {
          await page.dispatchEvent(`.spot[data-i="${i}"]`, "click");
          await page.click(`#look button[data-v="${(best ? s.spots[i].issue : !s.spots[i].issue) ? 1 : 0}"]`);
        }
        if (!shot) await page.screenshot({ path: `${OUT}/${id}_scene.png` });
        await page.click("#submit");
      }
      if (!shot) { shot = true; await page.screenshot({ path: `${OUT}/${id}_play.png` }); }
      await page.waitForTimeout(40);
    }
    const v = await page.$eval(".stamp", (e) => e.textContent).catch(() => "（未完成）");
    const n = await page.evaluate((id) => (Game.state().results[id] || { findings: [] }).findings.length, id);
    console.log(id, MODE, "→", v, `發現 ${n} 項`);
    await page.screenshot({ path: `${OUT}/${id}_result.png`, fullPage: true });
  }
  await page.click("#navMap"); await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}/map1.png` });
  await page.click("#navCov"); await page.waitForTimeout(200); await page.screenshot({ path: `${OUT}/coverage.png` });
  await page.click("#navAll"); await page.waitForTimeout(200); await page.screenshot({ path: `${OUT}/final.png`, fullPage: true });
  const m = await browser.newPage({ viewport: { width: 390, height: 844 } });
  m.on("pageerror", (e) => errors.push("mobile: " + e.message));
  await m.goto(URL); await m.click("#go"); await m.waitForTimeout(200);
  await m.evaluate(() => { Game.play(Game.PROCS.find((p) => p.ready)); }); await m.waitForTimeout(700);
  await m.screenshot({ path: `${OUT}/mobile.png` });
  console.log(errors.length ? "ERRORS:\n" + [...new Set(errors)].join("\n") : "no JS errors");
  await browser.close();
})();
