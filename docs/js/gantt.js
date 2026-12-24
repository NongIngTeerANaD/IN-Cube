// Project timeline (Gantt chart)
// Data comes from a Google Sheet published as CSV, so the team edits the sheet and the page follows.
// Paste the "Publish to web" CSV link here. While it is empty, the sample file static/data/gantt.csv is shown.
const SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vSNSJ5CAhhXKccUSJCpx5UtLCf1LBgYsveOReHMRMfXjBV_TMabr3EN91_-WA6lXiE51W7mCLl7xGcr/pub?gid=2147244732&single=true&output=csv";
// Optional: the normal link of the sheet, shown as an "Open sheet" button for the team. Leave empty to hide it.
const SHEET_EDIT_URL = "https://docs.google.com/spreadsheets/d/1Y29nOZwG7mfcocfMmGo3z7_hTfdNRoleJuGJ3FZ1BsI/edit?gid=2147244732";

(() => {
  const root = document.getElementById("gantt");
  if (!root) return;

  const DAY = 86400000;
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const $ = (id) => document.getElementById(id);
  let LANES = [];
  let data = null;
  let filter = "all";
  const collapsed = new Set();

  // ---------- dates ----------
  const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const fmt = (t) => { const d = new Date(t); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  const fmtShort = (t) => { const d = new Date(t); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
  const now = new Date();
  const TODAY = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

  let T0, T1, SPAN, WEEKS;
  const pct = (t) => ((t - T0) / DAY / SPAN) * 100;
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const typeClass = (t) => ({ "YRSS": "t-yrss", "I-New Gen": "t-inew" }[t] || "t-project");

  // ---------- task state, worked out from the dates ----------
  // timing: early | ontime | late | unplanned | overdue | active | planned
  function enrich(t) {
    t.ps = t.start ? parse(t.start) : null;
    t.pe = t.end ? parse(t.end) : null;
    t.as = t.actualStart ? parse(t.actualStart) : null;
    t.ae = t.actualEnd ? parse(t.actualEnd) : null;
    t.done = !!t.ae || t.status === "Done";
    t.diff = t.ae && t.pe ? Math.round((t.pe - t.ae) / DAY) : null;   // + = days early, - = days late
    if (!t.ps && (t.as || t.ae)) t.timing = "unplanned";
    else if (t.done && t.diff !== null) t.timing = t.diff > 0 ? "early" : t.diff < 0 ? "late" : "ontime";
    else if (t.done) t.timing = "ontime";
    else if (t.pe && t.pe < TODAY) t.timing = "overdue";
    else if (t.as || t.status === "In progress") t.timing = "active";
    else t.timing = "planned";
    t.first = Math.min(...[t.ps, t.as, t.ae].filter((x) => x !== null));
    return t;
  }

  const inThisWeek = (t) => {
    const ws = TODAY - ((new Date(TODAY).getUTCDay() + 6) % 7) * DAY;
    const s = t.ps ?? t.as ?? t.ae, e = t.ae ?? t.pe ?? (t.as ? TODAY : s);
    return s <= ws + 6 * DAY && e >= ws;
  };
  function visible(t) {
    if (filter === "all") return true;
    if (filter === "week") return inThisWeek(t);
    if (filter === "done") return t.done;
    if (filter === "overdue") return t.timing === "overdue";
    if (filter === "unplanned") return t.timing === "unplanned";
    return t.type === filter;
  }

  // ---------- summary ----------
  function renderSummary() {
    const ts = data.tasks;
    const elapsed = Math.min(100, Math.max(0, ((TODAY - T0) / DAY / SPAN) * 100));
    const done = ts.filter((t) => t.done).length;
    const donePct = ts.length ? (done / ts.length) * 100 : 0;
    $("gt-done").textContent = `${Math.round(donePct)}%`;
    $("gt-done-bar").style.width = `${donePct}%`;
    $("gt-time-mark").style.left = `${elapsed}%`;
    $("gt-done-line").textContent = `${done} of ${ts.length} tasks done · ${Math.round(elapsed)}% of time used`;

    const n = (k) => ts.filter((t) => t.timing === k).length;
    $("gt-early").textContent = n("early");
    $("gt-ontime").textContent = n("ontime");
    $("gt-late").textContent = n("late");
    $("gt-unplanned").textContent = n("unplanned");
    $("gt-overdue").textContent = n("overdue");

    const next = ts.filter((t) => t.milestone && !t.done && t.ps !== null && t.ps >= TODAY).sort((a, b) => a.ps - b.ps)[0];
    if (next) {
      const days = Math.round((next.ps - TODAY) / DAY);
      $("gt-next-days").textContent = days === 0 ? "Today" : `${days} day${days > 1 ? "s" : ""}`;
      $("gt-next-name").textContent = `${next.name} · ${fmtShort(next.ps)}`;
    } else {
      $("gt-next-days").textContent = "–";
      $("gt-next-name").textContent = "No upcoming milestone";
    }
  }

  // ---------- chart ----------
  function headerHTML() {
    let months = "", t = T0;
    while (t <= T1) {
      const d = new Date(t);
      const next = Math.min(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1), T1 + DAY);
      months += `<span style="left:${pct(t)}%;width:${pct(next) - pct(t)}%">${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}</span>`;
      t = next;
    }
    let weeks = "";
    for (let w = 0; w < WEEKS; w++) {
      const ws = T0 + w * 7 * DAY;
      const cur = TODAY >= ws && TODAY < ws + 7 * DAY ? " cur" : "";
      weeks += `<span class="${cur}" style="left:${pct(ws)}%;width:${(7 / SPAN) * 100}%"><b>W${w + 1}</b>${fmtShort(ws)}</span>`;
    }
    return `<div class="g-head"><div class="g-label g-corner">Task</div>
      <div class="g-time"><div class="g-months">${months}</div><div class="g-weeks">${weeks}</div></div></div>`;
  }

  const TIMING_TEXT = { early: "Done early", ontime: "Done on time", late: "Done late", unplanned: "Unplanned task", overdue: "Overdue", active: "In progress", planned: "Planned" };

  function tipText(t) {
    const range = (a, b) => (a === b ? fmt(a) : `${fmt(a)} – ${fmt(b)}`);
    const lines = [t.name];
    if (t.ps !== null) lines.push(`Plan: ${range(t.ps, t.pe ?? t.ps)}`);
    if (t.as !== null || t.ae !== null) lines.push(`Actual: ${t.as !== null ? fmt(t.as) : "?"} – ${t.ae !== null ? fmt(t.ae) : "ongoing"}`);
    let st = TIMING_TEXT[t.timing];
    if (t.diff) st += ` (${Math.abs(t.diff)} day${Math.abs(t.diff) > 1 ? "s" : ""} ${t.diff > 0 ? "early" : "late"})`;
    if (t.progress && !t.done) st += ` · ${t.progress}%`;
    lines.push(st);
    if (t.note) lines.push(t.note);
    return esc(lines.join("\n"));
  }

  function barsHTML(t) {
    const tc = typeClass(t.type), tip = tipText(t);
    let html = "";
    // Planned dates: ghost bar (or hollow diamond for a one-day milestone)
    if (t.ps !== null) {
      const pe = t.pe ?? t.ps;
      if (t.milestone && pe - t.ps <= DAY) {
        const st = t.done ? ` done ${t.timing}` : "";
        html += `<span class="g-ms ${tc}${st}" style="left:${pct(t.ps + (pe - t.ps + DAY) / 2)}%" data-tip="${tip}"></span>`;
        return html;
      }
      const hasActual = t.as !== null || t.ae !== null;
      const prog = !hasActual && t.timing === "active";
      const fill = prog ? `<i class="g-fill prog${t.progress ? "" : " noprog"}" style="width:${t.progress || 100}%"></i>` : "";
      html += `<span class="g-bar ${tc}${hasActual ? " plan" : ""}${t.done && !hasActual ? " done" : ""}" style="left:${pct(t.ps)}%;width:${Math.max(pct(pe + DAY) - pct(t.ps), 0.4)}%" data-tip="${tip}">${fill}</span>`;
    }
    // Actual dates: solid bar on top
    if (t.as !== null || t.ae !== null) {
      const s = t.as ?? t.ps ?? t.ae;
      const e = t.ae ?? Math.max(TODAY, s);
      const cls = t.ae ? t.timing : "active";
      html += `<span class="g-act ${tc} a-${cls}" style="left:${pct(s)}%;width:${Math.max(pct(e + DAY) - pct(s), 0.4)}%" data-tip="${tip}"></span>`;
    }
    return html;
  }

  function badge(t) {
    if (t.timing === "early") return `<em class="bd b-early">−${t.diff}d</em>`;
    if (t.timing === "late") return `<em class="bd b-late">+${-t.diff}d</em>`;
    if (t.timing === "ontime") return `<em class="bd b-ontime">✓</em>`;
    if (t.timing === "unplanned") return `<em class="bd b-unplanned">★</em>`;
    if (t.timing === "overdue") return `<em class="bd b-overdue">!</em>`;
    return "";
  }

  function render() {
    renderSummary();
    let rows = "";
    for (const lane of LANES) {
      const tasks = data.tasks.filter((t) => t.lane === lane && visible(t)).sort((a, b) => a.first - b.first);
      if (!tasks.length) continue;
      const shut = collapsed.has(lane);
      rows += `<div class="g-lane${shut ? " shut" : ""}"><button type="button" class="g-label g-lane-btn" data-lane="${esc(lane)}" aria-expanded="${!shut}">
        <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>${esc(lane)}<span class="g-count">${tasks.length}</span></button><div class="g-time"></div></div>`;
      if (shut) continue;
      for (const t of tasks) {
        rows += `<div class="g-row${t.done ? " is-done" : ""}"><div class="g-label" title="${esc(t.name)}"><span>${esc(t.name)}</span>${badge(t)}</div><div class="g-time">${barsHTML(t)}</div></div>`;
      }
    }
    const today = TODAY >= T0 && TODAY <= T1 ? `<div class="g-today" style="--xn:${pct(TODAY) / 100}"><span>Today</span></div>` : "";
    root.innerHTML = headerHTML() + `<div class="g-body" style="--wk:${(7 / SPAN) * 100}%">${rows || '<p class="g-empty">No tasks match this filter.</p>'}${today}</div>`;
  }

  // ---------- tooltip ----------
  const tipEl = document.createElement("div");
  tipEl.className = "g-tip";
  document.body.appendChild(tipEl);
  root.addEventListener("pointerover", (e) => {
    const b = e.target.closest("[data-tip]");
    if (!b) return;
    const [first, ...rest] = b.dataset.tip.split("\n");
    tipEl.innerHTML = `<strong>${esc(first)}</strong>${rest.map(esc).join("<br>")}`;
    tipEl.classList.add("show");
  });
  root.addEventListener("pointermove", (e) => {
    if (!tipEl.classList.contains("show")) return;
    const x = Math.min(e.clientX + 14, innerWidth - tipEl.offsetWidth - 10);
    tipEl.style.transform = `translate(${x}px, ${e.clientY + 16}px)`;
  });
  root.addEventListener("pointerout", (e) => { if (e.target.closest("[data-tip]")) tipEl.classList.remove("show"); });

  // ---------- lanes, filters ----------
  root.addEventListener("click", (e) => {
    const laneBtn = e.target.closest(".g-lane-btn");
    if (!laneBtn) return;
    const lane = laneBtn.dataset.lane;
    collapsed.has(lane) ? collapsed.delete(lane) : collapsed.add(lane);
    render();
  });
  $("gt-filters").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    filter = b.dataset.filter;
    $("gt-filters").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    render();
  });

  // ---------- load ----------
  // Small CSV parser (handles quotes and commas inside quotes)
  function parseCSV(text) {
    const rows = [];
    let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim()));
  }

  // Accepts 2026-11-02, 2/11/2026 (day/month) and Buddhist-era years such as 2569
  function toISO(v) {
    v = String(v || "").trim();
    let y, m, d, k;
    if ((k = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [, y, m, d] = k;
    else if ((k = v.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/))) [, d, m, y] = k;
    else return null;
    y = +y; if (y > 2400) y -= 543;
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }

  async function load() {
    try {
      const url = SHEET_CSV_URL || root.dataset.sample;
      const r = await fetch(url + (url.includes("?") ? "&" : "?") + "t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const [head, ...rows] = parseCSV(await r.text());
      const col = Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), i]));
      const get = (row, k) => (col[k] === undefined ? "" : (row[col[k]] ?? "").trim());
      const tasks = [];
      rows.forEach((row, i) => {
        let start = toISO(get(row, "start")), end = toISO(get(row, "end")) || start;
        let as = toISO(get(row, "actual_start")), ae = toISO(get(row, "actual_end"));
        if (start && end < start) [start, end] = [end, start];
        if (as && ae && ae < as) [as, ae] = [ae, as];
        if (!get(row, "task") || !(start || as || ae)) return;      // skip empty or undated rows
        tasks.push(enrich({
          id: i + 1, lane: get(row, "lane") || "Other", name: get(row, "task"), type: get(row, "type") || "Project",
          start, end: start ? end : null, actualStart: as, actualEnd: ae, status: get(row, "status"),
          progress: Math.min(100, Math.max(0, parseInt(get(row, "progress"), 10) || 0)),
          milestone: /^(true|yes|y|1|✓)$/i.test(get(row, "milestone")), note: get(row, "note"),
        }));
      });
      if (!tasks.length) throw new Error("empty");
      LANES = [...new Set(tasks.map((t) => t.lane))];
      const all = tasks.flatMap((t) => [t.ps, t.pe, t.as, t.ae]).filter((x) => x !== null);
      T0 = Math.min(...all);
      T0 -= ((new Date(T0).getUTCDay() + 6) % 7) * DAY;           // start on a Monday
      T1 = Math.max(...all);
      SPAN = (T1 - T0) / DAY + 1;
      WEEKS = Math.ceil(SPAN / 7);
      data = { tasks };
      render();
    } catch {
      root.innerHTML = '<p class="g-empty">Could not load the timeline. Check that the Google Sheet is published as CSV.</p>';
    }
  }
  if (SHEET_EDIT_URL) { const a = $("gt-open"); a.href = SHEET_EDIT_URL; a.hidden = false; }
  load();
})();
