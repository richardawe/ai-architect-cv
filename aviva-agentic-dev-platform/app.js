(function () {
  "use strict";
  var S = window.SITE;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (html != null) e.innerHTML = html;
    return e;
  }

  /* Generic tablist with arrow-key support */
  function tablist(tabs, onSelect) {
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { select(i, true); });
      tab.addEventListener("keydown", function (e) {
        var k = e.key, n = null;
        if (k === "ArrowRight" || k === "ArrowDown") n = (i + 1) % tabs.length;
        if (k === "ArrowLeft" || k === "ArrowUp") n = (i - 1 + tabs.length) % tabs.length;
        if (k === "Home") n = 0;
        if (k === "End") n = tabs.length - 1;
        if (n !== null) { e.preventDefault(); select(n, true); tabs[n].focus(); }
      });
    });
    function select(i, user) {
      tabs.forEach(function (t, j) {
        t.setAttribute("aria-selected", j === i ? "true" : "false");
        t.setAttribute("tabindex", j === i ? "0" : "-1");
      });
      onSelect(i, user);
    }
    return select;
  }

  /* ---------- 1. Prototype ---------- */
  var stepNames = ["request", "guardrails", "audit", "dashboard"];
  var stepTabs = stepNames.map(function (n) { return $("#tab-" + n); });
  var selectStep = tablist(stepTabs, function (i) {
    stepNames.forEach(function (n, j) { $("#panel-" + n).hidden = j !== i; });
    if (stepNames[i] === "guardrails") runChecks();
    if (stepNames[i] === "audit") renderAudit();
    if (stepNames[i] === "dashboard") renderDashboard();
  });
  $$("[data-goto]").forEach(function (b) {
    b.addEventListener("click", function () {
      var i = stepNames.indexOf(b.getAttribute("data-goto"));
      selectStep(i); stepTabs[i].focus();
    });
  });

  // Diff viewer
  var fileTabs = $$(".file-tabs [role=tab]");
  tablist(fileTabs, function (i) {
    $("#diff").innerHTML = S.diffs[i].map(function (l) {
      var cls = l[0] === "+" ? "add" : l[0] === "-" ? "del" : l[0] === "h" ? "hunk" : "";
      var sign = l[0] === "h" ? "" : l[0] + " ";
      return '<span class="' + cls + '">' + esc(sign + l[1]) + "</span>";
    }).join("\n");
  })(0);

  // Guardrail checks
  var state = { decision: null, note: "", time: null, checksRun: false };
  var ICON = { pass: "✓", warn: "!", fail: "✕", pending: "…" };
  var LABEL = { pass: "Pass", warn: "Warning", fail: "Fail", pending: "Pending" };

  function reviewCheck() {
    var c = S.checks[S.checks.length - 1];
    if (state.decision === "approved") return { status: "pass", summary: "Approved by Priya (tech lead)." };
    if (state.decision === "rejected") return { status: "fail", summary: "Rejected by Priya (tech lead). Change returned to the agent." };
    return { status: c.status, summary: c.summary };
  }

  function renderChecks(revealed) {
    var ul = $("#checks");
    ul.innerHTML = "";
    S.checks.forEach(function (c, i) {
      var st = c.id === "review" ? reviewCheck() : c;
      var shown = i < revealed;
      var status = shown ? st.status : "running";
      var li = el("li", { class: "check " + status });
      var btn = el("button", { "aria-expanded": "false", "aria-controls": "chk-" + c.id });
      if (!shown) btn.setAttribute("disabled", "");
      else btn.removeAttribute("disabled");
      btn.innerHTML =
        '<span class="badge" aria-hidden="true">' + (shown ? ICON[status] : "") + "</span>" +
        '<span class="cname">' + esc(c.name) + "</span>" +
        '<span class="cstatus">' + (shown ? LABEL[status] : "Running…") + "</span>" +
        '<span class="csum">' + (shown ? esc(st.summary) : "") + "</span>";
      var d = el("div", { class: "check-detail", id: "chk-" + c.id, hidden: "" },
        "<ul>" + c.detail.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>");
      btn.addEventListener("click", function () {
        var open = btn.getAttribute("aria-expanded") === "true";
        btn.setAttribute("aria-expanded", String(!open));
        d.hidden = open;
      });
      li.appendChild(btn); li.appendChild(d);
      ul.appendChild(li);
    });
    updateSummary(revealed);
  }

  function updateSummary(revealed) {
    var s = $("#guard-summary");
    if (revealed < S.checks.length) { s.className = "guard-summary running"; s.textContent = "Running guardrails… " + revealed + " of " + S.checks.length; return; }
    var r = reviewCheck().status;
    if (r === "pass") { s.className = "guard-summary ok"; s.innerHTML = "<strong>Merged.</strong> 4 passed, 1 warning acknowledged, human approval recorded. See the audit trail →"; }
    else if (r === "fail") { s.className = "guard-summary bad"; s.innerHTML = "<strong>Blocked.</strong> The reviewer rejected the change. Nothing reached main. See the audit trail →"; }
    else { s.className = "guard-summary wait"; s.innerHTML = "<strong>4 passed · 1 warning · waiting for human review.</strong> Click any check for the detail."; }
  }

  function runChecks() {
    if (state.checksRun) { renderChecks(S.checks.length); return; }
    state.checksRun = true;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { renderChecks(S.checks.length); return; }
    var n = 0;
    renderChecks(0);
    var timer = setInterval(function () {
      n++; renderChecks(n);
      if (n >= S.checks.length) clearInterval(timer);
    }, 280);
  }

  function nowStamp() { var d = new Date(); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(function (x) { return String(x).padStart(2, "0"); }).join(":"); }

  function decide(kind) {
    state.decision = kind;
    state.note = $("#review-note").value.trim() || (kind === "approved" ? "Logic reviewed; fixture email to be replaced with example.com." : "Fixture uses realistic personal data; redo with example.com.");
    state.time = nowStamp();
    $("#btn-approve").disabled = true; $("#btn-reject").disabled = true; $("#review-note").disabled = true;
    $("#btn-reset").hidden = false;
    $("#decision").innerHTML = (kind === "approved" ? "✓ Approved and merged." : "✕ Rejected. Returned to the agent with the reason.") +
      ' <button class="link" data-goto-audit>View audit trail →</button>';
    $("[data-goto-audit]").addEventListener("click", function () { selectStep(2); stepTabs[2].focus(); });
    renderChecks(S.checks.length);
  }
  $("#btn-approve").addEventListener("click", function () { decide("approved"); });
  $("#btn-reject").addEventListener("click", function () { decide("rejected"); });
  $("#btn-reset").addEventListener("click", function () {
    state.decision = null; state.note = ""; state.time = null;
    $("#btn-approve").disabled = false; $("#btn-reject").disabled = false; $("#review-note").disabled = false; $("#review-note").value = "";
    $("#btn-reset").hidden = true; $("#decision").textContent = "";
    renderChecks(S.checks.length);
  });
  $("#guard-summary").addEventListener("click", function () { if (state.decision) { selectStep(2); stepTabs[2].focus(); } });

  // Audit trail
  function auditEntries() {
    var list = S.auditBase.slice();
    if (state.decision) {
      list.push({ t: state.time, who: "Priya (tech lead)", what: state.decision === "approved" ? "Approved change; acknowledged personal data warning" : "Rejected change",
        why: state.note, evidence: "Reviewer is independent of requester. Decision signed with reviewer identity (example)." });
      if (state.decision === "approved") list.push({ t: state.time, who: "Merge service", what: "Merged to main", why: "All required checks satisfied", evidence: "Commit linked to request, checks, reviewer and reason." });
      else list.push({ t: state.time, who: "Guardrail pipeline", what: "Change blocked; returned to agent with reason", why: "Reviewer rejected", evidence: "Nothing merged. Reason sent back to the requester and agent." });
    } else {
      list.push({ t: "—", who: "Priya (tech lead)", what: "Awaiting human review", why: "Go to step 2 to approve or reject", evidence: "No merge is possible until a named human decides.", pending: true });
    }
    return list;
  }
  var tableView = false;
  function renderAudit() {
    var list = auditEntries();
    var ol = $("#audit-timeline"); ol.innerHTML = "";
    list.forEach(function (e, i) {
      var li = el("li", { class: e.pending ? "pending" : "" });
      var b = el("button", { "aria-expanded": "false", "aria-controls": "aud-" + i });
      b.innerHTML = '<span class="time">' + esc(e.t) + '</span><span class="what">' + esc(e.what) + '</span><span class="who">' + esc(e.who) + "</span>";
      var d = el("div", { class: "aud-detail", id: "aud-" + i, hidden: "" },
        "<p><strong>Why:</strong> " + esc(e.why) + "</p><p><strong>Evidence:</strong> " + esc(e.evidence) + "</p>");
      b.addEventListener("click", function () { var o = b.getAttribute("aria-expanded") === "true"; b.setAttribute("aria-expanded", String(!o)); d.hidden = o; });
      li.appendChild(b); li.appendChild(d); ol.appendChild(li);
    });
    $("#audit-table-wrap").innerHTML = '<table><caption>Audit trail for change CHG-1042 (example data)</caption><thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">What</th><th scope="col">Why</th><th scope="col">Evidence</th></tr></thead><tbody>' +
      list.map(function (e) { return "<tr><td>" + esc(e.t) + "</td><td>" + esc(e.who) + "</td><td>" + esc(e.what) + "</td><td>" + esc(e.why) + "</td><td>" + esc(e.evidence) + "</td></tr>"; }).join("") + "</tbody></table>";
    ol.hidden = tableView; $("#audit-table-wrap").hidden = !tableView;
  }
  $("#btn-view").addEventListener("click", function () {
    tableView = !tableView; this.setAttribute("aria-pressed", String(tableView));
    this.textContent = tableView ? "Timeline view" : "Reviewer view (table)";
    renderAudit();
  });
  $("#btn-export").addEventListener("click", function () {
    var data = { note: "Example data. Unofficial concept by Richard Awe. Not affiliated with Aviva.", change: "CHG-1042", entries: auditEntries() };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    var a = el("a", { href: URL.createObjectURL(blob), download: "audit-trail-CHG-1042-example.json" });
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  });

  // Dashboard
  var team = "a", dashTable = false;
  function trend(m) {
    var first = m.data[0], last = m.data[m.data.length - 1], diff = last - first;
    var good = m.better === "info" ? null : (m.better === "down" ? diff < 0 : diff > 0);
    return { last: last, diff: diff, good: good };
  }
  function fmt(v, unit) { return unit === "%" ? v + "%" : unit ? v + " " + unit : String(v); }
  function chartSVG(key, m) {
    var W = 320, H = 150, pl = 30, pr = 8, pt = 12, pb = 22;
    var max = Math.max.apply(null, m.data); var niceMax = Math.ceil(max / 10) * 10 || 10;
    var n = m.data.length, bw = (W - pl - pr) / n, barW = Math.max(6, bw - 8);
    var y = function (v) { return pt + (H - pt - pb) * (1 - v / niceMax); };
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(m.label) + ', weeks 1 to 8, example data: ' + m.data.join(", ") + '">';
    [0, 0.5, 1].forEach(function (f) {
      var v = Math.round(niceMax * f), yy = y(v);
      s += '<line class="grid" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + yy + '" y2="' + yy + '"/>';
      s += '<text class="axis" x="' + (pl - 4) + '" y="' + (yy + 3) + '" text-anchor="end">' + v + "</text>";
    });
    m.data.forEach(function (v, i) {
      var x = pl + i * bw + (bw - barW) / 2, top = y(v), h = (H - pb) - top, r = Math.min(4, barW / 2, h);
      var path = "M" + x + "," + (H - pb) + "V" + (top + r) + "Q" + x + "," + top + " " + (x + r) + "," + top + "H" + (x + barW - r) + "Q" + (x + barW) + "," + top + " " + (x + barW) + "," + (top + r) + "V" + (H - pb) + "Z";
      s += '<g class="bar" tabindex="0" data-tip="' + esc(S.dashboard.weeks[i] + ": " + fmt(v, m.unit)) + '">' +
        '<rect class="hit" x="' + (pl + i * bw) + '" y="' + pt + '" width="' + bw + '" height="' + (H - pt - pb) + '"/>' +
        '<path class="mark' + (i === n - 1 ? " last" : "") + '" d="' + path + '"/></g>';
      s += '<text class="axis" x="' + (x + barW / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + S.dashboard.weeks[i] + "</text>";
    });
    return s + "</svg>";
  }
  function renderDashboard() {
    var T = S.dashboard[team], keys = Object.keys(T);
    $("#kpis").innerHTML = keys.map(function (k) {
      var m = T[k], t = trend(m);
      var cls = t.good === null ? "neutral" : t.good ? "good" : "bad";
      var arrow = t.diff === 0 ? "→" : t.diff > 0 ? "↑" : "↓";
      var word = t.good === null ? "context" : t.good ? "better" : "worse";
      return '<button class="kpi" data-k="' + k + '" aria-label="' + esc(m.label) + ": " + fmt(t.last, m.unit) + ", " + arrow + " " + Math.abs(t.diff) + " since week 1, " + word + '">' +
        '<span class="klabel">' + esc(m.label) + '</span><span class="kval">' + fmt(t.last, m.unit) + '</span><span class="kdelta ' + cls + '">' + arrow + " " + Math.abs(t.diff) + (m.unit === "%" ? " pts" : m.unit ? " " + m.unit : "") + " since W1</span></button>";
    }).join("");
    $("#charts").innerHTML = keys.map(function (k) {
      return '<figure class="chart card" id="chart-' + k + '"><figcaption>' + esc(T[k].label) + ' <span class="muted small">' + (T[k].better === "down" ? "lower is better" : T[k].better === "up" ? "higher is better" : "context, not a target") + "</span></figcaption>" + chartSVG(k, T[k]) + "</figure>";
    }).join("");
    $("#dash-table").innerHTML = '<table><caption>Pilot team ' + team.toUpperCase() + ' · example data</caption><thead><tr><th scope="col">Metric</th>' + S.dashboard.weeks.map(function (w) { return '<th scope="col">' + w + "</th>"; }).join("") + "</tr></thead><tbody>" +
      keys.map(function (k) { return '<tr><th scope="row">' + esc(T[k].label) + "</th>" + T[k].data.map(function (v) { return "<td>" + fmt(v, T[k].unit) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>";
    $("#charts").hidden = dashTable; $("#dash-table").hidden = !dashTable;
    $$(".kpi").forEach(function (b) {
      b.addEventListener("click", function () {
        var c = $("#chart-" + b.getAttribute("data-k"));
        if (dashTable) return;
        c.scrollIntoView({ behavior: "smooth", block: "nearest" });
        c.classList.remove("flash"); void c.offsetWidth; c.classList.add("flash");
      });
    });
  }
  $$(".seg [data-team]").forEach(function (b) {
    b.addEventListener("click", function () {
      team = b.getAttribute("data-team");
      $$(".seg [data-team]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      renderDashboard();
    });
  });
  $("#btn-dash-table").addEventListener("click", function () {
    dashTable = !dashTable; this.setAttribute("aria-pressed", String(dashTable));
    this.textContent = dashTable ? "Show as charts" : "Show as table";
    renderDashboard();
  });

  // Tooltip for chart bars
  var tip = el("div", { class: "tip", role: "status", hidden: "" }); document.body.appendChild(tip);
  function showTip(g) {
    var r = g.getBoundingClientRect();
    tip.textContent = g.getAttribute("data-tip"); tip.hidden = false;
    var tw = tip.offsetWidth;
    var left = Math.min(window.innerWidth - tw - 8, Math.max(8, r.left + r.width / 2 - tw / 2));
    tip.style.left = left + window.scrollX + "px";
    tip.style.top = r.top + window.scrollY - tip.offsetHeight - 6 + "px";
    $$(".bar.active").forEach(function (x) { x.classList.remove("active"); });
    g.classList.add("active");
  }
  function hideTip() { tip.hidden = true; $$(".bar.active").forEach(function (x) { x.classList.remove("active"); }); }
  document.addEventListener("pointerover", function (e) { var g = e.target.closest && e.target.closest(".bar"); if (g) showTip(g); else if (!tip.hidden && !(e.target.closest && e.target.closest(".chart"))) hideTip(); });
  document.addEventListener("focusin", function (e) { var g = e.target.closest && e.target.closest(".bar"); if (g) showTip(g); else hideTip(); });
  $("#charts").addEventListener("pointerleave", hideTip);

  /* ---------- 2. Strategy ---------- */
  $$(".opener-card").forEach(function (b) {
    b.addEventListener("click", function () {
      var id = b.getAttribute("aria-controls"), open = b.getAttribute("aria-expanded") === "true";
      $$(".opener-card").forEach(function (x) { x.setAttribute("aria-expanded", "false"); $("#" + x.getAttribute("aria-controls")).hidden = true; });
      if (!open) { b.setAttribute("aria-expanded", "true"); $("#" + id).hidden = false; }
    });
  });

  function expandCard(container, items, render) {
    items.forEach(function (it, i) {
      var c = el("div", { class: "card xcard" });
      var b = el("button", { "aria-expanded": "false", "aria-controls": container.id + "-" + i });
      b.innerHTML = render.head(it);
      var d = el("div", { class: "xbody", id: container.id + "-" + i, hidden: "" }, render.body(it));
      b.addEventListener("click", function () { var o = b.getAttribute("aria-expanded") === "true"; b.setAttribute("aria-expanded", String(!o)); d.hidden = o; c.classList.toggle("open", !o); });
      c.appendChild(b); c.appendChild(d); container.appendChild(c);
    });
  }
  expandCard($("#personas"), S.personas, {
    head: function (p) { return '<span class="xtitle">' + esc(p.name) + "</span>" + (p.sub ? '<span class="muted small">' + esc(p.sub) + "</span>" : "") + '<span class="xhint">Need · Gets · Done when</span>'; },
    body: function (p) { return "<dl><dt>Need</dt><dd>" + esc(p.need) + "</dd><dt>Gets</dt><dd>" + esc(p.gets) + "</dd><dt>Done when</dt><dd>" + esc(p.done) + "</dd></dl>"; }
  });
  expandCard($("#principles"), S.principles, {
    head: function (p) { return '<span class="xtitle">' + esc(p.name) + '</span><span class="xline">' + esc(p.line) + "</span>"; },
    body: function (p) { return "<ul>" + p.points.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; }
  });

  // Roadmap
  var track = $("#phase-track");
  S.phases.forEach(function (p, i) {
    var li = el("li", { role: "presentation" });
    li.appendChild(el("button", { role: "tab", "aria-selected": "false", "aria-controls": "phase-panel", tabindex: "-1" }, '<span class="pnum">' + (i + 1) + '</span><span class="pname">' + esc(p.short) + "</span>"));
    track.appendChild(li);
  });
  tablist($$("#phase-track [role=tab]"), function (i) {
    var p = S.phases[i];
    $("#phase-panel").innerHTML = "<h4>" + esc(p.name) + '</h4><p class="goal"><strong>Goal:</strong> ' + esc(p.goal) + "</p>" +
      '<div class="two-col tight"><div><h5>What happens</h5><ul>' + p.points.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>" +
      '<div><h5>Outcome metrics</h5><ul class="metric-list">' + p.metrics.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div></div>";
  })(0);

  // Metrics strip
  var strip = $("#metric-strip");
  S.metrics.forEach(function (m, i) {
    var b = el("button", { role: "listitem", "aria-pressed": "false" }, esc(m.name));
    b.addEventListener("click", function () { selectMetric(i); });
    strip.appendChild(b);
  });
  function selectMetric(i) {
    $$("#metric-strip button").forEach(function (b, j) { b.setAttribute("aria-pressed", String(i === j)); });
    var m = S.metrics[i];
    $("#metric-detail").innerHTML = "<strong>" + esc(m.name) + "</strong><p><span class=\"muted\">What it tells us:</span> " + esc(m.tells) + "</p><p><span class=\"muted\">Why it belongs here:</span> " + esc(m.why) + "</p>";
  }
  selectMetric(0);

  /* ---------- 3. Stakeholders ---------- */
  var map = $("#stake-map");
  S.stakeholders.forEach(function (s) {
    map.appendChild(el("button", { role: "tab", "aria-selected": "false", "aria-controls": "stake-detail", tabindex: "-1" },
      '<span class="sicon" aria-hidden="true">' + s.icon + '</span><span>' + esc(s.name) + '</span><span class="swk">' + esc(s.start) + "</span>"));
  });
  tablist($$("#stake-map [role=tab]"), function (i) {
    var s = S.stakeholders[i];
    $("#stake-detail").innerHTML = "<h4>" + esc(s.name) + "</h4>" +
      '<div class="ngs"><div><span class="lbl">Their need</span><p>' + esc(s.need) + '</p></div><div><span class="lbl">How the platform serves them</span><p>' + esc(s.get) + '</p></div><div><span class="lbl">Start in</span><p><strong>' + esc(s.start) + "</strong>, " + esc(s.startNote) + "</p></div></div>";
  })(0);

  // Weeks
  var weeks = $("#weeks");
  S.weeks.forEach(function (w) {
    var c = el("div", { class: "card week" });
    var b = el("button", { "aria-expanded": "false", "aria-controls": "week-" + w.n });
    b.innerHTML = '<span class="wk">Week ' + w.n + '</span><span class="wtitle">' + esc(w.title) + '</span><span class="wgoal">' + esc(w.goal) + '</span><span class="xhint">Activities and output</span>';
    var d = el("div", { class: "xbody", id: "week-" + w.n, hidden: "" },
      "<ul>" + w.points.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + '</ul><p class="output"><strong>Output:</strong> ' + esc(w.output) + "</p>");
    b.addEventListener("click", function () { var o = b.getAttribute("aria-expanded") === "true"; b.setAttribute("aria-expanded", String(!o)); d.hidden = o; c.classList.toggle("open", !o); });
    c.appendChild(b); c.appendChild(d); weeks.appendChild(c);
  });

  /* ---------- 4. Build timeline ---------- */
  var bt = $("#build-timeline");
  S.build.forEach(function (s, i) {
    var li = el("li");
    var b = el("button", { "aria-expanded": i === 0 ? "true" : "false", "aria-controls": "build-" + i });
    b.innerHTML = '<span class="bnum">' + (i + 1) + '</span><span class="btitle">' + esc(s.title) + '</span><span class="tag">' + esc(s.tag) + "</span>";
    var d = el("div", { class: "xbody", id: "build-" + i }, "<ul>" + s.points.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>");
    d.hidden = i !== 0;
    b.addEventListener("click", function () { var o = b.getAttribute("aria-expanded") === "true"; b.setAttribute("aria-expanded", String(!o)); d.hidden = o; });
    li.appendChild(b); li.appendChild(d); bt.appendChild(li);
  });
})();
