(function () {
  "use strict";

  /* ---------- Data ---------- */
  var FULLBODY = [
    { name: "Dumbbell Bench Press", tag: "Chest" },
    { name: "Cable Press", tag: "Chest" },
    { name: "Pull Downs", tag: "Back" },
    { name: "Dumbbell Press", tag: "Shoulders" },
    { name: "Dumbbell Curls", tag: "Biceps" },
    { name: "Rope Tricep Extension", tag: "Triceps" },
    { name: "Glute Bridge", tag: "Glutes" },
    { name: "Squats", tag: "Legs" },
    { name: "Deadlift", tag: "Legs" },
    { name: "Plank", tag: "Core" },
  ];
  var ISOMETRICS = [
    "Superman",
    "Hollow Body",
    "Glute Bridge",
    "Plank – 1 Leg Up",
    "Warrior Pose",
    "Wall Sits",
    "Push Ups",
    "Glute Bridge II",
    "Split Squat",
    "Reverse Pull Up",
    "V Push Ups",
  ];
  var FLEXIBILITY = [
    "Bar Hang",
    "Deep Squat",
    "Overhead Stick",
    "Stick Rotation",
    "Frog",
    "Butterfly",
    "Open Book",
    "Thread the Needle",
    "World's Greatest Stretch",
    "90/90",
    "Hip Stretch",
  ];

  function getDayType(d) {
    var w = d.getDay(); // 0 Sun..6 Sat
    return w === 1 || w === 3 || w === 5 ? "fullbody" : "isometrics";
  }
  function dateKey(d) {
    return (
      d.getFullYear() +
      "-" +
      String(d.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(d.getDate()).padStart(2, "0")
    );
  }
  function todayDate() {
    var d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  /* ---------- Storage ---------- */
  var STORE_KEY = "fittrack_data_v1";
  var DB = loadDB();
  function loadDB() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { sessions: {} };
  }
  function saveDB() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(DB));
    } catch (e) {}
  }

  function getSession(key) {
    if (!DB.sessions[key]) {
      var d = new Date(key + "T00:00:00");
      var type = getDayType(d);
      var items = {};
      var list =
        type === "fullbody"
          ? FULLBODY.map(function (e) {
              return e.name;
            })
          : ISOMETRICS;
      list.forEach(function (n) {
        items[n] =
          type === "fullbody"
            ? { kind: "strength", sets: [], done: false }
            : { kind: "hold", duration: 30, done: false };
      });
      FLEXIBILITY.forEach(function (n) {
        items["flex:" + n] = { kind: "hold", duration: 30, done: false };
      });
      DB.sessions[key] = { type: type, items: items };
    }
    return DB.sessions[key];
  }
  function sessionProgress(s) {
    var keys = Object.keys(s.items);
    var done = 0;
    keys.forEach(function (k) {
      if (s.items[k].done) done++;
    });
    return {
      done: done,
      total: keys.length,
      pct: keys.length ? Math.round((done / keys.length) * 100) : 0,
    };
  }

  /* ---------- Runtime state ---------- */
  var state = {
    tab: "today",
    viewDate: todayDate(),
    expanded: {}, // key(name) -> bool, scoped per session view
    timers: {}, // name -> {remaining, running, intervalId}
    calMonth: (function () {
      var t = todayDate();
      return new Date(t.getFullYear(), t.getMonth(), 1);
    })(),
    progressExercise: FULLBODY[0].name,
  };

  /* ---------- Helpers ---------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[c];
    });
  }
  function fmtTime(sec) {
    var m = Math.floor(sec / 60),
      s = sec % 60;
    return m + ":" + String(s).padStart(2, "0");
  }
  function fmtDateLong(d) {
    return d.toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
  }
  function checkIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  }
  function beep() {
    try {
      var ctx = new (window.AudioContext || window.webkitAudioContext)();
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.connect(g);
      g.connect(ctx.destination);
      o.frequency.value = 880;
      o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      o.start();
      o.stop(ctx.currentTime + 0.4);
    } catch (e) {}
  }

  /* ---------- Rendering: Today ---------- */
  function ringSVG(pct, size, stroke, color) {
    var r = (size - stroke) / 2,
      c = 2 * Math.PI * r,
      off = c * (1 - pct / 100);
    return (
      '<svg width="' +
      size +
      '" height="' +
      size +
      '" viewBox="0 0 ' +
      size +
      " " +
      size +
      '">' +
      '<circle cx="' +
      size / 2 +
      '" cy="' +
      size / 2 +
      '" r="' +
      r +
      '" stroke="var(--sep)" stroke-width="' +
      stroke +
      '" fill="none"/>' +
      '<circle cx="' +
      size / 2 +
      '" cy="' +
      size / 2 +
      '" r="' +
      r +
      '" stroke="' +
      color +
      '" stroke-width="' +
      stroke +
      '" fill="none" stroke-linecap="round" stroke-dasharray="' +
      c +
      '" stroke-dashoffset="' +
      off +
      '"/>' +
      "</svg>"
    );
  }

  function renderItemRow(key, label, tag, session) {
    var item = session.items[key];
    var expanded = !!state.expanded[key];
    var html = '<div class="row' + (expanded ? " expanded" : "") + '">';
    html +=
      '<button class="row-tap" data-action="toggle-expand" data-key="' +
      esc(key) +
      '">';
    html +=
      '<div class="row-main"><p class="row-title' +
      (item.done ? " done" : "") +
      '">' +
      esc(label) +
      "</p>";
    if (tag) html += '<div class="row-tag">' + esc(tag) + "</div>";
    html += "</div>";
    html +=
      '<span class="chevron"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"/></svg></span>';
    html += "</button>";
    html +=
      '<button class="checkbtn' +
      (item.done ? " checked" : "") +
      '" data-action="toggle-done" data-key="' +
      esc(key) +
      '">' +
      checkIcon() +
      "</button>";
    html += "</div>";
    if (expanded) {
      if (item.kind === "strength") {
        html += '<div class="detail">';
        item.sets.forEach(function (set, i) {
          html +=
            '<div class="setrow"><span class="setnum">Set ' +
            (i + 1) +
            '</span><span class="setval">' +
            set.weight +
            " lb × " +
            set.reps +
            '</span><button data-action="remove-set" data-key="' +
            esc(key) +
            '" data-idx="' +
            i +
            '">✕</button></div>';
        });
        html +=
          '<div class="addset">' +
          '<input type="number" inputmode="decimal" placeholder="Weight" id="w_' +
          btoa(key) +
          '">' +
          '<input type="number" inputmode="numeric" placeholder="Reps" id="r_' +
          btoa(key) +
          '">' +
          '<button data-action="add-set" data-key="' +
          esc(key) +
          '">Add Set</button>' +
          "</div></div>";
      } else {
        var t = state.timers[key] || {
          remaining: item.duration,
          running: false,
        };
        html += '<div class="detail"><div class="timerbox">';
        html +=
          '<div class="timer-display" id="td_' +
          btoa(key) +
          '">' +
          fmtTime(t.remaining) +
          "</div>";
        html += '<div class="duradj">';
        html +=
          '<button data-action="dur-dec" data-key="' +
          esc(key) +
          '">−</button>';
        html +=
          '<span style="font-size:13px;color:var(--text2);min-width:34px;text-align:center;">' +
          item.duration +
          "s</span>";
        html +=
          '<button data-action="dur-inc" data-key="' +
          esc(key) +
          '">+</button>';
        html += "</div>";
        html += '<div class="timer-controls">';
        html +=
          '<button class="primary" data-action="timer-toggle" data-key="' +
          esc(key) +
          '">' +
          (t.running ? "Pause" : "Start") +
          "</button>";
        html +=
          '<button data-action="timer-reset" data-key="' +
          esc(key) +
          '">Reset</button>';
        html += "</div></div></div>";
      }
    }
    return html;
  }

  function renderToday() {
    var key = dateKey(state.viewDate);
    var session = getSession(key);
    var prog = sessionProgress(session);
    var typeLabel =
      session.type === "fullbody" ? "Full Body Workout" : "Isometrics";
    var color = prog.pct === 100 ? "var(--green)" : "var(--blue)";

    var html = '<div class="hero"><div class="ring-card">';
    html +=
      '<div class="ring-wrap">' +
      ringSVG(prog.pct, 64, 7, prog.pct === 100 ? "#34C759" : "#007AFF") +
      '<div class="ring-pct">' +
      prog.pct +
      "%</div></div>";
    html +=
      '<div><p class="hero-title">' +
      fmtDateLong(state.viewDate) +
      '</p><p class="hero-sub">' +
      prog.done +
      " of " +
      prog.total +
      " exercises done</p>";
    html += '<span class="hero-badge">' + typeLabel + "</span></div>";
    html += "</div></div>";

    html +=
      '<div class="section"><div class="section-title">' +
      typeLabel +
      '</div><div class="card">';
    if (session.type === "fullbody") {
      FULLBODY.forEach(function (ex) {
        html += renderItemRow(ex.name, ex.name, ex.tag, session);
      });
    } else {
      ISOMETRICS.forEach(function (n) {
        html += renderItemRow(n, n, "Hold", session);
      });
    }
    html += "</div></div>";

    html +=
      '<div class="section"><div class="section-title">Flexibility – Daily</div><div class="card">';
    FLEXIBILITY.forEach(function (n) {
      html += renderItemRow("flex:" + n, n, "Stretch", session);
    });
    html += '</div></div><div style="height:8px;"></div>';

    document.getElementById("content").innerHTML = html;
    document.getElementById("navTitle").textContent = "Today";
    document.getElementById("navSub").textContent =
      state.viewDate.toDateString() === todayDate().toDateString()
        ? ""
        : fmtDateLong(state.viewDate);
    var navAction = document.getElementById("navAction");
    navAction.style.display = "block";
    navAction.textContent = "Mark All";
    navAction.onclick = function () {
      Object.keys(session.items).forEach(function (k) {
        session.items[k].done = true;
      });
      saveDB();
      renderToday();
    };
  }

  /* ---------- Actions: Today ---------- */
  function clearTimer(key) {
    var t = state.timers[key];
    if (t && t.intervalId) {
      clearInterval(t.intervalId);
    }
  }
  function startTimer(key, session) {
    var item = session.items[key];
    if (!state.timers[key])
      state.timers[key] = { remaining: item.duration, running: false };
    var t = state.timers[key];
    if (t.remaining <= 0) t.remaining = item.duration;
    t.running = true;
    clearTimer(key);
    t.intervalId = setInterval(function () {
      t.remaining--;
      var disp = document.getElementById("td_" + btoa(key));
      if (disp) disp.textContent = fmtTime(Math.max(t.remaining, 0));
      if (t.remaining <= 0) {
        clearInterval(t.intervalId);
        t.running = false;
        beep();
        item.done = true;
        saveDB();
        renderToday();
      }
    }, 1000);
  }
  function pauseTimer(key) {
    var t = state.timers[key];
    if (t) {
      t.running = false;
      clearTimer(key);
    }
  }

  document.getElementById("content").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-action]");
    if (!btn) return;
    var action = btn.getAttribute("data-action");
    var key = btn.getAttribute("data-key");
    var sKey = dateKey(state.viewDate);
    var session = getSession(sKey);
    var item = key ? session.items[key] : null;

    if (action === "toggle-expand") {
      state.expanded[key] = !state.expanded[key];
      renderToday();
    } else if (action === "toggle-done") {
      item.done = !item.done;
      saveDB();
      renderToday();
    } else if (action === "add-set") {
      var w = document.getElementById("w_" + btoa(key));
      var r = document.getElementById("r_" + btoa(key));
      var weight = parseFloat(w.value),
        reps = parseInt(r.value, 10);
      if (!isNaN(weight) && !isNaN(reps) && reps > 0) {
        item.sets.push({ weight: weight, reps: reps });
        item.done = true;
        saveDB();
        renderToday();
      }
    } else if (action === "remove-set") {
      var idx = parseInt(btn.getAttribute("data-idx"), 10);
      item.sets.splice(idx, 1);
      if (item.sets.length === 0) item.done = false;
      saveDB();
      renderToday();
    } else if (action === "dur-inc") {
      item.duration = Math.min(180, item.duration + 15);
      if (state.timers[key]) state.timers[key].remaining = item.duration;
      saveDB();
      renderToday();
    } else if (action === "dur-dec") {
      item.duration = Math.max(15, item.duration - 15);
      if (state.timers[key]) state.timers[key].remaining = item.duration;
      saveDB();
      renderToday();
    } else if (action === "timer-toggle") {
      var t = state.timers[key];
      if (t && t.running) {
        pauseTimer(key);
        renderToday();
      } else {
        startTimer(key, session);
        renderToday();
      }
    } else if (action === "timer-reset") {
      pauseTimer(key);
      state.timers[key] = { remaining: item.duration, running: false };
      renderToday();
    } else if (action === "cal-prev") {
      state.calMonth.setMonth(state.calMonth.getMonth() - 1);
      renderHistory();
    } else if (action === "cal-next") {
      state.calMonth.setMonth(state.calMonth.getMonth() + 1);
      renderHistory();
    } else if (action === "day-cell") {
      var dk = btn.getAttribute("data-date");
      openDaySheet(dk);
    } else if (action === "close-sheet") {
      closeSheet();
    } else if (action === "chip-select") {
      state.progressExercise = btn.getAttribute("data-ex");
      renderProgress();
    }
  });

  /* ---------- Rendering: History ---------- */
  function streakCount() {
    var d = todayDate();
    var streak = 0;
    while (true) {
      var k = dateKey(d);
      var s = DB.sessions[k];
      if (s && sessionProgress(s).pct === 100) {
        streak++;
        d.setDate(d.getDate() - 1);
      } else break;
    }
    return streak;
  }
  function totalCompletedDays() {
    return Object.keys(DB.sessions).filter(function (k) {
      return sessionProgress(DB.sessions[k]).pct === 100;
    }).length;
  }
  function renderHistory() {
    var m = state.calMonth;
    var year = m.getFullYear(),
      month = m.getMonth();
    var first = new Date(year, month, 1);
    var startOffset = first.getDay();
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var monthLabel = first.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });

    var html =
      '<div class="section"><div class="card" style="padding:14px 14px 10px;">';
    html +=
      '<div class="cal-head"><button data-action="cal-prev">‹</button><span class="label">' +
      monthLabel +
      '</span><button data-action="cal-next">›</button></div>';
    html += '<div class="cal-grid">';
    ["S", "M", "T", "W", "T", "F", "S"].forEach(function (d) {
      html += '<div class="cal-dow">' + d + "</div>";
    });
    for (var i = 0; i < startOffset; i++) {
      html += '<div class="cal-cell"></div>';
    }
    var todayK = dateKey(todayDate());
    for (var day = 1; day <= daysInMonth; day++) {
      var d = new Date(year, month, day);
      var k = dateKey(d);
      var s = DB.sessions[k];
      var cls = "";
      var isFuture = d > todayDate();
      if (isFuture) cls = "future";
      else if (s) {
        var pct = sessionProgress(s).pct;
        cls = pct === 100 ? "full" : pct > 0 ? "partial" : "empty-day";
      } else cls = "empty-day";
      if (k === todayK) cls += " today";
      html +=
        '<div class="cal-cell"><button class="' +
        cls +
        '" data-action="day-cell" data-date="' +
        k +
        '">' +
        day +
        "</button></div>";
    }
    html += "</div></div></div>";

    html += '<div class="stat-row">';
    html +=
      '<div class="stat-card"><div class="stat-num">' +
      streakCount() +
      '</div><div class="stat-label">Day Streak 🔥</div></div>';
    html +=
      '<div class="stat-card"><div class="stat-num">' +
      totalCompletedDays() +
      '</div><div class="stat-label">Total Workouts</div></div>';
    html += "</div>";
    html += '<div style="height:16px;"></div>';

    document.getElementById("content").innerHTML = html;
    document.getElementById("navTitle").textContent = "History";
    document.getElementById("navSub").textContent = "";
    document.getElementById("navAction").style.display = "none";
  }

  function openDaySheet(k) {
    var s = DB.sessions[k];
    var d = new Date(k + "T00:00:00");
    var html =
      '<div style="display:flex;justify-content:space-between;align-items:center;"><h2>' +
      fmtDateLong(d) +
      '</h2><button data-action="close-sheet" style="background:none;border:none;color:var(--blue);font-size:16px;font-weight:600;">Done</button></div>';
    if (!s) {
      html += '<p style="color:var(--text2);">No workout logged this day.</p>';
    } else {
      var typeLabel =
        s.type === "fullbody" ? "Full Body Workout" : "Isometrics";
      html +=
        '<p style="color:var(--text2);margin-top:-8px;">' +
        typeLabel +
        " • " +
        sessionProgress(s).done +
        "/" +
        sessionProgress(s).total +
        " done</p>";
      html += '<div class="card" style="margin-top:10px;">';
      Object.keys(s.items).forEach(function (key) {
        var item = s.items[key];
        var label = key.indexOf("flex:") === 0 ? key.slice(5) : key;
        var detail =
          item.kind === "strength"
            ? item.sets.length
              ? item.sets
                  .map(function (st) {
                    return st.weight + "×" + st.reps;
                  })
                  .join(", ")
              : "—"
            : item.duration + "s hold";
        html +=
          '<div class="row"><div class="row-main"><p class="row-title' +
          (item.done ? " done" : "") +
          '">' +
          esc(label) +
          '</p><div class="row-tag">' +
          esc(detail) +
          "</div></div>";
        html +=
          '<span style="color:' +
          (item.done ? "var(--green)" : "var(--sep)") +
          ';">' +
          (item.done ? "✓" : "") +
          "</span></div>";
      });
      html += "</div>";
    }
    document.getElementById("sheetContent").innerHTML = html;
    openSheet();
  }
  function openSheet() {
    document.getElementById("sheetBackdrop").classList.add("show");
    document.getElementById("sheet").classList.add("show");
  }
  function closeSheet() {
    document.getElementById("sheetBackdrop").classList.remove("show");
    document.getElementById("sheet").classList.remove("show");
  }
  document
    .getElementById("sheetBackdrop")
    .addEventListener("click", closeSheet);

  /* ---------- Rendering: Progress ---------- */
  function exerciseSeries(name) {
    var pts = [];
    Object.keys(DB.sessions)
      .sort()
      .forEach(function (k) {
        var s = DB.sessions[k];
        var item = s.items[name];
        if (item && item.kind === "strength" && item.sets.length) {
          var maxW = Math.max.apply(
            null,
            item.sets.map(function (st) {
              return st.weight;
            }),
          );
          pts.push({ date: k, weight: maxW });
        }
      });
    return pts;
  }
  function drawChart(canvas, pts) {
    var ctx = canvas.getContext("2d");
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth,
      h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    var isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (pts.length < 1) return;
    var pad = 30;
    var minW = Math.min.apply(
      null,
      pts.map(function (p) {
        return p.weight;
      }),
    );
    var maxW = Math.max.apply(
      null,
      pts.map(function (p) {
        return p.weight;
      }),
    );
    if (minW === maxW) {
      minW -= 5;
      maxW += 5;
    }
    var stepX = pts.length > 1 ? (w - pad * 2) / (pts.length - 1) : 0;
    function X(i) {
      return pad + i * stepX;
    }
    function Y(val) {
      return h - pad - ((val - minW) / (maxW - minW)) * (h - pad * 2);
    }

    ctx.strokeStyle = isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)";
    ctx.lineWidth = 1;
    for (var g = 0; g <= 3; g++) {
      var gy = pad + (g * (h - pad * 2)) / 3;
      ctx.beginPath();
      ctx.moveTo(pad, gy);
      ctx.lineTo(w - pad, gy);
      ctx.stroke();
    }

    ctx.beginPath();
    pts.forEach(function (p, i) {
      var x = X(i),
        y = Y(p.weight);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = "#007AFF";
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.stroke();

    var grad = ctx.createLinearGradient(0, pad, 0, h - pad);
    grad.addColorStop(0, "rgba(0,122,255,0.25)");
    grad.addColorStop(1, "rgba(0,122,255,0)");
    ctx.lineTo(X(pts.length - 1), h - pad);
    ctx.lineTo(X(0), h - pad);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    pts.forEach(function (p, i) {
      var x = X(i),
        y = Y(p.weight);
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#007AFF";
      ctx.fill();
    });
    ctx.fillStyle = isDark ? "#8E8E93" : "#8E8E93";
    ctx.font = "11px -apple-system,sans-serif";
    ctx.fillText(maxW + " lb", 2, pad);
    ctx.fillText(minW + " lb", 2, h - pad + 4);
  }
  function renderProgress() {
    var html = '<div class="chips">';
    FULLBODY.forEach(function (ex) {
      html +=
        '<button class="chip' +
        (ex.name === state.progressExercise ? " active" : "") +
        '" data-action="chip-select" data-ex="' +
        esc(ex.name) +
        '">' +
        esc(ex.name) +
        "</button>";
    });
    html += "</div>";

    var pts = exerciseSeries(state.progressExercise);
    if (pts.length === 0) {
      html +=
        '<div class="empty-state">No sets logged yet for ' +
        esc(state.progressExercise) +
        ".<br>Log weight &amp; reps on the Today tab to see your progress here.</div>";
    } else {
      html += '<div class="chart-card"><canvas id="progChart"></canvas></div>';
      var best = Math.max.apply(
        null,
        pts.map(function (p) {
          return p.weight;
        }),
      );
      var last = pts[pts.length - 1].weight;
      html += '<div class="stat-row">';
      html +=
        '<div class="stat-card"><div class="stat-num">' +
        best +
        ' lb</div><div class="stat-label">Best Set</div></div>';
      html +=
        '<div class="stat-card"><div class="stat-num">' +
        last +
        ' lb</div><div class="stat-label">Most Recent</div></div>';
      html +=
        '<div class="stat-card"><div class="stat-num">' +
        pts.length +
        '</div><div class="stat-label">Sessions</div></div>';
      html += "</div>";
    }
    html += '<div style="height:16px;"></div>';
    document.getElementById("content").innerHTML = html;
    document.getElementById("navTitle").textContent = "Progress";
    document.getElementById("navSub").textContent = "";
    document.getElementById("navAction").style.display = "none";
    if (pts.length) {
      requestAnimationFrame(function () {
        drawChart(document.getElementById("progChart"), pts);
      });
    }
  }

  /* ---------- Tab switching ---------- */
  document.querySelectorAll(".tab-item").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".tab-item").forEach(function (b) {
        b.classList.remove("active");
      });
      btn.classList.add("active");
      state.tab = btn.getAttribute("data-tab");
      render();
    });
  });
  function render() {
    Object.keys(state.timers).forEach(function (k) {
      clearTimer(k);
    });
    if (state.tab === "today") renderToday();
    else if (state.tab === "history") renderHistory();
    else if (state.tab === "progress") renderProgress();
  }
  render();
})();
