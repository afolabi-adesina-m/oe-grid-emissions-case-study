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
      label = "Earlier year, December 2024 to November 2025";
      valuetext = label;
    } else if (state.mode === "head") {
      label = "Headline year, December 2025 to November 2026";
      valuetext = label;
    } else {
      label = "All months, December 2024 to November 2026";
      valuetext = label;
    }
    $("month-label").textContent = label;
    $("month-slider").setAttribute("aria-valuetext", valuetext);
    $("regions-line").textContent = region(state.a).name + " and " + region(state.b).name;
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
      ". In the earlier year the " + which + " hour was " + also + hs(oldH) + " (" + num(oldI) + " " + UNIT + ").";
  }

  function kpiCard(label, value, unit, tip, tipId) {
    var unitHtml = unit
      ? '<div class="u">' + escapeHtml(unit) + "</div>"
      : '<div class="u u-empty">&nbsp;</div>';
    return '<div class="kpi has-tip" tabindex="0" role="group" aria-describedby="' + tipId + '">' +
      '<div class="kl">' + escapeHtml(label) + ' <span class="info" aria-hidden="true">i</span></div>' +
      '<div class="kv">' + escapeHtml(value) + "</div>" + unitHtml +
      '<div class="tip" id="' + tipId + '" role="tooltip">' + escapeHtml(tip) + "</div></div>";
  }

  function kpisFor(id, slot) {
    var h = region(id).head, p = region(id).prior;
    var di = h.intensity / p.intensity - 1;
    var direction = di < 0 ? "lower" : "higher";
    var cards = [
      kpiCard("Average intensity", num(h.intensity), UNIT,
        Math.round(Math.abs(di) * 100) + "% " + direction + " than the earlier year, which was " + num(p.intensity) + " " + UNIT + ".",
        "tip-" + slot + "-intensity"),
      kpiCard("Renewable share", pct(h.ren), "",
        shareWords(p.ren, h.ren, true, true) + " on the earlier year, which was " + pct(h.ren === h.ren ? p.ren : p.ren) + ".",
        "tip-" + slot + "-renewable"),
      kpiCard("Cleanest hour", hs(h.clean_h), "",
        hourTip("cleanest", h.clean_h, h.clean_i, p.clean_h, p.clean_i),
        "tip-" + slot + "-clean"),
      kpiCard("Dirtiest hour", hs(h.dirty_h), "",
        hourTip("dirtiest", h.dirty_h, h.dirty_i, p.dirty_h, p.dirty_i),
        "tip-" + slot + "-dirty"),
      kpiCard("Avoided per MWh", num(h.saving), "t CO2e",
        "Tonnes of carbon dioxide equivalent avoided when 1 MWh of use moves from the dirtiest hour to the cleanest hour. The earlier year was " + num(p.saving) + " t CO2e.",
        "tip-" + slot + "-saving")
    ];
    // Fix renewable tip: "Up 2.1 points on the earlier year, which was 38.8%."
    cards[1] = kpiCard("Renewable share", pct(h.ren), "",
      cap(shareWords(p.ren, h.ren, true, true)) + " on the earlier year, which was " + pct(p.ren) + ".",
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
    if (Math.abs(x) * 100 < 0.5) return { text: "same", kind: "same" };
    var down = x < 0;
    var kind = (down === betterDown) ? "better" : "worse";
    return { text: (down ? "▼ " : "▲ ") + Math.round(Math.abs(x) * 100) + "%", kind: kind };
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
      { lab: "Average intensity", val: function (s) { return num(s.intensity); }, chg: function (p, h) { return deltaPct(p.intensity, h.intensity, true); } },
      { lab: "Renewable share", val: function (s) { return pct(s.ren, 1); }, chg: function (p, h) { return deltaShare(p.ren, h.ren, true); } },
      { lab: "Coal share", val: function (s) { return pct(s.coal, 1); }, chg: function (p, h) { return deltaShare(p.coal, h.coal, false); } },
      { lab: "Cleanest hour", val: function (s) { return hs(s.clean_h); }, chg: function (p, h) { return deltaHour(p.clean_h, h.clean_h); } },
      { lab: "Dirtiest hour", val: function (s) { return hs(s.dirty_h); }, chg: function (p, h) { return deltaHour(p.dirty_h, h.dirty_h); } },
      { lab: "Avoided per MWh", val: function (s) { return num(s.saving); }, chg: function (p, h) { return deltaSaving(p.saving, h.saving); } },
      { lab: "Total emissions", val: function (s) { return fmtEmissions(s.em_t); }, chg: function (p, h) { return deltaPct(p.em_t, h.em_t, true); } }
    ];
    var head = "<tr><th rowspan='2'>Measure</th><th colspan='3'>" + escapeHtml(region(ids[0]).name) +
      "</th><th colspan='3'>" + escapeHtml(region(ids[1]).name) + "</th></tr>" +
      "<tr><th>Earlier year</th><th>Headline year</th>" + deltaHead() +
      "<th>Earlier year</th><th>Headline year</th>" + deltaHead() + "</tr>";
    var body = rows.map(function (row) {
      var cells = ids.map(function (id) {
        var p = region(id).prior, h = region(id).head;
        return "<td>" + escapeHtml(row.val(p)) + "</td><td><strong>" + escapeHtml(row.val(h)) + "</strong></td>" + chgCell(row.chg(p, h));
      }).join("");
      return "<tr><th scope='row'>" + escapeHtml(row.lab) + "</th>" + cells + "</tr>";
    }).join("");
    var wide = '<div class="tablewrap yoy-wide"><table class="yoy"><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>";
    var narrow = ids.map(function (id, idx) {
      var sub = "<tr><th>Measure</th><th>Earlier year</th><th>Headline year</th>" + deltaHead() + "</tr>";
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
      "The cleanest hour is " + hs(A.head.clean_h) + " in " + A.name + " and " + hs(B.head.clean_h) + " in " + B.name + ".",
      "Shifting 1 MWh avoids " + num(A.head.saving) + " t CO2e in " + A.name + " and " + num(B.head.saving) + " in " + B.name + "."
    ];
    // Tidy renewable sentence when "about the same"
    items[1] = "Renewable share is " + pct(A.head.ren) + " in " + A.name + " (" + shareWords(A.prior.ren, A.head.ren, true, true) +
      " on the earlier year) and " + pct(B.head.ren) + " in " + B.name + " (" + shareWords(B.prior.ren, B.head.ren, true, true) + ").";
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
        type: "scatter", x: CAL, y: priorY, name: "Earlier year, December 2024 to November 2025",
        mode: "lines", line: { color: PRIOR_COL, width: 2, dash: "dot" },
        customdata: priorLabs,
        hovertemplate: "%{customdata}: %{y:.2f} " + UNIT + "<extra>Earlier year</extra>"
      },
      {
        type: "scatter", x: CAL, y: headY, name: "Headline year, December 2025 to November 2026",
        mode: "lines", line: { color: col, width: 2.8 },
        customdata: headLabs,
        hovertemplate: "%{customdata}: %{y:.2f} " + UNIT + "<extra>Headline year</extra>"
      }
    ];
    var ext = seriesExtrema(CAL, headY);
    traces.push(mark(ext.xlo, ext.ylo, "Cleanest month", ext.xlo + " of the headline year: " + num(ext.ylo) + " " + UNIT, TEAL));
    traces.push(mark(ext.xhi, ext.yhi, "Dirtiest month", ext.xhi + " of the headline year: " + num(ext.yhi) + " " + UNIT, NAVY));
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
      solidName = "Earlier year, December 2024 to November 2025";
      dotted = state.compare ? profYear.head : [];
      dottedName = "Headline year, December 2025 to November 2026";
    } else {
      solid = profYear.head;
      solidName = "Headline year, December 2025 to November 2026";
      dotted = state.compare ? profYear.prior : [];
      dottedName = "Earlier year, December 2024 to November 2025";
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
      solidLabel = "Earlier year, December 2024 to November 2025";
      dottedLabel = state.compare ? "Headline year, December 2025 to November 2026" : null;
    } else {
      solidLabel = "Headline year, December 2025 to November 2026";
      dottedLabel = state.compare ? "Earlier year, December 2024 to November 2025" : null;
    }
    var items = [];
    if (dottedLabel) items.push({ label: dottedLabel, kind: "dash", colour: PRIOR_COL });
    items.push({ label: solidLabel + " (" + region(state.a).name + ")", kind: "line", colour: NAVY });
    items.push({ label: solidLabel + " (" + region(state.b).name + ")", kind: "line", colour: TEAL });
    $("leg-prof").innerHTML = htmlLegend(items);
    $("leg-month").innerHTML = htmlLegend([
      { label: "Earlier year, December 2024 to November 2025", kind: "dash", colour: PRIOR_COL },
      { label: "Headline year, December 2025 to November 2026 (" + region(state.a).name + ")", kind: "line", colour: NAVY },
      { label: "Headline year, December 2025 to November 2026 (" + region(state.b).name + ")", kind: "line", colour: TEAL }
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
      $("sub-prof").textContent = "Earlier year, December 2024 to November 2025" + (state.compare ? ", compared with the headline year" : "") + ". Intensity in t CO2e per MWh.";
      $("ex-month-hour").hidden = true;
    } else if (state.mode === "head") {
      $("sub-prof").textContent = "Headline year, December 2025 to November 2026" + (state.compare ? ", compared with the earlier year" : "") + ". Intensity in t CO2e per MWh.";
      $("ex-month-hour").hidden = true;
    } else {
      $("sub-prof").textContent = "Headline year, December 2025 to November 2026, compared with the earlier year. Intensity in t CO2e per MWh.";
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

  function renderAll() {
    syncControlUI();
    renderKpis();
    renderFindings();
    renderTable();
    renderLegends();
    renderSubtitles();
    renderCharts();
    bindTips();
  }

  function onResize() {
    renderCharts();
    document.querySelectorAll(".js-plotly-plot").forEach(function (el) { Plotly.Plots.resize(el); });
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
  window.addEventListener("resize", onResize);
})();
