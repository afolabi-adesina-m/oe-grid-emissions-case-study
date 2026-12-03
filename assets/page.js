/* global Plotly, CASE */
(function () {
  "use strict";
  var C = window.CASE;
  if (!C) return;

  var NAVY = C.colours.navy;
  var TEAL = C.colours.teal;
  var GREY = C.colours.grey;
  var PRIOR_COL = C.colours.prior;
  var AXIS = "#D5DCE4";
  var GRID = "#EEF2F6";
  var FONT = "Arial, Helvetica, sans-serif";
  var CAL = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
  var UNIT = "t CO2e/MWh";
  var state = {
    a: C.default.a,
    b: C.default.b,
    mode: "all",
    monthIndex: 12,
    compare: true
  };

  function $(id) { return document.getElementById(id); }
  function region(id) { return C.data[id]; }
  function monthAt(i) { return C.months[i]; }
  function colourOf(slot) { return slot === "a" ? NAVY : TEAL; }
  function selectedMonth() {
    return state.mode === "month" ? monthAt(state.monthIndex) : null;
  }
  function partnerKey(key) {
    var m = C.months.find(function (x) { return x.key === key; });
    if (!m) return null;
    var other = m.yearKind === "head" ? shiftKey(key, -12) : shiftKey(key, 12);
    return C.months.some(function (x) { return x.key === other; }) ? other : null;
  }
  function shiftKey(key, deltaMonths) {
    var i = C.months.findIndex(function (x) { return x.key === key; });
    if (i < 0) return null;
    var t = C.months[i + deltaMonths];
    return t ? t.key : null;
  }

  function num(x) {
    if (x === null || x === undefined || isNaN(x)) return "n/a";
    var v = Number(x);
    if (v > 0 && v < 0.005) return "less than 0.01";
    if (Math.abs(v) < 0.1) return v.toFixed(3);
    return v.toFixed(2);
  }
  function pct(x, d) {
    if (d === undefined) d = 0;
    return (Number(x) * 100).toFixed(d) + "%";
  }
  function hs(h) {
    h = Number(h);
    if (h === 0) return "12 am";
    if (h === 12) return "12 pm";
    return h < 12 ? h + " am" : (h - 12) + " pm";
  }
  // Clock time with half hours, for South Australia (market time is Australian Eastern Standard Time, South Australian clocks are 30 minutes behind or ahead).
  function hsHalf(x) {
    x = ((x % 24) + 24) % 24;
    var h = Math.floor(x), half = x - h >= 0.5;
    if (!half) return hs(h);
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ":30 " + (h < 12 ? "am" : "pm");
  }
  // Local clock reading of a market time hour. Market time is Australian Eastern Standard Time for every
  // National Electricity Market region (Australian Western Standard Time for Western Australia), with no daylight saving.
  function clockShort(id, h) {
    if (id === "NSW1" || id === "VIC1" || id === "TAS1") return hs((h + 1) % 24) + " on clocks in daylight saving";
    if (id === "SA1") return hsHalf(h - 0.5) + " or " + hsHalf(h + 0.5) + " on clocks";
    return "same on local clocks";
  }
  function clockSentence(id, h) {
    var who = { NSW1: "New South Wales", VIC1: "Victorian", TAS1: "Tasmanian", SA1: "South Australian", QLD1: "Queensland", WEM: "Western Australian" }[id];
    if (id === "NSW1" || id === "VIC1" || id === "TAS1")
      return "This is market time. On " + who + " clocks it is " + hs((h + 1) % 24) + " during daylight saving (early October to early April) and " + hs(h) + " for the rest of the year.";
    if (id === "SA1")
      return "This is market time. On South Australian clocks it is " + hsHalf(h + 0.5) + " during daylight saving (early October to early April) and " + hsHalf(h - 0.5) + " for the rest of the year.";
    return "This is market time, which matches " + who + " clocks all year.";
  }
  // Change in intensity. When both years are below 0.05 t CO2e/MWh a percentage exaggerates a tiny change, so the actual change is shown.
  function intensityChange(p, h) {
    var d = h - p, rel = p ? d / p * 100 : 0;
    var small = Math.abs(p) < 0.05 && Math.abs(h) < 0.05;
    var down = d < 0;
    if (small) {
      var a = Math.abs(d);
      if (a < 0.0005) return { short: "no change", phrase: "about the same as in 2025, which was " + num(p) + " " + UNIT, down: false, same: true };
      var txt = a.toFixed(3) + " " + UNIT;
      return { short: (down ? "▼ " : "▲ ") + txt, phrase: (down ? "Down " : "Up ") + txt + " on 2025, which was " + num(p) + " " + UNIT, down: down, same: false };
    }
    var r = Math.abs(rel).toFixed(1);
    if (Number(r) === 0) return { short: "no change", phrase: "about the same as in 2025, which was " + num(p) + " " + UNIT, down: false, same: true };
    return { short: (down ? "▼ " : "▲ ") + r + "%", phrase: r + "% " + (down ? "lower" : "higher") + " than 2025, which was " + num(p) + " " + UNIT, down: down, same: false };
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function fmtEmissions(t) {
    if (t >= 1e6) return (t / 1e6).toFixed(1) + " million t";
    if (t >= 1000) return Math.round(t / 1000) + " thousand t";
    return Math.round(t) + " t";
  }

  function baseLayout(height, extra) {
    var layout = {
      font: { family: FONT, size: 12, color: NAVY },
      paper_bgcolor: "white",
      plot_bgcolor: "white",
      height: height,
      margin: { l: 52, r: 10, t: 8, b: 36 },
      showlegend: false,
      hoverlabel: { font: { family: FONT, size: 13 }, bgcolor: "white", bordercolor: AXIS },
      separators: ".,",
      xaxis: {
        showgrid: false, linecolor: AXIS, ticks: "outside", tickcolor: AXIS, ticklen: 3,
        tickfont: { color: GREY, size: 11 }, titlefont: { size: 11, color: GREY }, zeroline: false
      },
      yaxis: {
        gridcolor: GRID, gridwidth: 1, zeroline: false, linecolor: AXIS, nticks: 5,
        tickfont: { color: GREY, size: 11 }, titlefont: { size: 11, color: GREY }, showline: false
      }
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) {
        if (k === "xaxis" || k === "yaxis" || k === "yaxis2" || k === "xaxis2") {
          layout[k] = Object.assign({}, layout[k] || {}, extra[k]);
        } else {
          layout[k] = extra[k];
        }
      });
    }
    return layout;
  }

  function mark(x, y, title, detail, colour) {
    return {
      type: "scatter", x: [x], y: [y], mode: "markers", name: title, showlegend: false,
      marker: { size: 11, color: "white", symbol: "circle", line: { width: 2.2, color: colour } },
      hovertemplate: title + "<br>" + detail + "<extra></extra>",
      cliponaxis: false
    };
  }

  function highlightShape(x0, x1, xref) {
    return {
      type: "rect", xref: xref || "x", yref: "paper",
      x0: x0, x1: x1, y0: 0, y1: 1,
      fillcolor: "rgba(19,168,158,0.14)", line: { width: 0 }, layer: "below"
    };
  }

  function highlightColumn(index) {
    return {
      type: "rect", xref: "x", yref: "paper",
      x0: index - 0.5, x1: index + 0.5, y0: 0, y1: 1,
      fillcolor: "rgba(19,168,158,0.07)",
      line: { color: TEAL, width: 2 },
      layer: "above"
    };
  }

  function yearDivider(x) {
    return {
      type: "line", xref: "x", yref: "paper",
      x0: x, x1: x, y0: 0, y1: 1,
      line: { color: NAVY, width: 1.2, dash: "dot" }, layer: "above"
    };
  }

  function yearBand(mode) {
    if (mode === "prior") return highlightShape(-0.5, 11.5);
    if (mode === "head") return highlightShape(11.5, 23.5);
    return null;
  }

  function htmlLegend(items) {
    return items.map(function (it) {
      var kind = it.kind || "swatch";
      var style = kind === "dash"
        ? 'border-top-color:' + it.colour
        : 'background:' + it.colour + ';border-color:' + it.colour;
      return '<span class="leg-item"><span class="leg-' + kind + '" style="' + style + '"></span>' + escapeHtml(it.label) + "</span>";
    }).join("");
  }

  function scaleLegend() {
    return '<span>Cleaner</span><span class="scale-bar"></span><span>Dirtier</span><span class="scale-unit">' + UNIT + "</span>";
  }

  function optionLabel(id) {
    if (id === "WEM") return "Western Australia (Wholesale Electricity Market)";
    return C.names[id];
  }

  function fillSelects() {
    ["region-a", "region-b"].forEach(function (sid, idx) {
      var el = $(sid);
      el.innerHTML = C.regions.map(function (id) {
        return '<option value="' + id + '">' + escapeHtml(optionLabel(id)) + "</option>";
      }).join("");
      el.value = idx === 0 ? state.a : state.b;
    });
  }

  function bindControls() {
    $("region-a").addEventListener("change", function () {
      var v = this.value;
      if (v === state.b) { state.b = state.a; $("region-b").value = state.b; }
      state.a = v;
      renderAll();
    });
    $("region-b").addEventListener("change", function () {
      var v = this.value;
      if (v === state.a) { state.a = state.b; $("region-a").value = state.a; }
      state.b = v;
      renderAll();
    });
    $("btn-all").addEventListener("click", function () { state.mode = "all"; renderAll(); });
    $("btn-prior").addEventListener("click", function () { state.mode = "prior"; renderAll(); });
    $("btn-head").addEventListener("click", function () { state.mode = "head"; renderAll(); });
    $("month-slider").addEventListener("input", function () {
      state.monthIndex = Number(this.value);
      state.mode = "month";
      renderAll();
    });
    $("month-compare").addEventListener("change", function () {
      state.compare = this.checked;
      renderAll();
    });
  }

  function syncControlUI() {
    $("btn-all").classList.toggle("is-on", state.mode === "all");
    $("btn-prior").classList.toggle("is-on", state.mode === "prior");
    $("btn-head").classList.toggle("is-on", state.mode === "head");
    $("month-slider").value = String(state.monthIndex);
    var label, valuetext;
    if (state.mode === "month") {
      var m = monthAt(state.monthIndex);
      label = m.long;
      if (m.key === "2024-12") label += " (from 3 December)";
      valuetext = m.long;
    } else if (state.mode === "prior") {
      label = "2025";
      valuetext = label;
    } else if (state.mode === "head") {
      label = "2026";
      valuetext = label;
    } else {
      label = "All months";
      valuetext = label;
    }
    $("month-label").textContent = label;
    $("month-slider").setAttribute("aria-valuetext", valuetext);
    if (activeTab === "comparison") $("regions-line").textContent = region(state.a).name + " and " + region(state.b).name;
    var note = $("region-note");
    var notes = [];
    if (state.a === "WEM" || state.b === "WEM") notes.push(C.notes.WEM);
    if (notes.length) { note.hidden = false; note.textContent = notes.join(" "); }
    else { note.hidden = true; note.textContent = ""; }
  }

  function infoTip(id, text) {
    return '<span class="has-tip" tabindex="0" role="group" aria-describedby="' + id + '">' +
      '<span class="info" aria-hidden="true">i</span>' +
      '<span class="tip" id="' + id + '" role="tooltip">' + escapeHtml(text) + "</span></span>";
  }

  function hourTip(which, nowH, nowI, oldH, oldI) {
    var also = nowH === oldH ? "also " : "";
    return "Average intensity at this hour was " + num(nowI) + " " + UNIT +
      ". In 2025 the " + which + " hour was " + also + hs(oldH) + " (" + num(oldI) + " " + UNIT + ").";
  }

  function kpiCard(label, value, unit, tip, tipId) {
    var unitHtml = unit
      ? '<div class="u' + (unit.length > 14 ? " u-wrap" : "") + '">' + escapeHtml(unit) + "</div>"
      : '<div class="u u-empty">&nbsp;</div>';
    return '<div class="kpi has-tip" tabindex="0" role="group" aria-describedby="' + tipId + '">' +
      '<div class="kl">' + escapeHtml(label) + ' <span class="info" aria-hidden="true">i</span></div>' +
      '<div class="kv">' + escapeHtml(value) + "</div>" + unitHtml +
      '<div class="tip" id="' + tipId + '" role="tooltip">' + escapeHtml(tip) + "</div></div>";
  }

  function kpisFor(id, slot) {
    var h = region(id).head, p = region(id).prior;
    var cards = [
      kpiCard("Average intensity", num(h.intensity), UNIT,
        cap(intensityChange(p.intensity, h.intensity).phrase) + ".",
        "tip-" + slot + "-intensity"),
      kpiCard("Renewable share", pct(h.ren), "",
        shareWords(p.ren, h.ren, true, true) + " on 2025, which was " + pct(p.ren) + ".",
        "tip-" + slot + "-renewable"),
      kpiCard("Cleanest hour", hs(h.clean_h), "market time; " + clockShort(id, h.clean_h),
        hourTip("cleanest", h.clean_h, h.clean_i, p.clean_h, p.clean_i) + " " + clockSentence(id, h.clean_h),
        "tip-" + slot + "-clean"),
      kpiCard("Dirtiest hour", hs(h.dirty_h), "market time; " + clockShort(id, h.dirty_h),
        hourTip("dirtiest", h.dirty_h, h.dirty_i, p.dirty_h, p.dirty_i) + " " + clockSentence(id, h.dirty_h),
        "tip-" + slot + "-dirty"),
      kpiCard("Avoided per MWh", num(h.saving), "t CO2e",
        "Tonnes of carbon dioxide equivalent avoided when 1 MWh of use moves from the dirtiest hour to the cleanest hour. In 2025 it was " + num(p.saving) + " t CO2e.",
        "tip-" + slot + "-saving")
    ];
    // Renewable tip is rebuilt below.
    cards[1] = kpiCard("Renewable share", pct(h.ren), "",
      cap(shareWords(p.ren, h.ren, true, true)) + " on 2025, which was " + pct(p.ren) + ".",
      "tip-" + slot + "-renewable");
    return '<div class="col"><h3 class="region" style="border-color:' + colourOf(slot) + '">' + escapeHtml(region(id).name) + "</h3>" +
      '<div class="kpis">' + cards.join("") + "</div></div>";
  }

  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  function shareWords(a, b, betterUp, asPhrase) {
    var d = (b - a) * 100;
    if (Math.abs(d) < 0.05) return asPhrase ? "about the same" : "same";
    var word = d > 0 ? "up" : "down";
    return word + " " + Math.abs(d).toFixed(1) + (asPhrase ? " points" : " pts");
  }

  function deltaShare(a, b, betterUp) {
    var d = (b - a) * 100;
    if (Math.abs(d) < 0.05) return { text: "same", kind: "same" };
    var up = d > 0;
    var kind = (up === betterUp) ? "better" : "worse";
    return { text: (up ? "▲ " : "▼ ") + Math.abs(d).toFixed(1) + " pts", kind: kind };
  }

  function deltaPct(a, b, betterDown) {
    if (!a) return { text: "n/a", kind: "same" };
    var x = b / a - 1;
    if (Math.abs(x) * 100 < 0.05) return { text: "same", kind: "same" };
    var down = x < 0;
    var kind = (down === betterDown) ? "better" : "worse";
    return { text: (down ? "▼ " : "▲ ") + (Math.abs(x) * 100).toFixed(1) + "%", kind: kind };
  }
  function deltaIntensity(a, b) {
    var c = intensityChange(a, b);
    if (c.same) return { text: "same", kind: "same" };
    return { text: c.short, kind: c.down ? "better" : "worse" };
  }

  function deltaHour(a, b) {
    if (a === b) return { text: "same hour", kind: "same" };
    return { text: "hour changed", kind: "same" };
  }

  function deltaSaving(a, b) {
    var d = b - a;
    if (Math.abs(d) < 0.005) return { text: "same", kind: "same" };
    return { text: (d > 0 ? "▲ " : "▼ ") + Math.abs(d).toFixed(2), kind: "same" };
  }

  function chgCell(item) {
    return '<td class="chg chg-' + item.kind + '">' + escapeHtml(item.text) + "</td>";
  }

  function deltaHead() {
    return '<th class="delta has-tip" tabindex="0" aria-label="Change from 2025 to 2026">' +
      "Δ<span class=\"tip\" role=\"tooltip\">Change from 2025 to 2026</span></th>";
  }

  function renderTable() {
    var ids = [state.a, state.b];
    var rows = [
      { lab: "Average intensity", val: function (s) { return num(s.intensity); }, chg: function (p, h) { return deltaIntensity(p.intensity, h.intensity); } },
      { lab: "Renewable share", val: function (s) { return pct(s.ren, 1); }, chg: function (p, h) { return deltaShare(p.ren, h.ren, true); } },
      { lab: "Coal share", val: function (s) { return pct(s.coal, 1); }, chg: function (p, h) { return deltaShare(p.coal, h.coal, false); } },
      { lab: "Cleanest hour", val: function (s) { return hs(s.clean_h); }, chg: function (p, h) { return deltaHour(p.clean_h, h.clean_h); } },
      { lab: "Dirtiest hour", val: function (s) { return hs(s.dirty_h); }, chg: function (p, h) { return deltaHour(p.dirty_h, h.dirty_h); } },
      { lab: "Avoided per MWh", val: function (s) { return num(s.saving); }, chg: function (p, h) { return deltaSaving(p.saving, h.saving); } },
      { lab: "Total emissions", val: function (s) { return fmtEmissions(s.em_t); }, chg: function (p, h) { return deltaPct(p.em_t, h.em_t, true); } }
    ];
    var head = "<tr><th rowspan='2'>Measure</th><th colspan='3'>" + escapeHtml(region(ids[0]).name) +
      "</th><th colspan='3'>" + escapeHtml(region(ids[1]).name) + "</th></tr>" +
      "<tr><th>2025</th><th>2026</th>" + deltaHead() +
      "<th>2025</th><th>2026</th>" + deltaHead() + "</tr>";
    var body = rows.map(function (row) {
      var cells = ids.map(function (id) {
        var p = region(id).prior, h = region(id).head;
        return "<td>" + escapeHtml(row.val(p)) + "</td><td><strong>" + escapeHtml(row.val(h)) + "</strong></td>" + chgCell(row.chg(p, h));
      }).join("");
      return "<tr><th scope='row'>" + escapeHtml(row.lab) + "</th>" + cells + "</tr>";
    }).join("");
    var wide = '<div class="tablewrap yoy-wide"><table class="yoy"><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>";
    var narrow = ids.map(function (id, idx) {
      var sub = "<tr><th>Measure</th><th>2025</th><th>2026</th>" + deltaHead() + "</tr>";
      var bodyR = rows.map(function (row) {
        var p = region(id).prior, h = region(id).head;
        return "<tr><th scope='row'>" + escapeHtml(row.lab) + "</th><td>" + escapeHtml(row.val(p)) +
          "</td><td><strong>" + escapeHtml(row.val(h)) + "</strong></td>" + chgCell(row.chg(p, h)) + "</tr>";
      }).join("");
      return '<h3 class="region" style="border-color:' + colourOf(idx === 0 ? "a" : "b") + '">' + escapeHtml(region(id).name) + "</h3>" +
        '<div class="tablewrap"><table class="yoy"><thead>' + sub + "</thead><tbody>" + bodyR + "</tbody></table></div>";
    }).join("");
    $("yoy-mount").innerHTML = wide + '<div class="yoy-narrow">' + narrow + "</div>";
  }

  function directionClause(name, metric, prior, head, unit, betterDown) {
    var x = head / prior - 1;
    var verb;
    if (Math.abs(x) * 100 < 0.5) verb = "stayed at " + num(head) + unit;
    else if (x < 0) verb = "fell to " + num(head) + unit;
    else verb = "rose to " + num(head) + unit;
    return (metric ? metric + " " : "") + verb + " in " + name;
  }

  function renderFindings() {
    var A = region(state.a), B = region(state.b);
    var items = [
      cap(directionClause(A.name, "Intensity", A.prior.intensity, A.head.intensity, " " + UNIT, true)) +
        " and " + directionClause(B.name, "", B.prior.intensity, B.head.intensity, "", true) + ".",
      "Renewable share " + shareWords(A.prior.ren, A.head.ren, true, true) + " to " + pct(A.head.ren) + " in " + A.name +
        " and " + shareWords(B.prior.ren, B.head.ren, true, true) + " to " + pct(B.head.ren) + " in " + B.name + ".",
      "The cleanest hour, in market time, is " + hs(A.head.clean_h) + " in " + A.name + " (" + clockShort(state.a, A.head.clean_h) + ") and " +
        hs(B.head.clean_h) + " in " + B.name + " (" + clockShort(state.b, B.head.clean_h) + ").",
      "Shifting 1 MWh avoids " + num(A.head.saving) + " t CO2e in " + A.name + " and " + num(B.head.saving) + " in " + B.name + "."
    ];
    // Tidy renewable sentence when "about the same"
    items[1] = "Renewable share is " + pct(A.head.ren) + " in " + A.name + " (" + shareWords(A.prior.ren, A.head.ren, true, true) +
      " on 2025) and " + pct(B.head.ren) + " in " + B.name + " (" + shareWords(B.prior.ren, B.head.ren, true, true) + ").";
    $("findings-list").innerHTML = items.map(function (t) { return "<li>" + escapeHtml(t) + "</li>"; }).join("");
    $("business-text").textContent =
      "The grid is usually cleanest in the middle of the day, when solar output is highest, and dirtiest in the early morning or evening. " +
      "A CarbonSuite customer that moves flexible use into the cleanest hours lowers its Scope 2 emissions without using less energy. " +
      "In " + A.name + " the saving is " + num(A.head.saving) + " t CO2e for every megawatt hour moved, and in " + B.name + " it is " + num(B.head.saving) + " t CO2e.";
  }

  function renderKpis() {
    $("kpi-pair").innerHTML = kpisFor(state.a, "a") + kpisFor(state.b, "b");
  }

  function pairMount(pairId, idA, idB, height) {
    var el = $(pairId);
    if (!el.dataset.ready) {
      el.innerHTML =
        '<div class="col"><h3 class="region region-a"></h3><div id="' + idA + '" class="chart" style="height:' + height + 'px"></div></div>' +
        '<div class="col"><h3 class="region region-b"></h3><div id="' + idB + '" class="chart" style="height:' + height + 'px"></div></div>';
      el.dataset.ready = "1";
    }
    el.querySelectorAll(".region-a").forEach(function (h) {
      h.textContent = region(state.a).name;
      h.style.borderColor = NAVY;
    });
    el.querySelectorAll(".region-b").forEach(function (h) {
      h.textContent = region(state.b).name;
      h.style.borderColor = TEAL;
    });
  }

  function plot(id, data, layout) {
    var el = $(id);
    if (!el) return;
    Plotly.react(el, data, layout, { displayModeBar: false, responsive: true });
    // text alternative for screen readers: the heading and subtitle of the chart
    var box = el.closest(".exhibit, .block, details");
    if (box) {
      var h = box.querySelector("h2"), sub = box.querySelector(".sub");
      var col = el.closest(".col"), rh = col ? col.querySelector(".region") : null;
      var label = [h ? h.textContent : "", rh ? rh.textContent : "", sub ? sub.textContent : ""].filter(Boolean).join(". ");
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", "Chart: " + label);
    }
  }

  function yMax(vals, pad) {
    var m = 0;
    vals.forEach(function (v) { if (v != null && v > m) m = v; });
    return m * (pad || 1.12) || 1;
  }

  function seriesExtrema(xs, ys) {
    var hi = 0, lo = 0, i;
    for (i = 1; i < ys.length; i++) {
      if (ys[i] != null && ys[i] > ys[hi]) hi = i;
      if (ys[i] != null && (ys[lo] == null || ys[i] < ys[lo])) lo = i;
    }
    return { hi: hi, lo: lo, xhi: xs[hi], xlo: xs[lo], yhi: ys[hi], ylo: ys[lo] };
  }

  /* ---------- Exhibit 3: monthly intensity, Dec-Nov overlay ---------- */
  function figMonth(id, col) {
    var monthly = region(id).monthly;
    var headY = [], priorY = [], headLabs = [], priorLabs = [];
    CAL.forEach(function (cal, i) {
      var prior = C.months[i];
      var head = C.months[i + 12];
      var pr = monthly[prior.key], hd = monthly[head.key];
      priorY.push(pr ? pr.i : null);
      headY.push(hd ? hd.i : null);
      priorLabs.push(prior.long);
      headLabs.push(head.long);
    });
    var traces = [
      {
        type: "scatter", x: CAL, y: priorY, name: "2025",
        mode: "lines", line: { color: PRIOR_COL, width: 2, dash: "dot" },
        customdata: priorLabs,
        hovertemplate: "%{customdata}: %{y:.2f} " + UNIT + "<extra>2025</extra>"
      },
      {
        type: "scatter", x: CAL, y: headY, name: "2026",
        mode: "lines", line: { color: col, width: 2.8 },
        customdata: headLabs,
        hovertemplate: "%{customdata}: %{y:.2f} " + UNIT + "<extra>2026</extra>"
      }
    ];
    var ext = seriesExtrema(CAL, headY);
    traces.push(mark(ext.xlo, ext.ylo, "Cleanest month", ext.xlo + " of 2026: " + num(ext.ylo) + " " + UNIT, TEAL));
    traces.push(mark(ext.xhi, ext.yhi, "Dirtiest month", ext.xhi + " of 2026: " + num(ext.yhi) + " " + UNIT, NAVY));
    var shapes = [];
    var sel = selectedMonth();
    if (sel) {
      var idx = CAL.indexOf(sel.cal);
      shapes.push(highlightShape(idx - 0.4, idx + 0.4));
    } else if (state.mode === "prior" || state.mode === "head") {
      // all 12 months are the axis; a light band is not needed, the matching line is already visible
    }
    var ymax = yMax(
      C.months.flatMap(function (m) {
        return [state.a, state.b].map(function (id) {
          var row = region(id).monthly[m.key];
          return row ? row.i : 0;
        });
      })
    );
    return {
      data: traces,
      layout: baseLayout(340, {
        yaxis: { title: UNIT, range: [0, ymax], tickformat: ".2f" },
        xaxis: { categoryorder: "array", categoryarray: CAL, range: [-0.4, 11.4], title: "Month of year" },
        shapes: shapes
      })
    };
  }

  /* ---------- Exhibit 4: 24-month mix with year labels and divider ---------- */
  function figMix(id) {
    var labels = C.months.map(function (m) { return m.short; });
    var traces = C.fuels.map(function (f, fi) {
      var y = C.months.map(function (m) {
        var row = region(id).monthly[m.key];
        return row ? row.fuels[fi] : null;
      });
      return {
        type: "bar", x: labels, y: y, name: f.label,
        marker: { color: f.colour },
        customdata: C.months.map(function (m) { return m.long; }),
        hovertemplate: f.label + "<br>%{customdata}: %{y:.1f}% of generation<extra></extra>"
      };
    });
    var ren = C.months.map(function (m) {
      var row = region(id).monthly[m.key];
      return row ? row.ren : null;
    });
    var ext = seriesExtrema(labels, ren);
    traces.push(mark(ext.xlo, 100, "Lowest renewable share", C.months[ext.lo].long + ": " + (ren[ext.lo] != null ? ren[ext.lo].toFixed(0) + "%" : ""), NAVY));
    traces.push(mark(ext.xhi, 100, "Highest renewable share", C.months[ext.hi].long + ": " + (ren[ext.hi] != null ? ren[ext.hi].toFixed(0) + "%" : ""), TEAL));
    var shapes = [yearDivider(11.5)];
    var sel = selectedMonth();
    if (sel) shapes.push(highlightColumn(sel.index));
    else {
      var band = yearBand(state.mode);
      if (band) shapes.push(band);
    }
    var tickangle = window.innerWidth < 720 ? -90 : -45;
    var tickvals = labels;
    var ticktext = labels;
    if (window.innerWidth < 720) {
      ticktext = C.months.map(function (m, i) { return i % 2 === 0 ? m.short : ""; });
    }
    return {
      data: traces,
      layout: baseLayout(380, {
        barmode: "stack",
        margin: { l: 52, r: 10, t: 8, b: 64 },
        yaxis: { title: "% of generation", range: [0, 106], tickvals: [0, 20, 40, 60, 80, 100] },
        xaxis: {
          categoryorder: "array", categoryarray: labels, range: [-0.5, 23.5],
          title: "Month", tickangle: tickangle, tickvals: tickvals, ticktext: ticktext,
          tickfont: { color: GREY, size: 10 }
        },
        shapes: shapes
      })
    };
  }

  /* ---------- Exhibit 5: 24-month heatmap ---------- */
  function heatZRange() {
    var vals = [];
    [state.a, state.b].forEach(function (id) {
      C.months.forEach(function (m) {
        var row = region(id).profileMonth[m.key] || [];
        row.forEach(function (v) { if (v != null) vals.push(v); });
      });
    });
    if (!vals.length) return { zmin: 0, zmax: 1 };
    return { zmin: Math.min.apply(null, vals), zmax: Math.max.apply(null, vals) };
  }

  function figHeat(id, zrange) {
    var labels = C.months.map(function (m) { return m.short; });
    var z = [];
    var custom = [];
    for (var h = 0; h < 24; h++) {
      var row = [], crow = [];
      C.months.forEach(function (m) {
        var prof = region(id).profileMonth[m.key] || [];
        row.push(prof[h] != null ? prof[h] : null);
        crow.push(m.long);
      });
      z.push(row);
      custom.push(crow);
    }
    var traces = [{
      type: "heatmap", z: z, x: labels, y: Array.from({ length: 24 }, function (_, i) { return i; }),
      zmin: zrange.zmin, zmax: zrange.zmax, xgap: 2, ygap: 1,
      colorscale: [[0, "#E6F6F4"], [0.45, TEAL], [1, NAVY]], showscale: false,
      customdata: custom,
      hovertemplate: "%{customdata}, %{y}:00<br>%{z:.2f} " + UNIT + "<extra></extra>"
    }];
    var flat = [];
    z.forEach(function (row, h) {
      row.forEach(function (v, i) { if (v != null) flat.push({ v: v, h: h, i: i }); });
    });
    if (flat.length) {
      var lo = flat.reduce(function (a, b) { return a.v < b.v ? a : b; });
      var hi = flat.reduce(function (a, b) { return a.v > b.v ? a : b; });
      traces.push(mark(labels[lo.i], lo.h, "Cleanest cell", hs(lo.h) + " in " + C.months[lo.i].long + ": " + num(lo.v) + " " + UNIT, TEAL));
      traces.push(mark(labels[hi.i], hi.h, "Dirtiest cell", hs(hi.h) + " in " + C.months[hi.i].long + ": " + num(hi.v) + " " + UNIT, NAVY));
    }
    var shapes = [yearDivider(11.5)];
    var sel = selectedMonth();
    if (sel) shapes.push(highlightColumn(sel.index));
    else {
      var band = yearBand(state.mode);
      if (band) shapes.push(band);
    }
    var ticks = [0, 3, 6, 9, 12, 15, 18, 21];
    var tickangle = window.innerWidth < 720 ? -90 : -45;
    var ticktext = window.innerWidth < 720
      ? C.months.map(function (m, i) { return i % 2 === 0 ? m.short : ""; })
      : labels;
    return {
      data: traces,
      layout: baseLayout(380, {
        margin: { l: 52, r: 10, t: 8, b: 64 },
        yaxis: {
          title: "Hour of day", tickmode: "array", tickvals: ticks,
          ticktext: ticks.map(hs), range: [-0.5, 23.5], showgrid: false
        },
        xaxis: {
          categoryorder: "array", categoryarray: labels, range: [-0.5, 23.5],
          title: "Month", tickangle: tickangle, ticktext: ticktext, tickvals: labels,
          tickfont: { color: GREY, size: 10 }
        },
        shapes: shapes
      })
    };
  }

  /* ---------- Exhibit 2: average day ---------- */
  function figProf(id, col) {
    var profYear = region(id).profileYear;
    var hours = Array.from({ length: 24 }, function (_, i) { return i; });
    var traces = [];
    var yAll = [];
    var sel = selectedMonth();
    var solid, dotted, solidName, dottedName, solidLabs, dottedLabs, titleHint;
    if (sel) {
      solid = region(id).profileMonth[sel.key] || [];
      solidName = sel.long;
      var other = state.compare ? partnerKey(sel.key) : null;
      var otherM = other ? C.months.find(function (m) { return m.key === other; }) : null;
      dotted = otherM ? (region(id).profileMonth[otherM.key] || []) : [];
      dottedName = otherM ? otherM.long : null;
    } else if (state.mode === "prior") {
      solid = profYear.prior;
      solidName = "2025";
      dotted = state.compare ? profYear.head : [];
      dottedName = "2026";
    } else {
      solid = profYear.head;
      solidName = "2026";
      dotted = state.compare ? profYear.prior : [];
      dottedName = "2025";
    }
    yAll = yAll.concat(solid, dotted);
    if (dottedName && dotted.length) {
      traces.push({
        type: "scatter", x: hours, y: dotted, name: dottedName, mode: "lines",
        line: { color: PRIOR_COL, width: 2, dash: "dot" },
        hovertemplate: "%{x}:00, " + dottedName + ": %{y:.2f} " + UNIT + "<extra></extra>"
      });
    }
    traces.push({
      type: "scatter", x: hours, y: solid, name: solidName, mode: "lines",
      line: { color: col, width: 2.8 },
      hovertemplate: "%{x}:00, " + solidName + ": %{y:.2f} " + UNIT + "<extra></extra>"
    });
    var ext = seriesExtrema(hours, solid);
    traces.push(mark(ext.xlo, ext.ylo, "Cleanest hour", hs(ext.xlo) + ": " + num(ext.ylo) + " " + UNIT, TEAL));
    traces.push(mark(ext.xhi, ext.yhi, "Dirtiest hour", hs(ext.xhi) + ": " + num(ext.yhi) + " " + UNIT, NAVY));
    var otherVals = [];
    [state.a, state.b].forEach(function (rid) {
      otherVals = otherVals.concat(region(rid).profileYear.head, region(rid).profileYear.prior);
      if (sel) {
        otherVals = otherVals.concat(region(rid).profileMonth[sel.key] || []);
        var ok = partnerKey(sel.key);
        if (ok) otherVals = otherVals.concat(region(rid).profileMonth[ok] || []);
      }
    });
    var ymax = yMax(otherVals);
    var ticks = [0, 3, 6, 9, 12, 15, 18, 21];
    return {
      data: traces,
      layout: baseLayout(340, {
        yaxis: { title: UNIT, range: [0, ymax], tickformat: ".2f" },
        xaxis: {
          title: "Hour of day", tickmode: "array", tickvals: ticks,
          ticktext: ticks.map(hs), range: [-0.5, 23.5]
        },
        shapes: [{
          type: "rect", xref: "x", yref: "paper", x0: 9.5, x1: 15.5, y0: 0, y1: 1,
          fillcolor: "#D6B44A", opacity: 0.10, line: { width: 0 }, layer: "below"
        }]
      })
    };
  }

  /* ---------- Hour-by-hour day x hour for selected month ---------- */
  function monthHourZRange(key) {
    var vals = [];
    [state.a, state.b].forEach(function (id) {
      var pack = region(id).dayHour[key];
      if (!pack) return;
      pack.i.forEach(function (row) {
        row.forEach(function (v) { if (v != null) vals.push(v); });
      });
    });
    if (!vals.length) return { zmin: 0, zmax: 1 };
    return { zmin: Math.min.apply(null, vals), zmax: Math.max.apply(null, vals) };
  }

  function figMonthHour(id, key, zrange) {
    var pack = region(id).dayHour[key];
    var m = C.months.find(function (x) { return x.key === key; });
    if (!pack) {
      return { data: [], layout: baseLayout(360, { annotations: [{ text: "No data for this month", showarrow: false, font: { color: GREY } }] }) };
    }
    var days = [];
    var z = [];
    var custom = [];
    for (var h = 0; h < 24; h++) {
      var row = [], crow = [];
      for (var d = 0; d < pack.days; d++) {
        var dayNum = pack.start + d;
        if (h === 0) days.push(String(dayNum));
        row.push(pack.i[d][h]);
        crow.push(m.long + ", " + dayNum);
      }
      z.push(row);
      custom.push(crow);
    }
    var traces = [{
      type: "heatmap", z: z, x: days, y: Array.from({ length: 24 }, function (_, i) { return i; }),
      zmin: zrange.zmin, zmax: zrange.zmax, xgap: 1, ygap: 1,
      colorscale: [[0, "#E6F6F4"], [0.45, TEAL], [1, NAVY]], showscale: false,
      customdata: custom,
      hovertemplate: "%{customdata}, %{y}:00<br>%{z:.2f} " + UNIT + "<extra></extra>"
    }];
    var ticks = [0, 3, 6, 9, 12, 15, 18, 21];
    var tickx = days.filter(function (_, i) { return i % 2 === 0; });
    return {
      data: traces,
      layout: baseLayout(360, {
        margin: { l: 52, r: 10, t: 8, b: 40 },
        yaxis: {
          title: "Hour of day", tickmode: "array", tickvals: ticks,
          ticktext: ticks.map(hs), range: [-0.5, 23.5], showgrid: false
        },
        xaxis: { title: "Day of " + m.long, tickmode: "array", tickvals: window.innerWidth < 720 ? tickx : days }
      })
    };
  }

  /* ---------- Exhibit 1: example week ---------- */
  function weekScales() {
    var gmax = 18000, imax = 0;
    [state.a, state.b].forEach(function (id) {
      var w = region(id).week;
      C.fuels.forEach(function (f) {
        var arr = w.fuels[f.key] || [];
        // generation is stacked; need totals
      });
      var n = w.times.length;
      for (var i = 0; i < n; i++) {
        var tot = 0;
        C.fuels.forEach(function (f) { tot += w.fuels[f.key][i] || 0; });
        if (tot * 1.08 > gmax) gmax = tot * 1.08;
        var iv = w.intensity[i];
        if (iv != null && iv * 1.12 > imax) imax = iv * 1.12;
      }
    });
    return { gmax: gmax, imax: imax || 1 };
  }

  function figWeek(id, col, scales, narrow) {
    var w = region(id).week;
    var traces = [];
    C.fuels.forEach(function (f) {
      traces.push({
        type: "scatter", x: w.times, y: w.fuels[f.key], name: f.label,
        stackgroup: "g", mode: "none", fillcolor: f.colour, line: { width: 0 },
        hovertemplate: f.label + ": %{y:,.0f} MWh<extra></extra>",
        yaxis: "y", xaxis: "x"
      });
    });
    traces.push({
      type: "scatter", x: w.times, y: w.intensity, name: "Emissions intensity",
      mode: "lines", line: { color: col, width: 2.2 },
      hovertemplate: "%{x|%a %-d %b}, %{y:.2f} " + UNIT + "<extra></extra>",
      yaxis: "y2", xaxis: "x"
    });
    var ext = seriesExtrema(w.times, w.intensity);
    var mkLo = mark(ext.xlo, ext.ylo, "Cleanest hour", "", TEAL);
    var mkHi = mark(ext.xhi, ext.yhi, "Dirtiest hour", "", NAVY);
    // detail in hover: build from timestamp
    mkLo.hovertemplate = "Cleanest hour<br>%{x|%a %-d %b}, " + num(ext.ylo) + " " + UNIT + "<extra></extra>";
    mkHi.hovertemplate = "Dirtiest hour<br>%{x|%a %-d %b}, " + num(ext.yhi) + " " + UNIT + "<extra></extra>";
    mkLo.yaxis = "y2"; mkHi.yaxis = "y2";
    traces.push(mkLo, mkHi);
    var height = narrow ? 520 : 440;
    var tickformat = narrow ? "%-d" : "%a %-d";
    return {
      data: traces,
      layout: baseLayout(height, {
        margin: narrow ? { l: 44, r: 6, t: 8, b: 40 } : { l: 52, r: 10, t: 8, b: 36 },
        yaxis: {
          title: "MWh", range: [0, scales.gmax], domain: [0.48, 1],
          tickvals: [0, 5000, 10000, 15000], ticktext: ["0", "5k", "10k", "15k"]
        },
        yaxis2: {
          title: UNIT, range: [0, scales.imax], domain: [0, 0.38],
          tickformat: ".2f", gridcolor: GRID, gridwidth: 1, zeroline: false,
          tickfont: { color: GREY, size: 11 }, titlefont: { size: 11, color: GREY }, showline: false, anchor: "x"
        },
        xaxis: { tickformat: tickformat, dtick: 86400000, title: "", anchor: "y2" }
      })
    };
  }

  function renderLegends() {
    $("leg-week").innerHTML = htmlLegend(C.fuels.map(function (f) { return { label: f.label, kind: "swatch", colour: f.colour }; }));
    $("leg-mix").innerHTML = $("leg-week").innerHTML;
    var solidLabel, dottedLabel;
    var sel = selectedMonth();
    if (sel) {
      solidLabel = sel.long;
      var other = state.compare ? partnerKey(sel.key) : null;
      dottedLabel = other ? C.months.find(function (m) { return m.key === other; }).long : null;
    } else if (state.mode === "prior") {
      solidLabel = "2025";
      dottedLabel = state.compare ? "2026" : null;
    } else {
      solidLabel = "2026";
      dottedLabel = state.compare ? "2025" : null;
    }
    var items = [];
    if (dottedLabel) items.push({ label: dottedLabel, kind: "dash", colour: PRIOR_COL });
    items.push({ label: solidLabel, kind: "line", colour: NAVY });
    items.push({ label: solidLabel, kind: "line", colour: TEAL });
    $("leg-prof").innerHTML = htmlLegend(items);
    $("leg-month").innerHTML = htmlLegend([
      { label: "2025", kind: "dash", colour: PRIOR_COL },
      { label: "2026", kind: "line", colour: NAVY },
      { label: "2026", kind: "line", colour: TEAL }
    ]);
    $("leg-heat").innerHTML = scaleLegend();
    $("leg-month-hour").innerHTML = scaleLegend();
  }

  function renderSubtitles() {
    var sel = selectedMonth();
    if (sel) {
      $("title-prof").textContent = "Midday is the cleanest hour";
      $("sub-prof").textContent = "Average day in " + sel.long + (state.compare && partnerKey(sel.key)
        ? ", compared with " + C.months.find(function (m) { return m.key === partnerKey(sel.key); }).long
        : "") + ". Intensity in t CO2e per MWh.";
      $("ex-month-hour").hidden = false;
      $("title-month-hour").textContent = "Hour by hour in " + sel.long;
      $("sub-month-hour").textContent = "Each cell is one hour of one day in " + sel.long + ". Intensity in t CO2e per MWh.";
    } else if (state.mode === "prior") {
      $("title-prof").textContent = "Midday is the cleanest hour";
      $("sub-prof").textContent = "2025" + (state.compare ? ", compared with 2026" : "") + ". Intensity in t CO2e per MWh.";
      $("ex-month-hour").hidden = true;
    } else if (state.mode === "head") {
      $("sub-prof").textContent = "2026" + (state.compare ? ", compared with 2025" : "") + ". Intensity in t CO2e per MWh.";
      $("ex-month-hour").hidden = true;
    } else {
      $("sub-prof").textContent = "2026, compared with 2025. Intensity in t CO2e per MWh.";
      $("ex-month-hour").hidden = true;
    }
    var winter = ["Jun", "Jul", "Aug"];
    var bothWinter = [state.a, state.b].every(function (id) {
      var mon = region(id).monthly;
      var worst = null, wi = -1;
      C.months.filter(function (m) { return m.yearKind === "head"; }).forEach(function (m) {
        var row = mon[m.key];
        if (row && (wi < 0 || row.i > wi)) { wi = row.i; worst = m; }
      });
      return worst && winter.indexOf(worst.cal) >= 0;
    });
    var titleMonth = $("title-month");
    if (titleMonth) titleMonth.textContent = bothWinter ? "Winter months are the dirtiest" : "How intensity changes by month";
    var bothCoal = [state.a, state.b].every(function (id) { return region(id).head.coal >= 0.5; });
    var someCoal = [state.a, state.b].some(function (id) { return region(id).head.coal >= 0.2; });
    var titleMix = $("title-mix");
    if (titleMix) {
      titleMix.textContent = bothCoal ? "Coal still supplies more than half" : (someCoal ? "Coal still supplies a large share" : "How the generation mix changes through the year");
    }
    var cmp = $("month-compare");
    var cmpLabel = cmp && cmp.parentNode && cmp.parentNode.lastChild;
    if (cmp && cmp.parentNode) {
      var words = sel
        ? " Compare with the same month a year apart"
        : " Compare with the other year";
      // Keep the checkbox and replace the text node after it.
      var nodes = Array.prototype.slice.call(cmp.parentNode.childNodes);
      nodes.forEach(function (n) {
        if (n.nodeType === 3) n.textContent = words;
      });
    }
  }

  function renderCharts() {
    if ($("tab-comparison").hidden) return;
    pairMount("pair-week", "week-a", "week-b", window.innerWidth < 720 ? 520 : 440);
    pairMount("pair-prof", "prof-a", "prof-b", 340);
    pairMount("pair-month", "month-a", "month-b", 340);
    pairMount("pair-mix", "mix-a", "mix-b", 380);
    pairMount("pair-heat", "heat-a", "heat-b", 380);
    pairMount("pair-month-hour", "mh-a", "mh-b", 360);

    var scales = weekScales();
    var narrow = window.innerWidth < 720;
    var wa = figWeek(state.a, NAVY, scales, narrow);
    var wb = figWeek(state.b, TEAL, scales, narrow);
    plot("week-a", wa.data, wa.layout);
    plot("week-b", wb.data, wb.layout);

    var pa = figProf(state.a, NAVY), pb = figProf(state.b, TEAL);
    plot("prof-a", pa.data, pa.layout);
    plot("prof-b", pb.data, pb.layout);

    var ma = figMonth(state.a, NAVY), mb = figMonth(state.b, TEAL);
    plot("month-a", ma.data, ma.layout);
    plot("month-b", mb.data, mb.layout);

    var xa = figMix(state.a), xb = figMix(state.b);
    plot("mix-a", xa.data, xa.layout);
    plot("mix-b", xb.data, xb.layout);

    var zr = heatZRange();
    var ha = figHeat(state.a, zr), hb = figHeat(state.b, zr);
    plot("heat-a", ha.data, ha.layout);
    plot("heat-b", hb.data, hb.layout);

    var sel = selectedMonth();
    if (sel) {
      var mz = monthHourZRange(sel.key);
      var da = figMonthHour(state.a, sel.key, mz), db = figMonthHour(state.b, sel.key, mz);
      plot("mh-a", da.data, da.layout);
      plot("mh-b", db.data, db.layout);
    }
  }

  var tipBound = false;
  function bindTips() {
    var items = Array.prototype.slice.call(document.querySelectorAll(".has-tip"));
    function closeAll(except) {
      items.forEach(function (c) { if (c !== except) c.classList.remove("is-open"); });
    }
    function placeTip(c) {
      var tip = c.querySelector(".tip");
      if (!tip) return;
      tip.classList.remove("tip-right", "tip-above");
      requestAnimationFrame(function () {
        var r = tip.getBoundingClientRect();
        if (r.right > window.innerWidth - 8) tip.classList.add("tip-right");
        if (r.bottom > window.innerHeight - 8) tip.classList.add("tip-above");
      });
    }
    // Rebind each render because KPI and table tips are rewritten.
    items.forEach(function (c) {
      if (c.dataset.tipReady === "1" && c.closest("#kpi-pair") === null && c.closest("#yoy-mount") === null) return;
      c.dataset.tipReady = "1";
      c.addEventListener("mouseenter", function () { placeTip(c); });
      c.addEventListener("focus", function () { placeTip(c); });
      c.addEventListener("click", function (e) {
        e.stopPropagation();
        var willOpen = !c.classList.contains("is-open");
        closeAll();
        if (willOpen) {
          c.classList.add("is-open");
          placeTip(c);
          var tip = c.querySelector(".tip");
          if (tip) tip.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      });
      c.addEventListener("keydown", function (e) {
        if (e.key === "Escape") { c.classList.remove("is-open"); c.blur(); }
      });
    });
    if (!tipBound) {
      document.addEventListener("click", function () { closeAll(); });
      tipBound = true;
    }
  }


  /* ---------- Why interval data: estimated charges from published rates ---------- */
  var R = window.RATES || null;
  var WHY_LABEL = "Estimate using published rates, not a quote; actual savings depend on the customer's contract and interval data";
  var whyState = { region: "NSW1", source: null, kwh: 20 };
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function whySources(rid) {
    if (!R) return [];
    return R.sources.filter(function (s) { return s.region === rid; });
  }
  function whyIsReference(s) { return s.kind.indexOf("(CDR)") < 0; }
  function whyOptionLabel(s) {
    if (whyIsReference(s)) return s.provider + ": " + s.plan_name;
    var extra = s.n_similar > 0 ? " (and " + s.n_similar + " similar plan" + (s.n_similar > 1 ? "s" : "") + ")" : "";
    return s.plan_name + (s.kind.indexOf("standing") >= 0 ? " (standing offer)" : "") + extra;
  }
  function whySourceById(id) {
    for (var i = 0; i < R.sources.length; i++) if (R.sources[i].id === id) return R.sources[i];
    return null;
  }
  function whyFillSources() {
    var sel = $("why-source");
    var list = whySources(whyState.region);
    if (!list.length) {
      sel.innerHTML = '<option value="">No published rates loaded</option>';
      whyState.source = null;
      return;
    }
    var html = "", refs = list.filter(whyIsReference), cdr = list.filter(function (s) { return !whyIsReference(s); });
    if (refs.length) {
      html += '<optgroup label="Reference rates (regulator)">';
      refs.forEach(function (s) { html += '<option value="' + s.id + '">' + escapeHtml(whyOptionLabel(s)) + "</option>"; });
      html += "</optgroup>";
    }
    var byProv = {};
    cdr.forEach(function (s) { (byProv[s.provider] = byProv[s.provider] || []).push(s); });
    Object.keys(byProv).sort().forEach(function (prov) {
      html += '<optgroup label="' + escapeHtml(prov) + ' (retailer plans)">';
      byProv[prov].forEach(function (s) { html += '<option value="' + s.id + '">' + escapeHtml(whyOptionLabel(s)) + "</option>"; });
      html += "</optgroup>";
    });
    sel.innerHTML = html;
    var ok = list.some(function (s) { return s.id === whyState.source; });
    if (!ok) whyState.source = (refs[0] || list[0]).id;
    sel.value = whyState.source;
  }
  function whyDate(iso) {
    if (!iso) return "not stated";
    var p = iso.split("-");
    return parseInt(p[2], 10) + " " + MON[parseInt(p[1], 10) - 1] + " " + p[0];
  }
  function whyRange(r) {
    var a = r[0].split("-"), b = r[1].split("-");
    return parseInt(a[1], 10) + " " + MON[parseInt(a[0], 10) - 1] + " to " + parseInt(b[1], 10) + " " + MON[parseInt(b[0], 10) - 1];
  }
  function whySeasonName(se) {
    if (se.days === 365) return "All year";
    return se.ranges.map(whyRange).join("; ");
  }
  function whyMoney(x) {
    var n = Math.round(Math.abs(x));
    return (x < 0 ? "minus $" : "$") + n.toLocaleString("en-AU");
  }
  function whyC(x) { return (Math.round(x * 100) / 100).toFixed(2); }
  function whyWeighted(weights, prof) {
    var s = 0;
    for (var h = 0; h < 24; h++) s += weights[h] * prof[h];
    return s;
  }

  function renderWhy() {
    var body = $("why-body");
    if (!body) return;
    if (!R) { body.innerHTML = "<p>No published rates loaded.</p>"; return; }
    var s = whySourceById(whyState.source);
    if (!s) {
      body.innerHTML = '<p class="why-none"><strong>No published rates loaded</strong> for ' + escapeHtml(C.names[whyState.region]) +
        ". Rates are shown only where a public source has been found.</p>";
      return;
    }
    var prof = region(whyState.region).profileYear.head;
    var kwh = whyState.kwh;
    var valid = isFinite(kwh) && kwh > 0;
    var totalD = 0, totalT = 0, totalClean = 0, rows = "", cards = "";
    // the cleanest hour of the average 2026 day for this region (market time)
    var cleanH = 0;
    for (var ch = 1; ch < 24; ch++) if (prof[ch] < prof[cleanH]) cleanH = ch;
    var cleanInTarget = true, peakI = null, targetI = null;
    s.seasons.forEach(function (se) {
      var hiI = whyWeighted(se.peak_weights, prof), loI = whyWeighted(se.target_weights, prof);
      var dollars = valid ? kwh * se.weekdays * se.saving_c_per_kwh / 100 : 0;
      var tonnes = valid ? kwh * se.weekdays * (hiI - loI) / 1000 : 0;
      totalD += dollars; totalT += tonnes;
      if (valid && se.saving_c_per_kwh > 0) {
        // the same kWh moved out of the peak window into the cleanest hour instead
        totalClean += kwh * se.weekdays * (hiI - prof[cleanH]) / 1000;
        if (!(se.target_weights[cleanH] > 0)) cleanInTarget = false;
        if (peakI === null) { peakI = hiI; targetI = loI; }
      }
      var peakB = se.bands[0], lowB = se.bands[se.bands.length - 1];
      var bandRows = se.bands.map(function (b) {
        return "<tr><td>" + escapeHtml(b.label) + "</td><td>" + escapeHtml(b.windows_weekdays.join(" and ")) + '</td><td class="n">' + whyC(b.rate_inc_gst_c) + "</td></tr>";
      }).join("");
      var wk = (se.weekend_rates_inc_gst_c && se.weekend_rates_inc_gst_c.length) ? '<p class="why-small">Weekend rates (cents per kWh): ' + se.weekend_rates_inc_gst_c.map(whyC).join(" and ") + ".</p>" : "";
      cards += '<div class="why-season"><h3>' + escapeHtml(whySeasonName(se)) + '</h3><table class="why-table"><thead><tr><th>Band</th><th>Weekday window</th><th class="n">c per kWh</th></tr></thead><tbody>' +
        bandRows + "</tbody></table>" + wk + "</div>";
      var move = se.saving_c_per_kwh > 0
        ? escapeHtml(peakB.label) + " to " + escapeHtml(lowB.label)
        : "No price difference";
      rows += "<tr><td>" + escapeHtml(whySeasonName(se)) + '</td><td class="n">' + Math.round(se.weekdays) + "</td><td>" + move + '</td><td class="n">' +
        whyC(se.saving_c_per_kwh) + '</td><td class="n">' + whyMoney(dollars) + '</td><td class="n">' + (valid ? (Math.round(tonnes * 100) / 100).toFixed(2) : "0.00") + "</td></tr>";
    });
    var lead = s.seasons[0];
    s.seasons.forEach(function (se) { if (lead.saving_c_per_kwh === 0 && se.saving_c_per_kwh > 0) lead = se; });
    var tAbs = Math.abs(totalT);
    var carbonWord;
    if (!valid || totalD === 0) carbonWord = "No shift is priced because the rate does not change between windows.";
    else if (Math.abs(totalT) < 0.005) carbonWord = "Emissions are about the same in either window.";
    else if (totalT > 0) carbonWord = "Moving the load also lowers emissions by about " + tAbs.toFixed(2) + " tonnes of carbon dioxide equivalent (t CO2e) a year.";
    else carbonWord = "The cheaper window is dirtier: moving the load raises emissions by about " + tAbs.toFixed(2) + " t CO2e a year. The cheapest window is not always the cleanest.";
    // Explain a small emissions change, and show what moving the same use into the cleanest hour would do.
    if (valid && totalD > 0 && peakI !== null && totalClean - totalT >= 0.01) {
      var night = lead.target_weights[2] > 0;
      var why = night && cleanInTarget ? ": it includes overnight hours, when the grid is dirtier, as well as the clean middle of the day."
        : night ? ": it covers overnight hours, when the grid is dirtier." : ".";
      carbonWord += " The " + lead.target_label.toLowerCase() + " window averages " + num(targetI) + " " + UNIT +
        ", against " + num(peakI) + " in the " + lead.peak_label.toLowerCase() + " window" + why +
        " Moving the same " + kwh.toLocaleString("en-AU") + " kWh into the cleanest hour of the day (" + hs(cleanH) + " market time) would lower emissions by about " +
        totalClean.toFixed(2) + " t CO2e a year" +
        (cleanInTarget ? ", for the same bill saving, because that hour is inside the " + lead.target_label.toLowerCase() + " window." : ".");
    }
    var gstLine = s.gst_published === "inclusive"
      ? "All rates on this page include GST. This source publishes its rates including GST."
      : "All rates on this page include GST. This retailer publishes its rates excluding GST, so each published rate has been multiplied by 1.10. The published supply charge is " + whyC(s.supply_published_c_day) + " c per day excluding GST.";
    var refLine = s.reference_annual_price_aud ? " The regulator reference price for " + s.reference_annual_usage_kwh.toLocaleString("en-AU") + " kWh a year in this area is " + whyMoney(s.reference_annual_price_aud) + " including GST." : "";
    var also = (s.also_named && s.also_named.length) ? '<p class="why-small">Same rates also published under: ' + escapeHtml(s.also_named.join("; ")) + (s.n_similar > s.also_named.length ? " and others" : "") + ".</p>" : "";
    var notes = (s.notes || []).map(function (n) { return "<li>" + escapeHtml(n) + "</li>"; }).join("");
    var demandNote = s.has_demand_charge ? "<li>This plan also has a capacity charge, which is not modelled here.</li>" : "";
    var verdict = valid
      ? (totalD > 0
        ? "<p class=\"why-big\">Moving " + kwh.toLocaleString("en-AU") + " kWh from the " + escapeHtml(lead.peak_label.toLowerCase()) + " window to the " + escapeHtml(lead.target_label.toLowerCase()) + " window on each weekday makes the estimated bill about " + whyMoney(totalD) + " a year lower.</p><p>" + carbonWord + "</p>"
        : "<p class=\"why-big\">This plan charges the same rate in every weekday window, so moving load does not change the estimated bill.</p><p>" + carbonWord + "</p>")
      : "<p>Enter a number of kWh greater than 0.</p>";
    body.innerHTML =
      '<div class="why-grid"><div class="why-rates"><h3 class="why-h">Published rates (cents per kWh, including GST)</h3>' + cards +
      '<p class="why-small">Daily supply charge: ' + whyC(s.supply_c_day_inc_gst) + " c per day including GST. Not affected by shifting load.</p></div>" +
      '<div class="why-result"><h3 class="why-h">Worked example</h3>' + verdict +
      '<div class="why-total"><div><span class="k">Estimated saving</span><span class="v">' + (valid ? whyMoney(totalD) : "$0") + ' a year</span></div>' +
      '<div><span class="k">Estimated emissions change</span><span class="v">' + (valid ? (tAbs < 0.005 ? "" : totalT >= 0 ? "\u25BC " : "\u25B2 ") + tAbs.toFixed(2) : "0.00") + ' t CO2e a year</span></div></div>' +
      '<table class="why-table"><thead><tr><th>Season</th><th class="n">Weekdays</th><th>Move</th><th class="n">Saving c per kWh</th><th class="n">Dollars</th><th class="n">t CO2e</th></tr></thead><tbody>' + rows + "</tbody></table>" +
      '<p class="why-label">' + escapeHtml(WHY_LABEL) + "</p></div></div>" +
      '<div class="why-meta"><p><strong>' + escapeHtml(s.provider) + ".</strong> " + escapeHtml(s.plan_name) + ". " + escapeHtml(s.kind) + ". Network area: " + escapeHtml(s.network) + ". " + escapeHtml(s.customer) + ".</p>" +
      "<p>" + escapeHtml(gstLine) + escapeHtml(refLine) + "</p>" + also +
      "<p>Effective from " + whyDate(s.effective_from) + (s.effective_to ? " to " + whyDate(s.effective_to) : "") + ". Source last updated " + whyDate(s.last_updated) + ". Retrieved " + whyDate(s.retrieved) + '. <a href="' + escapeHtml(s.source_url) + '" target="_blank" rel="noopener">Source</a>.</p>' +
      (notes || demandNote ? '<ul class="why-small">' + notes + demandNote + "</ul>" : "") + "</div>";
  }

  /* ---------- Your own interval data (read in the browser only, never sent anywhere) ---------- */
  var UP = { text: null, name: "" };

  // Daylight saving in New South Wales, Victoria, South Australia and Tasmania: first Sunday in October to first
  // Sunday in April. Worked out by date; the change over hour itself is not modelled.
  function firstSunday(y, m) {
    var d = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    return 1 + ((7 - d) % 7);
  }
  function inDst(y, m, d) {
    if (m > 10 || m < 4) return true;
    if (m === 10) return d >= firstSunday(y, 10);
    if (m === 4) return d < firstSunday(y, 4);
    return false;
  }
  // Minutes that local clocks are ahead of market time on a given date.
  function clockOffset(id, y, m, d) {
    if (id === "NSW1" || id === "VIC1" || id === "TAS1") return inDst(y, m, d) ? 60 : 0;
    if (id === "SA1") return inDst(y, m, d) ? 30 : -30;
    return 0;
  }

  // Dates: 2026-03-01, 2026/03/01, 20260301 or 01/03/2026 (day first, as in Australia), with an optional time.
  function upDate(s) {
    s = String(s || "").trim().replace(/^"|"$/g, "");
    var m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/) ||
      s.match(/^(\d{4})(\d{2})(\d{2})(?:[ T]?(\d{2}):?(\d{2}))?$/);
    var y, mo, d, h, mi;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; h = m[4]; mi = m[5]; }
    else {
      m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|AM|PM)?)?$/);
      if (!m) return null;
      d = +m[1]; mo = +m[2]; y = +m[3]; h = m[4]; mi = m[5];
      if (h !== undefined && m[6]) { h = +h % 12 + (/pm/i.test(m[6]) ? 12 : 0); }
    }
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var hasTime = h !== undefined;
    return { ms: Date.UTC(y, mo - 1, d, hasTime ? +h : 0, hasTime ? +mi : 0), hasTime: hasTime };
  }
  function upTime(s) {
    var m = String(s || "").trim().replace(/^"|"$/g, "").match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|AM|PM)?$/);
    if (!m) return null;
    var h = +m[1];
    if (m[3]) h = h % 12 + (/pm/i.test(m[3]) ? 12 : 0);
    return h * 60 + (+m[2]);
  }
  function upNum(s) {
    s = String(s == null ? "" : s).trim().replace(/^"|"$/g, "");
    if (s === "" || !/^-?\d*\.?\d+(e-?\d+)?$/i.test(s)) return null;
    return parseFloat(s);
  }

  // Returns { rows: [{ms, kwh}], mins, format, note, base } where ms marks the interval start.
  function upParse(text, opts) {
    var lines = text.split(/\r?\n/);
    var isNem12 = lines.some(function (l) { return /^200,/.test(l); }) && lines.some(function (l) { return /^300,/.test(l); });
    var vals = {}, mins = null, chans = {}, skipped = {};
    if (isNem12) {
      var use = false, factor = 1, L = 30, ch = "";
      lines.forEach(function (l) {
        var f = l.split(",");
        if (f[0] === "200") {
          ch = (f[4] || "").trim().toUpperCase();
          var uom = (f[7] || "").trim().toUpperCase();
          L = parseInt(f[8], 10) || 30;
          factor = uom === "KWH" ? 1 : uom === "WH" ? 0.001 : uom === "MWH" ? 1000 : null;
          use = /^E/.test(ch) && factor !== null;
          if (use) chans[ch] = 1; else skipped[ch || "unknown"] = 1;
        } else if (f[0] === "300" && use) {
          var dt = upDate(f[1]);
          if (!dt) return;
          var n = Math.round(1440 / L);
          mins = L;
          for (var i = 0; i < n; i++) {
            var v = upNum(f[2 + i]);
            if (v === null) continue;
            vals[ch + "|" + (dt.ms + i * L * 60000)] = v * factor;   // a later 300 record for the same day replaces an earlier one
          }
        }
      });
      var sum = {};
      Object.keys(vals).forEach(function (k) { var ms = +k.split("|")[1]; sum[ms] = (sum[ms] || 0) + vals[k]; });
      var rows = Object.keys(sum).map(function (k) { return { ms: +k, kwh: sum[k] }; }).sort(function (a, b) { return a.ms - b.ms; });
      var sk = Object.keys(skipped);
      return { rows: rows, mins: mins, format: "NEM12", base: "market",
        note: "Consumption channels used: " + (Object.keys(chans).join(", ") || "none") + "." + (sk.length ? " Channels left out (export or other measures): " + sk.join(", ") + "." : "") };
    }
    var unit = opts.unit === "wh" ? 0.001 : 1;
    var out = [], wideL = null;
    lines.forEach(function (l) {
      if (!l.trim()) return;
      var f = l.split(/[,;\t]/);
      var dt = upDate(f[0]);
      if (!dt) return;
      var rest = f.slice(1);
      if (!dt.hasTime && rest.length) {
        var t = upTime(rest[0]);
        if (t !== null) { dt = { ms: dt.ms + t * 60000, hasTime: true }; rest = rest.slice(1); }
      }
      var nums = rest.map(upNum).filter(function (v) { return v !== null; });
      if (!nums.length) return;
      if (!dt.hasTime && [24, 48, 96, 288].indexOf(nums.length) >= 0) {
        wideL = 1440 / nums.length;
        nums.forEach(function (v, i) { out.push({ ms: dt.ms + i * wideL * 60000, kwh: v * unit }); });
      } else if (dt.hasTime) {
        out.push({ ms: dt.ms, kwh: nums[0] * unit });
      }
    });
    out.sort(function (a, b) { return a.ms - b.ms; });
    if (wideL) mins = wideL;
    else {
      var count = {};
      for (var i = 1; i < out.length && i < 5000; i++) {
        var g = Math.round((out[i].ms - out[i - 1].ms) / 60000);
        if (g > 0) count[g] = (count[g] || 0) + 1;
      }
      var best = Object.keys(count).sort(function (a, b) { return count[b] - count[a]; })[0];
      mins = best ? +best : null;
      if (mins && opts.edge === "end") out.forEach(function (r) { r.ms -= mins * 60000; });
    }
    return { rows: out, mins: mins, format: wideL ? "CSV, one row per day" : "CSV, one row per interval", base: opts.time, note: "" };
  }

  function upIntensity(id, ms) {
    var dt = new Date(ms), y = dt.getUTCFullYear(), mo = dt.getUTCMonth() + 1, d = dt.getUTCDate(), h = dt.getUTCHours();
    var key = y + "-" + (mo < 10 ? "0" : "") + mo;
    var dh = region(id).dayHour[key];
    if (dh && d >= dh.start && d - dh.start < dh.days) return { i: dh.i[d - dh.start][h], exact: true };
    var hm = C.months.filter(function (m) { return m.yearKind === "head" && m.month === mo; })[0];
    return { i: region(id).profileMonth[hm.key][h], exact: false };
  }
  function upSeason(s, mo, d) {
    var md = (mo < 10 ? "0" : "") + mo + "-" + (d < 10 ? "0" : "") + d;
    for (var k = 0; k < s.seasons.length; k++) {
      var ok = s.seasons[k].ranges.some(function (r) { return r[0] <= r[1] ? (md >= r[0] && md <= r[1]) : (md >= r[0] || md <= r[1]); });
      if (ok) return k;
    }
    return -1;
  }

  function renderUpload() {
    var body = $("up-body");
    if (!body) return;
    if (!UP.text) { body.innerHTML = ""; return; }
    var id = whyState.region, s = whySourceById(whyState.source);
    var parsed = upParse(UP.text, { unit: $("up-unit").value, edge: $("up-edge").value, time: $("up-time").value });
    var rows = parsed.rows;
    if (!rows.length || !parsed.mins) {
      body.innerHTML = '<p class="why-none"><strong>No interval data found in ' + escapeHtml(UP.name) + ".</strong> The file needs NEM12 records (200 and 300 lines), or a date and time column followed by a usage column, or one row per day with 24, 48, 96 or 288 values.</p>";
      return;
    }
    // convert local clock times to market time where needed
    if (parsed.base === "local") rows = rows.map(function (r) {
      var dt = new Date(r.ms);
      return { ms: r.ms - clockOffset(id, dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()) * 60000, kwh: r.kwh };
    });
    var share = Math.min(100, Math.max(0, parseFloat($("up-share").value) || 0)) / 100;
    var prof = region(id).profileYear.head;
    var cleanH = 0;
    for (var ch = 1; ch < 24; ch++) if (prof[ch] < prof[cleanH]) cleanH = ch;
    var tot = 0, tonnes = 0, exact = 0, days = {}, wkd = {}, wke = {};
    var byHourWd = [], byHourWe = [];
    for (var z = 0; z < 24; z++) { byHourWd.push(0); byHourWe.push(0); }
    var nSeasons = s ? s.seasons.length : 0, band = [];
    for (var q = 0; q < nSeasons; q++) band.push({ peak: 0, mid: 0, low: 0, peakT: 0, cost: 0, weekend: 0, weekendCost: 0 });
    var weekendPriced = true;
    rows.forEach(function (r) {
      var dt = new Date(r.ms), h = dt.getUTCHours();
      var dayKey = Math.floor(r.ms / 86400000);
      var it = upIntensity(id, r.ms);
      if (it.exact) exact++;
      var t = r.kwh * it.i / 1000;
      tot += r.kwh; tonnes += t; days[dayKey] = 1;
      // rate windows follow the local clock
      var lt = new Date(r.ms + clockOffset(id, dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()) * 60000);
      var wd = lt.getUTCDay(), weekday = wd >= 1 && wd <= 5, lh = lt.getUTCHours();
      if (weekday) { byHourWd[h] += r.kwh; wkd[dayKey] = 1; } else { byHourWe[h] += r.kwh; wke[dayKey] = 1; }
      if (!s) return;
      var k = upSeason(s, lt.getUTCMonth() + 1, lt.getUTCDate());
      if (k < 0) return;
      var se = s.seasons[k], b = band[k];
      if (!weekday) {
        b.weekend += r.kwh;
        if (se.weekend_rates_inc_gst_c && se.weekend_rates_inc_gst_c.length === 1) b.weekendCost += r.kwh * se.weekend_rates_inc_gst_c[0] / 100;
        else weekendPriced = false;
        return;
      }
      var hiB = se.bands[0], loB = se.bands[se.bands.length - 1];
      if (se.bands.length === 1) { b.low += r.kwh; b.cost += r.kwh * loB.rate_inc_gst_c / 100; return; }
      if (se.peak_weights[lh] > 0) { b.peak += r.kwh; b.peakT += t; b.cost += r.kwh * hiB.rate_inc_gst_c / 100; }
      else if (se.target_weights[lh] > 0) { b.low += r.kwh; b.cost += r.kwh * loB.rate_inc_gst_c / 100; }
      else { b.mid += r.kwh; b.cost += r.kwh * se.bands[1].rate_inc_gst_c / 100; }
    });
    var nDays = Object.keys(days).length, nWd = Object.keys(wkd).length, nWe = Object.keys(wke).length;
    var first = new Date(rows[0].ms), last = new Date(rows[rows.length - 1].ms);
    var fmtD = function (d) { return d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + d.getUTCFullYear(); };
    var avgT = tot * region(id).head.intensity / 1000;
    var diff = avgT ? (tonnes / avgT - 1) * 100 : 0;
    var kwhF = function (x) { return Math.round(x).toLocaleString("en-AU"); };
    var tF = function (x) { return x >= 10 ? x.toFixed(1) : x.toFixed(2); };

    var head = "<p>Read " + rows.length.toLocaleString("en-AU") + " intervals of " + parsed.mins + " minutes from <strong>" + escapeHtml(UP.name) + "</strong> (" + escapeHtml(parsed.format) +
      "): " + nDays + " days, " + fmtD(first) + " to " + fmtD(last) + ". " + escapeHtml(parsed.note) + "</p>";
    var matchLine = "<p class=\"why-small\">" + Math.round(exact / rows.length * 100) + "% of intervals were matched to the grid intensity of the same hour on the same day in " + escapeHtml(C.names[id]) +
      (exact < rows.length ? "; the rest use the 2026 average for that hour and month" : "") + ". Intensity is for generation inside the region, as on the rest of this page.</p>";
    var tiles = '<div class="why-total up-tiles">' +
      '<div><span class="k">Total use</span><span class="v">' + kwhF(tot) + " kWh</span></div>" +
      '<div><span class="k">Emissions, counted hour by hour</span><span class="v">' + tF(tonnes) + " t CO2e</span></div>" +
      '<div><span class="k">Emissions, using the annual average</span><span class="v">' + tF(avgT) + " t CO2e</span></div>" +
      '<div><span class="k">Difference</span><span class="v">' + (Math.abs(diff) < 0.05 ? "about the same" : (diff < 0 ? "▼ " : "▲ ") + Math.abs(diff).toFixed(1) + "%") + "</span></div></div>";
    var diffWords = Math.abs(diff) < 0.5 ? "Counting hour by hour gives about the same result as the annual average for this site."
      : "Counting hour by hour gives " + Math.abs(diff).toFixed(1) + "% " + (diff < 0 ? "lower" : "higher") + " emissions than the annual average of " + num(region(id).head.intensity) + " " + UNIT +
        ", because " + (diff < 0 ? "more of the use at this site falls in cleaner hours." : "more of the use at this site falls in dirtier hours.");

    var priced = "", shiftHtml = "";
    if (s) {
      var rowsHtml = "", cost = 0, weCost = 0, moved = 0, dollars = 0, tCut = 0, tClean = 0, peakAll = 0, wdAll = 0;
      s.seasons.forEach(function (se, k) {
        var b = band[k], wd = b.peak + b.mid + b.low;
        if (!wd && !b.weekend) return;
        cost += b.cost; weCost += b.weekendCost; peakAll += b.peak; wdAll += wd;
        var three = se.bands.length === 3, single = se.bands.length === 1;
        rowsHtml += "<tr><td>" + escapeHtml(whySeasonName(se)) + '</td><td class="n">' + (single ? "" : kwhF(b.peak)) + '</td><td class="n">' + (three ? kwhF(b.mid) : "") +
          '</td><td class="n">' + kwhF(b.low) + '</td><td class="n">' + whyMoney(b.cost) + "</td></tr>";
        if (se.saving_c_per_kwh > 0 && b.peak > 0) {
          var mv = b.peak * share;
          moved += mv;
          dollars += mv * se.saving_c_per_kwh / 100;
          var loI = whyWeighted(se.target_weights, prof);
          tCut += b.peakT * share - mv * loI / 1000;
          tClean += b.peakT * share - mv * prof[cleanH] / 1000;
        }
      });
      priced = '<h3 class="why-h">Weekday use by rate window</h3><div class="tbl-wrap"><table class="why-table"><thead><tr><th>Season</th><th class="n">Highest priced window (kWh)</th><th class="n">Middle window (kWh)</th><th class="n">Lowest priced window (kWh)</th><th class="n">Weekday energy charges</th></tr></thead><tbody>' +
        rowsHtml + "</tbody></table></div>" +
        '<p class="why-small">' + (wdAll ? Math.round(peakAll / wdAll * 100) + "% of weekday use falls in the highest priced window. " : "") +
        "Weekday energy charges over the period in the file are about " + whyMoney(cost) + " including GST, on " + escapeHtml(s.provider) + " " + escapeHtml(s.plan_name) + ". " +
        (weekendPriced ? (weCost > 0 ? "Weekend use at the single weekend rate adds about " + whyMoney(weCost) + ". " : "")
          : "Weekend use (" + kwhF(band.reduce(function (a, b) { return a + b.weekend; }, 0)) + " kWh) is not priced, because the rate data on this page does not hold the weekend rate windows for this plan. ") +
        "Supply charges are not included.</p>";
      if (moved > 0) {
        shiftHtml = '<h3 class="why-h">If ' + Math.round(share * 100) + "% of weekday peak window use moved</h3>" +
          "<p>Moving " + kwhF(moved) + " kWh over the " + nDays + " days in the file from the highest priced window to the lowest priced window lowers weekday energy charges by about " + whyMoney(dollars) +
          (tCut >= 0.005 ? " and lowers emissions by about " + tF(tCut) + " t CO2e." : tCut <= -0.005 ? ", but raises emissions by about " + tF(-tCut) + " t CO2e, because the cheaper window is dirtier." : ", with about the same emissions.") +
          " Moving the same use into the cleanest hour of the day (" + hs(cleanH) + " market time) instead would lower emissions by about " + tF(tClean) + " t CO2e.</p>" +
          '<p class="why-small">The use moved out is counted at the intensity of the hours it actually happened in. The use moved in is counted at the 2026 average intensity of the lowest priced window, or of the cleanest hour.</p>';
      } else if (share > 0) {
        shiftHtml = "<p>This plan has no weekday price difference in the period of the file, or the file has no weekday use in the highest priced window, so no shift is priced.</p>";
      }
    }
    body.innerHTML = '<div class="up-result">' + head + tiles + "<p>" + escapeHtml(diffWords) + "</p>" + matchLine +
      '<h3 class="why-h">Average day at the site</h3><div class="legend" id="up-leg" aria-hidden="true"></div><div id="up-chart" class="chart" style="height:320px"></div>' +
      priced + shiftHtml + '<p class="why-label">' + escapeHtml(WHY_LABEL) + "</p></div>";
    var hrs = [];
    for (var x = 0; x < 24; x++) hrs.push(x);
    var ht = hourTicks();
    plot("up-chart", [
      { type: "bar", name: "Weekdays", x: hrs, y: byHourWd.map(function (v) { return nWd ? v / nWd : 0; }), marker: { color: NAVY }, hovertemplate: "Weekdays, %{x}:00: %{y:.1f} kWh<extra></extra>" },
      { type: "bar", name: "Weekends", x: hrs, y: byHourWe.map(function (v) { return nWe ? v / nWe : 0; }), marker: { color: "#5C7AA6" }, hovertemplate: "Weekends, %{x}:00: %{y:.1f} kWh<extra></extra>" },
      { type: "scatter", mode: "lines", name: "Grid intensity", x: hrs, y: prof, yaxis: "y2", line: { color: TEAL, width: 2.5 }, hovertemplate: "Grid intensity, %{x}:00: %{y:.2f} " + UNIT + "<extra></extra>" }
    ], baseLayout(320, {
      barmode: "group", margin: { l: 52, r: 52, t: 8, b: 40 },
      xaxis: { tickvals: ht.tickvals, ticktext: ht.ticktext, range: ht.range, title: "Hour of day (market time)" },
      yaxis: { title: "kWh per hour, average day", rangemode: "tozero" },
      yaxis2: { title: UNIT, overlaying: "y", side: "right", rangemode: "tozero", showgrid: false, tickformat: ".2f", nticks: 5, tickfont: { color: GREY, size: 11 }, titlefont: { size: 11, color: GREY } }
    }));
    $("up-chart").setAttribute("aria-label", "Chart: average weekday and weekend use by hour of day in kWh, with the 2026 average grid intensity for " + C.names[id] + " by hour.");
    $("up-leg").innerHTML = htmlLegend([{ label: "Weekdays", colour: NAVY }, { label: "Weekends", colour: "#5C7AA6" }, { label: "Grid intensity, 2026 average day", colour: TEAL, kind: "line" }]);
  }

  function upInit() {
    var f = $("up-file");
    if (!f) return;
    f.addEventListener("change", function () {
      var file = f.files && f.files[0];
      if (!file) return;
      var rd = new FileReader();
      rd.onload = function () { UP.text = String(rd.result); UP.name = file.name; renderUpload(); };
      rd.onerror = function () { $("up-body").innerHTML = '<p class="why-none">The file could not be read.</p>'; };
      rd.readAsText(file);
    });
    ["up-time", "up-edge", "up-unit", "up-share"].forEach(function (k) {
      $(k).addEventListener(k === "up-share" ? "input" : "change", renderUpload);
    });
  }

  function whyInit() {
    var rs = $("why-region");
    if (!rs) return;
    rs.innerHTML = C.regions.map(function (r) {
      var n = whySources(r).length;
      return '<option value="' + r + '">' + escapeHtml(C.names[r]) + (n ? "" : " (no published rates loaded)") + "</option>";
    }).join("");
    rs.value = whyState.region;
    whyFillSources();
    rs.addEventListener("change", function () { whyState.region = rs.value; whyState.source = null; whyFillSources(); renderWhy(); renderUpload(); });
    $("why-source").addEventListener("change", function () { whyState.source = this.value; renderWhy(); renderUpload(); });
    $("why-kwh").addEventListener("input", function () { whyState.kwh = parseFloat(this.value); renderWhy(); });
    renderWhy();
  }


  /* ---------- Tabs, overview, timing and method ---------- */
  var REG_COL = { NSW1: "#0B2545", QLD1: "#13A89E", VIC1: "#5C7AA6", SA1: "#D9604C", TAS1: "#7A5BA6", WEM: "#C98A1B" };
  var SHORT = { NSW1: "New South Wales", QLD1: "Queensland", VIC1: "Victoria", SA1: "South Australia", TAS1: "Tasmania", WEM: "Western Australia" };
  var TABS = ["overview", "comparison", "timing", "interval", "method"];
  var TAB_LINE = {
    overview: "All six regions",
    timing: "All six regions",
    interval: "Estimated charges and savings from published rates",
    method: "Sources, dates and limits"
  };
  var rendered = {};
  var activeTab = "overview";

  function hourTicks() {
    return { tickvals: [0, 6, 12, 18, 23], ticktext: ["12 am", "6 am", "12 pm", "6 pm", "11 pm"], range: [-0.5, 23.5] };
  }
  function sortedRegions(key) {
    return C.regions.slice().sort(function (a, b) { return region(a)[key].intensity - region(b)[key].intensity; });
  }
  function signed(x, d) {
    var v = Number(x);
    if (!isFinite(v)) return "n/a";
    var a = Math.abs(v).toFixed(d === undefined ? 1 : d);
    if (Number(a) === 0) return "no change";
    return (v < 0 ? "\u25BC " : "\u25B2 ") + a + "%";
  }

  function renderOvCards() {
    var html = C.regions.map(function (id) {
      var r = region(id), h = r.head, p = r.prior;
      var chg = intensityChange(p.intensity, h.intensity).short;
      return '<div class="rcard" style="border-top-color:' + REG_COL[id] + '"><h3>' + escapeHtml(SHORT[id]) + "</h3>" +
        '<div class="rc-big">' + num(h.intensity) + '<span class="rc-unit"> t CO2e/MWh</span></div>' +
        '<div class="rc-row"><span>Change from 2025 to 2026</span><strong>' + escapeHtml(chg) + "</strong></div>" +
        '<div class="rc-row"><span>Renewable share, 2026</span><strong>' + (h.ren * 100).toFixed(0) + "%</strong></div>" +
        '<div class="rc-row"><span>Cleanest hour</span><strong>' + hs(h.clean_h) + " (" + num(h.clean_i) + ")</strong></div>" +
        '<div class="rc-row"><span>Dirtiest hour</span><strong>' + hs(h.dirty_h) + " (" + num(h.dirty_i) + ")</strong></div>" +
        '<div class="rc-row"><span>Gap between them</span><strong>' + num(h.saving) + "</strong></div>" +
        (hasPrice(id) ? '<div class="rc-row"><span>Average wholesale price, 2026</span><strong>$' + Math.round(P.regions[id].avgPrice) + " per MWh</strong></div>" +
          '<div class="rc-row"><span>Wholesale price, cleanest against dirtiest hour</span><strong>' + perMwh(priceGap(id)) + (priceGap(id) >= 0 ? " lower" : " higher") + "</strong></div>" : "") +
        "</div>";
    }).join("");
    $("ov-cards").innerHTML = html;
  }

  function renderOvBars() {
    var order = sortedRegions("head");
    var names = order.map(function (id) { return SHORT[id]; });
    var traces = [
      { type: "bar", orientation: "h", name: "2025", y: names, x: order.map(function (id) { return region(id).prior.intensity; }),
        marker: { color: PRIOR_COL }, text: order.map(function (id) { return num(region(id).prior.intensity); }), textposition: "outside", cliponaxis: false,
        hovertemplate: "%{y}, 2025: %{x:.2f} " + UNIT + "<extra></extra>" },
      { type: "bar", orientation: "h", name: "2026", y: names, x: order.map(function (id) { return region(id).head.intensity; }),
        marker: { color: NAVY }, text: order.map(function (id) { return num(region(id).head.intensity); }), textposition: "outside", cliponaxis: false,
        hovertemplate: "%{y}, 2026: %{x:.2f} " + UNIT + "<extra></extra>" }
    ];
    var mx = 0;
    order.forEach(function (id) { mx = Math.max(mx, region(id).prior.intensity, region(id).head.intensity); });
    plot("ov-bars", traces, baseLayout(340, {
      barmode: "group", margin: { l: 120, r: 40, t: 8, b: 40 },
      xaxis: { title: UNIT, range: [0, mx * 1.18], showgrid: true, gridcolor: GRID },
      yaxis: { autorange: "reversed", gridcolor: "white", nticks: 6 }
    }));
    $("ov-bars-leg").innerHTML = htmlLegend([{ label: "2025", colour: PRIOR_COL }, { label: "2026", colour: NAVY }]);
    $("ov-bars-title").textContent = SHORT[order[0]] + " is the cleanest region and " + SHORT[order[order.length - 1]] + " is the most emissions intensive";
  }

  function renderOvProfiles() {
    var host = $("ov-prof");
    if (!host.dataset.built) {
      host.innerHTML = C.regions.map(function (id) {
        return '<div class="sm"><div class="sm-title" id="smt-' + id + '"></div><div id="sm-' + id + '"></div></div>';
      }).join("");
      host.dataset.built = "1";
    }
    var mx = 0;
    C.regions.forEach(function (id) {
      var p = region(id).profileYear;
      p.head.concat(p.prior).forEach(function (v) { if (v != null && v > mx) mx = v; });
    });
    var ht = hourTicks();
    var hours = [];
    for (var i = 0; i < 24; i++) hours.push(i);
    C.regions.forEach(function (id) {
      var r = region(id), p = r.profileYear;
      $("smt-" + id).innerHTML = "<strong>" + escapeHtml(SHORT[id]) + "</strong><span>Cleanest hour " + hs(r.head.clean_h) + ", dirtiest " + hs(r.head.dirty_h) + "</span>";
      var data = [
        { type: "scatter", mode: "lines", x: hours, y: p.prior, line: { color: PRIOR_COL, width: 1.6 }, hovertemplate: "2025, %{x}:00: %{y:.2f}<extra></extra>" },
        { type: "scatter", mode: "lines", x: hours, y: p.head, line: { color: REG_COL[id], width: 2.6 }, hovertemplate: "2026, %{x}:00: %{y:.2f}<extra></extra>" },
        mark(r.head.clean_h, p.head[r.head.clean_h], "Cleanest hour", hs(r.head.clean_h) + ": " + num(p.head[r.head.clean_h]), TEAL)
      ];
      plot("sm-" + id, data, baseLayout(190, {
        margin: { l: 40, r: 8, t: 6, b: 30 },
        xaxis: { tickvals: ht.tickvals, ticktext: ht.ticktext, range: ht.range, tickfont: { color: GREY, size: 10 } },
        yaxis: { range: [0, mx * 1.08], nticks: 4 }
      }));
    });
    $("ov-prof-leg").innerHTML = htmlLegend([{ label: "2026 (colour of each region)", colour: NAVY, kind: "line" }, { label: "2025", colour: PRIOR_COL, kind: "line" }]);
  }

  function regionLegend() {
    return htmlLegend(C.regions.map(function (id) { return { label: SHORT[id], colour: REG_COL[id], kind: "dash" }; }));
  }

  function renderOvMonth() {
    var labels = C.months.map(function (m) { return m.short; });
    var traces = C.regions.map(function (id) {
      return { type: "scatter", mode: "lines+markers", name: SHORT[id], x: labels,
        y: C.months.map(function (m) { var row = region(id).monthly[m.key]; return row ? row.i : null; }),
        line: { color: REG_COL[id], width: 2.2 }, marker: { size: 4, color: REG_COL[id] },
        customdata: C.months.map(function (m) { return m.long; }),
        hovertemplate: SHORT[id] + "<br>%{customdata}: %{y:.2f} " + UNIT + "<extra></extra>" };
    });
    var narrow = window.innerWidth < 720;
    plot("ov-month", traces, baseLayout(narrow ? 340 : 400, {
      margin: { l: 48, r: 10, t: 8, b: 64 },
      yaxis: { title: UNIT, rangemode: "tozero" },
      xaxis: { categoryorder: "array", categoryarray: labels, tickangle: narrow ? -90 : -45,
        tickvals: labels, ticktext: narrow ? labels.map(function (l, i) { return i % 2 === 0 ? l : ""; }) : labels, tickfont: { color: GREY, size: 10 } },
      shapes: [yearDivider(11.5)]
    }));
    $("ov-month-leg").innerHTML = regionLegend();
  }

  function head12Months() { return C.months.filter(function (m) { return m.yearKind === "head"; }); }

  function renderOvMix() {
    var order = sortedRegions("head");
    var periods = [{ kind: "head", label: "2026" }, { kind: "prior", label: "2025" }];
    // One plain category per bar, with an empty spacer row between regions so each 2026 and 2025 pair reads as a group.
    var keys = [], cd = [], tickt = [];
    order.forEach(function (id, ri) {
      if (ri) { keys.push("gap " + ri); cd.push(""); tickt.push(""); }
      periods.forEach(function (p) {
        keys.push(id + " " + p.label); cd.push(SHORT[id] + ", " + p.label);
        tickt.push(p.kind === "head" ? "<b>" + SHORT[id] + "</b>  2026" : "2025");
      });
    });
    var traces = C.fuels.map(function (f, fi) {
      var xs = [];
      order.forEach(function (id, ri) {
        if (ri) xs.push(null);
        periods.forEach(function (p) {
          var g = 0, w = 0;
          C.months.filter(function (m) { return m.yearKind === p.kind; }).forEach(function (m) {
            var row = region(id).monthly[m.key];
            if (row) { g += row.gen; w += row.gen * row.fuels[fi]; }
          });
          xs.push(g ? w / g : 0);
        });
      });
      return { type: "bar", orientation: "h", name: f.label, y: keys, x: xs, customdata: cd, marker: { color: f.colour },
        hovertemplate: "%{customdata}<br>" + f.label + ": %{x:.1f}% of generation<extra></extra>" };
    });
    plot("ov-mix", traces, baseLayout(520, {
      barmode: "stack", bargap: 0.2, margin: { l: 170, r: 10, t: 8, b: 40 },
      xaxis: { title: { text: "% of generation" }, range: [0, 100], showgrid: true, gridcolor: GRID },
      yaxis: { autorange: "reversed", type: "category", tickmode: "array", tickvals: keys, ticktext: tickt, gridcolor: "white", tickfont: { color: NAVY, size: 11 } }
    }));
    $("ov-mix-leg").innerHTML = htmlLegend(C.fuels.map(function (f) { return { label: f.label, colour: f.colour }; }));
  }

  var WORDS = ["no", "one", "two", "three", "four", "five", "six"];
  function listNames(ids) {
    var n = ids.map(function (id) { return SHORT[id]; });
    return n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " and " + n[n.length - 1];
  }
  // Headline points, worked out from the data on the page.
  function renderSummary() {
    var host = $("ov-summary-list");
    if (!host) return;
    var ids = C.regions, total = ids.length;
    var midday = function (h) { return h >= 10 && h <= 14; };
    var night = function (h) { return h >= 17 || h <= 6; };
    var midNow = ids.filter(function (id) { return midday(region(id).head.clean_h); });
    var midBoth = midNow.filter(function (id) { return midday(region(id).prior.clean_h); });
    var nightNow = ids.filter(function (id) { return night(region(id).head.dirty_h); });
    var p1 = (midNow.length === total ? "In all " + WORDS[total] + " regions" : "In " + WORDS[midNow.length] + " of the " + WORDS[total] + " regions") +
      ", the cleanest hour of the average 2026 day falls between 10 am and 3 pm market time, when solar output is usually highest" +
      (nightNow.length === total ? ", and the dirtiest hour falls overnight or in the evening. " : ". ") +
      (midBoth.length === midNow.length ? "In 2025 the cleanest hour fell in the same window in each of them."
        : "In 2025 the cleanest hour fell in the same window in " + WORDS[midBoth.length] + " of them; the exception was " +
          listNames(midNow.filter(function (id) { return midBoth.indexOf(id) < 0; })) + ".");
    var bySave = ids.slice().sort(function (a, b) { return region(b).head.saving - region(a).head.saving; });
    var top = bySave[0], low = bySave[bySave.length - 1];
    var p2 = "Moving 1 MWh of use from the dirtiest hour to the cleanest hour avoids up to " + num(region(top).head.saving) + " t CO2e, in " + SHORT[top] +
      ". The gain is smallest in " + SHORT[low] + " (" + num(region(low).head.saving) + " t CO2e), where renewables supply " + pct(region(low).head.ren) + " of generation.";
    var fell = [], rose = [];
    ids.forEach(function (id) {
      var c = intensityChange(region(id).prior.intensity, region(id).head.intensity);
      if (!c.same) (c.down ? fell : rose).push(id);
    });
    var p3 = "Average intensity fell from 2025 to 2026 in " + WORDS[fell.length] + " of the " + WORDS[total] + " regions" +
      (rose.length ? " and rose in " + listNames(rose) : "") + ", so the value of shifting use should be checked each year for each region.";
    var pts = [p1, p2, p3];
    if (hasPrice(ids[0])) {
      var same = ids.filter(function (id) { return cheapestHour(id) === region(id).head.clean_h; });
      var diff = ids.filter(function (id) { return same.indexOf(id) < 0; });
      var gaps = ids.map(priceGap), lo = Math.min.apply(null, gaps), hi = Math.max.apply(null, gaps);
      pts.push((same.length ? "The cheapest hour on the wholesale market is also the cleanest hour in " + listNames(same) + ". " : "") +
        (diff.length ? "Elsewhere it is close: " + diff.map(function (id) { return SHORT[id] + " (cheapest " + hs(cheapestHour(id)) + ", cleanest " + hs(region(id).head.clean_h) + ")"; }).join(", ") + ". " : "") +
        (lo > 0 ? "In every region the average wholesale price is lower in the cleanest hour than in the dirtiest, by $" + Math.round(lo) + " to $" + Math.round(hi) + " per MWh, so the same move cuts emissions and wholesale cost together."
          : "The wholesale price in the cleanest hour ranges from $" + Math.round(-hi) + " to $" + Math.round(-lo) + " per MWh against the dirtiest hour."));
    }
    host.innerHTML = pts.map(function (t) { return "<li>" + escapeHtml(t) + "</li>"; }).join("");
  }

  // Practical steps for the two regions chosen on the Comparison tab.
  function renderNextSteps() {
    var host = $("next-steps");
    if (!host) return;
    var A = region(state.a), B = region(state.b);
    var when = function (id, r) { return hs(r.head.clean_h) + " market time in " + r.name + " (" + clockShort(id, r.head.clean_h) + ")"; };
    var steps = [
      escapeHtml("List the flexible loads at each site, such as pre-cooling, water heating, electric vehicle charging and batch processes."),
      escapeHtml("Schedule them around the cleanest hour of the day: " + when(state.a, A) + " and " + when(state.b, B) + ". Because the cleanest hours are consistent from month to month, a fixed daily schedule captures most of the benefit."),
      escapeHtml("Check the effect on the bill using the customer's own time of use rate. ") + '<a href="#interval">Why interval data</a>' +
        escapeHtml(" compares published rate windows, and the cheapest window is not always the cleanest."),
      escapeHtml("Use interval data from before and after the change to confirm that use actually moved, and to count the change in Scope 2 emissions hour by hour."),
      escapeHtml("Review the schedule each year, because the average intensity of some grids fell over the year and others rose.")
    ];
    host.innerHTML = steps.map(function (t) { return "<li>" + t + "</li>"; }).join("");
  }

  // Print or save as PDF: lay the active tab out at the width of a sideways A4 page, redraw the charts, then print.
  function resizeVisible() {
    var plots = document.querySelectorAll("#tab-" + activeTab + " .js-plotly-plot");
    return Promise.all(Array.prototype.map.call(plots, function (el) { return Plotly.Plots.resize(el); }));
  }
  function setPrinting(on) {
    document.documentElement.classList.toggle("printing", on);
    return resizeVisible();
  }
  function bindPrint() {
    var btn = $("print-btn");
    if (btn) btn.addEventListener("click", function () {
      setPrinting(true).then(function () { window.print(); });
    });
    window.addEventListener("beforeprint", function () { if (!document.documentElement.classList.contains("printing")) setPrinting(true); });
    window.addEventListener("afterprint", function () { setPrinting(false); });
    var pb = $("pptx-btn");
    if (pb) pb.addEventListener("click", function () {
      var label = pb.textContent;
      pb.disabled = true; pb.textContent = "Building the file";
      loadPptx().then(buildPptx).catch(function () {
        window.alert("The PowerPoint file could not be built in this browser. The PDF option still works.");
      }).then(function () { pb.disabled = false; pb.textContent = label; });
    });
  }

  /* ---------- PowerPoint export of the open tab, built in the browser ---------- */
  // The library (assets/pptxgen.bundle.js, PptxGenJS 4.0.1, MIT licence) is stored with the page and loaded
  // only when the button is pressed. Nothing is sent anywhere.
  function loadPptx() {
    return new Promise(function (res, rej) {
      if (window.PptxGenJS) return res();
      var sc = document.createElement("script");
      sc.src = "assets/pptxgen.bundle.js";
      sc.onload = function () { window.PptxGenJS ? res() : rej(new Error("missing")); };
      sc.onerror = function () { rej(new Error("load")); };
      document.head.appendChild(sc);
    });
  }
  function shown(el) { return !!(el && el.getClientRects().length); }
  function txt(el) { return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; }
  var PX = { W: 13.333, H: 7.5, L: 0.5, CW: 12.333 };
  var FONT_P = "Arial";
  var TAB_NAMES = { overview: "Overview", comparison: "Comparison", timing: "Timing matters", interval: "Why interval data", method: "Data and method" };

  function slideHead(pptx, slide, title, sub, legend) {
    slide.background = { color: "FFFFFF" };
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: PX.W, h: 0.12, fill: { color: "0B2545" }, line: { color: "0B2545" } });
    title = title || "";
    slide.addText(title, { x: PX.L, y: 0.3, w: PX.CW, h: 0.6, fontFace: FONT_P, fontSize: title.length > 70 ? 18 : title.length > 55 ? 20 : 24, bold: true, color: "0B2545", valign: "middle" });
    slide.addShape(pptx.ShapeType.rect, { x: PX.L, y: 0.95, w: 1.2, h: 0.06, fill: { color: "13A89E" }, line: { color: "13A89E" } });
    var y = 1.08;
    if (sub) {
      // About 160 characters fit on one line at 12 point across the slide.
      var sh = Math.ceil(sub.length / 160) * 0.21 + 0.08;
      slide.addText(sub, { x: PX.L, y: y, w: PX.CW, h: sh, fontFace: FONT_P, fontSize: 12, color: "5B6B7F", valign: "top" }); y += sh;
    }
    if (legend) { slide.addText(legend, { x: PX.L, y: y, w: PX.CW, h: 0.3, fontFace: FONT_P, fontSize: 10, color: "5B6B7F", valign: "top" }); y += 0.3; }
    slide.addText("Source: Open Electricity (openelectricity.org.au), retrieved December 2026, CC BY-NC 4.0. Sheridan College research for the CAAI Lab and CarbonSuite.",
      { x: PX.L, y: 7.05, w: PX.CW, h: 0.3, fontFace: FONT_P, fontSize: 8, color: "5B6B7F" });
    return y + 0.1;
  }

  function chartLabel(el) {
    var col = el.closest(".col, .sm");
    if (!col) return "";
    var h = col.querySelector(".region, .sm-title strong");
    return txt(h);
  }

  function tableRows(table) {
    return Array.prototype.map.call(table.rows, function (tr, ri) {
      var headRow = tr.parentNode.tagName === "THEAD";
      return Array.prototype.map.call(tr.cells, function (c) {
        var o = { fontFace: FONT_P, fontSize: 10, color: headRow ? "FFFFFF" : "0B2545", bold: headRow || c.tagName === "TH", valign: "middle" };
        if (headRow) o.fill = { color: "0B2545" };
        else if (ri % 2 === 0) o.fill = { color: "F3F6F9" };
        if (c.colSpan > 1) o.colspan = c.colSpan;
        if (c.rowSpan > 1) o.rowspan = c.rowSpan;
        var t = c.cloneNode(true);
        Array.prototype.forEach.call(t.querySelectorAll(".tip, .info"), function (x) { x.remove(); });
        return { text: txt(t), options: o };
      });
    });
  }

  function addTable(pptx, title, sub, rows, colCount) {
    var head = rows.filter(function (r) { return r[0] && r[0].options.fill && r[0].options.fill.color === "0B2545"; }).length || 1;
    var body = rows.slice(head);
    // Estimate the height of each row from its longest cell so a long table splits across slides instead of running off the page.
    var charsPerCol = (PX.CW / colCount) * 12;
    function rowH(r) { return r.reduce(function (m, c) { return Math.max(m, Math.ceil((c.text.length || 1) / (charsPerCol * (c.options.colspan || 1))) * 0.19 + 0.12); }, 0.3); }
    var headH = rows.slice(0, head).reduce(function (a, r) { return a + rowH(r); }, 0);
    var pages = [], cur = [], used = 0, room = 0;
    body.forEach(function (r) {
      var h = rowH(r);
      room = 4.95 - headH;  // space below the title and subtitle, above the footer
      if (cur.length && used + h > room) { pages.push(cur); cur = []; used = 0; }
      cur.push(r); used += h;
    });
    pages.push(cur);
    pages.forEach(function (pg, k) {
      var slide = pptx.addSlide();
      var y = slideHead(pptx, slide, title + (k ? " (continued)" : ""), k ? "" : sub, "");
      slide.addTable(rows.slice(0, head).concat(pg),
        { x: PX.L, y: y, w: PX.CW, colW: Array(colCount).fill(PX.CW / colCount), border: { type: "solid", pt: 0.5, color: "D5DCE4" }, autoPage: false });
    });
  }

  function addTextSlides(pptx, title, sub, items) {
    var chunks = [], cur = [], len = 0;
    items.forEach(function (it) {
      if (len + it.text.length > 1500 && cur.length) { chunks.push(cur); cur = []; len = 0; }
      cur.push(it); len += it.text.length;
    });
    if (cur.length) chunks.push(cur);
    chunks.forEach(function (ch, k) {
      var slide = pptx.addSlide();
      var y = slideHead(pptx, slide, title + (k ? " (continued)" : ""), k ? "" : sub, "");
      slide.addText(ch.map(function (it) {
        return { text: it.text, options: { bullet: it.bullet ? (it.num ? { type: "number" } : true) : false, breakLine: true, paraSpaceAfter: 8 } };
      }), { x: PX.L, y: y, w: PX.CW, h: 6.9 - y, fontFace: FONT_P, fontSize: 15, color: "0B2545", valign: "top" });
    });
  }

  function cardsTable(host) {
    var cards = host.querySelectorAll(".rcard");
    if (!cards.length) return null;
    var hdr = ["Region", "Average intensity (t CO2e/MWh)"].concat(Array.prototype.map.call(cards[0].querySelectorAll(".rc-row span"), txt));
    var rows = [hdr.map(function (h) { return { text: h, options: { fontFace: FONT_P, fontSize: 10, bold: true, color: "FFFFFF", fill: { color: "0B2545" } } }; })];
    Array.prototype.forEach.call(cards, function (c, i) {
      var big = c.querySelector(".rc-big").cloneNode(true);
      Array.prototype.forEach.call(big.querySelectorAll(".rc-unit"), function (x) { x.remove(); });
      var cells = [txt(c.querySelector("h3")), txt(big)].concat(Array.prototype.map.call(c.querySelectorAll(".rc-row strong"), txt));
      rows.push(cells.map(function (t, j) { return { text: t, options: { fontFace: FONT_P, fontSize: 11, bold: j === 0, color: "0B2545", fill: i % 2 ? { color: "FFFFFF" } : { color: "F3F6F9" } } }; }));
    });
    return rows;
  }

  function kpiTable(host) {
    var cols = host.querySelectorAll(".col");
    if (!cols.length) return null;
    var names = Array.prototype.map.call(cols, function (c) { return txt(c.querySelector(".region")); });
    var hdr = ["Measure"].concat(names);
    var rows = [hdr.map(function (h) { return { text: h, options: { fontFace: FONT_P, fontSize: 11, bold: true, color: "FFFFFF", fill: { color: "0B2545" } } }; })];
    var kpis = Array.prototype.map.call(cols, function (c) { return c.querySelectorAll(".kpi"); });
    for (var i = 0; i < kpis[0].length; i++) {
      var kl = kpis[0][i].querySelector(".kl").cloneNode(true);
      Array.prototype.forEach.call(kl.querySelectorAll(".info, .tip"), function (x) { x.remove(); });
      var cells = [txt(kl)];
      kpis.forEach(function (list) {
        var k = list[i];
        cells.push(txt(k.querySelector(".kv")) + (txt(k.querySelector(".u")) ? " " + txt(k.querySelector(".u")) : ""));
      });
      rows.push(cells.map(function (t, j) { return { text: t, options: { fontFace: FONT_P, fontSize: 12, bold: j === 0, color: "0B2545", fill: i % 2 ? { color: "FFFFFF" } : { color: "F3F6F9" } } }; }));
    }
    return rows;
  }

  function textItems(block) {
    var items = [];
    Array.prototype.forEach.call(block.querySelectorAll("p, li, .why-total > div"), function (el) {
      if (!shown(el) || el.closest(".tip, table, .legend") || el.classList.contains("sub")) return;
      if (el.tagName === "P" && el.closest("li")) return;
      if (el.classList.contains("download")) return;
      if (el.closest(".why-total") && el.tagName !== "DIV") return;
      var t;
      if (el.tagName === "DIV") t = txt(el.querySelector(".k")) + ": " + txt(el.querySelector(".v"));
      else { var c = el.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll(".tip, .info"), function (x) { x.remove(); }); t = txt(c); }
      if (!t) return;
      items.push({ text: t, bullet: el.tagName !== "P", num: el.tagName === "LI" && el.parentNode.tagName === "OL" });
    });
    return items;
  }

  function buildPptx() {
    var pptx = new window.PptxGenJS();
    pptx.layout = "LAYOUT_WIDE";
    pptx.title = "When is Australian grid electricity cleanest? " + TAB_NAMES[activeTab];
    pptx.company = "Sheridan College";
    var tab = $("tab-" + activeTab);
    var cover = pptx.addSlide();
    cover.background = { color: "0B2545" };
    cover.addShape(pptx.ShapeType.rect, { x: 0, y: 7.2, w: PX.W, h: 0.3, fill: { color: "13A89E" }, line: { color: "13A89E" } });
    cover.addText("Sheridan College research for the CAAI Lab and CarbonSuite | December 2026", { x: 0.8, y: 1.6, w: 11.7, h: 0.4, fontFace: FONT_P, fontSize: 14, bold: true, color: "9FD9D4" });
    cover.addText("When is Australian grid electricity cleanest?", { x: 0.8, y: 2.1, w: 11.7, h: 1.2, fontFace: FONT_P, fontSize: 38, bold: true, color: "FFFFFF" });
    cover.addText(TAB_NAMES[activeTab] + ": " + txt($("regions-line")), { x: 0.8, y: 3.4, w: 11.7, h: 0.6, fontFace: FONT_P, fontSize: 22, color: "CFE7E4" });
    cover.addText("Hourly electricity generation and emissions, 2026 (1 December 2025 to 30 November 2026) compared with 2025. Emissions intensity is in tonnes of carbon dioxide equivalent per megawatt hour (t CO2e/MWh). Lower is cleaner.",
      { x: 0.8, y: 4.3, w: 11.2, h: 1.0, fontFace: FONT_P, fontSize: 14, color: "D8E2EC", valign: "top" });

    var blocks = [];
    Array.prototype.forEach.call(tab.children, function (ch) {
      if (ch.hidden || !shown(ch) || ch.classList.contains("controls")) return;
      if (ch.classList.contains("two-col")) Array.prototype.forEach.call(ch.children, function (c) { blocks.push(c); });
      else if (ch.tagName === "DETAILS" && !ch.open) return;
      else blocks.push(ch);
    });
    var jobs = Promise.resolve();
    blocks.forEach(function (block) {
      jobs = jobs.then(function () {
        var title = txt(block.querySelector("h2")) || TAB_NAMES[activeTab];
        var subEl = block.querySelector(".sub");
        var sub = subEl && shown(subEl) ? txt(subEl) : "";
        var legs = block.querySelectorAll(".legend");
        var legend = Array.prototype.map.call(legs, function (l) {
          return Array.prototype.map.call(l.querySelectorAll(".leg-item, span"), txt).filter(function (t, i, a) { return t && a.indexOf(t) === i; }).join(", ");
        }).filter(Boolean)[0] || "";
        var cards = block.querySelector("#ov-cards") ? cardsTable(block) : null;
        if (cards) { addTable(pptx, title, sub, cards, cards[0].length); return; }
        if (block.querySelector("#kpi-pair")) { var kt = kpiTable(block); if (kt) addTable(pptx, "Headline measures", "", kt, kt[0].length); return; }
        var charts = Array.prototype.filter.call(block.querySelectorAll(".js-plotly-plot"), shown);
        var step = Promise.resolve();
        if (charts.length) {
          step = Promise.all(charts.map(function (el) {
            return Plotly.toImage(el, { format: "png", width: el.offsetWidth, height: el.offsetHeight, scale: 2 }).then(function (url) {
              return { url: url, ar: el.offsetWidth / el.offsetHeight, label: chartLabel(el) };
            });
          })).then(function (imgs) {
            var slide = pptx.addSlide();
            var y0 = slideHead(pptx, slide, title, sub, legend);
            var n = imgs.length, cols = n >= 5 ? 3 : n >= 2 ? 2 : 1, rowsN = Math.ceil(n / cols);
            var cw = PX.CW / cols, chH = (6.9 - y0) / rowsN;
            imgs.forEach(function (im, i) {
              var cx = PX.L + (i % cols) * cw, cy = y0 + Math.floor(i / cols) * chH;
              var top = cy;
              if (im.label) { slide.addText(im.label, { x: cx, y: cy, w: cw - 0.15, h: 0.28, fontFace: FONT_P, fontSize: 11, bold: true, color: "0B2545" }); top += 0.3; }
              var bw = cw - 0.15, bh = chH - (top - cy) - 0.08;
              var w = bw, h = w / im.ar;
              if (h > bh) { h = bh; w = h * im.ar; }
              slide.addImage({ data: im.url, x: cx, y: top, w: w, h: h });
            });
          });
        }
        return step.then(function () {
          Array.prototype.forEach.call(block.querySelectorAll("table"), function (t) {
            if (!shown(t) || t.closest(".yoy-narrow")) return;
            var rows = tableRows(t);
            if (rows.length) addTable(pptx, title, sub, rows, Math.max.apply(null, rows.map(function (r) { return r.reduce(function (a, c) { return a + (c.options.colspan || 1); }, 0); })));
          });
          var items = textItems(block);
          if (items.length && !(charts.length && block.classList.contains("exhibit"))) addTextSlides(pptx, title, charts.length ? "" : sub, items);
        });
      });
    });
    return jobs.then(function () {
      var end = pptx.addSlide();
      slideHead(pptx, end, "Source and notes", "", "");
      var notes = Array.prototype.map.call(document.querySelectorAll(".footer p"), function (p) { return { text: txt(p), options: { breakLine: true, paraSpaceAfter: 10 } }; });
      end.addText(notes, { x: PX.L, y: 1.3, w: PX.CW, h: 5.5, fontFace: FONT_P, fontSize: 12, color: "0B2545", valign: "top" });
      return pptx.writeFile({ fileName: "Grid_emissions_" + TAB_NAMES[activeTab].replace(/ /g, "_") + ".pptx" });
    });
  }

  /* ---------- Wholesale prices (assets/prices.js, built by build_prices.py) ---------- */
  var P = window.PRICES || null;
  var PRICE_BAR = "#E3C27A", PRICE_NEG = "#C98A1B", GOLD = "#B07A12";
  function hasPrice(id) { return !!(P && P.regions && P.regions[id]); }
  function money0(x) {
    var n = Math.round(Math.abs(x));
    return (x < 0 ? "minus $" : "$") + n.toLocaleString("en-AU");
  }
  function perMwh(x) { return "$" + Math.round(Math.abs(x)).toLocaleString("en-AU") + " per MWh"; }
  function cheapestHour(id) {
    var p = P.regions[id].p, b = null;
    for (var h = 0; h < 24; h++) if (p[h] != null && (b === null || p[h] < p[b])) b = h;
    return b;
  }
  function dearestHour(id) {
    var p = P.regions[id].p, b = null;
    for (var h = 0; h < 24; h++) if (p[h] != null && (b === null || p[h] > p[b])) b = h;
    return b;
  }
  // Wholesale price at the dirtiest hour minus the price at the cleanest hour: what the same move saves per MWh.
  function priceGap(id) {
    var h = region(id).head, p = P.regions[id].p;
    return p[h.dirty_h] - p[h.clean_h];
  }

  function renderOvPrice() {
    var host = $("ov-price");
    if (!host) return;
    if (!hasPrice(C.regions[0])) { host.innerHTML = "<p>No wholesale prices loaded.</p>"; return; }
    if (!host.dataset.built) {
      host.innerHTML = C.regions.map(function (id) {
        return '<div class="sm"><div class="sm-title" id="spt-' + id + '"></div><div id="sp-' + id + '"></div></div>';
      }).join("");
      host.dataset.built = "1";
    }
    var pmin = 0, pmax = 0, imax = 0;
    C.regions.forEach(function (id) {
      P.regions[id].p.forEach(function (v) { if (v != null) { pmin = Math.min(pmin, v); pmax = Math.max(pmax, v); } });
      P.regions[id].i.forEach(function (v) { if (v != null) imax = Math.max(imax, v); });
    });
    pmax *= 1.08; imax *= 1.08;
    // line the zero of the right axis up with the zero of the left axis
    var frac = pmin < 0 ? -pmin / (pmax - pmin) : 0;
    var y2 = [frac ? -imax * frac / (1 - frac) : 0, imax];
    var ht = hourTicks(), hours = [];
    for (var i = 0; i < 24; i++) hours.push(i);
    C.regions.forEach(function (id) {
      var pr = P.regions[id], r = region(id), ch = cheapestHour(id), cl = r.head.clean_h;
      var same = ch === cl;
      $("spt-" + id).innerHTML = "<strong>" + escapeHtml(SHORT[id]) + "</strong><span>" +
        (same ? "Cheapest and cleanest hour: " + hs(ch) : "Cheapest hour " + hs(ch) + ", cleanest " + hs(cl)) + "</span>";
      var data = [
        { type: "bar", x: hours, y: pr.p, marker: { color: pr.p.map(function (v) { return v != null && v < 0 ? PRICE_NEG : PRICE_BAR; }) },
          hovertemplate: "%{x}:00, average wholesale price: $%{y:,.0f} per MWh<extra></extra>" },
        { type: "scatter", mode: "lines", x: hours, y: pr.i, yaxis: "y2", line: { color: REG_COL[id], width: 2.4 },
          hovertemplate: "%{x}:00, average intensity: %{y:.2f} " + UNIT + "<extra></extra>" },
        mark(cl, pr.i[cl], "Cleanest hour", hs(cl) + ": " + num(pr.i[cl]) + " " + UNIT, TEAL)
      ];
      data[2].yaxis = "y2";
      plot("sp-" + id, data, baseLayout(200, {
        margin: { l: 44, r: 40, t: 6, b: 30 }, bargap: 0.15,
        xaxis: { tickvals: ht.tickvals, ticktext: ht.ticktext, range: ht.range, tickfont: { color: GREY, size: 10 } },
        yaxis: { range: [pmin < 0 ? pmin * 1.08 : 0, pmax], nticks: 4, tickprefix: "$", zeroline: pmin < 0, zerolinecolor: AXIS },
        yaxis2: { overlaying: "y", side: "right", range: y2, nticks: 4, showgrid: false, zeroline: false, tickformat: ".1f",
          tickfont: { color: GREY, size: 10 } }
      }));
    });
    $("ov-price-leg").innerHTML = htmlLegend([
      { label: "Average wholesale price, $ per MWh (left axis)", colour: PRICE_BAR },
      { label: "Average intensity, t CO2e per MWh (right axis, colour of each region)", colour: NAVY, kind: "line" }]);
    var same = C.regions.filter(function (id) { return cheapestHour(id) === region(id).head.clean_h; });
    $("ov-price-title").textContent = same.length === C.regions.length ? "In every region the cheapest hour is also the cleanest"
      : same.length ? "The cheapest wholesale hour is the cleanest hour in " + listNames(same) + ", and close to it elsewhere"
      : "The cheapest wholesale hour falls close to the cleanest hour";
  }

  /* Shift calculator on the Timing matters tab */
  var calc = { region: "NSW1", mwh: 1, block: 1, from: 18, to: 12 };
  function calcRows() {
    var pr = P.regions[calc.region], per = calc.mwh / calc.block, days = pr.days, rows = [];
    var src = [];
    for (var k = 0; k < calc.block; k++) src.push((calc.from + k) % 24);
    for (var d = 0; d < 24; d++) {
      var dst = [], t = 0, m = 0, overlap = false;
      for (var j = 0; j < calc.block; j++) {
        var hd = (d + j) % 24, hsrc = src[j];
        dst.push(hd);
        if (src.indexOf(hd) >= 0) overlap = true;
        t += pr.i[hsrc] - pr.i[hd];
        m += pr.p[hsrc] - pr.p[hd];
      }
      rows.push({ to: d, tonnes: t * per * days, dollars: m * per * days, overlap: overlap, days: days });
    }
    return rows;
  }
  function blockWords(h) { return calc.block === 1 ? hs(h) : hs(h) + " to " + hs((h + calc.block) % 24); }
  function tns(x) { var a = Math.abs(x); return (x < 0 ? "minus " : "") + (a >= 10 ? a.toFixed(1) : a.toFixed(2)); }
  function bestBy(rows, key) {
    // where several hours tie on money, the one that avoids the most emissions wins
    return rows.filter(function (r) { return !r.overlap; }).slice().sort(function (a, b) {
      var ka = Math.round(a[key] * 100), kb = Math.round(b[key] * 100);
      return kb - ka || b.tonnes - a.tonnes;
    })[0];
  }
  function renderCalc() {
    var host = $("calc-chart");
    if (!host) return;
    if (!hasPrice(calc.region)) { host.innerHTML = "<p>No wholesale prices loaded.</p>"; return; }
    var rows = calcRows(), pick = rows[calc.to], name = SHORT[calc.region];
    var amount = (Math.round(calc.mwh * 1000) / 1000).toLocaleString("en-AU");
    var move = calc.block === 1 ? amount + " MWh a day from " + hs(calc.from) + " to " + hs(calc.to)
      : amount + " MWh a day from the " + calc.block + " hours starting " + hs(calc.from) + " to the " + calc.block + " hours starting " + hs(calc.to);
    $("calc-title").textContent = pick.overlap ? "Choose a destination outside " + blockWords(calc.from) + ", the hours being moved"
      : "Moving " + move + " in " + name + " avoids " + tns(pick.tonnes) + " t CO2e and " + (pick.dollars >= 0 ? "saves " : "adds ") +
        money0(Math.abs(pick.dollars)) + " in wholesale cost over " + pick.days + " days";
    var bt = bestBy(rows, "tonnes"), bd = bestBy(rows, "dollars");
    var perT = pick.tonnes / (calc.mwh * pick.days), perD = pick.dollars / (calc.mwh * pick.days);
    $("calc-tiles").innerHTML = pick.overlap ? "" :
      '<div><span class="k">Emissions avoided</span><span class="v">' + tns(pick.tonnes) + ' t CO2e</span><span class="s">over ' + pick.days + " days; " + tns(perT) + " t per MWh moved</span></div>" +
      '<div class="gold"><span class="k">Wholesale cost ' + (pick.dollars >= 0 ? "saved" : "added") + '</span><span class="v">' + money0(Math.abs(pick.dollars)) + '</span><span class="s">over ' + pick.days + " days; " + perMwh(perD) + " moved</span></div>" +
      '<div><span class="k">Destination that avoids the most emissions</span><span class="v">' + blockWords(bt.to) + '</span><span class="s">' + tns(bt.tonnes) + " t CO2e and " + money0(bt.dollars) + " saved</span></div>" +
      '<div class="gold"><span class="k">Destination that saves the most wholesale cost</span><span class="v">' + blockWords(bd.to) + '</span><span class="s">' + tns(bd.tonnes) + " t CO2e and " + money0(bd.dollars) + " saved</span></div>";
    var ok = rows.filter(function (r) { return !r.overlap && r.to !== calc.to; });
    var data = [
      { type: "scatter", mode: "markers+text", x: ok.map(function (r) { return r.dollars; }), y: ok.map(function (r) { return r.tonnes; }),
        text: ok.map(function (r) { return r.tonnes > 0 && r.dollars > 0 ? hs(r.to) : ""; }), textposition: "top center", textfont: { size: 10, color: GREY },
        customdata: ok.map(function (r) { return [blockWords(r.to), r.to]; }), marker: { size: 9, color: "#B8C4D1", line: { width: 1, color: "white" } },
        hovertemplate: "Move to %{customdata[0]}<br>%{y:,.1f} t CO2e avoided<br>$%{x:,.0f} wholesale cost saved<extra></extra>" }
    ];
    if (!pick.overlap) data.push({ type: "scatter", mode: "markers", x: [pick.dollars], y: [pick.tonnes], customdata: [[blockWords(pick.to), pick.to]],
      marker: { size: 15, color: TEAL, line: { width: 2, color: NAVY } },
      hovertemplate: "Chosen: %{customdata[0]}<br>%{y:,.1f} t CO2e avoided<br>$%{x:,.0f} wholesale cost saved<extra></extra>" });
    var notes = [];
    if (bt) notes.push({ x: bt.dollars, y: bt.tonnes, text: "Most emissions avoided: " + hs(bt.to), showarrow: true, arrowcolor: TEAL, font: { size: 11, color: TEAL }, ax: 0, ay: -34, bgcolor: "white" });
    if (bd && bd.to !== bt.to) notes.push({ x: bd.dollars, y: bd.tonnes, text: "Most money saved: " + hs(bd.to), showarrow: true, arrowcolor: GOLD, font: { size: 11, color: GOLD }, ax: 0, ay: 40, bgcolor: "white" });
    var narrow = window.innerWidth < 720;
    if (narrow) notes.forEach(function (n) { n.ax = n.x > 0 ? -40 : 40; });
    plot("calc-chart", data, baseLayout(narrow ? 360 : 420, {
      margin: { l: 60, r: 20, t: 20, b: 50 }, annotations: notes,
      xaxis: { title: { text: "Wholesale cost saved over the year ($)" }, tickprefix: "$", separatethousands: true, zeroline: true, zerolinecolor: AXIS, showgrid: true, gridcolor: GRID },
      yaxis: { title: { text: "Emissions avoided over the year (t CO2e)" }, zeroline: true, zerolinecolor: AXIS }
    }));
    $("calc-leg").innerHTML = htmlLegend([{ label: "Chosen destination", colour: TEAL }, { label: "Other destinations (click one to choose it)", colour: "#B8C4D1" }]);
    var pr = P.regions[calc.region];
    $("calc-note").textContent = "Each point is one destination hour. Points up and to the right avoid emissions and save wholesale cost. Uses every day of 2026 (" +
      pr.days + " days) in " + name + "; the same amount moves every day. " +
      (pr.missingPriceHours ? pr.missingPriceHours + " hours of the year have no published price and are left out of the hourly averages. " : "") +
      "Wholesale prices are not a retail bill; see Why interval data for published retail rates.";
  }
  function calcInit() {
    var rs = $("calc-region");
    if (!rs || rs.dataset.bound) return false;
    rs.dataset.bound = "1";
    rs.innerHTML = C.regions.map(function (id) { return '<option value="' + id + '">' + escapeHtml(SHORT[id]) + "</option>"; }).join("");
    var hopts = "";
    for (var h = 0; h < 24; h++) hopts += '<option value="' + h + '">' + hs(h) + (h === 12 ? " (midday)" : "") + "</option>";
    $("calc-from").innerHTML = hopts; $("calc-to").innerHTML = hopts;
    rs.value = calc.region; $("calc-from").value = calc.from; $("calc-to").value = calc.to;
    $("calc-mwh").value = calc.mwh; $("calc-block").value = calc.block;
    rs.addEventListener("change", function () { calc.region = this.value; renderCalc(); });
    $("calc-from").addEventListener("change", function () { calc.from = +this.value; renderCalc(); });
    $("calc-to").addEventListener("change", function () { calc.to = +this.value; renderCalc(); });
    $("calc-block").addEventListener("change", function () { calc.block = +this.value; renderCalc(); });
    $("calc-mwh").addEventListener("input", function () { var v = parseFloat(this.value); if (isFinite(v) && v > 0) { calc.mwh = v; renderCalc(); } });
    renderCalc();
    $("calc-chart").on("plotly_click", function (ev) {
      var pt = ev.points && ev.points[0];
      if (!pt || !pt.customdata) return;
      calc.to = +pt.customdata[1]; $("calc-to").value = calc.to; renderCalc();
    });
    return true;
  }

  function renderOverview() {
    renderSummary();
    renderOvCards();
    renderOvBars();
    renderOvProfiles();
    renderOvPrice();
    renderOvMonth();
    renderOvMix();
  }

  /* Timing matters */
  var SHAPES = [
    { key: "flat", label: "Flat, 24 hours a day, 7 days a week", hours: function (h) { return true; } },
    { key: "day", label: "Daytime, 8 am to 6 pm", hours: function (h) { return h >= 8 && h < 18; } },
    { key: "night", label: "Night shift, 10 pm to 6 am", hours: function (h) { return h >= 22 || h < 6; } }
  ];
  function shapeIntensity(id, shape) {
    var p = region(id).profileYear.head, s = 0, n = 0;
    for (var h = 0; h < 24; h++) if (shape.hours(h) && p[h] != null) { s += p[h]; n++; }
    return s / n;
  }
  function monthSpread(id, key) {
    var p = region(id).profileMonth[key];
    if (!p) return null;
    var lo = Infinity, hi = -Infinity;
    p.forEach(function (v) { if (v != null) { if (v < lo) lo = v; if (v > hi) hi = v; } });
    return hi - lo;
  }

  function renderTiming() {
    if (!calcInit()) renderCalc();
    var hm = head12Months();
    var labels = hm.map(function (m) { return m.cal; });
    var best = { v: -1 }, meanBy = {};
    var traces = C.regions.map(function (id) {
      var ys = hm.map(function (m) { return monthSpread(id, m.key); });
      var tot = 0, n = 0;
      ys.forEach(function (v, i) { if (v != null) { tot += v; n++; if (v > best.v) best = { v: v, id: id, m: hm[i] }; } });
      meanBy[id] = tot / n;
      return { type: "scatter", mode: "lines+markers", name: SHORT[id], x: labels, y: ys, line: { color: REG_COL[id], width: 2.2 }, marker: { size: 5, color: REG_COL[id] },
        customdata: hm.map(function (m) { return m.long; }),
        hovertemplate: SHORT[id] + "<br>%{customdata}: gap of %{y:.2f} " + UNIT + "<extra></extra>" };
    });
    plot("tm-spread", traces, baseLayout(380, {
      margin: { l: 48, r: 10, t: 8, b: 40 }, yaxis: { title: UNIT, rangemode: "tozero" },
      xaxis: { categoryorder: "array", categoryarray: labels, title: "Month of 2026 (December 2025 to November 2026)" }
    }));
    $("tm-spread-leg").innerHTML = regionLegend();
    var widest = C.regions.slice().sort(function (a, b) { return meanBy[b] - meanBy[a]; })[0];
    $("tm-spread-title").textContent = SHORT[widest] + " has the widest average gap between the cleanest and dirtiest hour";
    $("tm-lead").textContent = "Grid emissions intensity changes through the day and through the year. The largest gap in any single month of the 2026 period (December 2025 to November 2026) was " + num(best.v) + " " + UNIT +
      ", in " + SHORT[best.id] + " in " + best.m.long + ". These charts use 2026 data for each region.";

    var order = C.regions.slice().sort(function (a, b) { return region(b).aboveShare - region(a).aboveShare; });
    var names = order.map(function (id) { return SHORT[id]; });
    plot("tm-above", [
      { type: "bar", orientation: "h", name: "Above the annual average", y: names, x: order.map(function (id) { return region(id).aboveShare; }), marker: { color: NAVY },
        text: order.map(function (id) { return region(id).aboveShare.toFixed(0) + "%"; }), textposition: "inside", insidetextfont: { color: "white" },
        hovertemplate: "%{y}: %{x:.1f}% of hours above the annual average<extra></extra>" },
      { type: "bar", orientation: "h", name: "At or below the annual average", y: names, x: order.map(function (id) { return 100 - region(id).aboveShare; }), marker: { color: TEAL },
        text: order.map(function (id) { return (100 - region(id).aboveShare).toFixed(0) + "%"; }), textposition: "inside", insidetextfont: { color: "white" },
        hovertemplate: "%{y}: %{x:.1f}% of hours at or below the annual average<extra></extra>" }
    ], baseLayout(320, {
      barmode: "stack", margin: { l: 120, r: 10, t: 8, b: 40 },
      xaxis: { title: "% of hours in 2026", range: [0, 100], showgrid: true, gridcolor: GRID },
      yaxis: { autorange: "reversed", gridcolor: "white", nticks: 6 }
    }));
    $("tm-above-leg").innerHTML = htmlLegend([{ label: "Above the annual average", colour: NAVY }, { label: "At or below the annual average", colour: TEAL }]);

    var hours = [];
    for (var i = 0; i < 24; i++) hours.push(i);
    var ht = hourTicks();
    plot("tm-hour", C.regions.map(function (id) {
      return { type: "scatter", mode: "lines", name: SHORT[id], x: hours, y: region(id).aboveByHour, line: { color: REG_COL[id], width: 2.2 },
        hovertemplate: SHORT[id] + ", %{x}:00: %{y:.0f}% of days above<extra></extra>" };
    }), baseLayout(340, {
      margin: { l: 48, r: 10, t: 8, b: 40 },
      yaxis: { title: "% of days", range: [0, 100], tickvals: [0, 25, 50, 75, 100] },
      xaxis: { tickvals: ht.tickvals, ticktext: ht.ticktext, range: ht.range, title: "Hour of day (market time)" }
    }));
    $("tm-hour-leg").innerHTML = regionLegend();

    var rows = C.regions.map(function (id) {
      var annual = region(id).head.intensity;
      var cells = SHAPES.map(function (sh) {
        var v = shapeIntensity(id, sh);
        return '<td class="n">' + num(v) + ' <span class="delta">' + signed((v - annual) / annual * 100, 1) + "</span></td>";
      }).join("");
      return "<tr><td>" + escapeHtml(SHORT[id]) + '</td><td class="n">' + num(annual) + "</td>" + cells + "</tr>";
    }).join("");
    $("tm-shapes").innerHTML = '<div class="tbl-wrap"><table class="why-table"><thead><tr><th>Region</th><th class="n">Annual average</th>' +
      SHAPES.map(function (sh) { return '<th class="n">' + escapeHtml(sh.label) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows + "</tbody></table></div>" +
      '<p class="why-small">Example load shapes only. A \u25BC means the shape is cleaner than the annual average and a \u25B2 means it is dirtier. The annual average is weighted by generation, so a flat load can differ from it. A real site needs its own interval data to place its use in these hours.</p>';
  }

  /* Data and method */
  function renderMethod() {
    var host = $("mt-rates");
    if (!host) return;
    if (!R) { host.innerHTML = "<p>No published rates loaded.</p>"; return; }
    var refs = R.sources.filter(whyIsReference);
    var rows = refs.map(function (s) {
      return "<tr><td>" + escapeHtml(SHORT[s.region]) + "</td><td>" + escapeHtml(s.provider) + "</td><td>" + escapeHtml(s.plan_name) + "</td><td>" +
        whyDate(s.effective_from) + "</td><td>" + whyDate(s.last_updated) + "</td><td>" + whyDate(s.retrieved) + '</td><td>Including GST</td><td><a href="' + escapeHtml(s.source_url) + '" target="_blank" rel="noopener">Source</a></td></tr>';
    }).join("");
    var byProv = {};
    R.sources.filter(function (s) { return !whyIsReference(s); }).forEach(function (s) { (byProv[s.provider] = byProv[s.provider] || { n: 0, r: {} }); byProv[s.provider].n++; byProv[s.provider].r[SHORT[s.region]] = 1; });
    var prow = Object.keys(byProv).sort().map(function (p) {
      return "<tr><td>" + escapeHtml(Object.keys(byProv[p].r).join(", ")) + "</td><td>" + escapeHtml(p) + "</td><td>" + byProv[p].n + " plan structures from the Consumer Data Right energy plan data</td><td>As listed for each plan</td><td>As listed for each plan</td><td>" +
        whyDate(R.retrieved) + "</td><td>Published excluding GST, multiplied by 1.10 here</td><td>See rates_sources.csv</td></tr>";
    }).join("");
    host.innerHTML = '<div class="tbl-wrap"><table class="why-table"><thead><tr><th>Region</th><th>Provider</th><th>Plan</th><th>Effective from</th><th>Last updated</th><th>Retrieved</th><th>GST</th><th>Link</th></tr></thead><tbody>' + rows + prow + "</tbody></table></div>";
    var g = R.gaps || {};
    var ex = g.cdr_plans_excluded || {};
    var exN = 0;
    Object.keys(ex).forEach(function (k) { exN += ex[k]; });
    var limits = [
      "Time zone: the hours on this page are market time, which is Australian Eastern Standard Time with no daylight saving (Australian Western Standard Time for Western Australia). Local clocks differ: during daylight saving (early October to early April) clocks in New South Wales, Victoria and Tasmania read one hour later than market time, and South Australian clocks read 30 minutes later. For the rest of the year South Australian clocks read 30 minutes earlier. Queensland and Western Australian clocks match market time all year. The cards on the Comparison tab show the clock time for each region. Retail rate windows follow the local clock, and the emissions part of each estimate does not adjust for that.",
      "Public holidays are not modelled. Every weekday is treated as a working weekday, and weekdays are counted as days times 5 over 7.",
      "Each region uses one reference network: Ausgrid for New South Wales, Energex for South East Queensland, CitiPower for Victoria and SA Power Networks for South Australia. Rates in other network areas differ.",
      "Tasmania and Western Australia use one regulated tariff each, because no Consumer Data Right retailer plans are published for them.",
      exN + " small business time of use plans were left out because their prices depend on a capacity (demand) charge or stepped usage blocks that need interval data to price. Controlled load plans are also not modelled.",
      "Retailer plans are listed as published on the retrieval date and can change or be withdrawn. Plans with identical rates are shown once.",
      "Wholesale prices are the price at which electricity is bought and sold in the wholesale market in each region. A business pays a retail rate, which adds network charges, other costs and the retailer's margin, so wholesale savings show the direction and timing of the gain, not the change in a bill.",
      "The worked example moves a fixed amount of use from the highest priced weekday window to the lowest priced weekday window. It is an estimate using published rates, not a quote. Actual savings depend on the contract and on interval data."
    ];
    $("mt-limits").innerHTML = limits.map(function (l) { return "<li>" + escapeHtml(l) + "</li>"; }).join("");
  }

  function showTab(tab, noScroll) {
    if (TABS.indexOf(tab) < 0) tab = "overview";
    activeTab = tab;
    TABS.forEach(function (t) {
      var el = $("tab-" + t);
      if (el) el.hidden = (t !== tab);
    });
    Array.prototype.forEach.call(document.querySelectorAll("#sidenav a"), function (a) {
      var on = a.getAttribute("data-tab") === tab;
      a.classList.toggle("is-on", on);
      if (on) {
        a.setAttribute("aria-current", "page");
        var nv = $("sidenav");
        if (nv.scrollWidth > nv.clientWidth) nv.scrollLeft = Math.max(0, a.offsetLeft - 16);
      } else a.removeAttribute("aria-current");
    });
    $("regions-line").textContent = tab === "comparison" ? region(state.a).name + " and " + region(state.b).name : TAB_LINE[tab] || "All six regions";
    renderActive();
    if (!noScroll) window.scrollTo(0, 0);
  }

  function renderActive() {
    if (activeTab === "overview") renderOverview();
    else if (activeTab === "comparison") renderCharts();
    else if (activeTab === "timing") renderTiming();
    else if (activeTab === "method") renderMethod();
    Array.prototype.forEach.call(document.querySelectorAll("#tab-" + activeTab + " .js-plotly-plot"), function (el) { Plotly.Plots.resize(el); });
  }

  function tabFromHash() {
    var h = (window.location.hash || "").replace("#", "");
    return TABS.indexOf(h) >= 0 ? h : "overview";
  }

  function renderAll() {
    syncControlUI();
    renderKpis();
    renderFindings();
    renderNextSteps();
    renderTable();
    renderLegends();
    renderSubtitles();
    renderCharts();
    bindTips();
  }

  function onResize() {
    renderActive();
  }

  document.querySelectorAll("details.analyst").forEach(function (box) {
    box.addEventListener("toggle", function () {
      if (!box.open) return;
      box.querySelectorAll(".js-plotly-plot").forEach(function (el) { Plotly.Plots.resize(el); });
    });
  });

  fillSelects();
  bindControls();
  renderAll();
  whyInit();
  upInit();
  bindPrint();
  window.addEventListener("hashchange", function () { showTab(tabFromHash()); });
  showTab(tabFromHash(), true);
  window.addEventListener("resize", onResize);
})();
