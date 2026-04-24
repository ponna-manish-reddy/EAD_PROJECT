const state = {
  sections: [],
  students: [],
  subjects: [],
  attendanceStatus: new Map(),
  authToken: localStorage.getItem("attendanceAuthToken") || "",
  authRole: localStorage.getItem("attendanceAuthRole") || "",
  currentStudent: null,
  currentAdmin: null,
  currentView: "admin"
};

const authView = document.getElementById("authView");
const appView = document.getElementById("appView");
const toast = document.getElementById("toast");

const showTeacherLoginFormButton = document.getElementById("showTeacherLoginForm");
const showLoginFormButton = document.getElementById("showLoginForm");
const showRegisterFormButton = document.getElementById("showRegisterForm");
const teacherLoginForm = document.getElementById("teacherLoginForm");
const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const teacherUsernameInput = document.getElementById("teacherUsername");
const teacherPasswordInput = document.getElementById("teacherPassword");
const loginRollNumberInput = document.getElementById("loginRollNumber");
const loginPasswordInput = document.getElementById("loginPassword");
const registerRollNumberInput = document.getElementById("registerRollNumber");
const registerPasswordInput = document.getElementById("registerPassword");

const showAdminViewButton = document.getElementById("showAdminView");
const showStudentViewButton = document.getElementById("showStudentView");
const logoutButton = document.getElementById("logoutButton");
const studentIdentity = document.getElementById("studentIdentity");
const adminView = document.getElementById("adminView");
const studentView = document.getElementById("studentView");

const sectionForm = document.getElementById("sectionForm");
const sectionNameInput = document.getElementById("sectionName");
const sectionCodeInput = document.getElementById("sectionCode");

const subjectForm = document.getElementById("subjectForm");
const subjectNameInput = document.getElementById("subjectName");
const subjectAssignmentSectionSelect = document.getElementById("subjectAssignmentSection");
const subjectAssignmentForm = document.getElementById("subjectAssignmentForm");
const subjectAssignmentList = document.getElementById("subjectAssignmentList");

const studentForm = document.getElementById("studentForm");
const studentNameInput = document.getElementById("studentName");
const rollNumberInput = document.getElementById("rollNumber");
const studentSectionSelect = document.getElementById("studentSection");

const attendanceSectionSelect = document.getElementById("attendanceSection");
const attendanceSubjectSelect = document.getElementById("attendanceSubject");
const attendanceDateInput = document.getElementById("attendanceDate");
const markAllPresentButton = document.getElementById("markAllPresent");
const markAllAbsentButton = document.getElementById("markAllAbsent");
const attendanceForm = document.getElementById("attendanceForm");
const attendanceList = document.getElementById("attendanceList");

const reportSectionSelect = document.getElementById("reportSection");
const reportSubjectSelect = document.getElementById("reportSubject");
const reportSectionLabel = document.getElementById("reportSectionLabel");
const reportSubjectLabel = document.getElementById("reportSubjectLabel");
const reportBody = document.getElementById("reportBody");
const refreshReportButton = document.getElementById("refreshReport");
const exportButton = document.getElementById("exportButton");
const totalSessions = document.getElementById("totalSessions");
const studentCount = document.getElementById("studentCount");
const dateFromInput = document.getElementById("dateFrom");
const dateToInput = document.getElementById("dateTo");

const studentDateFromInput = document.getElementById("studentDateFrom");
const studentDateToInput = document.getElementById("studentDateTo");
const refreshStudentReportButton = document.getElementById("refreshStudentReport");
const studentReportBody = document.getElementById("studentReportBody");

function todayString() {
  return new Date().toISOString().split("T")[0];
}

attendanceDateInput.value = todayString();

function showToast(message) {
  toast.textContent = message;
  toast.classList.remove("hidden");
  window.clearTimeout(showToast.timeoutId);
  showToast.timeoutId = window.setTimeout(() => {
    toast.classList.add("hidden");
  }, 2600);
}

async function apiFetch(url, options = {}) {
  const headers = {
    ...options.headers
  };

  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  if (state.authToken) {
    headers.Authorization = `Bearer ${state.authToken}`;
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || "Request failed.");
  }

  if (response.headers.get("content-type")?.includes("text/csv")) {
    return response.text();
  }

  return response.json();
}

async function safeApiFetch(url, options = {}) {
  try {
    return await apiFetch(url, options);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Server is not reachable. Start the app with npm start and refresh the page.");
    }

    throw error;
  }
}

function setAuthMode(mode) {
  teacherLoginForm.classList.toggle("hidden", mode !== "teacher");
  loginForm.classList.toggle("hidden", mode !== "student");
  registerForm.classList.toggle("hidden", mode !== "register");
  showTeacherLoginFormButton.classList.toggle("secondary", mode !== "teacher");
  showLoginFormButton.classList.toggle("secondary", mode !== "student");
  showRegisterFormButton.classList.toggle("secondary", mode === "teacher" || mode === "student");
}

function enterApp() {
  authView.classList.add("hidden");
  appView.classList.remove("hidden");
}

function leaveApp() {
  authView.classList.remove("hidden");
  appView.classList.add("hidden");
}

function setMainView(view) {
  state.currentView = view;
  adminView.classList.toggle("hidden", view !== "admin");
  studentView.classList.toggle("hidden", view !== "student");
  showAdminViewButton.classList.toggle("secondary", view !== "admin");
  showStudentViewButton.classList.toggle("secondary", view === "admin");
}

function setIdentityText() {
  if (state.authRole === "admin" && state.currentAdmin) {
    studentIdentity.textContent = `Teacher: ${state.currentAdmin.username}`;
    showAdminViewButton.classList.remove("hidden");
    return;
  }

  if (state.currentStudent) {
    const sectionText = state.currentStudent.section ? ` | Section ${state.currentStudent.section}` : "";
    studentIdentity.textContent = `${state.currentStudent.name} (${state.currentStudent.rollNumber})${sectionText}`;
    showAdminViewButton.classList.add("hidden");
    return;
  }

  studentIdentity.textContent = "Login to continue.";
}

function currentAttendanceSectionStudents() {
  if (!attendanceSectionSelect.value) {
    return [];
  }

  return state.students.filter(
    (student) => student.section && student.section._id === attendanceSectionSelect.value
  );
}

function attendanceKey(subjectId, studentId, date, sectionId) {
  return `${subjectId}:${sectionId}:${date}:${studentId}`;
}

function getAttendanceStatus(subjectId, sectionId, date, studentId) {
  return (
    state.attendanceStatus.get(attendanceKey(subjectId, studentId, date, sectionId)) ||
    "present"
  );
}

function setAttendanceStatusForSection(status) {
  const subjectId = attendanceSubjectSelect.value;
  const sectionId = attendanceSectionSelect.value;
  const date = attendanceDateInput.value;

  if (!subjectId || !sectionId) {
    showToast("Select a section and subject first.");
    return;
  }

  for (const student of currentAttendanceSectionStudents()) {
    state.attendanceStatus.set(
      attendanceKey(subjectId, student._id, date, sectionId),
      status
    );
  }

  renderAttendanceList();
}

function renderSectionOptions() {
  const sectionOptions = state.sections
    .map(
      (section) =>
        `<option value="${section._id}">${section.name}</option>`
    )
    .join("");

  const emptyOption = '<option value="">Select section</option>';
  studentSectionSelect.innerHTML = sectionOptions
    ? `${emptyOption}${sectionOptions}`
    : '<option value="">No sections yet</option>';
  attendanceSectionSelect.innerHTML = sectionOptions
    ? `${emptyOption}${sectionOptions}`
    : '<option value="">No sections yet</option>';
  reportSectionSelect.innerHTML =
    `<option value="">All Sections</option>${sectionOptions}`;
  subjectAssignmentSectionSelect.innerHTML = sectionOptions
    ? `${emptyOption}${sectionOptions}`
    : '<option value="">No sections yet</option>';
}

function renderSubjectOptions() {
  const currentSection = state.sections.find(
    (section) => section._id === attendanceSectionSelect.value
  );
  const filteredSubjects =
    currentSection && Array.isArray(currentSection.subjects) && currentSection.subjects.length > 0
      ? currentSection.subjects
      : [];
  const subjectOptions = filteredSubjects
    .map(
      (subject) =>
        `<option value="${subject._id}">${subject.name}</option>`
    )
    .join("");

  attendanceSubjectSelect.innerHTML = subjectOptions
    ? `<option value="">Select subject</option>${subjectOptions}`
    : '<option value="">No subjects for this section yet</option>';

  const reportSubjectOptions = state.subjects
    .map(
      (subject) =>
        `<option value="${subject._id}">${subject.name}</option>`
    )
    .join("");

  reportSubjectSelect.innerHTML =
    `<option value="">All Subjects</option>${reportSubjectOptions}`;
}

function renderSubjectAssignmentList() {
  const section = state.sections.find(
    (item) => item._id === subjectAssignmentSectionSelect.value
  );

  if (!section || state.subjects.length === 0) {
    subjectAssignmentList.className = "subject-checklist empty-state";
    subjectAssignmentList.textContent = "Add sections and subjects to assign them.";
    return;
  }

  const assignedIds = new Set((section.subjects || []).map((subject) => subject._id));

  subjectAssignmentList.className = "subject-checklist";
  subjectAssignmentList.innerHTML = state.subjects
    .map(
      (subject) => `
        <label class="subject-option">
          <input
            type="checkbox"
            name="assignedSubjects"
            value="${subject._id}"
            ${assignedIds.has(subject._id) ? "checked" : ""}
          />
          <span>${subject.name}</span>
        </label>
      `
    )
    .join("");
}

function renderAttendanceList() {
  if (state.sections.length === 0 || state.subjects.length === 0 || state.students.length === 0) {
    attendanceList.className = "attendance-list empty-state";
    attendanceList.textContent = "Add sections, students, and subjects to start.";
    return;
  }

  if (!attendanceSectionSelect.value || !attendanceSubjectSelect.value) {
    attendanceList.className = "attendance-list empty-state";
    attendanceList.textContent = "Choose a section and subject to mark attendance.";
    return;
  }

  const students = currentAttendanceSectionStudents();

  if (students.length === 0) {
    attendanceList.className = "attendance-list empty-state";
    attendanceList.textContent = "No students are assigned to this section yet.";
    return;
  }

  const subjectId = attendanceSubjectSelect.value;
  const sectionId = attendanceSectionSelect.value;
  const date = attendanceDateInput.value;

  attendanceList.className = "attendance-list";
  attendanceList.innerHTML = students
    .map((student) => {
      const status = getAttendanceStatus(subjectId, sectionId, date, student._id);
      const present = status === "present";

      return `
        <button
          type="button"
          class="attendance-card ${present ? "is-present" : "is-absent"}"
          data-student-id="${student._id}"
        >
          <span class="attendance-card-name">${student.name}</span>
          <span class="attendance-card-meta">${student.rollNumber}</span>
          <span class="attendance-card-status">${present ? "Present" : "Absent"}</span>
        </button>
      `;
    })
    .join("");
}

function percentageClass(value) {
  if (value >= 75) {
    return "good";
  }

  if (value >= 50) {
    return "warn";
  }

  return "bad";
}

function renderReport(data) {
  totalSessions.textContent = data.totalSessions;
  studentCount.textContent = data.studentCount;
  reportSectionLabel.textContent = data.sectionLabel;
  reportSubjectLabel.textContent = data.subjectLabel;

  if (data.summary.length === 0) {
    reportBody.innerHTML =
      '<tr><td colspan="6" class="muted-cell">No report data yet.</td></tr>';
    return;
  }

  reportBody.innerHTML = data.summary
    .map(
      (row) => `
        <tr>
          <td>${row.name}</td>
          <td>${row.rollNumber}</td>
          <td>${row.section}</td>
          <td>${row.presentCount}</td>
          <td>${row.totalSessions}</td>
          <td><span class="pill ${percentageClass(row.percentage)}">${row.percentage}%</span></td>
        </tr>
      `
    )
    .join("");
}

function renderStudentDashboard(data) {
  if (!state.currentStudent) {
    studentReportBody.innerHTML =
      '<tr><td colspan="4" class="muted-cell">Login to view your attendance.</td></tr>';
    return;
  }

  if (data.summary.length === 0) {
    studentReportBody.innerHTML =
      '<tr><td colspan="4" class="muted-cell">No attendance records found for your account yet.</td></tr>';
    return;
  }

  studentReportBody.innerHTML = data.summary
    .map(
      (row) => `
        <tr>
          <td>${row.name}</td>
          <td>${row.presentCount}</td>
          <td>${row.totalSessions}</td>
          <td><span class="pill ${percentageClass(row.percentage)}">${row.percentage}%</span></td>
        </tr>
      `
    )
    .join("");
}

async function loadSections() {
  state.sections = await safeApiFetch("/api/sections");
  renderSectionOptions();
  renderSubjectAssignmentList();
  renderSubjectOptions();
}

async function loadStudents() {
  state.students = await safeApiFetch("/api/students");
  renderAttendanceList();
}

async function loadSubjects() {
  state.subjects = await safeApiFetch("/api/subjects");
  renderSubjectOptions();
  renderSubjectAssignmentList();
  renderAttendanceList();
}

async function loadReport() {
  const params = new URLSearchParams();

  if (reportSectionSelect.value) {
    params.set("sectionId", reportSectionSelect.value);
  }

  if (reportSubjectSelect.value) {
    params.set("subjectId", reportSubjectSelect.value);
  }

  if (dateFromInput.value) {
    params.set("dateFrom", dateFromInput.value);
  }

  if (dateToInput.value) {
    params.set("dateTo", dateToInput.value);
  }

  const query = params.toString();
  const data = await safeApiFetch(`/api/reports/summary${query ? `?${query}` : ""}`);
  renderReport(data);
}

async function loadStudentReport() {
  if (state.authRole !== "student" || !state.authToken) {
    renderStudentDashboard({ summary: [] });
    return;
  }

  const params = new URLSearchParams();

  if (studentDateFromInput.value) {
    params.set("dateFrom", studentDateFromInput.value);
  }

  if (studentDateToInput.value) {
    params.set("dateTo", studentDateToInput.value);
  }

  const query = params.toString();
  const data = await safeApiFetch(`/api/student/reports/summary${query ? `?${query}` : ""}`);
  state.currentStudent = data.student;
  setIdentityText();
  renderStudentDashboard(data);
}

async function initializeAppData() {
  await safeApiFetch("/api/health");
  await loadSections();
  await loadStudents();
  await loadSubjects();
  await loadReport();
  await loadStudentReport();
}

showTeacherLoginFormButton.addEventListener("click", () => setAuthMode("teacher"));
showLoginFormButton.addEventListener("click", () => setAuthMode("student"));
showRegisterFormButton.addEventListener("click", () => setAuthMode("register"));
showAdminViewButton.addEventListener("click", () => setMainView("admin"));
showStudentViewButton.addEventListener("click", () => setMainView("student"));

teacherLoginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const data = await safeApiFetch("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({
        username: teacherUsernameInput.value,
        password: teacherPasswordInput.value
      })
    });

    state.authToken = data.token;
    state.authRole = "admin";
    state.currentAdmin = data.admin;
    state.currentStudent = null;
    localStorage.setItem("attendanceAuthToken", data.token);
    localStorage.setItem("attendanceAuthRole", "admin");
    teacherLoginForm.reset();
    setIdentityText();
    enterApp();
    setMainView("admin");
    await initializeAppData();
    showToast("Teacher login successful.");
  } catch (error) {
    showToast(error.message);
  }
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const data = await safeApiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        rollNumber: loginRollNumberInput.value,
        password: loginPasswordInput.value
      })
    });

    state.authToken = data.token;
    state.authRole = "student";
    state.currentStudent = data.student;
    state.currentAdmin = null;
    localStorage.setItem("attendanceAuthToken", data.token);
    localStorage.setItem("attendanceAuthRole", "student");
    loginForm.reset();
    setIdentityText();
    enterApp();
    setMainView("student");
    await initializeAppData();
    showToast("Student login successful.");
  } catch (error) {
    showToast(error.message);
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const data = await safeApiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        rollNumber: registerRollNumberInput.value,
        password: registerPasswordInput.value
      })
    });

    state.authToken = data.token;
    state.authRole = "student";
    state.currentStudent = data.student;
    state.currentAdmin = null;
    localStorage.setItem("attendanceAuthToken", data.token);
    localStorage.setItem("attendanceAuthRole", "student");
    registerForm.reset();
    setIdentityText();
    enterApp();
    setMainView("student");
    await initializeAppData();
    showToast("Account created successfully.");
  } catch (error) {
    showToast(error.message);
  }
});

logoutButton.addEventListener("click", async () => {
  try {
    if (state.authRole === "admin") {
      await safeApiFetch("/api/admin/logout", { method: "POST" });
    } else if (state.authRole === "student") {
      await safeApiFetch("/api/auth/logout", { method: "POST" });
    }
  } catch (_error) {
  } finally {
    state.authToken = "";
    state.authRole = "";
    state.currentStudent = null;
    state.currentAdmin = null;
    localStorage.removeItem("attendanceAuthToken");
    localStorage.removeItem("attendanceAuthRole");
    setIdentityText();
    leaveApp();
    setAuthMode("teacher");
    studentReportBody.innerHTML =
      '<tr><td colspan="4" class="muted-cell">Login to view your attendance.</td></tr>';
    showToast("Logged out successfully.");
  }
});

sectionForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    await safeApiFetch("/api/sections", {
      method: "POST",
      body: JSON.stringify({
        name: sectionNameInput.value,
        code: sectionCodeInput.value
      })
    });

    sectionForm.reset();
    await loadSections();
    await loadStudents();
    await loadReport();
    showToast("Section added successfully.");
  } catch (error) {
    showToast(error.message);
  }
});

subjectForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    await safeApiFetch("/api/subjects", {
      method: "POST",
      body: JSON.stringify({
        name: subjectNameInput.value
      })
    });

    subjectForm.reset();
    await loadSubjects();
    await loadReport();
    showToast("Subject added successfully.");
  } catch (error) {
    showToast(error.message);
  }
});

subjectAssignmentSectionSelect.addEventListener("change", () => {
  renderSubjectAssignmentList();
});

subjectAssignmentForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!subjectAssignmentSectionSelect.value) {
    showToast("Select a section first.");
    return;
  }

  try {
    const selectedSubjectIds = Array.from(
      subjectAssignmentList.querySelectorAll('input[name="assignedSubjects"]:checked')
    ).map((input) => input.value);

    await safeApiFetch(`/api/sections/${subjectAssignmentSectionSelect.value}/subjects`, {
      method: "PATCH",
      body: JSON.stringify({
        subjectIds: selectedSubjectIds
      })
    });

    await loadSections();
    renderAttendanceList();
    showToast("Section subjects saved successfully.");
  } catch (error) {
    showToast(error.message);
  }
});

studentForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    await safeApiFetch("/api/students", {
      method: "POST",
      body: JSON.stringify({
        name: studentNameInput.value,
        rollNumber: rollNumberInput.value,
        sectionId: studentSectionSelect.value
      })
    });

    studentForm.reset();
    await loadStudents();
    await loadReport();
    showToast("Student saved successfully.");
  } catch (error) {
    showToast(error.message);
  }
});

attendanceSectionSelect.addEventListener("change", () => {
  renderSubjectOptions();
  renderAttendanceList();
});
attendanceSubjectSelect.addEventListener("change", renderAttendanceList);
attendanceDateInput.addEventListener("change", renderAttendanceList);

markAllPresentButton.addEventListener("click", () => setAttendanceStatusForSection("present"));
markAllAbsentButton.addEventListener("click", () => setAttendanceStatusForSection("absent"));

attendanceList.addEventListener("click", (event) => {
  const card = event.target.closest(".attendance-card");

  if (!card) {
    return;
  }

  const subjectId = attendanceSubjectSelect.value;
  const sectionId = attendanceSectionSelect.value;
  const date = attendanceDateInput.value;
  const studentId = card.dataset.studentId;
  const currentStatus = getAttendanceStatus(subjectId, sectionId, date, studentId);
  const nextStatus = currentStatus === "present" ? "absent" : "present";

  state.attendanceStatus.set(
    attendanceKey(subjectId, studentId, date, sectionId),
    nextStatus
  );
  renderAttendanceList();
});

attendanceForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const sectionId = attendanceSectionSelect.value;
  const subjectId = attendanceSubjectSelect.value;
  const date = attendanceDateInput.value;
  const students = currentAttendanceSectionStudents();

  if (!sectionId || !subjectId) {
    showToast("Select a section and subject before confirming attendance.");
    return;
  }

  if (students.length === 0) {
    showToast("No students found in this section.");
    return;
  }

  try {
    const records = students.map((student) => ({
      studentId: student._id,
      status: getAttendanceStatus(subjectId, sectionId, date, student._id)
    }));

    await safeApiFetch("/api/attendance", {
      method: "POST",
      body: JSON.stringify({
        date,
        subjectId,
        sectionId,
        records
      })
    });

    await loadReport();
    await loadStudentReport();
    showToast("Attendance confirmed successfully.");
  } catch (error) {
    showToast(error.message);
  }
});

refreshReportButton.addEventListener("click", async () => {
  try {
    await loadReport();
    showToast("Report refreshed.");
  } catch (error) {
    showToast(error.message);
  }
});

refreshStudentReportButton.addEventListener("click", async () => {
  try {
    await loadStudentReport();
    showToast("Student report refreshed.");
  } catch (error) {
    showToast(error.message);
  }
});

exportButton.addEventListener("click", () => {
  const params = new URLSearchParams();

  if (reportSectionSelect.value) {
    params.set("sectionId", reportSectionSelect.value);
  }

  if (reportSubjectSelect.value) {
    params.set("subjectId", reportSubjectSelect.value);
  }

  if (dateFromInput.value) {
    params.set("dateFrom", dateFromInput.value);
  }

  if (dateToInput.value) {
    params.set("dateTo", dateToInput.value);
  }

  window.location.href = `/api/reports/export${params.toString() ? `?${params}` : ""}`;
});

async function bootstrap() {
  setAuthMode("teacher");
  setIdentityText();

  if (!state.authToken || !state.authRole) {
    leaveApp();
    return;
  }

  try {
    if (state.authRole === "admin") {
      const session = await safeApiFetch("/api/admin/me");
      state.currentAdmin = session.admin;
      state.currentStudent = null;
      setIdentityText();
      enterApp();
      setMainView("admin");
      await initializeAppData();
      return;
    }

    if (state.authRole === "student") {
      const session = await safeApiFetch("/api/auth/me");
      state.currentStudent = session.student;
      state.currentAdmin = null;
      setIdentityText();
      enterApp();
      setMainView("student");
      await initializeAppData();
      return;
    }
  } catch (_error) {
    state.authToken = "";
    state.authRole = "";
    state.currentStudent = null;
    state.currentAdmin = null;
    localStorage.removeItem("attendanceAuthToken");
    localStorage.removeItem("attendanceAuthRole");
  }

  leaveApp();
}

bootstrap();
