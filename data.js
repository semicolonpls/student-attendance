(function () {
  const STORAGE_KEY = "rollcall_attendance_v1";
  const SESSION_KEY = "rollcall_session_v1";

  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function daysAgoISO(n) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - n);
    return toISODate(d);
  }

  function recentWeekdays(count) {
    const dates = [];
    let offset = 1;
    while (dates.length < count) {
      const d = new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() - offset);
      const day = d.getDay();
      if (day !== 0 && day !== 6) {
        dates.push(toISODate(d));
      }
      offset += 1;
    }
    return dates.reverse();
  }

  // Lightweight deterministic hash for local demo accounts (not server-grade auth).
  function simpleHash(input) {
    let h = 2166136261;
    for (let i = 0; i < input.length; i += 1) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  }

  function buildSeedData() {
    const classes = [
      {
        id: "cls-cs101",
        code: "CS-101",
        name: "Intro to Computing",
        schedule: "Mon / Wed / Fri · 9:00 AM",
      },
      {
        id: "cls-math201",
        code: "MATH-201",
        name: "Linear Algebra",
        schedule: "Tue / Thu · 11:00 AM",
      },
      {
        id: "cls-eng105",
        code: "ENG-105",
        name: "Academic Writing",
        schedule: "Mon / Wed · 2:00 PM",
      },
    ];

    const students = [
      // CS-101
      { id: "STU-1001", classId: "cls-cs101", name: "Amina Patel", color: "emerald" },
      { id: "STU-1002", classId: "cls-cs101", name: "Daniel Kim", color: "indigo" },
      { id: "STU-1003", classId: "cls-cs101", name: "Sofia Morales", color: "rose" },
      { id: "STU-1004", classId: "cls-cs101", name: "Ethan Brooks", color: "sky" },
      { id: "STU-1005", classId: "cls-cs101", name: "Hannah Okafor", color: "violet" },
      { id: "STU-1006", classId: "cls-cs101", name: "Lucas Nguyen", color: "amber" },
      { id: "STU-1007", classId: "cls-cs101", name: "Chloe Bennett", color: "indigo" },
      { id: "STU-1008", classId: "cls-cs101", name: "Mateo Rivera", color: "emerald" },

      // MATH-201
      { id: "STU-2001", classId: "cls-math201", name: "Nadia Hassan", color: "violet" },
      { id: "STU-2002", classId: "cls-math201", name: "Owen Carter", color: "sky" },
      { id: "STU-2003", classId: "cls-math201", name: "Mei Lin", color: "rose" },
      { id: "STU-2004", classId: "cls-math201", name: "Caleb Foster", color: "amber" },
      { id: "STU-2005", classId: "cls-math201", name: "Zoe Gallagher", color: "emerald" },
      { id: "STU-2006", classId: "cls-math201", name: "Rohan Sharma", color: "indigo" },

      // ENG-105
      { id: "STU-3001", classId: "cls-eng105", name: "Grace Alvarez", color: "rose" },
      { id: "STU-3002", classId: "cls-eng105", name: "Noah Takahashi", color: "sky" },
      { id: "STU-3003", classId: "cls-eng105", name: "Layla Ibrahim", color: "emerald" },
      { id: "STU-3004", classId: "cls-eng105", name: "Samuel Grant", color: "amber" },
      { id: "STU-3005", classId: "cls-eng105", name: "Isabella Rossi", color: "violet" },
      { id: "STU-3006", classId: "cls-eng105", name: "Jacob Park", color: "indigo" },
    ];

    const users = [
      {
        id: "usr-teacher",
        name: "Maya Santos",
        email: "teacher@school.edu",
        role: "Teacher",
        passwordHash: simpleHash("teacher123"),
      },
      {
        id: "usr-admin",
        name: "David Chen",
        email: "admin@school.edu",
        role: "Admin",
        passwordHash: simpleHash("admin123"),
      },
    ];

    const sessions = {};
    const dates = recentWeekdays(8);
    const notes = {
      late: ["Bus delay", "Arrived 10 min late", "Traffic"],
      absent: ["Unexcused absence", "No notice received", ""],
      excused: ["Medical appointment", "Family event", "School athletics"],
    };

    classes.forEach((cls, cIdx) => {
      const classStudents = students.filter((s) => s.classId === cls.id);
      dates.forEach((dateStr, dIdx) => {
        // Leave slightly fewer records for secondary classes to feel natural
        if (cIdx === 1 && dIdx % 2 === 1) return;
        if (cIdx === 2 && dIdx % 3 === 1) return;

        const key = `${cls.id}__${dateStr}`;
        const records = {};
        classStudents.forEach((stu, sIdx) => {
          const score = (sIdx * 7 + dIdx * 5 + cIdx * 3) % 19;
          let status = "present";
          let note = "";

          // Give a couple students lower attendance so the "Below 80%" KPI shows something meaningful
          if (stu.id === "STU-1006" && dIdx % 3 !== 0) {
            status = dIdx % 2 === 0 ? "absent" : "late";
            note = status === "absent" ? "No notice received" : "Arrived 15 min late";
          } else if (stu.id === "STU-2004" && dIdx >= 3) {
            status = "absent";
            note = "Follow-up email sent";
          } else if (score === 0) {
            status = "absent";
            note = notes.absent[(sIdx + dIdx) % notes.absent.length];
          } else if (score === 1 || score === 12) {
            status = "late";
            note = notes.late[(sIdx + dIdx) % notes.late.length];
          } else if (score === 2) {
            status = "excused";
            note = notes.excused[(sIdx + dIdx) % notes.excused.length];
          }

          records[stu.id] = { status, note };
        });

        sessions[key] = {
          classId: cls.id,
          date: dateStr,
          recordedBy: cIdx === 1 ? "David Chen" : "Maya Santos",
          savedAt: `${dateStr}T10:15:00`,
          records,
        };
      });
    });

    return { users, classes, students, sessions };
  }

  function loadDB() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.users && parsed.classes && parsed.students && parsed.sessions) {
          return parsed;
        }
      }
    } catch (err) {
      console.warn("Failed to read saved attendance data, using defaults.", err);
    }
    const seed = buildSeedData();
    saveDB(seed);
    return seed;
  }

  function saveDB(db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (err) {
      console.warn("Failed to persist attendance data.", err);
    }
  }

  function resetDB() {
    const seed = buildSeedData();
    saveDB(seed);
    return seed;
  }

  function loadSession() {
    try {
      const raw =
        sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSession(user, remember) {
    clearSession();
    const payload = JSON.stringify({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });
    if (remember) {
      localStorage.setItem(SESSION_KEY, payload);
    } else {
      sessionStorage.setItem(SESSION_KEY, payload);
    }
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  }

  window.RollCallStore = {
    toISODate,
    daysAgoISO,
    simpleHash,
    loadDB,
    saveDB,
    resetDB,
    loadSession,
    saveSession,
    clearSession,
  };
})();
