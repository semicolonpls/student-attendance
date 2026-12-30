(function () {
  const Store = window.RollCallStore;
  const AVATAR_COLORS = ["indigo", "emerald", "amber", "rose", "sky", "violet"];
  const STATUS_LIST = [
    { key: "present", label: "Present", short: "P" },
    { key: "absent", label: "Absent", short: "A" },
    { key: "late", label: "Late", short: "L" },
    { key: "excused", label: "Excused", short: "E" },
  ];

  const state = {
    db: Store.loadDB(),
    user: Store.loadSession(),
    page: "record",
    viewTab: "daily",
    recordClassId: "",
    recordDate: Store.toISODate(new Date()),
    recordSearch: "",
    draftRecords: {},
    dirty: false,
    filters: {
      classId: "all",
      from: Store.daysAgoISO(21),
      to: Store.toISODate(new Date()),
      status: "all",
      search: "",
    },
  };

  if (state.db.classes.length > 0) {
    state.recordClassId = state.db.classes[0].id;
  }

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function initials(name) {
    const parts = String(name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function formatDate(iso, short) {
    if (!iso) return "";
    const parts = iso.split("-").map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString(
      undefined,
      short
        ? { month: "short", day: "numeric" }
        : { weekday: "short", month: "short", day: "numeric", year: "numeric" }
    );
  }

  function formatSavedAt(isoTimestamp) {
    if (!isoTimestamp) return "";
    const d = new Date(isoTimestamp);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function sessionKey(classId, date) {
    return `${classId}__${date}`;
  }

  function getClassById(classId) {
    return state.db.classes.find((c) => c.id === classId) || null;
  }

  function getStudentsForClass(classId) {
    return state.db.students
      .filter((s) => s.classId === classId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  function toast(message, type) {
    const wrap = $("#toast-container");
    const el = document.createElement("div");
    el.className = `toast ${type ? "toast-" + type : ""}`;
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.2s";
      setTimeout(() => el.remove(), 220);
    }, 2800);
  }

  /* ---------- AUTH ---------- */
  function showAppOrLogin() {
    if (state.user) {
      $("#login-view").classList.add("is-hidden");
      $("#app-view").classList.remove("is-hidden");
      $("#user-name").textContent = state.user.name;
      $("#user-role").textContent = state.user.role;
      $("#user-avatar").textContent = initials(state.user.name);
      populateClassSelects();
      renderSidebarClasses();
      loadDraftFromSession();
      switchPage(state.page);
    } else {
      $("#app-view").classList.add("is-hidden");
      $("#login-view").classList.remove("is-hidden");
      $("#signin-error").classList.add("is-hidden");
      $("#signup-error").classList.add("is-hidden");
    }
  }

  function switchAuthTab(tab) {
    $$("[data-auth-tab]").forEach((btn) => {
      const active = btn.dataset.authTab === tab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    $("#signin-form").classList.toggle("is-hidden", tab !== "signin");
    $("#signup-form").classList.toggle("is-hidden", tab !== "signup");
  }

  function handleSignIn(e) {
    e.preventDefault();
    const email = $("#signin-email").value.trim().toLowerCase();
    const password = $("#signin-password").value;
    const remember = $("#remember-me").checked;
    const errBox = $("#signin-error");

    if (!email || !password) {
      errBox.textContent = "Please enter both your email address and password.";
      errBox.classList.remove("is-hidden");
      return;
    }

    const hash = Store.simpleHash(password);
    const user = state.db.users.find(
      (u) => u.email.toLowerCase() === email && u.passwordHash === hash
    );

    if (!user) {
      errBox.textContent = "Invalid email or password. Try one of the demo accounts below.";
      errBox.classList.remove("is-hidden");
      return;
    }

    errBox.classList.add("is-hidden");
    state.user = { id: user.id, name: user.name, email: user.email, role: user.role };
    Store.saveSession(state.user, remember);
    showAppOrLogin();
    toast(`Signed in as ${user.name}`, "success");
  }

  function handleSignUp(e) {
    e.preventDefault();
    const name = $("#signup-name").value.trim();
    const email = $("#signup-email").value.trim().toLowerCase();
    const role = $("#signup-role").value;
    const password = $("#signup-password").value;
    const errBox = $("#signup-error");

    if (!name || !email || !password) {
      errBox.textContent = "Please fill in all fields.";
      errBox.classList.remove("is-hidden");
      return;
    }
    if (!email.includes("@")) {
      errBox.textContent = "Please enter a valid email address.";
      errBox.classList.remove("is-hidden");
      return;
    }
    if (password.length < 6) {
      errBox.textContent = "Password must be at least 6 characters long.";
      errBox.classList.remove("is-hidden");
      return;
    }
    if (state.db.users.some((u) => u.email.toLowerCase() === email)) {
      errBox.textContent = "An account with this email already exists.";
      errBox.classList.remove("is-hidden");
      return;
    }

    const newUser = {
      id: "usr-" + Date.now(),
      name,
      email,
      role,
      passwordHash: Store.simpleHash(password),
    };
    state.db.users.push(newUser);
    Store.saveDB(state.db);
    state.user = { id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role };
    Store.saveSession(state.user, true);
    $("#signup-form").reset();
    showAppOrLogin();
    toast(`Welcome, ${newUser.name}!`, "success");
  }

  function handleLogout() {
    if (state.dirty && !confirm("You have unsaved attendance changes. Sign out anyway?")) {
      return;
    }
    state.dirty = false;
    state.user = null;
    Store.clearSession();
    $("#signin-password").value = "";
    showAppOrLogin();
  }

  /* ---------- NAVIGATION ---------- */
  function switchPage(page) {
    state.page = page;
    $$("[data-nav]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.nav === page);
    });
    $("#page-record").classList.toggle("is-hidden", page !== "record");
    $("#page-view").classList.toggle("is-hidden", page !== "view");

    if (page === "record") {
      $("#page-title").textContent = "Record Attendance";
      $("#page-subtitle").textContent = "Mark daily attendance for a class and save your session.";
      renderRecordPage();
    } else {
      $("#page-title").textContent = "View Attendance";
      $("#page-subtitle").textContent = "Review saved logs, student summaries, and export CSV reports.";
      renderViewPage();
      renderSidebarClasses();
    }
    closeMobileSidebar();
  }

  function closeMobileSidebar() {
    $("#sidebar").classList.remove("is-open");
    $("#sidebar-backdrop").classList.add("is-hidden");
  }

  /* ---------- CLASSES ---------- */
  function populateClassSelects() {
    const classOptions = state.db.classes
      .map((c) => `<option value="${esc(c.id)}">${esc(c.code)} — ${esc(c.name)}</option>`)
      .join("");

    $("#record-class").innerHTML = classOptions;
    if (state.recordClassId && getClassById(state.recordClassId)) {
      $("#record-class").value = state.recordClassId;
    } else if (state.db.classes.length) {
      state.recordClassId = state.db.classes[0].id;
      $("#record-class").value = state.recordClassId;
    }

    $("#new-student-class").innerHTML = classOptions;
    if (state.recordClassId) $("#new-student-class").value = state.recordClassId;

    $("#filter-class").innerHTML = `<option value="all">All classes</option>${classOptions}`;
    $("#filter-class").value =
      state.filters.classId === "all" || getClassById(state.filters.classId)
        ? state.filters.classId
        : "all";
  }

  function renderSidebarClasses() {
    const list = $("#sidebar-class-list");
    list.innerHTML = state.db.classes
      .map((cls) => {
        const count = state.db.students.filter((s) => s.classId === cls.id).length;
        const active = state.page === "record" && state.recordClassId === cls.id;
        return `
          <button type="button" class="class-quick-item ${active ? "is-active" : ""}" data-quick-class="${esc(cls.id)}">
            <span class="class-quick-code">${esc(cls.code)} · ${esc(cls.name)}</span>
            <span class="class-quick-count">${count}</span>
          </button>
        `;
      })
      .join("");
  }

  /* ---------- RECORD ATTENDANCE ---------- */
  function loadDraftFromSession() {
    const key = sessionKey(state.recordClassId, state.recordDate);
    const existing = state.db.sessions[key];
    const students = getStudentsForClass(state.recordClassId);
    const draft = {};
    students.forEach((s) => {
      const saved = existing && existing.records ? existing.records[s.id] : null;
      draft[s.id] = saved
        ? { status: saved.status || "", note: saved.note || "" }
        : { status: "", note: "" };
    });
    state.draftRecords = draft;
    state.dirty = false;
  }

  function updateRecordKPIs() {
    const students = getStudentsForClass(state.recordClassId);
    const counts = { present: 0, absent: 0, late: 0, excused: 0 };
    students.forEach((s) => {
      const status = state.draftRecords[s.id]?.status;
      if (status && counts[status] !== undefined) counts[status] += 1;
    });
    $("#rec-kpi-total").textContent = students.length;
    $("#rec-kpi-present").textContent = counts.present;
    $("#rec-kpi-absent").textContent = counts.absent;
    $("#rec-kpi-late").textContent = counts.late;
    $("#rec-kpi-excused").textContent = counts.excused;
    $("#unsaved-indicator").classList.toggle("is-hidden", !state.dirty);
  }

  function renderRecordPage() {
    const cls = getClassById(state.recordClassId);
    $("#record-date").value = state.recordDate;
    $("#record-search").value = state.recordSearch;

    const existing = state.db.sessions[sessionKey(state.recordClassId, state.recordDate)];
    const badge = $("#session-badge");
    const meta = $("#session-meta");
    if (existing) {
      badge.textContent = "Saved session";
      badge.className = "status-pill pill-saved";
      meta.textContent = `Last saved ${formatSavedAt(existing.savedAt)} by ${existing.recordedBy}`;
    } else {
      badge.textContent = "New session";
      badge.className = "status-pill pill-neutral";
      meta.textContent = cls ? `${cls.schedule || "No schedule set"}` : "";
    }

    $("#roster-title").textContent = cls ? `${cls.code} — ${cls.name}` : "Class Roster";
    $("#roster-subtitle").textContent = `Roll call for ${formatDate(state.recordDate)}`;

    const students = getStudentsForClass(state.recordClassId);
    const query = state.recordSearch.trim().toLowerCase();
    const visible = query
      ? students.filter(
          (s) =>
            s.name.toLowerCase().includes(query) ||
            s.id.toLowerCase().includes(query)
        )
      : students;

    const tbody = $("#record-tbody");
    if (visible.length === 0) {
      tbody.innerHTML = "";
      $("#record-empty").classList.remove("is-hidden");
    } else {
      $("#record-empty").classList.add("is-hidden");
      tbody.innerHTML = visible
        .map((stu) => {
          const entry = state.draftRecords[stu.id] || { status: "", note: "" };
          const btns = STATUS_LIST.map(
            (st) => `
              <button
                type="button"
                class="status-btn ${entry.status === st.key ? "is-active" : ""}"
                data-student-id="${esc(stu.id)}"
                data-status="${st.key}"
              >${st.label}</button>
            `
          ).join("");
          return `
            <tr>
              <td><span class="mono-id">${esc(stu.id)}</span></td>
              <td>
                <div class="student-cell">
                  <span class="avatar avatar-${esc(stu.color || "indigo")}">${esc(initials(stu.name))}</span>
                  <span class="student-name">${esc(stu.name)}</span>
                </div>
              </td>
              <td><div class="status-group" role="group" aria-label="Status for ${esc(stu.name)}">${btns}</div></td>
              <td>
                <input
                  type="text"
                  class="note-input"
                  data-note-student="${esc(stu.id)}"
                  value="${esc(entry.note || "")}"
                  placeholder="Optional note..."
                />
              </td>
              <td>
                <button
                  type="button"
                  class="remove-btn"
                  data-remove-student="${esc(stu.id)}"
                  title="Remove student"
                  aria-label="Remove ${esc(stu.name)}"
                >×</button>
              </td>
            </tr>
          `;
        })
        .join("");
    }

    updateRecordKPIs();
    renderSidebarClasses();
  }

  function shiftRecordDate(days) {
    if (state.dirty && !confirm("Discard unsaved changes for this session?")) return;
    const [y, m, d] = state.recordDate.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + days);
    state.recordDate = Store.toISODate(dt);
    loadDraftFromSession();
    renderRecordPage();
  }

  function saveCurrentSession() {
    const students = getStudentsForClass(state.recordClassId);
    if (!students.length) {
      toast("Add at least one student before saving attendance.", "error");
      return;
    }

    const records = {};
    let markedCount = 0;
    students.forEach((s) => {
      const entry = state.draftRecords[s.id];
      if (entry && entry.status) {
        records[s.id] = { status: entry.status, note: (entry.note || "").trim() };
        markedCount += 1;
      }
    });

    if (markedCount === 0) {
      toast("Select a status for at least one student before saving.", "error");
      return;
    }

    const key = sessionKey(state.recordClassId, state.recordDate);
    state.db.sessions[key] = {
      classId: state.recordClassId,
      date: state.recordDate,
      recordedBy: state.user ? state.user.name : "Teacher",
      savedAt: new Date().toISOString(),
      records,
    };
    Store.saveDB(state.db);
    state.dirty = false;
    renderRecordPage();

    const unmarked = students.length - markedCount;
    const msg =
      unmarked > 0
        ? `Saved ${markedCount} students (${unmarked} unmarked).`
        : `Attendance saved for ${markedCount} students.`;
    toast(msg, "success");
  }

  /* ---------- VIEW ATTENDANCE ---------- */
  function getFilteredEntries() {
    const { classId, from, to, status, search } = state.filters;
    const q = search.trim().toLowerCase();
    const studentMap = new Map(state.db.students.map((s) => [s.id, s]));
    const classMap = new Map(state.db.classes.map((c) => [c.id, c]));

    const entries = [];
    const matchingSessions = new Set();

    Object.values(state.db.sessions).forEach((sess) => {
      if (classId !== "all" && sess.classId !== classId) return;
      if (from && sess.date < from) return;
      if (to && sess.date > to) return;

      const cls = classMap.get(sess.classId);
      Object.entries(sess.records || {}).forEach(([studentId, rec]) => {
        if (status !== "all" && rec.status !== status) return;
        const stu = studentMap.get(studentId);
        const stuName = stu ? stu.name : studentId;
        const note = rec.note || "";

        if (q) {
          const hay = `${stuName} ${studentId} ${note} ${cls ? cls.code + " " + cls.name : ""}`.toLowerCase();
          if (!hay.includes(q)) return;
        }

        matchingSessions.add(sessionKey(sess.classId, sess.date));
        entries.push({
          date: sess.date,
          classId: sess.classId,
          classCode: cls ? cls.code : sess.classId,
          className: cls ? cls.name : "",
          studentId,
          studentName: stuName,
          studentColor: stu ? stu.color : "indigo",
          status: rec.status,
          note,
          recordedBy: sess.recordedBy || "—",
        });
      });
    });

    entries.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      if (a.classCode !== b.classCode) return a.classCode.localeCompare(b.classCode);
      return a.studentName.localeCompare(b.studentName);
    });

    return { entries, sessionCount: matchingSessions.size };
  }

  function buildStudentSummaries(entries) {
    const map = new Map();
    entries.forEach((e) => {
      if (!map.has(e.studentId)) {
        map.set(e.studentId, {
          studentId: e.studentId,
          studentName: e.studentName,
          studentColor: e.studentColor,
          classId: e.classId,
          classCode: e.classCode,
          present: 0,
          late: 0,
          absent: 0,
          excused: 0,
          total: 0,
        });
      }
      const row = map.get(e.studentId);
      if (row[e.status] !== undefined) row[e.status] += 1;
      row.total += 1;
    });

    return Array.from(map.values())
      .map((r) => ({
        ...r,
        rate: r.total ? Math.round(((r.present + r.late) / r.total) * 100) : 0,
      }))
      .sort((a, b) => a.rate - b.rate || a.studentName.localeCompare(b.studentName));
  }

  function renderViewPage() {
    $("#filter-class").value = state.filters.classId;
    $("#filter-from").value = state.filters.from;
    $("#filter-to").value = state.filters.to;
    $("#filter-status").value = state.filters.status;
    $("#filter-search").value = state.filters.search;

    const { entries, sessionCount } = getFilteredEntries();
    const counts = { present: 0, late: 0, absent: 0, excused: 0 };
    entries.forEach((e) => {
      if (counts[e.status] !== undefined) counts[e.status] += 1;
    });

    const total = entries.length;
    const rate = total ? Math.round(((counts.present + counts.late) / total) * 100) : 0;
    const summaries = buildStudentSummaries(entries);
    const atRisk = summaries.filter((s) => s.rate < 80).length;

    $("#view-kpi-rate").textContent = `${rate}%`;
    $("#view-kpi-entries").textContent = total;
    $("#view-kpi-sessions").textContent = `${sessionCount} ${sessionCount === 1 ? "session" : "sessions"}`;
    $("#view-kpi-absent").textContent = counts.absent;
    $("#view-kpi-late").textContent = `${counts.late} late · ${counts.excused} excused`;
    $("#view-kpi-atrisk").textContent = atRisk;

    $$("[data-view-tab]").forEach((btn) => {
      const active = btn.dataset.viewTab === state.viewTab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    $("#view-panel-daily").classList.toggle("is-hidden", state.viewTab !== "daily");
    $("#view-panel-summary").classList.toggle("is-hidden", state.viewTab !== "summary");
    $("#view-panel-matrix").classList.toggle("is-hidden", state.viewTab !== "matrix");

    if (state.viewTab === "daily") renderDailyTable(entries);
    if (state.viewTab === "summary") renderSummaryTable(summaries);
    if (state.viewTab === "matrix") renderMatrixView();
  }

  function renderDailyTable(entries) {
    $("#daily-subtitle").textContent = `Showing ${entries.length} ${entries.length === 1 ? "record" : "records"}.`;
    const tbody = $("#daily-tbody");
    if (!entries.length) {
      tbody.innerHTML = "";
      $("#daily-empty").classList.remove("is-hidden");
      return;
    }
    $("#daily-empty").classList.add("is-hidden");
    tbody.innerHTML = entries
      .map(
        (e) => `
          <tr>
            <td style="white-space: nowrap;">${esc(formatDate(e.date, true))}</td>
            <td><span class="mono-id">${esc(e.classCode)}</span></td>
            <td>
              <div class="student-cell">
                <span class="avatar avatar-${esc(e.studentColor)}">${esc(initials(e.studentName))}</span>
                <div>
                  <div class="student-name">${esc(e.studentName)}</div>
                  <div class="student-sub">${esc(e.studentId)}</div>
                </div>
              </div>
            </td>
            <td><span class="status-pill pill-${esc(e.status)}">${esc(e.status)}</span></td>
            <td>${e.note ? esc(e.note) : `<span class="muted-text">—</span>`}</td>
            <td class="muted-text">${esc(e.recordedBy)}</td>
            <td>
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                data-edit-session="${esc(e.classId)}|${esc(e.date)}"
              >Edit</button>
            </td>
          </tr>
        `
      )
      .join("");
  }

  function renderSummaryTable(summaries) {
    const tbody = $("#summary-tbody");
    if (!summaries.length) {
      tbody.innerHTML = "";
      $("#summary-empty").classList.remove("is-hidden");
      return;
    }
    $("#summary-empty").classList.add("is-hidden");
    tbody.innerHTML = summaries
      .map((s) => {
        const cls = s.rate >= 90 ? "rate-high" : s.rate >= 80 ? "rate-mid" : "rate-low";
        return `
          <tr class="is-clickable" data-open-student="${esc(s.studentId)}">
            <td>
              <div class="student-cell">
                <span class="avatar avatar-${esc(s.studentColor)}">${esc(initials(s.studentName))}</span>
                <div>
                  <div class="student-name">${esc(s.studentName)}</div>
                  <div class="student-sub">${esc(s.studentId)}</div>
                </div>
              </div>
            </td>
            <td><span class="mono-id">${esc(s.classCode)}</span></td>
            <td class="num-col">${s.present}</td>
            <td class="num-col">${s.late}</td>
            <td class="num-col">${s.absent}</td>
            <td class="num-col">${s.excused}</td>
            <td>
              <div class="rate-cell">
                <div class="rate-track">
                  <div class="rate-fill ${cls}" style="width:${s.rate}%"></div>
                </div>
                <span class="rate-label">${s.rate}%</span>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderMatrixView() {
    const wrap = $("#matrix-wrap");
    const empty = $("#matrix-empty");
    const targetClassId =
      state.filters.classId !== "all"
        ? state.filters.classId
        : state.db.classes[0]?.id;

    if (!targetClassId) {
      wrap.innerHTML = "";
      empty.classList.remove("is-hidden");
      return;
    }

    const sessions = Object.values(state.db.sessions)
      .filter((s) => {
        if (s.classId !== targetClassId) return false;
        if (state.filters.from && s.date < state.filters.from) return false;
        if (state.filters.to && s.date > state.filters.to) return false;
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    const q = state.filters.search.trim().toLowerCase();
    const students = getStudentsForClass(targetClassId).filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
    );

    if (!sessions.length || !students.length) {
      wrap.innerHTML = "";
      empty.classList.remove("is-hidden");
      return;
    }
    empty.classList.add("is-hidden");

    const letter = { present: "P", late: "L", absent: "A", excused: "E" };
    const headCols = sessions
      .map((s) => `<th>${esc(formatDate(s.date, true))}</th>`)
      .join("");

    const rows = students
      .map((stu) => {
        let attended = 0;
        let recorded = 0;
        const cells = sessions
          .map((sess) => {
            const rec = sess.records?.[stu.id];
            if (!rec) return `<td><span class="m-none">·</span></td>`;
            recorded += 1;
            if (rec.status === "present" || rec.status === "late") attended += 1;
            const title = `${formatDate(sess.date)}: ${rec.status}${rec.note ? " — " + rec.note : ""}`;
            return `<td><span class="m-badge m-${esc(rec.status)}" title="${esc(title)}">${letter[rec.status] || "?"}</span></td>`;
          })
          .join("");
        const pct = recorded ? Math.round((attended / recorded) * 100) : 0;
        return `
          <tr>
            <td class="sticky-col">
              <div class="student-cell">
                <span class="avatar avatar-${esc(stu.color || "indigo")}">${esc(initials(stu.name))}</span>
                <div>
                  <div class="student-name">${esc(stu.name)}</div>
                  <div class="student-sub">${esc(stu.id)}</div>
                </div>
              </div>
            </td>
            ${cells}
            <td class="num-col"><strong>${pct}%</strong></td>
          </tr>
        `;
      })
      .join("");

    const cls = getClassById(targetClassId);
    const noteBanner =
      state.filters.classId === "all" && cls
        ? `<div style="padding:10px 16px;background:#fafbfd;border-bottom:1px solid var(--border);font-size:12.5px;color:var(--text-muted);">Showing matrix for <strong>${esc(cls.code)} — ${esc(cls.name)}</strong>. Pick another class above to switch.</div>`
        : "";

    wrap.innerHTML = `
      ${noteBanner}
      <table class="matrix-table">
        <thead>
          <tr>
            <th class="sticky-col">Student</th>
            ${headCols}
            <th class="num-col">Rate</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  /* ---------- STUDENT DETAIL MODAL ---------- */
  function openStudentDetail(studentId) {
    const stu = state.db.students.find((s) => s.id === studentId);
    if (!stu) return;
    const cls = getClassById(stu.classId);

    const history = [];
    Object.values(state.db.sessions).forEach((sess) => {
      if (sess.classId !== stu.classId) return;
      const rec = sess.records?.[stu.id];
      if (!rec) return;
      history.push({
        date: sess.date,
        status: rec.status,
        note: rec.note || "",
        recordedBy: sess.recordedBy || "—",
      });
    });
    history.sort((a, b) => b.date.localeCompare(a.date));

    const c = { present: 0, late: 0, absent: 0, excused: 0 };
    history.forEach((h) => {
      if (c[h.status] !== undefined) c[h.status] += 1;
    });
    const rate = history.length
      ? Math.round(((c.present + c.late) / history.length) * 100)
      : 0;

    $("#detail-student-name").textContent = stu.name;
    $("#detail-student-meta").textContent = `${stu.id} · ${cls ? cls.code + " — " + cls.name : ""}`;
    $("#detail-kpis").innerHTML = `
      <div class="detail-stat"><span>Rate</span><strong>${rate}%</strong></div>
      <div class="detail-stat"><span>Present</span><strong style="color:var(--present)">${c.present}</strong></div>
      <div class="detail-stat"><span>Late</span><strong style="color:var(--late)">${c.late}</strong></div>
      <div class="detail-stat"><span>Absent</span><strong style="color:var(--absent)">${c.absent}</strong></div>
      <div class="detail-stat"><span>Excused</span><strong style="color:var(--excused)">${c.excused}</strong></div>
    `;

    $("#detail-history-tbody").innerHTML = history.length
      ? history
          .map(
            (h) => `
              <tr>
                <td style="white-space:nowrap;">${esc(formatDate(h.date))}</td>
                <td><span class="status-pill pill-${esc(h.status)}">${esc(h.status)}</span></td>
                <td>${h.note ? esc(h.note) : `<span class="muted-text">—</span>`}</td>
                <td class="muted-text">${esc(h.recordedBy)}</td>
              </tr>
            `
          )
          .join("")
      : `<tr><td colspan="4" class="muted-text" style="text-align:center;padding:24px;">No attendance recorded yet.</td></tr>`;

    $("#modal-student-detail").classList.remove("is-hidden");
  }

  /* ---------- CSV EXPORT ---------- */
  function csvCell(value) {
    const str = String(value ?? "");
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportCSV() {
    const { entries } = getFilteredEntries();
    if (!entries.length) {
      toast("No records to export for the current filters.", "error");
      return;
    }

    const header = ["Date", "Class Code", "Class Name", "Student ID", "Student Name", "Status", "Note", "Recorded By"];
    const rows = entries.map((e) =>
      [e.date, e.classCode, e.className, e.studentId, e.studentName, e.status, e.note, e.recordedBy]
        .map(csvCell)
        .join(",")
    );
    const csv = "\uFEFF" + [header.join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${Store.toISODate(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast(`Exported ${entries.length} records to CSV.`, "success");
  }

  /* ---------- MODALS ---------- */
  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("is-hidden");
  }

  function openStudentModal() {
    populateClassSelects();
    const nextNum = 1000 + state.db.students.length + 1;
    $("#new-student-id").value = `STU-${nextNum}`;
    $("#new-student-name").value = "";
    $("#modal-student").classList.remove("is-hidden");
    setTimeout(() => $("#new-student-name").focus(), 40);
  }

  function openClassModal() {
    $("#form-class").reset();
    $("#modal-class").classList.remove("is-hidden");
    setTimeout(() => $("#new-class-code").focus(), 40);
  }

  /* ---------- EVENT WIRING ---------- */
  function bindEvents() {
    // Auth
    $$("[data-auth-tab]").forEach((btn) =>
      btn.addEventListener("click", () => switchAuthTab(btn.dataset.authTab))
    );
    $$("[data-toggle-password]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const input = document.getElementById(btn.dataset.togglePassword);
        const hidden = input.type === "password";
        input.type = hidden ? "text" : "password";
        btn.textContent = hidden ? "Hide" : "Show";
      })
    );
    $$("[data-fill-demo]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const role = btn.dataset.fillDemo;
        $("#signin-email").value = role === "admin" ? "admin@school.edu" : "teacher@school.edu";
        $("#signin-password").value = role === "admin" ? "admin123" : "teacher123";
        $("#signin-error").classList.add("is-hidden");
      })
    );
    $("#signin-form").addEventListener("submit", handleSignIn);
    $("#signup-form").addEventListener("submit", handleSignUp);
    $("#btn-logout").addEventListener("click", handleLogout);

    // Navigation & mobile sidebar
    $$("[data-nav]").forEach((btn) =>
      btn.addEventListener("click", () => switchPage(btn.dataset.nav))
    );
    $("#btn-mobile-menu").addEventListener("click", () => {
      $("#sidebar").classList.add("is-open");
      $("#sidebar-backdrop").classList.remove("is-hidden");
    });
    $("#sidebar-backdrop").addEventListener("click", closeMobileSidebar);

    $("#sidebar-class-list").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-quick-class]");
      if (!btn) return;
      const classId = btn.dataset.quickClass;
      if (state.dirty && classId !== state.recordClassId && !confirm("Discard unsaved changes?")) {
        return;
      }
      state.recordClassId = classId;
      $("#record-class").value = classId;
      loadDraftFromSession();
      switchPage("record");
    });

    // Topbar actions
    $("#btn-add-student").addEventListener("click", openStudentModal);
    $("#btn-add-class-sidebar").addEventListener("click", openClassModal);
    $("#btn-reset-demo").addEventListener("click", () => {
      if (!confirm("Reset all classes, students, and attendance records back to the sample data?")) return;
      state.db = Store.resetDB();
      state.recordClassId = state.db.classes[0]?.id || "";
      state.recordDate = Store.toISODate(new Date());
      populateClassSelects();
      loadDraftFromSession();
      if (state.page === "record") renderRecordPage();
      else renderViewPage();
      toast("Demo data restored.", "success");
    });

    // Record controls
    $("#record-class").addEventListener("change", (e) => {
      if (state.dirty && !confirm("Discard unsaved changes for the current class?")) {
        e.target.value = state.recordClassId;
        return;
      }
      state.recordClassId = e.target.value;
      loadDraftFromSession();
      renderRecordPage();
    });
    $("#record-date").addEventListener("change", (e) => {
      if (!e.target.value) return;
      if (state.dirty && !confirm("Discard unsaved changes for the current date?")) {
        e.target.value = state.recordDate;
        return;
      }
      state.recordDate = e.target.value;
      loadDraftFromSession();
      renderRecordPage();
    });
    $("#btn-prev-day").addEventListener("click", () => shiftRecordDate(-1));
    $("#btn-next-day").addEventListener("click", () => shiftRecordDate(1));
    $("#btn-today").addEventListener("click", () => {
      const today = Store.toISODate(new Date());
      if (today === state.recordDate) return;
      if (state.dirty && !confirm("Discard unsaved changes?")) return;
      state.recordDate = today;
      loadDraftFromSession();
      renderRecordPage();
    });
    $("#record-search").addEventListener("input", (e) => {
      state.recordSearch = e.target.value;
      renderRecordPage();
    });

    // Bulk mark actions
    $("#btn-mark-all-present").addEventListener("click", () => {
      getStudentsForClass(state.recordClassId).forEach((s) => {
        if (!state.draftRecords[s.id]) state.draftRecords[s.id] = { status: "", note: "" };
        state.draftRecords[s.id].status = "present";
      });
      state.dirty = true;
      renderRecordPage();
    });
    $("#btn-mark-all-absent").addEventListener("click", () => {
      getStudentsForClass(state.recordClassId).forEach((s) => {
        if (!state.draftRecords[s.id]) state.draftRecords[s.id] = { status: "", note: "" };
        state.draftRecords[s.id].status = "absent";
      });
      state.dirty = true;
      renderRecordPage();
    });
    $("#btn-clear-session").addEventListener("click", () => {
      getStudentsForClass(state.recordClassId).forEach((s) => {
        state.draftRecords[s.id] = { status: "", note: "" };
      });
      state.dirty = true;
      renderRecordPage();
    });
    $("#btn-save-attendance").addEventListener("click", saveCurrentSession);

    // Roster event delegation
    $("#record-tbody").addEventListener("click", (e) => {
      const statusBtn = e.target.closest("[data-status]");
      if (statusBtn) {
        const sid = statusBtn.dataset.studentId;
        const st = statusBtn.dataset.status;
        if (!state.draftRecords[sid]) state.draftRecords[sid] = { status: "", note: "" };
        state.draftRecords[sid].status = state.draftRecords[sid].status === st ? "" : st;
        state.dirty = true;
        renderRecordPage();
        return;
      }

      const removeBtn = e.target.closest("[data-remove-student]");
      if (removeBtn) {
        const sid = removeBtn.dataset.removeStudent;
        const stu = state.db.students.find((s) => s.id === sid);
        if (!stu || !confirm(`Remove ${stu.name} (${stu.id}) from this class?`)) return;
        state.db.students = state.db.students.filter((s) => s.id !== sid);
        delete state.draftRecords[sid];
        Store.saveDB(state.db);
        renderRecordPage();
        toast(`Removed ${stu.name}.`);
      }
    });

    $("#record-tbody").addEventListener("input", (e) => {
      const input = e.target.closest("[data-note-student]");
      if (!input) return;
      const sid = input.dataset.noteStudent;
      if (!state.draftRecords[sid]) state.draftRecords[sid] = { status: "", note: "" };
      state.draftRecords[sid].note = input.value;
      state.dirty = true;
      $("#unsaved-indicator").classList.remove("is-hidden");
    });

    // View Attendance controls
    $$("[data-view-tab]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.viewTab = btn.dataset.viewTab;
        renderViewPage();
      })
    );
    $("#filter-class").addEventListener("change", (e) => {
      state.filters.classId = e.target.value;
      renderViewPage();
    });
    $("#filter-from").addEventListener("change", (e) => {
      state.filters.from = e.target.value;
      renderViewPage();
    });
    $("#filter-to").addEventListener("change", (e) => {
      state.filters.to = e.target.value;
      renderViewPage();
    });
    $("#filter-status").addEventListener("change", (e) => {
      state.filters.status = e.target.value;
      renderViewPage();
    });
    $("#filter-search").addEventListener("input", (e) => {
      state.filters.search = e.target.value;
      renderViewPage();
    });
    $("#btn-clear-filters").addEventListener("click", () => {
      state.filters = {
        classId: "all",
        from: Store.daysAgoISO(21),
        to: Store.toISODate(new Date()),
        status: "all",
        search: "",
      };
      renderViewPage();
    });
    $("#btn-export-csv").addEventListener("click", exportCSV);
    $("#btn-print").addEventListener("click", () => window.print());

    $("#daily-tbody").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-edit-session]");
      if (!btn) return;
      const [classId, date] = btn.dataset.editSession.split("|");
      state.recordClassId = classId;
      state.recordDate = date;
      populateClassSelects();
      loadDraftFromSession();
      switchPage("record");
    });

    $("#summary-tbody").addEventListener("click", (e) => {
      const row = e.target.closest("[data-open-student]");
      if (!row) return;
      openStudentDetail(row.dataset.openStudent);
    });

    // Modals
    $$("[data-close-modal]").forEach((el) =>
      el.addEventListener("click", () => closeModal(el.dataset.closeModal))
    );
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeModal("modal-student");
        closeModal("modal-class");
        closeModal("modal-student-detail");
      }
    });

    $("#form-student").addEventListener("submit", (e) => {
      e.preventDefault();
      const classId = $("#new-student-class").value;
      const id = $("#new-student-id").value.trim().toUpperCase();
      const name = $("#new-student-name").value.trim();
      if (!classId || !id || !name) return;

      if (state.db.students.some((s) => s.id.toUpperCase() === id)) {
        toast("A student with that ID already exists.", "error");
        return;
      }

      const color = AVATAR_COLORS[state.db.students.length % AVATAR_COLORS.length];
      state.db.students.push({ id, classId, name, color });
      Store.saveDB(state.db);
      closeModal("modal-student");

      if (state.recordClassId === classId) {
        state.draftRecords[id] = { status: "", note: "" };
      }
      if (state.page === "record") renderRecordPage();
      else renderViewPage();
      renderSidebarClasses();
      toast(`Added ${name} (${id}).`, "success");
    });

    $("#form-class").addEventListener("submit", (e) => {
      e.preventDefault();
      const code = $("#new-class-code").value.trim().toUpperCase();
      const name = $("#new-class-name").value.trim();
      const schedule = $("#new-class-schedule").value.trim();
      if (!code || !name) return;

      const id = "cls-" + code.toLowerCase().replace(/[^a-z0-9]+/g, "") + "-" + Date.now().toString().slice(-3);
      state.db.classes.push({ id, code, name, schedule });
      Store.saveDB(state.db);
      state.recordClassId = id;
      closeModal("modal-class");
      populateClassSelects();
      loadDraftFromSession();
      switchPage("record");
      toast(`Created class ${code}.`, "success");
    });
  }

  bindEvents();
  showAppOrLogin();
})();
