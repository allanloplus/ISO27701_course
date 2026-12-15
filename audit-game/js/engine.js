// ISO/IEC 27701 稽核模擬遊戲：引擎（畫面、互動題型、判定、報告）
(function () {
  const A = window.AUDIT, G = A.grades, view = document.getElementById("view");
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ORDER = ["ok", "ofi", "obs", "minor", "major"];
  const worse = (a, b) => (G[a].rank >= G[b].rank ? a : b);
  const chip = (g) => (g ? `<span class="chip g-${g}">${G[g].label}</span>` : `<span class="chip g-none">尚未稽核</span>`);
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- 存檔 ----------
  const KEY = "iso27701-audit-game";
  let S = { player: {}, results: {}, sound: true, at: "meeting" };
  try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  // 嵌入模式（例如放在 Google 協作平台的框架裡）：瀏覽器可能擋住列印、下載與確認視窗
  const INFRAME = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  const b64 = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o))));
  const stateURL = (view) => location.href.split("#")[0] + "#s=" + b64(S) + (view ? "&v=" + view : "");
  // 從「在新視窗開啟」帶過來的進度（網址 #s=...&v=...）
  let bootView = null;
  try {
    const m = /^#s=([^&]+)(?:&v=(\w+))?/.exec(location.hash);
    if (m) { S = Object.assign(S, JSON.parse(decodeURIComponent(escape(atob(m[1]))))); bootView = m[2] || "map"; save(); history.replaceState(null, "", location.href.split("#")[0]); }
  } catch (e) {}
  const embedTip = (view) => INFRAME ? `<div class="embedtip">📌 目前是嵌入模式（例如 Google 協作平台）。如果按了列印或下載沒有反應，請按 <a href="#" class="openTop" data-v="${view}">↗ 在新視窗開啟這份報告</a>，再列印或下載。</div>` : "";
  document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("a.openTop"); if (a) { a.href = stateURL(a.dataset.v); a.target = "_blank"; a.rel = "noopener"; } }, true);

  // 受稽人員（玩家）與三位稽核員
  const CHARS = { fa: { name: "阿發", tag: "資安／IT 工程師（男）" }, hua: { name: "阿花", tag: "資安／IT 工程師（女）" } };
  const AUDITORS = {
    nice: { name: "好先生", style: "親切寬鬆", rate: 1.07, minors: 4, desc: "笑咪咪、好溝通，願意聽你補充說明。觀察項目多半只當建議提醒，但該開的缺失還是會開。" },
    fair: { name: "公正阿直", style: "標準公正", rate: 0.97, minors: 3, desc: "一板一眼，完全照標準與證據判定，不多不少。想知道最標準的判定就選他。" },
    devil: { name: "大魔王", style: "從嚴認定", rate: 0.9, minors: 2, desc: "眼神銳利、追問到底。證據薄弱的觀察項目會直接開成次要缺失，累計 2 項次要就升級重大。" },
  };
  if (!CHARS[S.player.char]) S.player.char = "fa";
  if (!AUDITORS[S.auditor]) S.auditor = "fair";
  const ME = () => CHARS[S.player.char];
  const AUD = (id) => AUDITORS[id || S.auditor] || AUDITORS.fair;
  // 稽核員風格對等級的調整（公正阿直不調整）
  function styled(grade) { if (S.auditor === "nice" && grade === "obs") return "ofi"; if (S.auditor === "devil" && grade === "obs") return "minor"; return grade; }

  // 各流程面的題目按需載入（進入該辦公室時才下載），開始畫面只需要目錄
  const PROCS = A.plan.map((pl) => Object.assign({ ready: true }, pl));
  const addScript = (src) => new Promise((res, rej) => { const el = document.createElement("script"); el.src = src; el.onload = res; el.onerror = rej; document.head.appendChild(el); });
  async function loadProc(p) {
    if (p.steps) return p;
    let d = A.processes.find((x) => x.id === p.id);
    if (!d) { await addScript("js/data/" + p.id.toLowerCase() + ".js"); d = A.processes.find((x) => x.id === p.id); }
    if (!d) throw new Error("no data");
    return Object.assign(p, d);
  }
  // 報告簽章用的內嵌頭像較大，延後到背景載入
  setTimeout(() => { if (!A.faces) addScript("js/data/cast.js").catch(() => {}); }, 2500);
  const LIC = window.COURSE_LICENSE && window.COURSE_LICENSE.company ? window.COURSE_LICENSE : null;
  const CREDIT = "教材規劃製作：Allan Lo顧問（http://www.123hi.org）｜Copyright © 2026 Allan Lo. All rights reserved.";

  // ---------- 語音（有預先產生的語音檔才播放） ----------
  const VOICE = A.voice || {};
  // Allan 顧問（coach）的台詞：預設用 Allan 本人聲音（assets/voice_allan），可切回系統語音（雲哲，assets/voice）；網址 ?v=yunjhe 直接用雲哲
  const VOICE_ALLAN = A.voiceAllan || {};
  const HAS_ALLAN = Object.keys(VOICE_ALLAN).length > 0;
  const qv = new URLSearchParams(location.search).get("v");
  if (qv === "yunjhe" || qv === "allan") S.coachVoice = qv;
  const vkey = (who, text) => { let h = 2166136261; const s = who + "|" + text; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const audio = new Audio();
  function speak(who, text) {
    audio.pause(); audio.onended = null;
    const k = vkey(who, text), mine = who === "coach" && S.coachVoice !== "yunjhe" && VOICE_ALLAN[k];
    const f = mine || VOICE[k];
    if (!S.sound || !f) return;
    audio.src = (mine ? "assets/voice_allan/" : "assets/voice/") + f;
    audio.preservesPitch = false; audio.playbackRate = who === "allan" ? AUD().rate : 1;  // who=allan 代表稽核員的台詞
    audio.play().catch(() => {});
  }
  // 等目前這句講完再接著講（用於稽核員回應之後的顧問講評）
  function speakAfter(who, text) {
    if (!S.sound || !VOICE[vkey(who, text)]) return;
    if (audio.paused || audio.ended) return speak(who, text);
    audio.onended = () => speak(who, text);
  }
  function setSound() { $("#navSnd").textContent = S.sound ? "🔊" : "🔇"; if (!S.sound) audio.pause(); }
  function setCoachVoice() {
    const b = $("#navVoice");
    if (!b) return;
    b.hidden = !HAS_ALLAN;
    const yj = S.coachVoice === "yunjhe";
    b.textContent = yj ? "🎙️ Allan：系統語音 ⇄" : "🎙️ Allan：本人聲音 ⇄";
    b.title = yj ? "目前 Allan 顧問用系統語音（雲哲），按一下換成 Allan 本人聲音" : "目前 Allan 顧問用本人聲音，按一下換成系統語音（雲哲）";
  }

  // ---------- 判定 ----------
  function levelFor(levels, errors) { let g = "ok"; for (const k of ["ofi", "obs", "minor", "major"]) if (levels[k] != null && errors >= levels[k]) g = k; return g; }
  const FOLLOW = {
    major: "須於驗證機構規定期限內完成原因分析與矯正措施，並經稽核員確認有效（必要時現場複查）後，始得推薦發證。",
    minor: "須提出原因分析與矯正措施計畫，經稽核員審查接受；執行成效於下次稽核確認。",
    obs: "不需提出矯正措施，但建議評估並處理；下次稽核將追蹤是否演變為不符合。",
    ofi: "供組織參考，自行評估是否採納。",
    ok: "本流程面符合稽核準則，請持續維持。",
  };
  function conclude(st) {
    let verdict = "ok";
    st.findings.forEach((f) => (verdict = worse(verdict, f.grade)));
    const minors = st.findings.filter((f) => f.grade === "minor").length;
    const escalated = verdict === "minor" && minors >= AUD().minors;
    if (escalated) verdict = "major";
    const r = { id: st.p.id, verdict, escalated, findings: st.findings, reqs: st.reqs, hints: st.hints, auditor: S.auditor, date: new Date().toISOString().slice(0, 10) };
    S.results[st.p.id] = r; save();
    return r;
  }
  const counts = (fs) => ORDER.slice(1).reverse().map((g) => [g, fs.filter((f) => f.grade === g).length]);

  // ---------- 報告 ----------
  function metaRows(rows) { return `<table class="meta">${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`; }
  function who() { return esc(ME().name + (S.player.name ? `／${S.player.name}` : "") + (S.player.org ? `（${S.player.org}）` : "")); }
  // 報告簽章欄：以稽核員圖像代替簽章
  const seal = (ids) => ids.map((id) => `<span class="seal"><img src="${(A.faces || {})[id] || `assets/img/${id}_face.webp`}" alt="稽核員 ${esc(AUD(id).name)}"><b>${esc(AUD(id).name)}</b></span>`).join("");
  const audLine = (r) => `${esc(AUD(r && r.auditor).name)}（主導稽核員｜${esc(AUD(r && r.auditor).style)}）`;
  function reportHTML(p, r) {
    const reqRows = p.covers.map((c) => `<tr><td class="c">${c}</td><td>${esc(A.reqs[c])}</td><td>${chip(r.reqs[c] || "ok")}</td></tr>`).join("");
    const fRows = r.findings.map((f, i) => `<tr><td>${i + 1}</td><td>${chip(f.grade)}</td><td class="c">${esc(f.ref)}<br><small>${esc(A.reqs[f.ref] || "")}</small></td><td>${esc(f.statement)}</td><td>${esc(f.fix || "")}</td></tr>`).join("");
    return `<div class="report">
      <h2>流程面稽核結果報告｜${p.id} ${esc(p.name)}</h2>
      <div class="muted" style="font-size:13px">${esc(A.company.audit)}（模擬演練）</div>
      ${metaRows([["受稽組織", esc(A.company.name), "受稽單位", esc(p.dept)], ["稽核準則", "ISO/IEC 27701:2025", "稽核日期", r.date], ["稽核員", audLine(r), "受稽代表", who()], ["陪同顧問", "Allan Lo", "AI 小助理", "阿拉蕾"]].concat(LIC ? [["授權單位", esc(LIC.company + (LIC.dept ? " " + LIC.dept : "")), "授權編號", esc(LIC.no || "")]] : []))}
      <h3>一、流程面判定</h3>
      <p style="margin:.3em 0">判定結果：${chip(r.verdict)}　${counts(r.findings).map(([g, n]) => `${G[g].label} ${n} 項`).join("、")}</p>
      ${r.escalated ? `<p style="margin:.3em 0">※ 本流程面累計 ${AUD(r.auditor).minors} 項以上次要缺失，顯示管理機制有系統性失效，判定升級為重大缺失。</p>` : ""}
      <p style="margin:.3em 0">後續要求：${FOLLOW[r.verdict]}</p>
      <h3>二、稽核發現</h3>
      ${r.findings.length ? `<div class="tblwrap"><table><tr><th>#</th><th>等級</th><th>條款</th><th>稽核發現（事實與證據）</th><th>矯正方向</th></tr>${fRows}</table></div>` : "<p>本流程面查核之要求事項均符合，無稽核發現。</p>"}
      <h3>三、稽核範圍與各要求事項結果</h3>
      <div class="tblwrap"><table class="cov"><tr><th>編號</th><th>要求事項</th><th>結果</th></tr>${reqRows}</table></div>
      <div class="sign"><div class="sealrow">受稽代表：<span class="seal me"><img src="${(A.faces || {})[S.player.char] || `assets/img/${S.player.char}_face.webp`}" alt="受稽代表 ${esc(ME().name)}"><b>${who()}</b></span></div><div class="sealrow">稽核員：${seal([AUDITORS[r.auditor] ? r.auditor : S.auditor])}</div></div>
      <div class="foot">${LIC ? esc(licenseText()) + "<br>" : ""}本報告為稽核模擬遊戲之演練結果，非正式驗證稽核報告。<br>${CREDIT}</div>
    </div>`;
  }
  function overall() {
    const done = PROCS.filter((p) => S.results[p.id]);
    const fs = done.flatMap((p) => S.results[p.id].findings.map((f) => Object.assign({ pid: p.id }, f)));
    const majors = done.filter((p) => S.results[p.id].verdict === "major").length;
    const minors = fs.filter((f) => f.grade === "minor").length;
    let rec, cls;
    if (done.length < PROCS.length) { rec = `尚有 ${PROCS.length - done.length} 個流程面未稽核，無法作成結論。`; cls = "none"; }
    else if (majors) { rec = "不推薦發證：存在重大缺失，須完成矯正並經確認有效後，再行評估。"; cls = "major"; }
    else if (minors) { rec = "有條件推薦發證：次要缺失之矯正措施計畫經稽核員審查接受後，推薦發證。"; cls = "minor"; }
    else { rec = "推薦發證：隱私資訊管理系統符合 ISO/IEC 27701:2025 要求並有效運作。"; cls = "ok"; }
    return { done, fs, rec, cls };
  }
  function finalHTML() {
    const o = overall();
    const rows = PROCS.map((p) => { const r = S.results[p.id]; return `<tr><td class="c">${p.id}</td><td>${esc(p.name)}<br><small>${esc(p.dept)}</small></td><td>${chip(r && r.verdict)}</td><td>${r ? counts(r.findings).filter((x) => x[1]).map(([g, n]) => `${G[g].label} ${n}`).join("、") || "—" : ""}</td><td>${r ? r.date : ""}</td></tr>`; }).join("");
    const fRows = o.fs.filter((f) => f.grade === "major" || f.grade === "minor").map((f, i) => `<tr><td>${i + 1}</td><td class="c">${f.pid}</td><td>${chip(f.grade)}</td><td class="c">${esc(f.ref)}</td><td>${esc(f.statement)}</td></tr>`).join("");
    return `<div class="report">
      <h2>稽核總結報告</h2>
      <div class="muted" style="font-size:13px">${esc(A.company.audit)}（模擬演練）</div>
      ${metaRows([["受稽組織", esc(A.company.name), "稽核準則", "ISO/IEC 27701:2025"], ["稽核員", [...new Set(o.done.map((p) => AUD(S.results[p.id].auditor).name))].join("、") || esc(AUD().name), "受稽代表", who()], ["陪同顧問", "Allan Lo", "AI 小助理", "阿拉蕾"]])}
      <h3>一、稽核結論</h3>
      <p style="margin:.3em 0"><span class="chip g-${o.cls}">${o.cls === "none" ? "未完成" : o.cls === "ok" ? "推薦發證" : o.cls === "minor" ? "有條件推薦" : "不推薦發證"}</span>　${o.rec}</p>
      <p style="margin:.3em 0">已稽核 ${o.done.length} / ${PROCS.length} 個流程面；${counts(o.fs).map(([g, n]) => `${G[g].label} ${n} 項`).join("、")}。</p>
      <h3>二、各流程面結果</h3>
      <div class="tblwrap"><table><tr><th>編號</th><th>流程面</th><th>判定</th><th>發現統計</th><th>日期</th></tr>${rows}</table></div>
      <h3>三、不符合事項彙總（重大與次要缺失）</h3>
      ${fRows ? `<div class="tblwrap"><table><tr><th>#</th><th>流程</th><th>等級</th><th>條款</th><th>稽核發現</th></tr>${fRows}</table></div>` : "<p>無。</p>"}
      <div class="sign"><div class="sealrow">受稽代表：<span class="seal me"><img src="${(A.faces || {})[S.player.char] || `assets/img/${S.player.char}_face.webp`}" alt="受稽代表 ${esc(ME().name)}"><b>${who()}</b></span></div><div class="sealrow">稽核員：${seal(o.done.length ? [...new Set(o.done.map((p) => (AUDITORS[S.results[p.id].auditor] ? S.results[p.id].auditor : "fair")))] : [S.auditor])}</div></div>
      <div class="foot">${LIC ? esc(licenseText()) + "<br>" : ""}本報告為稽核模擬遊戲之演練結果，非正式驗證稽核報告。<br>${CREDIT}</div>
    </div>`;
  }
  function printReport(html) { $("#printArea").innerHTML = html; setTimeout(() => window.print(), 150); }
  function downloadReport(html, name) {
    const css = "body{font-family:'Microsoft JhengHei','PingFang TC',sans-serif;color:#1b2340;max-width:900px;margin:20px auto;padding:0 16px;line-height:1.6}h2{color:#1e2761;margin:0}h3{color:#1e2761;border-bottom:2px solid #e3e8f3}table{border-collapse:collapse;width:100%;font-size:14px}th,td{border:1px solid #d5dbea;padding:6px 8px;vertical-align:top;text-align:left}th,.meta td:nth-child(odd){background:#eef1f8}.chip{display:inline-block;border-radius:99px;padding:2px 10px;font-size:13px;font-weight:800;color:#fff}.g-ok{background:#1f9d55}.g-ofi{background:#2b7bd7}.g-obs{background:#c98a00}.g-minor{background:#e2681c}.g-major{background:#c8323c}.g-none{background:#8f9bb3}.sign{display:flex;justify-content:space-between;margin-top:16px}.sign{align-items:flex-end}.sealrow{display:flex;align-items:flex-end;gap:10px}.seal{display:inline-flex;flex-direction:column;align-items:center;gap:2px}.seal img{width:84px;height:84px;border-radius:50%;object-fit:cover;border:3px double #c8323c}.seal.me img{border-color:#1f7a46}.foot,.muted{font-size:12px;color:#5b6478}.foot{text-align:center;margin-top:12px}";
    const blob = new Blob([`<!doctype html><html lang="zh-Hant-TW"><meta charset="utf-8"><title>${esc(name)}</title><style>${css}</style>${html}</html>`], { type: "text/html" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name + ".html"; document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- 授權 ----------
  function licenseText() {
    if (!LIC) return "";
    const period = LIC.start || LIC.end ? `，授權期間 ${LIC.start || ""}${LIC.end ? " ～ " + LIC.end : " 起"}` : "";
    return `本教材經授權供「${LIC.company + (LIC.dept ? " " + LIC.dept : "")}」${LIC.note || "內部教育訓練使用"}${LIC.no ? `（授權編號 ${LIC.no}${period}）` : ""}。未經授權，請勿轉載、複製或對外公開。`;
  }
  function chrome() {
    if (INFRAME) { const d = document.createElement("div"); d.className = "embedbar"; d.innerHTML = '嵌入模式：列印、下載若沒有反應，請 <a href="#" class="openTop" data-v="map">↗ 在新視窗開啟（保留目前進度）</a>'; document.body.prepend(d); }
    $("#credit").innerHTML = (LIC ? `<div style="font-weight:700;color:var(--ink)">${esc(licenseText())}</div>` : "") + `教材規劃製作：Allan Lo顧問（<a href="http://www.123hi.org" target="_blank" rel="noopener">http://www.123hi.org</a>）｜2026年12月<br>Copyright © 2026 Allan Lo. All rights reserved.`;
    if (!LIC) return;
    const b = $("#licBadge"); b.hidden = false; b.textContent = "授權：" + LIC.company; b.title = licenseText();
    const w = [], today = new Date().toISOString().slice(0, 10), host = location.hostname;
    if (LIC.end && today > LIC.end) w.push(`本教材授權已於 ${LIC.end} 到期，請洽 Allan Lo顧問（www.123hi.org）續約。`);
    if (LIC.domains && LIC.domains.length && host && !/^(localhost|127\.|\[::1\])/.test(host) && !LIC.domains.some((d) => host === d || host.endsWith("." + d))) w.push(`此網站（${host}）不在授權網域內，請洽 Allan Lo顧問（www.123hi.org）。`);
    if (w.length) { const d = document.createElement("div"); d.className = "lic-warn"; d.textContent = w.join(" "); document.body.prepend(d); }
  }

  // ---------- 開始畫面 ----------
  function showTitle() {
    audio.pause();
    const any = Object.keys(S.results).length;
    view.innerHTML = `<section class="title">
      <div>
        <span class="chip g-ofi">ISO/IEC 27701:2025 現場稽核模擬</span>
        <h1>稽核員來了！<br><span>你準備好了嗎？</span></h1>
        <p>你是 <b>${esc(A.company.name)}</b> 的受稽代表。稽核員會走進 13 個辦公室現場，逐一稽核每個流程面；顧問 <b>Allan</b> 陪你應戰、事後講評，AI 小助理 <b>阿拉蕾</b> 在旁邊幫腔給提示。你怎麼回答、拿出什麼證據，就決定稽核結果。</p>
        <p class="muted" style="font-size:14px">${esc(A.company.about)}</p>
        <h3 class="pickh">① 選擇你的角色（受稽人員）</h3>
        <div class="pick" id="pickChar">${Object.entries(CHARS).map(([k, c]) => `<button class="pcard ${S.player.char === k ? "on" : ""}" data-k="${k}" aria-pressed="${S.player.char === k}"><img src="assets/img/${k}_full.webp" alt="${c.name}"><b>${c.name}</b><small>${c.tag}</small></button>`).join("")}</div>
        <h3 class="pickh">② 選擇稽核員</h3>
        <div class="pick" id="pickAud">${Object.entries(AUDITORS).map(([k, c]) => `<button class="pcard ${S.auditor === k ? "on" : ""}" data-k="${k}" aria-pressed="${S.auditor === k}"><img src="assets/img/${k}_full.webp" alt="${c.name}"><b>${c.name}</b><small>${c.style}</small><span>${c.desc}</span></button>`).join("")}</div>
        <div class="form">
          <label>你的姓名（選填）<input id="pn" maxlength="20" value="${esc(S.player.name || "")}" placeholder="顯示在稽核報告上"></label>
          <label>公司／單位（選填）<input id="po" maxlength="40" value="${esc(S.player.org || "")}" placeholder="顯示在稽核報告上"></label>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn warm" id="go">▶ ${any ? "繼續稽核" : "開始接受稽核"}</button>
          ${any ? '<button class="btn ghost" id="reset">重新開始（清除紀錄）</button>' : ""}
        </div>
      </div>
      <div class="card">
        <div class="cast">
          <figure><img src="assets/img/allan_smile.webp" alt="顧問 Allan">顧問 Allan（陪同講評）</figure>
          <figure class="arale"><img src="assets/img/arale_excited.webp" alt="AI 小助理阿拉蕾">AI 小助理 阿拉蕾</figure>
        </div>
        <h3 style="margin:14px 0 4px">稽核結果怎麼判？</h3>
        <div class="legend">
          <div>${chip("major")}<span>要求完全沒做、系統性失效，或對當事人權益有重大影響</span></div>
          <div>${chip("minor")}<span>有制度但執行有缺漏，單一或偶發的未符合</span></div>
          <div>${chip("obs")}<span>目前還算符合，但證據薄弱、可能演變成不符合</span></div>
          <div>${chip("ofi")}<span>符合要求，但有更好的作法</span></div>
          <div>${chip("ok")}<span>符合要求，而且拿得出客觀證據</span></div>
        </div>
        <p class="muted" style="font-size:13.5px;margin:.8em 0 0">每個流程面稽核結束會當場判定並產生結果報告。同一流程面累計多項次要缺失會升級為重大缺失（公正阿直 3 項、好先生 4 項、大魔王 2 項）。換稽核員後，之前的結果保留原稽核員的判定。</p>
      </div>
    </section>`;
    const pick = (sel, set) => $$(sel + " .pcard").forEach((b) => (b.onclick = () => { set(b.dataset.k); save(); $$(sel + " .pcard").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); }));
    pick("#pickChar", (k) => (S.player.char = k)); pick("#pickAud", (k) => (S.auditor = k));
    $("#go").onclick = () => { S.player.name = $("#pn").value.trim(); S.player.org = $("#po").value.trim(); save(); showMap(); };
    if (any) $("#reset").onclick = (e) => {  // 兩段式確認（不使用瀏覽器確認視窗，嵌入時也能用）
      const b = e.currentTarget;
      if (b.dataset.sure) { S.results = {}; S.at = "meeting"; save(); return showTitle(); }
      b.dataset.sure = "1"; b.textContent = "⚠ 再按一次，確定清除所有紀錄"; b.style.background = "var(--major)"; b.style.color = "#fff";
      setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = "重新開始（清除紀錄）"; b.style.background = ""; b.style.color = ""; } }, 5000);
    };
  }

  // ---------- 稽核地圖 ----------
  function showMap(msg) {
    audio.pause();
    const M = Scenes.MAP;
    const rooms = PROCS.map((p) => {
      const [x, y, w, h] = M[p.room], r = S.results[p.id], g = r && r.verdict;
      return `<g class="rm ${r ? "done" : ""}" data-id="${p.id}" tabindex="0" role="button" aria-label="${p.id} ${esc(p.name)}">
        <rect class="f" x="${x}" y="${y}" width="${w}" height="${h}" rx="12" ${g ? `style="stroke:${G[g].color}"` : ""}/>
        <text class="ic" x="${x + 14}" y="${y + 46}">${Scenes.ICON[p.room]}</text>
        <text class="n" x="${x + 60}" y="${y + 32}">${p.id}</text>
        <text class="d" x="${x + 60}" y="${y + 52}">${esc(p.dept.split("｜")[0])}</text>
        <text class="n" x="${x + 14}" y="${y + 84}" style="font-size:15px">${esc(p.name.length > 13 && w < 260 ? p.name.slice(0, 12) + "…" : p.name)}</text>
        <rect x="${x + 14}" y="${y + h - 40}" width="${g ? G[g].label.length * 15 + 20 : 80}" height="26" rx="13" fill="${g ? G[g].color : p.ready ? "#8f9bb3" : "#c5ccda"}"/>
        <text x="${x + 24}" y="${y + h - 22}" style="font-size:14px;font-weight:800;fill:#fff">${g ? G[g].label : p.ready ? "尚未稽核" : "準備中"}</text>
      </g>`;
    }).join("");
    const at = M[S.at] || M.meeting;
    const done = PROCS.filter((p) => S.results[p.id]).length;
    const fs = PROCS.flatMap((p) => (S.results[p.id] ? S.results[p.id].findings : []));
    view.innerHTML = `<div class="hud"><h2>🗺️ 稽核地圖｜${esc(A.company.short)}總部</h2><span class="muted">已稽核 ${done} / ${PROCS.length}</span></div>
      <p class="muted" style="margin:.2em 0 .6em">${msg || `目前稽核員：${AUD().name}（可回首頁更換）。點選一個辦公室，稽核員就會走過去開始稽核該流程面。` + "可以依任何順序進行，也可以重新稽核。"}</p>
      <div class="tally">${counts(fs).map(([g, n]) => `<span class="chip g-${g}">${G[g].label} ${n}</span>`).join("")}${done === PROCS.length ? ' <button class="btn warm" id="toFinal" style="padding:4px 14px">📑 看總結報告</button>' : ""}</div>
      <div class="mapwrap"><svg class="map" viewBox="0 0 1400 660">
        <rect width="1400" height="660" fill="#dfe6f3"/><rect x="20" y="205" width="1360" height="32" fill="#f3f5fa"/><rect x="20" y="425" width="1360" height="32" fill="#f3f5fa"/>
        <text x="1120" y="520" style="font:800 20px var(--font);fill:#8f9bb3">${esc(A.company.name)}</text><text x="1120" y="548" style="font:14px var(--font);fill:#8f9bb3">8F 辦公室平面圖</text>
        ${rooms}
        <g class="walker" id="walker" style="transform:translate(${at[0] + at[2] - 40}px,${at[1] + 40}px)"><g><circle r="22"/><text text-anchor="middle" y="8">🕵️</text></g></g>
      </svg></div>`;
    $$(".rm").forEach((el) => {
      const go = () => {
        const p = PROCS.find((x) => x.id === el.dataset.id);
        if (!p.ready) return;
        const [x, y, w] = M[p.room];
        const wk = $("#walker"); wk.firstElementChild.classList.add("step");
        wk.style.transform = `translate(${x + w - 40}px,${y + 40}px)`;
        S.at = p.room; save();
        setTimeout(() => play(p), 1050);
      };
      el.onclick = go; el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } };
    });
    if ($("#toFinal")) $("#toFinal").onclick = showFinal;
  }

  // ---------- 稽核現場 ----------
  let playToken = 0;
  async function play(p) {
    if (!p.steps) {
      view.innerHTML = `<div class="card" style="text-align:center;padding:40px">⏳ 正在前往 ${esc(p.dept)}…</div>`;
      try { await loadProc(p); } catch (e) { view.innerHTML = `<div class="card" style="text-align:center;padding:40px">題目載入失敗，請檢查網路後 <a href="#" onclick="location.reload();return false">重新整理</a>。</div>`; return; }
    }
    const my = ++playToken;
    const st = { p, findings: [], reqs: {}, hints: 0 };
    p.covers.forEach((c) => (st.reqs[c] = "ok"));
    view.innerHTML = `<div class="hud"><h2>${Scenes.ICON[p.room]} ${p.id} ${esc(p.name)}</h2><div class="dots" id="dots">${p.steps.map(() => "<i></i>").join("")}</div><span id="tally"></span><button class="btn ghost" id="quit" style="padding:5px 12px">離開</button></div>
      <div class="stage" id="stage">${Scenes.room(p.room)}
        <div class="scenecap">📍 ${esc(p.dept)}｜你的身分：${esc(p.role || "受稽代表")}</div>
        <div class="portrait" id="allan"><img src="assets/img/${S.auditor}_face.webp" alt="稽核員 ${AUD().name}"><span class="nm">稽核員 ${AUD().name}</span></div>
        <div class="mebox" id="me"><img src="assets/img/${S.player.char}_face.webp" alt="${ME().name}"><span class="nm">${ME().name}（你）</span></div>
        <div class="holo" id="arale"><img src="assets/img/arale_talk.webp" alt="AI 小助理 阿拉蕾"><span class="nm">阿拉蕾</span></div>
        <div class="bubble arale" id="hintb" hidden></div>
        <div class="bubble" id="bubble"></div>
      </div>
      <div class="panel card" id="panel"></div>`;
    $("#quit").onclick = () => { playToken++; showMap(); };
    window.scrollTo({ top: 0 });
    const alive = () => my === playToken;
    const panel = $("#panel");

    const face = (who, e) => { if (who === "arale") $("#arale img").src = `assets/img/arale_${e || "talk"}.webp`; };  // 稽核員頭像固定
    function talk(who, on) { $("#allan").classList.toggle("talk", on && who === "allan"); $("#arale").classList.toggle("talk", on && who === "arale"); $("#me").classList.toggle("talk", on && who === "me"); }
    let typing = null;
    function say(who, e, text, wait) {
      return new Promise((res) => {
        const b = $("#bubble"); if (!b) return res();
        if (who !== "me") face(who, e);
        talk(who, true); speak(who, text);
        const nm = who === "allan" ? "稽核員 " + AUD().name : who === "arale" ? "阿拉蕾" : ME().name + "（你）";
        b.innerHTML = `<b class="${who}">${nm}</b><span></span>${wait ? '<i class="more">▼ 點一下繼續</i>' : ""}`;
        const sp = $("span", b); let i = 0; clearInterval(typing);
        const finish = () => { clearInterval(typing); sp.textContent = text; };
        typing = setInterval(() => { i += 2; sp.textContent = text.slice(0, i); if (i >= text.length) finish(); }, 28);
        b.onclick = () => { if (sp.textContent.length < text.length) return finish(); if (wait) { b.onclick = null; res(); } };
        if (!wait) res();
      });
    }
    function hint(text) { const h = $("#hintb"); face("arale", "think"); talk("arale", true); speak("arale", text); h.hidden = false; h.innerHTML = `<b class="arale">阿拉蕾（小聲）</b>${esc(text)}`; h.onclick = () => (h.hidden = true); }
    function tally() { $("#tally").innerHTML = counts(st.findings).filter((x) => x[1]).map(([g, n]) => `<span class="chip g-${g}">${G[g].label} ${n}</span>`).join(" "); }
    function record(step, grade, ref, statement, fix, okRefs) {
      const base = grade; grade = styled(grade);
      if (grade !== base) statement += S.auditor === "devil" ? "（稽核員從嚴認定：證據不足以證明符合，開立次要缺失）" : "（稽核員從寬認定：列為建議項目提醒）";
      (step.refs || []).forEach((r) => { if (!okRefs || !okRefs.includes(r)) st.reqs[r] = worse(st.reqs[r], grade === "ok" ? "ok" : grade); });
      if (grade !== "ok") st.findings.push({ grade, ref, statement, fix });
      tally();
    }
    const REACT = { ok: ["wink", "thumb"], ofi: ["smile", "talk"], obs: ["think", "think"], minor: ["point", "surprised"], major: ["surprised", "sad"] };
    const GENERIC = { ok: "很好，這部分我沒有問題。", ofi: "符合要求。我另外提一個建議給你們參考。", obs: "目前還不到不符合，不過我會列為觀察項目，下次稽核再追蹤。", minor: "這裡有落差，我會開立一項次要缺失。", major: "這個問題比較嚴重，我必須開立重大缺失。" };
    function feedback(grade, reply, detail) {
      return new Promise((res) => {
        face("arale", REACT[grade][1]); $("#hintb").hidden = true;
        say("allan", REACT[grade][0], reply || GENERIC[grade]);
        if (pendingCoach) speakAfter("coach", pendingCoach);
        pendingCoach = null;
        const d = document.createElement("div"); d.className = "feedback " + grade;
        d.innerHTML = `<p>${chip(grade)}　<b>稽核員 ${esc(AUD().name)}：</b>${esc(reply || GENERIC[grade])}</p>${detail || ""}<div class="acts"><button class="btn" id="next">繼續 ▶</button></div>`;
        panel.appendChild(d); $$("button.opt,.item,.orow button,#submit,#askArale", panel).forEach((b) => b !== $("#next") && (b.disabled = true));
        d.scrollIntoView({ behavior: "smooth", block: "nearest" });
        $("#next").onclick = res;
      });
    }
    let pendingCoach = null;
    const coach = (fix) => (pendingCoach = fix, `<div class="coach"><img src="assets/img/allan_point.webp" alt=""><div><b>顧問 Allan 講評：</b>${esc(fix)}</div></div>`);
    const head = (s, extra, ask) => `<h3>${extra || "請回應稽核員"}</h3><div class="askline"><b>🕵️ 稽核員 ${esc(AUD().name)}：</b>${esc(ask || s.ask)}</div>${s.context ? `<div class="ctx">📌 ${esc(s.context)}</div>` : ""}${s.exhibit && s.mode !== "doc" ? exhibit(s.exhibit) : ""}`;
    const exhibit = (x) => `<div class="exhibit"><div class="t">📄 ${esc(x.title)}</div>${x.lines.map((l) => `<div class="l">${esc(l)}</div>`).join("")}</div>`;
    const foot = (submit) => `<div class="acts">${submit ? `<button class="btn" id="submit" disabled>${submit}</button>` : ""}<button class="btn ghost" id="askArale">💡 問阿拉蕾</button></div>`;
    const bindHint = (s) => ($("#askArale").onclick = () => { st.hints++; hint(s.hint); });
    const wrongList = (arr) => (arr.length ? `（未正確判斷：${arr.join("；")}）` : "");
    function countResult(s, wrongTexts, wrongRefs) {
      const g0 = levelFor(s.levels, wrongTexts.length), g = styled(g0);
      const refs = wrongRefs.filter((r) => s.refs.includes(r));
      const hit = refs.length ? refs : s.refs;
      if (g === "ok") record(s, "ok");
      else record(s, g0, hit[0], (s.findings[g0] || "") + wrongList(wrongTexts), s.fix, s.refs.filter((r) => !hit.includes(r)));
      s._g0 = g0;
      return g;
    }

    // --- 題型：單選（含追問） ---
    function doChoice(s) {
      return new Promise((res) => {
        const render = (q, deep) => {
          const opts = shuffle(q.options);
          panel.innerHTML = head(s, deep ? "稽核員追問，請回應" : null, q.ask) + `<div class="opts">${opts.map((o, i) => `<button class="opt" data-i="${i}"><span class="k">${"ABCD"[i]}</span><span>${esc(o.text)}</span></button>`).join("")}</div>` + foot();
          bindHint(s);
          $$(".opt", panel).forEach((b) => (b.onclick = async () => {
            const o = opts[+b.dataset.i]; b.classList.add("sel"); $$(".opt", panel).forEach((x) => (x.disabled = true));
            if (o.followup) { await say("me", null, o.text); await sleep(500); if (!alive()) return; await say("allan", "think", o.followup.ask); render(o.followup, true); return; }
            record(s, o.grade, o.ref || s.refs[0], o.finding, o.fix, s.refs.filter((r) => r !== (o.ref || s.refs[0])));
            await feedback(styled(o.grade), o.reply, o.grade !== "ok" ? `<p><b>稽核發現：</b>${esc(o.finding)}</p>${coach(o.fix)}` : "");
            res();
          }));
        };
        render(s, false);
      });
    }
    // --- 題型：複選／文件找碴 ---
    function doMulti(s) {
      return new Promise((res) => {
        const items = s.mode === "doc" ? s.items : shuffle(s.items);
        panel.innerHTML = head(s, s.mode === "doc" ? "文件找碴：點選有問題的地方（可複選）" : "勾選所有符合的項目（可複選）") +
          (s.mode === "doc" && s.exhibit ? `<div class="exhibit"><div class="t">📄 ${esc(s.exhibit.title)}</div>${s.exhibit.lines.map((l) => `<div class="l">${esc(l)}</div>`).join("")}</div>` : "") +
          `<div class="opts">${items.map((it, i) => `<button class="opt" data-i="${i}" aria-pressed="false"><span class="k">☐</span><span>${esc(it.text)}</span></button>`).join("")}</div>` + foot("送出判斷");
        bindHint(s); $("#submit").disabled = false;
        $$(".opt", panel).forEach((b) => (b.onclick = () => { const on = b.classList.toggle("sel"); b.setAttribute("aria-pressed", on); $(".k", b).textContent = on ? "☑" : "☐"; }));
        $("#submit").onclick = async () => {
          const wrong = [], wrefs = [];
          $$(".opt", panel).forEach((b) => { const it = items[+b.dataset.i], sel = b.classList.contains("sel"), ok = sel === it.correct;
            b.classList.add(ok ? "right" : "wrong"); $("span:last-child", b).insertAdjacentHTML("beforeend", `<span class="why">${ok ? "✔" : "✘"} ${it.correct ? "應勾選" : "不應勾選"}：${esc(it.why)}</span>`);
            if (!ok) { wrong.push(it.text); if (it.ref) wrefs.push(it.ref); } });
          const g = countResult(s, wrong, wrefs);
          await feedback(g, null, g !== "ok" ? `<p><b>稽核發現：</b>${esc(s.findings[s._g0])}</p>${coach(s.fix)}` : ""); res();
        };
      });
    }
    // --- 題型：拖拉配對 ---
    function doMatch(s) {
      return new Promise((res) => {
        const items = shuffle(s.items.map((it, i) => Object.assign({ i }, it))); const place = {}; let sel = null;
        panel.innerHTML = head(s, "配對：點一下項目，再選它屬於哪一類（電腦也可以直接拖拉）") + `<div class="pool" id="pool"></div><div class="buckets">${s.buckets.map((b) => `<div class="bucket" data-b="${esc(b.id)}"><h4>${esc(b.label)}</h4></div>`).join("")}</div>` + foot("送出配對");
        bindHint(s);
        const draw = () => {
          $("#pool").innerHTML = ""; $$(".bucket .item", panel).forEach((e) => e.remove());
          items.forEach((it) => { const el = document.createElement("button"); el.className = "item" + (sel === it.i ? " sel" : ""); el.textContent = it.text; el.draggable = true; el.dataset.i = it.i;
            el.onclick = (e) => { e.stopPropagation(); if (sel != null && sel !== it.i && place[it.i]) return put(sel, place[it.i]); sel = sel === it.i ? null : it.i; draw(); };
            el.ondragstart = (e) => { e.dataTransfer.setData("text/plain", it.i); sel = it.i; };
            (place[it.i] ? $(`.bucket[data-b="${CSS.escape(place[it.i])}"]`, panel) : $("#pool")).appendChild(el);
            if (sel === it.i) {  // 分類按鈕直接出現在被點選的項目下方（手機不必捲動去找分類框）
              const row = document.createElement("div"); row.className = "pickrow"; row.onclick = (e) => e.stopPropagation();
              row.innerHTML = `<span>放到：</span>` + s.buckets.map((b) => `<button class="pickb${place[it.i] === b.id ? " cur" : ""}" data-b="${esc(b.id)}">${esc(b.label)}</button>`).join("") + (place[it.i] ? `<button class="pickb back" data-b="">↩ 放回</button>` : "");
              $$("button", row).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); put(it.i, b.dataset.b || null); }));
              el.after(row); setTimeout(() => row.scrollIntoView({ block: "nearest", behavior: "smooth" }), 0);
            } });
          $$(".bucket", panel).forEach((b) => b.classList.toggle("target", sel != null));
          $("#submit").disabled = Object.keys(place).length < items.length;
        };
        const put = (i, b) => { if (b) place[i] = b; else delete place[i]; sel = null; draw(); };
        $$(".bucket", panel).forEach((b) => { b.onclick = () => sel != null && put(sel, b.dataset.b);
          b.ondragover = (e) => { e.preventDefault(); b.classList.add("over"); }; b.ondragleave = () => b.classList.remove("over");
          b.ondrop = (e) => { e.preventDefault(); b.classList.remove("over"); put(+e.dataTransfer.getData("text/plain"), b.dataset.b); }; });
        $("#pool").onclick = () => sel != null && put(sel, null);
        $("#pool").ondragover = (e) => e.preventDefault(); $("#pool").ondrop = (e) => { e.preventDefault(); put(+e.dataTransfer.getData("text/plain"), null); };
        draw();
        $("#submit").onclick = async () => {
          const wrong = [], wrefs = [], lab = Object.fromEntries(s.buckets.map((b) => [b.id, b.label]));
          sel = null; $$(".pickrow", panel).forEach((e) => e.remove()); $$(".item.sel", panel).forEach((e) => e.classList.remove("sel"));
          $$(".bucket .item", panel).forEach((el) => { const it = items.find((x) => x.i === +el.dataset.i), ok = place[it.i] === it.bucket; el.classList.add(ok ? "right" : "wrong"); el.draggable = false;
            el.insertAdjacentHTML("beforeend", `<small>${ok ? "✔" : "✘ 應為「" + esc(lab[it.bucket]) + "」"}：${esc(it.why)}</small>`); if (!ok) { wrong.push(it.text); if (it.ref) wrefs.push(it.ref); } });
          const g = countResult(s, wrong, wrefs);
          await feedback(g, null, g !== "ok" ? `<p><b>稽核發現：</b>${esc(s.findings[s._g0])}</p>${coach(s.fix)}` : ""); res();
        };
      });
    }
    // --- 題型：排序 ---
    function doOrder(s) {
      return new Promise((res) => {
        let cur = shuffle(s.items.map((t, i) => i)); if (cur.every((v, i) => v === i)) cur.reverse();
        panel.innerHTML = head(s, "排出正確順序（拖拉，或用 ▲▼ 調整）") + `<div class="olist" id="ol"></div>` + foot("送出順序");
        bindHint(s); $("#submit").disabled = false; let drag = null;
        const draw = () => { $("#ol").innerHTML = cur.map((v, k) => `<div class="orow" draggable="true" data-k="${k}"><span>${esc(s.items[v])}</span><button data-d="-1" aria-label="上移">▲</button><button data-d="1" aria-label="下移">▼</button></div>`).join("");
          $$(".orow", panel).forEach((r) => { const k = +r.dataset.k;
            $$("button", r).forEach((b) => (b.onclick = () => { const j = k + +b.dataset.d; if (j < 0 || j >= cur.length) return; [cur[k], cur[j]] = [cur[j], cur[k]]; draw(); }));
            r.ondragstart = () => (drag = k); r.ondragover = (e) => e.preventDefault(); r.ondrop = (e) => { e.preventDefault(); if (drag == null) return; const v = cur.splice(drag, 1)[0]; cur.splice(k, 0, v); drag = null; draw(); }; }); };
        draw();
        $("#submit").onclick = async () => {
          const wrong = []; $$(".orow", panel).forEach((r, k) => { const ok = cur[k] === k; r.classList.add(ok ? "right" : "wrong"); r.draggable = false; if (!ok) wrong.push(s.items[cur[k]]); });
          const g = countResult(s, wrong, []);
          await feedback(g, null, `<p><b>正確順序：</b></p><ol style="margin:.2em 0">${s.items.map((t) => `<li>${esc(t)}</li>`).join("")}</ol><p>${esc(s.why)}</p>` + (g !== "ok" ? `<p><b>稽核發現：</b>${esc(s.findings[s._g0])}</p>${coach(s.fix)}` : "")); res();
        };
      });
    }
    // --- 題型：現場巡檢 ---
    function doScene(s) {
      return new Promise((res) => {
        const judge = {};
        panel.innerHTML = head(s, "現場巡檢：點選每個物件檢視，判斷有沒有問題") + `<div class="inspectwrap">${Scenes.inspect(s.spots)}</div><div class="look" id="look">👆 點選畫面上的物件。全部 ${s.spots.length} 個都判斷完才能送出。</div>` + foot("巡檢完成，請稽核員過目");
        bindHint(s);
        const open = (i) => { const sp = s.spots[i]; $$(".spot", panel).forEach((e) => e.classList.toggle("cur", +e.dataset.i === i));
          $("#look").innerHTML = `<b>🔎 ${esc(sp.label)}</b><div>${esc(sp.look)}</div><div class="acts"><button class="btn" data-v="1" style="background:var(--major)">⚠ 有問題，要處理</button><button class="btn" data-v="0" style="background:var(--ok)">✓ 沒問題</button></div>`;
          $$("#look button", panel).forEach((b) => (b.onclick = () => { judge[i] = b.dataset.v === "1"; const el = $(`.spot[data-i="${i}"]`, panel); el.classList.add("judged"); el.classList.toggle("bad", judge[i]); el.classList.toggle("good", !judge[i]); $(".mark text", el).textContent = judge[i] ? "!" : "✓";
            $("#look").innerHTML = `已判斷「${esc(sp.label)}」：${judge[i] ? "⚠ 有問題" : "✓ 沒問題"}。還剩 ${s.spots.length - Object.keys(judge).length} 個。`; $("#submit").disabled = Object.keys(judge).length < s.spots.length; })); };
        $$(".spot", panel).forEach((el) => { el.onclick = () => open(+el.dataset.i); el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(+el.dataset.i); } }; });
        $("#submit").onclick = async () => {
          const wrong = [], wrefs = []; let detail = "<ul style='margin:.3em 0;padding-left:1.2em'>";
          s.spots.forEach((sp, i) => { const ok = judge[i] === sp.issue; $(`.spot[data-i="${i}"]`, panel).classList.add(ok ? "right" : "wrong");
            detail += `<li>${ok ? "✔" : "✘"} <b>${esc(sp.label)}</b>（${sp.issue ? "有問題" : "沒問題"}）：${esc(sp.why)}</li>`;
            if (!ok) { wrong.push(sp.label + (sp.issue ? "（未發現問題）" : "（誤判為有問題）")); if (sp.ref) wrefs.push(sp.ref); } });
          $("#look").hidden = true; $$(".spot", panel).forEach((e) => (e.onclick = null));
          const g = countResult(s, wrong, wrefs);
          await feedback(g, null, detail + "</ul>" + (g !== "ok" ? `<p><b>稽核發現：</b>${esc(s.findings[s._g0])}</p>${coach(s.fix)}` : "")); res();
        };
      });
    }
    const RUN = { choice: doChoice, multi: doMulti, match: doMatch, order: doOrder, scene: doScene };

    // --- 流程 ---
    panel.innerHTML = `<h3>${esc(p.id)} ${esc(p.name)}</h3><p class="muted" style="margin:0">${esc(p.scene || "")}</p><p style="margin:.5em 0 0">本流程面稽核範圍：${p.covers.map((c) => `<span title="${esc(A.reqs[c])}">${c}</span>`).join("、")}</p>`;
    for (const l of p.intro) { await say(l.who, l.e, l.text, true); if (!alive()) return; }
    for (let i = 0; i < p.steps.length; i++) {
      const s = p.steps[i];
      $$("#dots i").forEach((d, k) => d.classList.toggle("cur", k <= i));
      window.Game.cur = s;
      await say("allan", "talk", s.ask);
      await RUN[s.type](s);
      if (!alive()) return;
    }
    panel.innerHTML = "";
    for (const l of p.outro || [{ who: "allan", e: "think", text: "這個流程面我看到這裡，來整理一下稽核發現。" }]) { await say(l.who, l.e, l.text, true); if (!alive()) return; }
    showResult(p, conclude(st));
  }

  // ---------- 流程面判定畫面 ----------
  function showResult(p, r) {
    const v = r.verdict;
    const line = { ok: "漂亮！這個流程面沒有任何稽核發現。", ofi: "符合要求，稽核員另外給了改善建議。", obs: "沒有不符合，但有觀察項目要留意。", minor: "有次要缺失，需要提出矯正措施。", major: "出現重大缺失，這個流程面需要矯正後複查。" }[v];
    const adv = { ok: "證據都到位，維持下去。記得把這次準備的資料留存，下次稽核照樣拿得出來。", ofi: "建議項目不用急著全做，評估效益後挑重要的排進改善計畫。", obs: "觀察項目先處理，補上紀錄和證據，別讓它在下次稽核變成缺失。", minor: "次要缺失要做根因分析，不要只改表面。看下面報告的矯正方向，一項一項補起來。", major: "先別慌。重大缺失代表制度有洞，照報告逐項找根本原因、訂矯正計畫，補好再來複查。" }[v];
    const ar = { ok: ["excited", "太強了吧！全部過關，稽核員都挑不出毛病！"], ofi: ["thumb", "過關！建議項目記下來，下次就更完美了。"], obs: ["think", "還行還行，觀察項目要趕快補強，不然下次會變缺失喔。"], minor: ["surprised", "哎呀，被開缺失了。沒關係，照矯正方向補起來就好！"], major: ["sad", "嗚…重大缺失。先看報告找出根本原因，再挑戰一次吧！"] }[v];
    view.innerHTML = `<div class="card verdict"><div class="muted">${p.id} ${esc(p.name)}｜流程面稽核結果</div><div class="stamp" style="color:${G[v].color}">${G[v].label}</div><p style="margin:.6em 0 .2em;font-weight:700">${line}</p>
      <p class="muted" style="margin:0"><img src="assets/img/arale_${ar[0]}.webp" alt="" style="width:44px;height:44px;border-radius:50%;object-fit:cover;object-position:top;vertical-align:middle;border:2px solid var(--cyan)"> 阿拉蕾：${ar[1]}</p>
      <p class="muted" style="margin:.4em 0 0"><img src="assets/img/allan_smile.webp" alt="" style="width:44px;height:44px;border-radius:50%;object-fit:cover;object-position:top;vertical-align:middle;border:2px solid var(--accent)"> 顧問 Allan：${adv}</p>
      <div class="acts" style="justify-content:center"><button class="btn" id="toMap">🗺️ 回稽核地圖</button><button class="btn ghost" id="again">↺ 重新稽核此流程</button><button class="btn ghost" id="pr">🖨 列印／存 PDF</button><button class="btn ghost" id="dl">⬇ 下載報告</button></div>${embedTip(p.id)}</div>` + reportHTML(p, r);
    window.scrollTo({ top: 0 });
    speak("arale", ar[1]); speakAfter("coach", adv);
    $("#toMap").onclick = () => showMap(); $("#again").onclick = () => play(p);
    $("#pr").onclick = () => printReport(reportHTML(p, r)); $("#dl").onclick = () => downloadReport(reportHTML(p, r), `稽核結果報告_${p.id}_${p.name}`);
  }

  // ---------- 涵蓋矩陣 ----------
  function showCoverage() {
    audio.pause();
    const groups = [["本文（管理面）第 4–10 章", (c) => !c.startsWith("A.")], ["表 A.1 PII 控制者（31 項）", (c) => c.startsWith("A.1")], ["表 A.2 PII 處理者（18 項）", (c) => c.startsWith("A.2")], ["表 A.3 控制者與處理者共通安全（29 項）", (c) => c.startsWith("A.3")]];
    const where = {}; PROCS.forEach((p) => p.covers.forEach((c) => (where[c] = p)));
    view.innerHTML = `<div class="hud"><h2>📋 稽核涵蓋矩陣</h2><button class="btn ghost" id="back" style="padding:5px 12px">回地圖</button></div>
      <p class="muted">ISO/IEC 27701:2025 本文條款與附錄 A 全部 78 項控制措施，都分配在 13 個流程面的稽核題目中。</p>` +
      groups.map(([t, f]) => `<div class="report" style="margin-top:12px"><h3 style="margin-top:0">${t}</h3><div class="tblwrap"><table class="cov"><tr><th>編號</th><th>要求事項</th><th>稽核流程面</th><th>目前結果</th></tr>${Object.keys(A.reqs).filter(f).map((c) => { const p = where[c], r = p && S.results[p.id]; return `<tr><td class="c">${c}</td><td>${esc(A.reqs[c])}</td><td>${p ? p.id + " " + esc(p.name) : "—"}</td><td>${chip(r ? r.reqs[c] || "ok" : null)}</td></tr>`; }).join("")}</table></div></div>`).join("");
    $("#back").onclick = () => showMap();
  }
  function showFinal() {
    audio.pause();
    view.innerHTML = `<div class="hud"><h2>📑 稽核總結報告</h2><button class="btn ghost" id="back" style="padding:5px 12px">回地圖</button><button class="btn ghost" id="pr" style="padding:5px 12px">🖨 列印／存 PDF</button><button class="btn ghost" id="dl" style="padding:5px 12px">⬇ 下載</button></div>` + finalHTML();
    view.insertAdjacentHTML("afterbegin", embedTip("final"));
    $("#back").onclick = () => showMap(); $("#pr").onclick = () => printReport(finalHTML()); $("#dl").onclick = () => downloadReport(finalHTML(), "稽核總結報告");
  }

  // ---------- 啟動 ----------
  $("#home").onclick = (e) => { e.preventDefault(); playToken++; showTitle(); };
  $("#navMap").onclick = () => { playToken++; showMap(); };
  $("#navCov").onclick = () => { playToken++; showCoverage(); };
  $("#navAll").onclick = () => { playToken++; showFinal(); };
  $("#navSnd").onclick = () => { S.sound = !S.sound; save(); setSound(); };
  if ($("#navVoice")) $("#navVoice").onclick = () => { S.coachVoice = S.coachVoice === "yunjhe" ? "allan" : "yunjhe"; save(); setCoachVoice(); audio.pause(); };
  setCoachVoice();
  setSound(); chrome();
  if (bootView === "final") showFinal();
  else if (bootView && S.results[bootView]) showResult(PROCS.find((p) => p.id === bootView), S.results[bootView]);
  else if (bootView) showMap("已帶入嵌入頁面的稽核進度。");
  else showTitle();
  window.Game = { showMap, play, PROCS, state: () => S };
})();
