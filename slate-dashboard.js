(function () {
  "use strict";

  /** Domo alias for /data/v1/{alias}; must match manifest.json datasetsMapping[].alias.
   *  If embed fails after you remap data in Domo: set manifest.json datasetsMapping[0].dataSetId
   *  to your dataset UUID (from the dataset URL or Domo admin), then republish the bundle. */
  var DATA_ALIAS = "students";

  var ACCENT = "#ffcc00";
  var SEAFOAM = "#5cbaa8";
  var SEAFOAM_DEEP = "#2f8f7c";
  var TEXT = "#1a1f1e";
  var MUTED = "#4a5754";

  var COL = {
    ref: null,
    name: null,
    date: null,
    phone: null,
    notes: null,
    contactRate: null,
    applications: null,
    transcripts: null,
    deposits: null,
    outcome: null,
    client: null,
    clientPartition: null,
  };

  /** Internal default partition (value must match dataset cells, case-insensitive). */
  var CLIENT_PARTITION_DEFAULT = "Cal Poly Humboldt";

  var ALL_CONTACT_ROWS = [];
  var weekLabels = ["—"];
  var contactRateData = [0];
  var callsData = [0];
  var chartLine;
  var chartBar;
  var chartOutcome;
  var chartResizeObserver;

  var outcomeDonutData = [0, 0, 0];

  var sortState = { key: null, dir: 1 };
  var tableData = [];

  var KPI_IDS = [
    "kpi-total-calls",
    "kpi-avg-contact",
    "kpi-apps",
    "kpi-transcripts",
    "kpi-deposits",
    "wk-val-calls",
    "wk-val-rate",
    "wk-val-apps",
    "wk-val-transcripts",
    "wk-val-deposits",
  ];
  var TREND_IDS = ["wk-trend-calls", "wk-trend-rate", "wk-trend-apps", "wk-trend-transcripts", "wk-trend-deposits"];

  function setLoading(on) {
    var main = document.getElementById("slate-main");
    var bar = document.getElementById("slate-loading-bar");
    if (main) {
      main.classList.toggle("slate-is-loading", on);
      main.setAttribute("aria-busy", on ? "true" : "false");
    }
    if (bar) {
      bar.hidden = !on;
      bar.setAttribute("aria-hidden", on ? "false" : "true");
    }
    if (on) {
      var i;
      for (i = 0; i < KPI_IDS.length; i++) {
        setText(KPI_IDS[i], "");
      }
      for (i = 0; i < TREND_IDS.length; i++) {
        setText(TREND_IDS[i], "");
      }
      renderTableSkeleton();
      var meta = document.getElementById("table-meta");
      if (meta) meta.textContent = "Loading contacts…";
    }
  }

  function renderTableSkeleton() {
    var tbody = document.getElementById("contact-tbody");
    if (!tbody) return;
    var html = "";
    var r;
    var c;
    for (r = 0; r < 5; r++) {
      html += "<tr>";
      for (c = 0; c < 6; c++) {
        html += '<td><span class="skeleton-cell"></span></td>';
      }
      html += "</tr>";
    }
    tbody.innerHTML = html;
  }

  function isChartDataEmpty() {
    return !weekLabels.length || (weekLabels.length === 1 && weekLabels[0] === "—");
  }

  function updateChartEmptyOverlays() {
    var empty = isChartDataEmpty();
    var l = document.getElementById("chart-box-line");
    var b = document.getElementById("chart-box-bar");
    var el = document.getElementById("chart-empty-line");
    var eb = document.getElementById("chart-empty-bar");
    if (l) l.classList.toggle("is-empty", empty);
    if (b) b.classList.toggle("is-empty", empty);
    if (el) el.hidden = !empty;
    if (eb) eb.hidden = !empty;
    updateInternalChartOverlays();
  }

  function updateInternalChartOverlays() {
    var noRows = getFilteredRows().length === 0;
    var oB = document.getElementById("chart-box-outcome");
    var oE = document.getElementById("chart-empty-outcome");
    if (oB) oB.classList.toggle("is-empty", noRows);
    if (oE) oE.hidden = !noRows;
  }

  function normalizeKey(s) {
    return String(s)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "");
  }

  function findColumnInRow(row, candidates) {
    var keys = Object.keys(row);
    var normalized = {};
    var i;
    var j;
    for (i = 0; i < keys.length; i++) {
      normalized[normalizeKey(keys[i])] = keys[i];
    }
    for (i = 0; i < candidates.length; i++) {
      var nk = normalizeKey(candidates[i]);
      if (normalized[nk] !== undefined) return normalized[nk];
    }
    for (i = 0; i < candidates.length; i++) {
      var c = normalizeKey(candidates[i]);
      for (j = 0; j < keys.length; j++) {
        var km = normalizeKey(keys[j]);
        if (km.indexOf(c) >= 0 || c.indexOf(km) >= 0) return keys[j];
      }
    }
    return null;
  }

  function resetColumns() {
    COL.ref = null;
    COL.name = null;
    COL.date = null;
    COL.phone = null;
    COL.notes = null;
    COL.contactRate = null;
    COL.applications = null;
    COL.transcripts = null;
    COL.deposits = null;
    COL.outcome = null;
    COL.client = null;
    COL.clientPartition = null;
  }

  function hydrateColumns(sample) {
    if (!sample || typeof sample !== "object") return;
    COL.ref = findColumnInRow(sample, [
      "Reference Number",
      "reference_number",
      "Ref",
      "Reference",
      "ID",
      "Student ID",
      "StudentRef",
    ]);
    COL.name = findColumnInRow(sample, [
      "Name of Student",
      "Student Name",
      "Name",
      "Student",
      "Full Name",
      "Contact Name",
    ]);
    COL.date = findColumnInRow(sample, [
      "Date of Contact",
      "Contact Date",
      "Date",
      "ContactDate",
      "Call Date",
    ]);
    COL.phone = findColumnInRow(sample, ["Phone Number", "Phone", "Mobile", "Cell"]);
    COL.notes = findColumnInRow(sample, ["Notes", "Note", "Comments", "Description", "Details", "Summary"]);
    COL.contactRate = findColumnInRow(sample, [
      "Contact Rate",
      "contact_rate",
      "ContactRate",
      "Contact %",
      "Rate",
      "Avg Contact Rate",
    ]);
    COL.applications = findColumnInRow(sample, [
      "Applications",
      "applications",
      "Applications Finished",
      "Total Applications",
      "App Count",
      "Application Count",
    ]);
    COL.transcripts = findColumnInRow(sample, [
      "Transcripts",
      "transcripts",
      "Transcripts Submitted",
      "Transcript Count",
    ]);
    COL.deposits = findColumnInRow(sample, ["Deposits", "deposits", "Deposits Submitted", "Deposit Count"]);
    COL.outcome = findColumnInRow(sample, ["Outcome", "Status", "Contact Status", "Result", "Disposition"]);
    COL.clientPartition = findColumnInRow(sample, [
      "Client Partition",
      "Client_Partition",
      "Slate Client Partition",
      "Partition Key",
      "ClientPartition",
    ]);
    COL.client = findColumnInRow(sample, [
      "Client",
      "School",
      "Institution",
      "Campus",
      "University",
      "Client Name",
      "Slate Client",
      "Organization",
      "Account",
    ]);
  }

  function getClientPartitionColumn() {
    return COL.clientPartition || COL.client;
  }

  function cellString(v) {
    if (v == null) return "";
    return String(v);
  }

  function normalizeDateISO(v) {
    if (v == null || v === "") return "";
    if (typeof v === "number" && isFinite(v)) {
      var excelEpoch = new Date(Date.UTC(1899, 11, 30));
      var d = new Date(excelEpoch.getTime() + v * 86400000);
      if (!isNaN(d.getTime())) return ymdFromDate(d);
    }
    var s = cellString(v).trim();
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + "-" + m[2] + "-" + m[3];
    var m2 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m2) {
      var mm = m2[1].length === 1 ? "0" + m2[1] : m2[1];
      var dd = m2[2].length === 1 ? "0" + m2[2] : m2[2];
      return m2[3] + "-" + mm + "-" + dd;
    }
    var dt = new Date(s);
    if (!isNaN(dt.getTime())) return ymdFromDate(dt);
    return "";
  }

  function ymdFromDate(d) {
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }

  function rowToContact(raw) {
    return {
      ref: COL.ref ? cellString(raw[COL.ref]) : "",
      name: COL.name ? cellString(raw[COL.name]) : "",
      date: normalizeDateISO(COL.date ? raw[COL.date] : ""),
      phone: COL.phone ? cellString(raw[COL.phone]) : "",
      notes: COL.notes ? cellString(raw[COL.notes]) : "",
      _raw: raw,
    };
  }

  function parseNum(v) {
    if (v == null || v === "") return NaN;
    return parseFloat(String(v).replace(/[%,$\s]/g, ""));
  }

  function normalizeRateValue(n) {
    if (!isFinite(n)) return null;
    if (n > 0 && n <= 1) return n * 100;
    return n;
  }

  function isSuccessfulContact(raw) {
    if (COL.notes && /\bhung[-\s]+up\b/i.test(cellString(raw[COL.notes]))) return true;
    if (COL.outcome) {
      var s = cellString(raw[COL.outcome]).toLowerCase();
      if (
        /\b(?:connect|connected)\b|success|\banswered\b|\breached\b|spoke|completed|callback|interested/i.test(s)
      )
        return true;
      if (
        /\bno answer\b|no\s*contact|failed|\bbusy\b|wrong number|\bvm\b|voicemail|voice\s*mail|l\.?v\.?m\.?\b/i.test(s)
      )
        return false;
    }
    if (COL.notes) {
      var n = cellString(raw[COL.notes]).toLowerCase();
      if (/\bno answer\b(?!ing)/i.test(n)) return false;
      if (n.length > 12) return true;
    }
    return false;
  }

  function classifyRowDisposition(raw) {
    if (COL.notes) {
      var noteTrim = cellString(raw[COL.notes]).trim();
      if (!noteTrim) return "voicemail";
      if (noteTrim.length === 2) {
        var a = noteTrim.charAt(0).toLowerCase();
        var b = noteTrim.charAt(1).toLowerCase();
        if ((a === "v" && b === "m") || (a === "l" && b === "m")) return "voicemail";
      }
    }
    var o = COL.outcome ? cellString(raw[COL.outcome]).toLowerCase() : "";
    var n = COL.notes ? cellString(raw[COL.notes]).toLowerCase() : "";
    if (/\bhung[-\s]+up\b/i.test(n)) return "contact";
    var t = (o + " " + n).trim();
    // Past the Notes early exits: any other note text must not trigger voicemail via keyword regex.
    var tVm = COL.notes ? o : t;
    // No-contact keywords: only match against Notes when the note is brief (e.g. "No dial", "VM is full").
    // Long narrative notes must not drive no_contact; Outcome alone still can.
    var NO_CONTACT_NOTE_MAX_LEN = 48;
    var noteLen = COL.notes ? cellString(raw[COL.notes]).trim().length : 0;
    var tNo =
      COL.notes && noteLen > NO_CONTACT_NOTE_MAX_LEN ? o : t;

    var hasLive =
      /\b(?:connect|connected)\b|spoke|\banswered\b|\breach(?:ed)?\b|success|interested|brief call|discussed|scheduled|talked|spoke with|live call/i.test(
        t
      );
    var hasVm =
      /voicemail|voice\s*mail|\blvm\b|\bvm\b|left\s+on\s+vm|left\s+vm|left\s+a\s+vm|vm\s+left|mailbox|left\s+message|message\s+on\s+machine|left\s+a\s+message|answering\s*machine|after\s+the\s+(?:tone|beep)|(?:^|[\s,;/|])(?:vm|v\.m\.)(?:$|[\s,;/|])/i.test(
        tVm
      );
    var hasNo =
      /\bno answer\b(?!ing)|\bno\s*contact\b|no\s+dial\b|\bvm\s+is\s+full\b|failed|\bbusy\b|wrong number|unreachable|not reachable|\bdid not answer\b|unable to reach|not home/i.test(
        tNo
      );

    if (hasLive && !hasNo) return "contact";
    if (hasVm) return "voicemail";
    if (hasNo) return "no_contact";
    if (isSuccessfulContact(raw)) return "contact";
    return "no_contact";
  }

  function dispositionLabel(key) {
    if (key === "contact") return "Contact";
    if (key === "voicemail") return "Voicemail";
    return "No contact";
  }

  function avgContactRateForRows(rows) {
    if (!rows.length) return null;
    var sum = 0;
    var cnt = 0;
    var i;
    if (COL.contactRate) {
      for (i = 0; i < rows.length; i++) {
        var n = normalizeRateValue(parseNum(rows[i]._raw[COL.contactRate]));
        if (n != null && isFinite(n)) {
          sum += n;
          cnt++;
        }
      }
      if (cnt) return sum / cnt;
    }
    var hits = 0;
    for (i = 0; i < rows.length; i++) {
      if (isSuccessfulContact(rows[i]._raw)) hits++;
    }
    return (hits / rows.length) * 100;
  }

  function sumColumn(rows, colKey) {
    if (!colKey) return null;
    var t = 0;
    var any = false;
    var i;
    for (i = 0; i < rows.length; i++) {
      var n = parseNum(rows[i]._raw[colKey]);
      if (isFinite(n)) {
        t += n;
        any = true;
      }
    }
    return any ? t : 0;
  }

  function aggregateForRows(rows) {
    var calls = rows.length;
    var avgRate = avgContactRateForRows(rows);
    var apps = COL.applications != null ? sumColumn(rows, COL.applications) : null;
    var transcripts = COL.transcripts != null ? sumColumn(rows, COL.transcripts) : null;
    var deposits = COL.deposits != null ? sumColumn(rows, COL.deposits) : null;
    return { calls: calls, avgRate: avgRate, apps: apps, transcripts: transcripts, deposits: deposits };
  }

  function getISOWeek(d) {
    var date = new Date(d.getTime());
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + 3 - ((date.getDay() + 6) % 7));
    var week1 = new Date(date.getFullYear(), 0, 4);
    return (
      1 +
      Math.round(
        ((date.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7
      )
    );
  }

  function isoWeekLabelFromDate(d) {
    var w = getISOWeek(d);
    var thu = new Date(d.getTime());
    thu.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
    return thu.getFullYear() + "-W" + (w < 10 ? "0" : "") + w;
  }

  function isoWeekLabelFromString(isoYmd) {
    var p = isoYmd.split("-");
    if (p.length < 3) return isoYmd;
    var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    if (isNaN(d.getTime())) return isoYmd;
    return isoWeekLabelFromDate(d);
  }

  function buildWeeklySeries(rows) {
    var map = {};
    var i;
    for (i = 0; i < rows.length; i++) {
      var dStr = rows[i].date;
      if (!dStr) continue;
      var wl = isoWeekLabelFromString(dStr);
      if (!map[wl]) map[wl] = { calls: 0, rows: [] };
      map[wl].calls++;
      map[wl].rows.push(rows[i]);
    }
    var weeks = Object.keys(map).sort();
    var callsSeries = weeks.map(function (w) {
      return map[w].calls;
    });
    var rateSeries = weeks.map(function (w) {
      var sub = map[w].rows;
      return avgContactRateForRows(sub) || 0;
    });
    return { labels: weeks, calls: callsSeries, rates: rateSeries };
  }

  function neutralTrend() {
    return { text: "— vs previous period", cls: "kpi-card__trend--neutral" };
  }

  function formatTrend(curr, prev) {
    if (curr == null || !isFinite(curr)) curr = 0;
    if (prev == null || !isFinite(prev)) prev = 0;
    if (prev === 0 && curr === 0) return neutralTrend();
    if (prev === 0 && curr > 0) return { text: "↑ new vs previous period", cls: "kpi-card__trend--up" };
    if (prev === 0) return neutralTrend();
    var pct = ((curr - prev) / Math.abs(prev)) * 100;
    var sym = pct >= 0 ? "↑" : "↓";
    var cls = pct >= 0 ? "kpi-card__trend--up" : "kpi-card__trend--down";
    var s = Math.abs(pct).toFixed(1) + "%";
    return { text: sym + " " + s + " vs previous period", cls: cls };
  }

  function sumColumnForWeek(rows, weekLabel, col) {
    if (!col) return null;
    var sub = rows.filter(function (r) {
      return r.date && isoWeekLabelFromString(r.date) === weekLabel;
    });
    return sumColumn(sub, col);
  }

  function computeWeekOverWeekTrends(series, rows) {
    var L = series.labels.length;
    if (L < 2) {
      return {
        calls: neutralTrend(),
        rate: neutralTrend(),
        apps: neutralTrend(),
        transcripts: neutralTrend(),
        deposits: neutralTrend(),
      };
    }
    var wLast = series.labels[L - 1];
    var wPrev = series.labels[L - 2];
    return {
      calls: formatTrend(series.calls[L - 1], series.calls[L - 2]),
      rate: formatTrend(series.rates[L - 1], series.rates[L - 2]),
      apps:
        COL.applications != null
          ? formatTrend(sumColumnForWeek(rows, wLast, COL.applications), sumColumnForWeek(rows, wPrev, COL.applications))
          : neutralTrend(),
      transcripts:
        COL.transcripts != null
          ? formatTrend(
              sumColumnForWeek(rows, wLast, COL.transcripts),
              sumColumnForWeek(rows, wPrev, COL.transcripts)
            )
          : neutralTrend(),
      deposits:
        COL.deposits != null
          ? formatTrend(sumColumnForWeek(rows, wLast, COL.deposits), sumColumnForWeek(rows, wPrev, COL.deposits))
          : neutralTrend(),
    };
  }

  function setText(id, t) {
    var el = document.getElementById(id);
    if (el) el.textContent = t;
  }

  function formatMaybeAgg(v) {
    if (v === null || v === undefined) return "—";
    return String(Math.round(v));
  }

  function applyTrendEl(id, t) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = t.text;
    el.className = "kpi-card__trend " + t.cls;
  }

  function updateSummaryKpis() {
    var rows = getFilteredRows();
    var a = aggregateForRows(rows);
    setText("kpi-total-calls", String(a.calls));
    setText("kpi-avg-contact", a.avgRate != null && isFinite(a.avgRate) ? a.avgRate.toFixed(1) + "%" : "—");
    setText("kpi-apps", formatMaybeAgg(a.apps));
    setText("kpi-transcripts", formatMaybeAgg(a.transcripts));
    setText("kpi-deposits", formatMaybeAgg(a.deposits));
  }

  function updateWeeklyRow() {
    var rows = getFilteredRows();
    var a = aggregateForRows(rows);
    setText("wk-val-calls", String(a.calls));
    setText("wk-val-rate", a.avgRate != null && isFinite(a.avgRate) ? a.avgRate.toFixed(1) + "%" : "—");
    setText("wk-val-apps", formatMaybeAgg(a.apps));
    setText("wk-val-transcripts", formatMaybeAgg(a.transcripts));
    setText("wk-val-deposits", formatMaybeAgg(a.deposits));

    var series = buildWeeklySeries(rows);
    var trends = computeWeekOverWeekTrends(series, rows);
    applyTrendEl("wk-trend-calls", trends.calls);
    applyTrendEl("wk-trend-rate", trends.rate);
    applyTrendEl("wk-trend-apps", trends.apps);
    applyTrendEl("wk-trend-transcripts", trends.transcripts);
    applyTrendEl("wk-trend-deposits", trends.deposits);
  }

  function normalizeDatasetResponse(body) {
    if (Array.isArray(body)) return body;
    if (body && Array.isArray(body.rows)) return body.rows;
    if (body && Array.isArray(body.data)) return body.data;
    return [];
  }

  function formatDatasetLoadFailure(alias, err, httpStatus) {
    var bits = [];
    if (err && err.message) bits.push(String(err.message));
    else if (typeof err === "string") bits.push(err);
    else if (err) bits.push(String(err));
    if (httpStatus != null && httpStatus !== "") bits.push("HTTP " + httpStatus);
    var technical = bits.join(" · ");
    var lead = 'Could not load dataset "' + alias + '".';
    var help =
      " In Domo, map alias \"" +
      alias +
      "\" to your Slate/CSV dataset (see manifest.json datasetsMapping), republish the app, and confirm embed viewers can access that dataset.";
    return new Error(lead + (technical ? " " + technical + "." : "") + help);
  }

  function fetchDatasetJson(alias) {
    if (
      typeof window !== "undefined" &&
      window.OE_DASH_DEMO_DATA &&
      Array.isArray(window.OE_DASH_DEMO_DATA.rows)
    ) {
      return Promise.resolve(window.OE_DASH_DEMO_DATA.rows);
    }
    var path = "/data/v1/" + encodeURIComponent(alias);
    if (typeof domo !== "undefined" && typeof domo.get === "function") {
      try {
        var ret = domo.get(path);
        if (ret && typeof ret.then === "function") {
          return ret.catch(function (err) {
            return Promise.reject(formatDatasetLoadFailure(alias, err));
          });
        }
        return Promise.resolve(ret);
      } catch (err) {
        return Promise.reject(formatDatasetLoadFailure(alias, err));
      }
    }
    return fetch("data/v1/" + encodeURIComponent(alias), { credentials: "same-origin" }).then(function (r) {
      if (!r.ok) return Promise.reject(formatDatasetLoadFailure(alias, null, r.status));
      return r.json();
    });
  }

  function showError(msg) {
    var wrap = document.getElementById("slate-error-wrap");
    var el = document.getElementById("slate-error");
    if (!wrap || !el) return;
    if (!msg) {
      wrap.hidden = true;
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    wrap.hidden = false;
  }

  function applyDefaultDateRangeFromData() {
    var dates = ALL_CONTACT_ROWS.map(function (r) {
      return r.date;
    })
      .filter(Boolean)
      .sort();
    if (!dates.length) return;
    var start = document.getElementById("start-date");
    var end = document.getElementById("end-date");
    if (!start || !end) return;
    start.value = dates[0];
    end.value = dates[dates.length - 1];
  }

  function getDataDateBounds() {
    var dates = ALL_CONTACT_ROWS.map(function (r) {
      return r.date;
    })
      .filter(Boolean)
      .sort();
    if (!dates.length) return null;
    return { min: dates[0], max: dates[dates.length - 1] };
  }

  function parseYMDLocal(ymd) {
    var p = String(ymd).split("-");
    if (p.length < 3) return new Date(NaN);
    var y = parseInt(p[0], 10);
    var mo = parseInt(p[1], 10) - 1;
    var da = parseInt(p[2], 10);
    return new Date(y, mo, da, 12, 0, 0, 0);
  }

  function addDaysYMD(ymd, deltaDays) {
    var d = parseYMDLocal(ymd);
    if (isNaN(d.getTime())) return String(ymd);
    d.setDate(d.getDate() + deltaDays);
    return ymdFromDate(d);
  }

  function countWeeksFromBounds(bounds) {
    var d0 = parseYMDLocal(bounds.min);
    var d1 = parseYMDLocal(bounds.max);
    if (isNaN(d0.getTime()) || isNaN(d1.getTime())) return 1;
    var diffDays = Math.floor((d1.getTime() - d0.getTime()) / 86400000) + 1;
    return Math.max(1, Math.ceil(diffDays / 7));
  }

  function weekSpanForIndex(bounds, weekNum) {
    var wStart = addDaysYMD(bounds.min, (weekNum - 1) * 7);
    var wEnd = addDaysYMD(wStart, 6);
    if (wEnd > bounds.max) wEnd = bounds.max;
    return { start: wStart, end: wEnd };
  }

  function rebuildQuickSelectWeeks() {
    var sel = document.getElementById("quick-select");
    if (!sel) return;
    sel.innerHTML = "";
    var bounds = getDataDateBounds();
    if (!bounds) {
      var disabled = document.createElement("option");
      disabled.value = "";
      disabled.textContent = "No data";
      disabled.disabled = true;
      sel.appendChild(disabled);
      return;
    }
    var optFull = document.createElement("option");
    optFull.value = "full";
    optFull.textContent = "Full range";
    sel.appendChild(optFull);
    var n = countWeeksFromBounds(bounds);
    var k;
    for (k = 1; k <= n; k++) {
      var o = document.createElement("option");
      o.value = "week-" + k;
      o.textContent = "Week " + k;
      sel.appendChild(o);
    }
    var optCustom = document.createElement("option");
    optCustom.value = "_custom";
    optCustom.textContent = "Custom range";
    sel.appendChild(optCustom);
  }

  function syncQuickSelectToDates() {
    var sel = document.getElementById("quick-select");
    var start = document.getElementById("start-date");
    var end = document.getElementById("end-date");
    if (!sel || !start || !end) return;
    if (!sel.querySelector('option[value="full"]')) return;
    var bounds = getDataDateBounds();
    if (!bounds) {
      sel.selectedIndex = 0;
      return;
    }
    if (!start.value || !end.value) {
      sel.value = "_custom";
      return;
    }
    if (start.value === bounds.min && end.value === bounds.max) {
      sel.value = "full";
      return;
    }
    var n = countWeeksFromBounds(bounds);
    var k;
    for (k = 1; k <= n; k++) {
      var span = weekSpanForIndex(bounds, k);
      if (start.value === span.start && end.value === span.end) {
        sel.value = "week-" + k;
        return;
      }
    }
    sel.value = "_custom";
  }

  function setQuickRange(which) {
    var start = document.getElementById("start-date");
    var end = document.getElementById("end-date");
    if (!start || !end) return;
    if (which === "_custom" || which === "") return;
    var bounds = getDataDateBounds();
    if (!bounds) return;
    if (which === "full") {
      start.value = bounds.min;
      end.value = bounds.max;
      return;
    }
    var m = /^week-(\d+)$/.exec(String(which));
    if (!m) return;
    var weekNum = parseInt(m[1], 10);
    var span = weekSpanForIndex(bounds, weekNum);
    start.value = span.start;
    end.value = span.end;
  }

  function formatDisplayDate(iso) {
    if (!iso) return "—";
    var d = new Date(iso + "T12:00:00");
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function updateDateRangePill() {
    var start = document.getElementById("start-date");
    var end = document.getElementById("end-date");
    var pill = document.getElementById("date-range-display");
    if (!start || !end || !pill) return;
    var span = pill.querySelector("span");
    if (!span) return;
    if (!start.value || !end.value) {
      span.textContent = "Date Range: (not set)";
      return;
    }
    span.textContent =
      "Date Range: " + formatDisplayDate(start.value) + " - " + formatDisplayDate(end.value);
  }

  function niceCeil(n, step) {
    return Math.ceil(n / step) * step;
  }

  function refreshInternalChartSeries(rows) {
    var oc = { contact: 0, voicemail: 0, no_contact: 0 };
    var i;
    for (i = 0; i < rows.length; i++) {
      var k = rows[i].dispKey || "no_contact";
      if (Object.prototype.hasOwnProperty.call(oc, k)) oc[k]++;
      else oc.no_contact++;
    }
    outcomeDonutData = [oc.contact, oc.voicemail, oc.no_contact];
  }

  function destroyCharts() {
    if (chartLine) {
      chartLine.destroy();
      chartLine = null;
    }
    if (chartBar) {
      chartBar.destroy();
      chartBar = null;
    }
    if (chartOutcome) {
      chartOutcome.destroy();
      chartOutcome = null;
    }
  }

  function initCharts() {
    if (typeof Chart === "undefined") {
      updateChartEmptyOverlays();
      return;
    }

    var lineEl = document.getElementById("chart-contact-rate");
    var barEl = document.getElementById("chart-calls-made");
    if (!lineEl || !barEl) {
      updateChartEmptyOverlays();
      return;
    }

    var commonFont = { family: "Inter, Segoe UI, sans-serif", size: 11 };
    var rateMax = Math.max.apply(null, contactRateData.concat([5]));
    var callsMax = Math.max.apply(null, callsData.concat([1]));

    var tooltipCommon = {
      enabled: true,
      backgroundColor: "rgba(26, 31, 30, 0.94)",
      titleFont: { size: 11, weight: "600" },
      bodyFont: { size: 12 },
      padding: 10,
      cornerRadius: 8,
      borderColor: SEAFOAM,
      borderWidth: 1,
    };

    chartLine = new Chart(lineEl.getContext("2d"), {
      type: "line",
      data: {
        labels: weekLabels,
        datasets: [
          {
            label: "Contact Rate (%)",
            data: contactRateData,
            borderColor: ACCENT,
            backgroundColor: "rgba(92, 186, 168, 0.22)",
            borderWidth: 2,
            fill: true,
            tension: 0.25,
            pointRadius: 5,
            pointBackgroundColor: ACCENT,
            pointBorderColor: SEAFOAM_DEEP,
            pointBorderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: "index" },
        plugins: {
          legend: { display: false },
          tooltip: Object.assign({}, tooltipCommon, {
            callbacks: {
              label: function (ctx) {
                var v = ctx.parsed && ctx.parsed.y != null ? ctx.parsed.y : ctx.raw;
                return " Contact rate: " + (typeof v === "number" ? v.toFixed(1) : v) + "%";
              },
            },
          }),
          title: {
            display: true,
            text: "Contact Rate (%)",
            color: TEXT,
            font: { family: commonFont.family, size: 12, weight: "600" },
            padding: { bottom: 8 },
          },
        },
        scales: {
          x: {
            grid: { color: "rgba(92, 186, 168, 0.2)" },
            ticks: { color: MUTED, font: commonFont },
            title: { display: true, text: "Week", color: MUTED, font: commonFont },
          },
          y: {
            min: 0,
            max: Math.max(10, niceCeil(rateMax + 5, 5)),
            grid: { color: "rgba(255, 204, 0, 0.15)" },
            ticks: {
              color: MUTED,
              font: commonFont,
              callback: function (v) {
                return v + "%";
              },
            },
          },
        },
      },
    });

    chartBar = new Chart(barEl.getContext("2d"), {
      type: "bar",
      data: {
        labels: weekLabels,
        datasets: [
          {
            label: "Calls Made",
            data: callsData,
            backgroundColor: weekLabels.map(function (_, i) {
              return i % 2 === 0 ? "rgba(255, 204, 0, 0.92)" : "rgba(92, 186, 168, 0.55)";
            }),
            borderColor: weekLabels.map(function (_, i) {
              return i % 2 === 0 ? SEAFOAM_DEEP : ACCENT;
            }),
            borderWidth: 2,
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: "index" },
        plugins: {
          legend: { display: false },
          tooltip: Object.assign({}, tooltipCommon, {
            callbacks: {
              label: function (ctx) {
                var v = ctx.parsed && ctx.parsed.y != null ? ctx.parsed.y : ctx.raw;
                return " Calls made: " + v;
              },
            },
          }),
          title: {
            display: true,
            text: "Calls Made",
            color: TEXT,
            font: { family: commonFont.family, size: 12, weight: "600" },
            padding: { bottom: 8 },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: MUTED, font: commonFont },
            title: { display: true, text: "Week", color: MUTED, font: commonFont },
          },
          y: {
            beginAtZero: true,
            max: Math.max(5, niceCeil(callsMax * 1.1, 25)),
            grid: { color: "rgba(92, 186, 168, 0.18)" },
            ticks: { color: MUTED, font: commonFont },
          },
        },
      },
    });

    initInternalCharts(commonFont, tooltipCommon);
    updateChartEmptyOverlays();
  }

  function initInternalCharts(commonFont, tooltipCommon) {
    var dEl = document.getElementById("chart-outcome-mix");
    if (!dEl) return;
    var legendFont = { family: commonFont.family, size: 9 };

    chartOutcome = new Chart(dEl.getContext("2d"), {
      type: "bar",
      data: {
        labels: [""],
        datasets: [
          {
            label: "Contact",
            data: [outcomeDonutData[0]],
            backgroundColor: "rgba(92, 186, 168, 0.88)",
            borderColor: SEAFOAM_DEEP,
            borderWidth: 1,
            stack: "outcome",
            borderSkipped: false,
          },
          {
            label: "Voicemail",
            data: [outcomeDonutData[1]],
            backgroundColor: "rgba(255, 204, 0, 0.9)",
            borderColor: ACCENT,
            borderWidth: 1,
            stack: "outcome",
            borderSkipped: false,
          },
          {
            label: "No contact",
            data: [outcomeDonutData[2]],
            backgroundColor: "rgba(160, 170, 168, 0.75)",
            borderColor: "#6a7572",
            borderWidth: 1,
            stack: "outcome",
            borderSkipped: false,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        layout: {
          padding: { left: 4, right: 4, top: 2, bottom: 0 },
        },
        datasets: {
          bar: {
            categoryPercentage: 1,
            barPercentage: 0.55,
          },
        },
        scales: {
          x: {
            stacked: true,
            display: false,
            grid: { display: false, drawBorder: false },
            ticks: { display: false },
          },
          y: {
            stacked: true,
            display: false,
            grid: { display: false, drawBorder: false },
            ticks: { display: false },
          },
        },
        plugins: {
          legend: {
            position: "bottom",
            align: "center",
            labels: {
              color: MUTED,
              font: legendFont,
              boxWidth: 10,
              padding: 5,
            },
          },
          title: {
            display: false,
            text: "Outcome Mix",
            color: TEXT,
            font: { family: commonFont.family, size: 12, weight: "600" },
            padding: { bottom: 4 },
          },
          tooltip: Object.assign({}, tooltipCommon, {
            callbacks: {
              label: function (ctx) {
                var val = ctx.raw;
                var sum = outcomeDonutData.reduce(function (a, b) {
                  return a + b;
                }, 0);
                var pct = sum ? ((val / sum) * 100).toFixed(1) : "0";
                return " " + ctx.dataset.label + ": " + val + " (" + pct + "%)";
              },
            },
          }),
        },
      },
    });
  }

  function rebuildCharts() {
    var fr = getFilteredRows();
    var series = buildWeeklySeries(fr);
    if (series.labels.length) {
      weekLabels = series.labels;
      contactRateData = series.rates;
      callsData = series.calls;
    } else {
      weekLabels = ["—"];
      contactRateData = [0];
      callsData = [0];
    }
    refreshInternalChartSeries(fr);
    destroyCharts();
    initCharts();
  }

  function refreshAll() {
    updateSummaryKpis();
    updateWeeklyRow();
    rebuildCharts();
    sortState = { key: null, dir: 1 };
    refreshTableData();
  }

  function escapeAttr(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;");
  }

  function renderTable(rows) {
    var tbody = document.getElementById("contact-tbody");
    if (!tbody) return;
    if (!rows.length) {
      var isDatasetEmpty = ALL_CONTACT_ROWS.length === 0;
      var outSel = document.getElementById("contact-outcome-filter");
      var inDateRange = getRowsInDateRange().length > 0;
      var partitionCol = getClientPartitionColumn();
      var partitionSel = document.getElementById("client-partition");
      var wantPart = partitionSel ? (partitionSel.value || "").trim() : "";
      var partitionOnly =
        wantPart &&
        wantPart !== CLIENT_PARTITION_DEFAULT &&
        partitionCol &&
        partitionSel &&
        !partitionSel.disabled &&
        inDateRange &&
        getDateFilteredRows().length === 0;
      var outcomeOnly =
        !partitionOnly &&
        outSel &&
        outSel.value !== "all" &&
        getDateFilteredRows().length > 0 &&
        getTableFilteredRows().length === 0;
      var hint;
      var title;
      if (isDatasetEmpty) {
        title = "No data loaded";
        hint =
          "No rows in the connected dataset. Upload or map data in Domo, then use Retry if needed.";
      } else if (partitionOnly) {
        title = "No rows for this client partition";
        hint =
          "No contacts match the selected partition in this date range. Pick the other partition above or widen the dates.";
      } else if (outcomeOnly) {
        title = "No rows for this outcome";
        hint =
          "No contacts match the selected outcome filter. Choose “All outcomes” or pick another type.";
      } else {
        title = "No results for this range";
        hint =
          "No contacts fall in this date range. Widen the range, clear dates to show all, or click Reset.";
      }
      tbody.innerHTML =
        '<tr><td colspan="6" class="table-empty">' +
        '<p class="table-empty__title">' +
        title +
        "</p>" +
        '<p class="table-empty__hint">' +
        escapeHtml(hint) +
        "</p>" +
        (!isDatasetEmpty && !outcomeOnly && !partitionOnly
          ? '<p class="table-empty__actions"><button type="button" class="btn btn--primary" id="slate-empty-widen">Show all dates</button></p>'
          : "") +
        (partitionOnly
          ? '<p class="table-empty__actions"><button type="button" class="btn btn--dark" id="slate-empty-partition">Try other partition</button></p>'
          : "") +
        (outcomeOnly
          ? '<p class="table-empty__actions"><button type="button" class="btn btn--dark" id="slate-empty-outcome">Show all outcomes</button></p>'
          : "") +
        "</td></tr>";
      var widen = document.getElementById("slate-empty-widen");
      if (widen) {
        widen.addEventListener("click", function () {
          var start = document.getElementById("start-date");
          var end = document.getElementById("end-date");
          if (start) start.value = "";
          if (end) end.value = "";
          updateDateRangePill();
          syncQuickSelectToDates();
          refreshAll();
        });
      }
      var showAllOut = document.getElementById("slate-empty-outcome");
      if (showAllOut) {
        showAllOut.addEventListener("click", function () {
          var o = document.getElementById("contact-outcome-filter");
          if (o) o.value = "all";
          refreshTableData();
        });
      }
      var tryPartition = document.getElementById("slate-empty-partition");
      if (tryPartition) {
        tryPartition.addEventListener("click", function () {
          var s = document.getElementById("client-partition");
          if (!s || s.options.length < 2) return;
          s.selectedIndex = s.selectedIndex === 0 ? 1 : 0;
          refreshAll();
        });
      }
      return;
    }
    tbody.innerHTML = rows
      .map(function (r) {
        var dk = r.dispKey || "no_contact";
        return (
          "<tr><td>" +
          escapeHtml(r.ref) +
          "</td><td>" +
          escapeHtml(r.name) +
          "</td><td>" +
          escapeHtml(formatDisplayDate(r.date)) +
          "</td><td>" +
          escapeHtml(r.phone) +
          "</td><td>" +
          '<span class="outcome-pill outcome-pill--' +
          escapeAttr(dk) +
          '">' +
          escapeHtml(r.dispLabel || dispositionLabel(dk)) +
          "</span></td>" +
          '<td class="cell-notes" title="' +
          escapeAttr(r.notes) +
          '">' +
          escapeHtml(r.notes) +
          "</td></tr>"
        );
      })
      .join("");
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getRowsInDateRange() {
    var start = document.getElementById("start-date");
    var end = document.getElementById("end-date");
    if (!start || !end || !start.value || !end.value) {
      return ALL_CONTACT_ROWS.slice();
    }
    var sv = start.value;
    var ev = end.value;
    return ALL_CONTACT_ROWS.filter(function (r) {
      if (!r.date) return false;
      return r.date >= sv && r.date <= ev;
    });
  }

  function rowMatchesClientPartition(raw, col, selectedTrimmed) {
    var cell = cellString(raw[col]).trim().toLowerCase();
    if (!cell || !selectedTrimmed) return false;
    var sel = selectedTrimmed.toLowerCase();
    if (sel === "wpunj") {
      if (cell === "wpunj") return true;
      if (cell.indexOf("william paterson") !== -1) return true;
      return false;
    }
    return cell === sel;
  }

  function applyClientPartitionFilter(rows) {
    var sel = document.getElementById("client-partition");
    if (!sel || sel.disabled) return rows.slice();
    var want = (sel.value || "").trim();
    if (!want) return rows.slice();
    // Cal Poly Humboldt: original dashboard data is this feed; do not filter by client column (prior behavior).
    if (want === CLIENT_PARTITION_DEFAULT) return rows.slice();
    var col = getClientPartitionColumn();
    if (!col) return rows.slice();
    return rows.filter(function (r) {
      return rowMatchesClientPartition(r._raw, col, want);
    });
  }

  function getDateFilteredRows() {
    return applyClientPartitionFilter(getRowsInDateRange());
  }

  function getFilteredRows() {
    return getDateFilteredRows();
  }

  function getTableFilteredRows() {
    var rows = getDateFilteredRows();
    var sel = document.getElementById("contact-outcome-filter");
    var v = sel && sel.value ? sel.value : "all";
    if (v === "all") return rows;
    return rows.filter(function (r) {
      return (r.dispKey || "no_contact") === v;
    });
  }

  function sortTableDataInPlace() {
    if (!sortState.key) return;
    var key = sortState.key;
    var dir = sortState.dir;
    tableData.sort(function (a, b) {
      var va = a[key];
      var vb = b[key];
      if (key === "date") {
        va = new Date(va + "T12:00:00").getTime();
        vb = new Date(vb + "T12:00:00").getTime();
      } else if (key === "dispKey") {
        var order = { contact: 1, voicemail: 2, no_contact: 3 };
        va = order[a.dispKey] || 0;
        vb = order[b.dispKey] || 0;
      } else {
        va = String(va).toLowerCase();
        vb = String(vb).toLowerCase();
      }
      if (va < vb) return -dir;
      if (va > vb) return dir;
      return 0;
    });
  }

  function updateTableMeta() {
    var el = document.getElementById("table-meta");
    if (!el) return;
    var start = document.getElementById("start-date");
    var end = document.getElementById("end-date");
    var n = tableData.length;
    var hasRange = start && end && start.value && end.value;
    var outSel = document.getElementById("contact-outcome-filter");
    var outExtra = "";
    if (outSel && outSel.value !== "all") {
      var opt = outSel.options[outSel.selectedIndex];
      outExtra = " Filtered by outcome: " + (opt ? opt.text : outSel.value) + ".";
    }
    var partSel = document.getElementById("client-partition");
    if (partSel && !partSel.disabled && (partSel.value || "").trim()) {
      var pv = partSel.value.trim();
      if (pv !== CLIENT_PARTITION_DEFAULT) {
        var popt = partSel.options[partSel.selectedIndex];
        outExtra += " Client partition: " + (popt ? popt.text : partSel.value) + ".";
      }
    }
    el.textContent =
      "Showing " +
      n +
      " contact" +
      (n === 1 ? "" : "s") +
      (hasRange ? " in the selected date range." : " (all dates).") +
      outExtra;
  }

  function updateSortHeaders() {
    document.querySelectorAll(".data-table thead th[data-sort]").forEach(function (th) {
      th.classList.remove("is-sorted-asc", "is-sorted-desc");
      var hint = th.querySelector(".sort-hint");
      if (hint) hint.textContent = "⇅";
      var colKey = th.getAttribute("data-sort");
      if (sortState.key === colKey) {
        th.classList.add(sortState.dir === 1 ? "is-sorted-asc" : "is-sorted-desc");
        if (hint) hint.textContent = sortState.dir === 1 ? "↑" : "↓";
      }
    });
  }

  function refreshTableData() {
    tableData = getTableFilteredRows();
    sortTableDataInPlace();
    renderTable(tableData);
    updateTableMeta();
    updateSortHeaders();
  }

  function sortRows(key) {
    if (sortState.key === key) {
      sortState.dir = -sortState.dir;
    } else {
      sortState.key = key;
      sortState.dir = 1;
    }
    sortTableDataInPlace();
    renderTable(tableData);
    updateTableMeta();
    updateSortHeaders();
  }

  function wireTableSort() {
    var headers = document.querySelectorAll(".data-table thead th[data-sort]");
    headers.forEach(function (th) {
      th.addEventListener("click", function () {
        sortRows(th.getAttribute("data-sort"));
      });
      th.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          sortRows(th.getAttribute("data-sort"));
        }
      });
    });
  }

  function wireCollapse() {
    var btn = document.getElementById("btn-collapse");
    var body = document.getElementById("contact-log-body");
    if (!btn || !body) return;
    btn.addEventListener("click", function () {
      var expanded = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", expanded ? "false" : "true");
      body.classList.toggle("is-collapsed", expanded);
      btn.innerHTML =
        (expanded ? "Expand" : "Collapse") +
        '<span class="btn--collapse__chev" aria-hidden="true"></span>';
    });
  }

  function wireFilters() {
    var apply = document.getElementById("btn-apply");
    var reset = document.getElementById("btn-reset");
    var clear = document.getElementById("clear-range");
    var start = document.getElementById("start-date");
    var end = document.getElementById("end-date");
    var quick = document.getElementById("quick-select");

    if (apply) {
      apply.addEventListener("click", function () {
        updateDateRangePill();
        syncQuickSelectToDates();
        refreshAll();
      });
    }
    if (reset && start && end && quick) {
      reset.addEventListener("click", function () {
        applyDefaultDateRangeFromData();
        syncQuickSelectToDates();
        var part = document.getElementById("client-partition");
        if (part) part.value = CLIENT_PARTITION_DEFAULT;
        var outf = document.getElementById("contact-outcome-filter");
        if (outf) outf.value = "all";
        updateDateRangePill();
        sortState = { key: null, dir: 1 };
        refreshAll();
      });
    }
    if (clear && start && end) {
      clear.addEventListener("click", function () {
        start.value = "";
        end.value = "";
        updateDateRangePill();
        syncQuickSelectToDates();
        refreshAll();
      });
    }

    if (quick && start && end) {
      quick.addEventListener("change", function () {
        if (quick.value === "_custom") return;
        setQuickRange(quick.value);
        updateDateRangePill();
        refreshAll();
      });
    }

    var partSel = document.getElementById("client-partition");
    if (partSel) {
      partSel.addEventListener("change", function () {
        updateDateRangePill();
        refreshAll();
      });
    }
  }

  function syncClientPartitionControl() {
    var sel = document.getElementById("client-partition");
    if (!sel) return;
    if (!ALL_CONTACT_ROWS.length) {
      sel.disabled = true;
      sel.setAttribute("aria-disabled", "true");
      sel.title = "Load data to choose a client partition.";
      return;
    }
    sel.disabled = false;
    sel.removeAttribute("aria-disabled");
    if (!getClientPartitionColumn()) {
      sel.title =
        "Map Client / School / Institution (or Client Partition) in Domo to enable WPUNJ filtering.";
    } else {
      sel.removeAttribute("title");
    }
  }

  function wireChartResizeObserver() {
    if (typeof ResizeObserver === "undefined") return;
    var root = document.getElementById("dashboard-charts-observe-root");
    var fallback = document.querySelector(".panel--charts");
    var target = root || fallback;
    if (!target) return;
    if (chartResizeObserver) chartResizeObserver.disconnect();
    chartResizeObserver = new ResizeObserver(function () {
      window.requestAnimationFrame(function () {
        if (chartLine) chartLine.resize();
        if (chartBar) chartBar.resize();
        if (chartOutcome) chartOutcome.resize();
      });
    });
    chartResizeObserver.observe(target);
    var outcomeMixHost = document.querySelector(".table-block__outcome-mix");
    if (outcomeMixHost) chartResizeObserver.observe(outcomeMixHost);
  }

  function loadData() {
    showError("");
    setLoading(true);

    fetchDatasetJson(DATA_ALIAS)
      .then(normalizeDatasetResponse)
      .then(function (rows) {
        if (!Array.isArray(rows)) rows = [];
        ALL_CONTACT_ROWS = [];
        resetColumns();
        if (rows.length) {
          hydrateColumns(rows[0]);
          ALL_CONTACT_ROWS = rows.map(function (raw) {
            var c = rowToContact(raw);
            c.dispKey = classifyRowDisposition(raw);
            c.dispLabel = dispositionLabel(c.dispKey);
            return c;
          });
        }
        applyDefaultDateRangeFromData();
        rebuildQuickSelectWeeks();
        syncQuickSelectToDates();
        syncClientPartitionControl();
        updateDateRangePill();
        setLoading(false);
        refreshAll();
      })
      .catch(function (err) {
        console.error(err);
        ALL_CONTACT_ROWS = [];
        rebuildQuickSelectWeeks();
        syncQuickSelectToDates();
        syncClientPartitionControl();
        setLoading(false);
        showError(
          (err && err.message) ||
            formatDatasetLoadFailure(DATA_ALIAS, err).message
        );
        refreshAll();
      });
  }

  function toCsvValue(s) {
    var t = String(s === null || s === undefined ? "" : s);
    if (/[",\r\n]/.test(t)) return '"' + t.replace(/"/g, '""') + '"';
    return t;
  }

  function csvExportFilename() {
    var start = document.getElementById("start-date");
    var end = document.getElementById("end-date");
    if (start && end && start.value && end.value) {
      return "contact-export_" + start.value + "_to_" + end.value + ".csv";
    }
    return "contact-export_" + ymdFromDate(new Date()) + ".csv";
  }

  function exportContactTableCsv() {
    var headers = ["Reference", "Name", "Date", "Phone", "Outcome", "Notes"];
    var lines = [headers.map(toCsvValue).join(",")];
    tableData.forEach(function (r) {
      var dk = r.dispKey || "no_contact";
      lines.push(
        [
          toCsvValue(r.ref),
          toCsvValue(r.name),
          toCsvValue(formatDisplayDate(r.date)),
          toCsvValue(r.phone),
          toCsvValue(r.dispLabel || dispositionLabel(dk)),
          toCsvValue(r.notes),
        ].join(",")
      );
    });
    var blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    var name = csvExportFilename();
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function replaceCanvasesWithSnapshots(clone, liveRoot) {
    var liveList = liveRoot.querySelectorAll("canvas");
    var cloneList = clone.querySelectorAll("canvas");
    var i;
    for (i = 0; i < cloneList.length; i++) {
      if (i >= liveList.length) break;
      try {
        var dataUrl = liveList[i].toDataURL("image/png");
        var img = document.createElement("img");
        img.src = dataUrl;
        img.alt = "";
        img.style.maxWidth = "100%";
        img.style.height = "auto";
        img.style.display = "block";
        cloneList[i].parentNode.replaceChild(img, cloneList[i]);
      } catch (err) {
        console.warn("Chart snapshot skipped", err);
      }
    }
  }

  function buildPrintWindowHtml(innerHtml) {
    var links = "";
    var list = document.querySelectorAll('link[rel="stylesheet"]');
    var n;
    for (n = 0; n < list.length; n++) {
      links += '<link rel="stylesheet" href="' + escapeAttr(list[n].href) + '"/>';
    }
    var inline =
      "html,body{margin:0;background:#fff;}" +
      ".table-scroll{max-height:none!important;overflow:visible!important}" +
      ".data-table thead th{position:static!important}" +
      ".cell-notes{max-width:none!important;white-space:normal!important;overflow:visible!important}" +
      ".chart-box canvas,.chart-box img{display:block;max-width:100%!important;height:auto!important}";
    return (
      "<!DOCTYPE html><html><head>" +
      '<meta charset="utf-8"/>' +
      "<title>Dashboard — Save as PDF</title>" +
      links +
      "<style>" +
      inline +
      "</style></head><body class=\"slate-print-pdf\">" +
      innerHtml +
      "</body></html>"
    );
  }

  function exportDashboardPdf() {
    var root = document.getElementById("dashboard-pdf-root");
    var btnPdf = document.getElementById("btn-export-pdf");
    if (!root) return;

    var contactBody = document.getElementById("contact-log-body");
    var collapseBtn = document.getElementById("btn-collapse");
    var wasCollapsed = !!(contactBody && contactBody.classList.contains("is-collapsed"));

    function restoreCollapse() {
      if (wasCollapsed && contactBody) {
        contactBody.classList.add("is-collapsed");
        if (collapseBtn) {
          collapseBtn.setAttribute("aria-expanded", "false");
          collapseBtn.innerHTML =
            "Expand" + '<span class="btn--collapse__chev" aria-hidden="true"></span>';
        }
      }
      if (chartLine) chartLine.resize();
      if (chartBar) chartBar.resize();
      if (chartOutcome) chartOutcome.resize();
    }

    window.scrollTo(0, 0);
    if (chartLine) chartLine.resize();
    if (chartBar) chartBar.resize();
    if (chartOutcome) chartOutcome.resize();

    if (btnPdf) btnPdf.disabled = true;

    var clone = root.cloneNode(true);
    var excludes = clone.querySelectorAll(".pdf-exclude");
    var j;
    for (j = 0; j < excludes.length; j++) {
      excludes[j].parentNode.removeChild(excludes[j]);
    }

    var scrollEl = clone.querySelector(".table-scroll");
    if (scrollEl) {
      scrollEl.classList.remove("is-collapsed");
      scrollEl.style.maxHeight = "none";
      scrollEl.style.overflow = "visible";
      scrollEl.style.display = "block";
    }

    replaceCanvasesWithSnapshots(clone, root);

    var html = buildPrintWindowHtml(clone.innerHTML);
    var win = window.open("", "_blank");

    var safetyBtn = window.setTimeout(function () {
      if (btnPdf) btnPdf.disabled = false;
    }, 60000);

    function releaseBtn() {
      window.clearTimeout(safetyBtn);
      if (btnPdf) btnPdf.disabled = false;
    }

    if (!win) {
      releaseBtn();
      window.alert(
        "Pop-up was blocked. Allow pop-ups for this Domo site, or press Ctrl+P (Cmd+P) and choose Save as PDF."
      );
      if (wasCollapsed && contactBody) {
        contactBody.classList.remove("is-collapsed");
        if (collapseBtn) {
          collapseBtn.setAttribute("aria-expanded", "true");
          collapseBtn.innerHTML =
            "Collapse" + '<span class="btn--collapse__chev" aria-hidden="true"></span>';
        }
      }
      document.body.classList.add("slate-print-pdf");
      window.addEventListener(
        "afterprint",
        function () {
          document.body.classList.remove("slate-print-pdf");
          restoreCollapse();
        },
        { once: true }
      );
      window.print();
      return;
    }

    try {
      win.document.open();
      win.document.write(html);
      win.document.close();
    } catch (e) {
      console.error(e);
      releaseBtn();
      try {
        win.close();
      } catch (e2) {}
      window.alert("Could not open the print window. Try Ctrl+P and Save as PDF.");
      return;
    }

    window.setTimeout(function () {
      try {
        win.focus();
        win.addEventListener(
          "afterprint",
          function () {
            releaseBtn();
            try {
              win.close();
            } catch (e3) {}
          },
          { once: true }
        );
        win.print();
        releaseBtn();
      } catch (e4) {
        console.error(e4);
        releaseBtn();
        try {
          win.close();
        } catch (e5) {}
      }
    }, 300);
  }

  function wirePdfExport() {
    var btn = document.getElementById("btn-export-pdf");
    if (btn) {
      btn.addEventListener("click", function () {
        exportDashboardPdf();
      });
    }
  }

  function wireOutcomeAndExport() {
    var sel = document.getElementById("contact-outcome-filter");
    if (sel) {
      sel.addEventListener("change", function () {
        refreshTableData();
      });
    }
    var exp = document.getElementById("btn-export-csv");
    if (exp) {
      exp.addEventListener("click", function () {
        exportContactTableCsv();
      });
    }
  }

  function main() {
    rebuildQuickSelectWeeks();
    wireTableSort();
    wireCollapse();
    wireFilters();
    wireOutcomeAndExport();
    wirePdfExport();
    wireChartResizeObserver();
    var retry = document.getElementById("slate-retry");
    if (retry) {
      retry.addEventListener("click", function () {
        loadData();
      });
    }
    loadData();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", main);
  } else {
    main();
  }
})();
