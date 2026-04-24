const crypto = require("crypto");
const express = require("express");
const mongoose = require("mongoose");
const path = require("path");

const Student = require("./src/models/Student");
const Section = require("./src/models/Section");
const Subject = require("./src/models/Subject");
const Attendance = require("./src/models/Attendance");
const User = require("./src/models/User");

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI =
  process.env.MONGODB_URI ||
  "mongodb://127.0.0.1:27017/student_attendance_tracker";
const DB_RETRY_DELAY_MS = 5000;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const adminSessions = new Set();

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

mongoose.connection.on("connected", () => {
  console.log("MongoDB connected.");
});

mongoose.connection.on("disconnected", () => {
  console.log("MongoDB disconnected. Retrying in the background...");
});

function normalizeDate(value) {
  const date = value ? new Date(value) : new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function createSessionToken() {
  return crypto.randomBytes(32).toString("hex");
}

function asyncHandler(handler) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function buildDateFilter(query) {
  const filter = {};

  if (query.dateFrom) {
    filter.$gte = normalizeDate(query.dateFrom);
  }

  if (query.dateTo) {
    filter.$lte = normalizeDate(query.dateTo);
  }

  return filter;
}

function buildAttendanceRow(student, recordMap, totalSessions) {
  const presentCount = recordMap.get(String(student._id)) || 0;
  const percentage = totalSessions === 0 ? 0 : (presentCount / totalSessions) * 100;

  return {
    id: student._id,
    name: student.name,
    rollNumber: student.rollNumber,
    section: student.section?.name || "",
    presentCount,
    totalSessions,
    percentage: Number(percentage.toFixed(2))
  };
}

async function countSessions(attendanceQuery) {
  const sessions = await Attendance.aggregate([
    { $match: attendanceQuery },
    {
      $group: {
        _id: {
          subject: "$subject",
          date: "$date"
        }
      }
    }
  ]);

  return sessions.length;
}

async function getStudentsBySection(sectionId) {
  const filter = sectionId ? { section: sectionId } : {};
  return Student.find(filter).populate("section").sort({ rollNumber: 1, name: 1 });
}

async function getSections() {
  return Section.find().populate("subjects").sort({ name: 1 });
}

async function authMiddleware(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: "Login required." });
  }

  const user = await User.findOne({ sessionToken: token })
    .populate({
      path: "student",
      populate: {
        path: "section"
      }
    });

  if (!user) {
    return res.status(401).json({ message: "Session expired. Please log in again." });
  }

  req.user = user;
  next();
}

function adminMiddleware(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token || !adminSessions.has(token)) {
    return res.status(401).json({ message: "Teacher login required." });
  }

  req.adminToken = token;
  next();
}

app.get("/api/health", asyncHandler(async (_req, res) => {
  res.json({
    ok: true,
    database:
      mongoose.connection.readyState === 1 ? "connected" : "disconnected"
  });
}));

app.get("/api/sections", asyncHandler(async (_req, res) => {
  const sections = await getSections();
  res.json(sections);
}));

app.post("/api/sections", adminMiddleware, asyncHandler(async (req, res) => {
  const { name, code } = req.body;

  if (!name || !code) {
    return res.status(400).json({ message: "Section name and code are required." });
  }

  const section = await Section.create({
    name: String(name).trim(),
    code: String(code).trim().toUpperCase()
  });

  const savedSection = await Section.findById(section._id).populate("subjects");
  res.status(201).json(savedSection);
}));

app.patch("/api/sections/:sectionId/subjects", adminMiddleware, asyncHandler(async (req, res) => {
  const { sectionId } = req.params;
  const { subjectIds } = req.body;

  if (!Array.isArray(subjectIds)) {
    return res.status(400).json({ message: "Subject list is required." });
  }

  const section = await Section.findById(sectionId);

  if (!section) {
    return res.status(404).json({ message: "Section not found." });
  }

  const subjects = await Subject.find({ _id: { $in: subjectIds } });

  if (subjects.length !== subjectIds.length) {
    return res.status(400).json({ message: "One or more selected subjects were not found." });
  }

  section.subjects = subjectIds;
  await section.save();

  const updatedSection = await Section.findById(section._id).populate("subjects");
  res.json({
    message: "Section subjects updated successfully.",
    section: updatedSection
  });
}));

app.get("/api/students", asyncHandler(async (req, res) => {
  const students = await getStudentsBySection(req.query.sectionId);
  res.json(students);
}));

app.post("/api/students", adminMiddleware, asyncHandler(async (req, res) => {
  const { name, rollNumber, sectionId } = req.body;

  if (!name || !rollNumber || !sectionId) {
    return res.status(400).json({ message: "Name, roll number, and section are required." });
  }

  const section = await Section.findById(sectionId);

  if (!section) {
    return res.status(404).json({ message: "Section not found." });
  }

  const normalizedRollNumber = String(rollNumber).trim().toUpperCase();
  const normalizedName = String(name).trim();
  const existingStudent = await Student.findOne({ rollNumber: normalizedRollNumber });

  if (existingStudent) {
    existingStudent.name = normalizedName;
    existingStudent.section = section._id;
    await existingStudent.save();

    const updatedStudent = await Student.findById(existingStudent._id).populate("section");
    return res.json({
      message: "Student updated successfully.",
      student: updatedStudent
    });
  }

  const student = await Student.create({
    name: normalizedName,
    rollNumber: normalizedRollNumber,
    section: section._id
  });

  const savedStudent = await Student.findById(student._id).populate("section");
  res.status(201).json({
    message: "Student added successfully.",
    student: savedStudent
  });
}));

app.get("/api/subjects", asyncHandler(async (_req, res) => {
  const subjects = await Subject.find().sort({ name: 1 });
  res.json(subjects);
}));

app.post("/api/subjects", adminMiddleware, asyncHandler(async (req, res) => {
  const { name } = req.body;

  if (!name) {
    return res.status(400).json({ message: "Subject name is required." });
  }

  const subject = await Subject.create({
    name: String(name).trim()
  });

  res.status(201).json(subject);
}));

app.post("/api/attendance", adminMiddleware, asyncHandler(async (req, res) => {
  const { date, subjectId, sectionId, records } = req.body;

  if (!subjectId) {
    return res.status(400).json({ message: "Please choose a subject first." });
  }

  if (!sectionId) {
    return res.status(400).json({ message: "Please choose a section first." });
  }

  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ message: "At least one attendance record is required." });
  }

  const normalizedDate = normalizeDate(date);
  const submittedStudentIds = records.map((record) => record.studentId);
  const [students, subject, section] = await Promise.all([
    Student.find({ _id: { $in: submittedStudentIds }, section: sectionId }),
    Subject.findById(subjectId),
    Section.findById(sectionId).populate("subjects")
  ]);

  if (!subject) {
    return res.status(404).json({ message: "Subject not found." });
  }

  if (!section) {
    return res.status(404).json({ message: "Section not found." });
  }

  const sectionHasSubject = section.subjects.some(
    (assignedSubject) => String(assignedSubject._id) === String(subjectId)
  );

  if (!sectionHasSubject) {
    return res.status(400).json({ message: "This subject is not assigned to the selected section." });
  }

  if (students.length !== submittedStudentIds.length) {
    return res.status(400).json({ message: "One or more students were not found in this section." });
  }

  const bulkOperations = records.map((record) => ({
    updateOne: {
      filter: {
        student: record.studentId,
        subject: subjectId,
        date: normalizedDate
      },
      update: {
        $set: {
          status: record.status === "absent" ? "absent" : "present"
        }
      },
      upsert: true
    }
  }));

  await Attendance.bulkWrite(bulkOperations);

  res.json({ message: `Attendance saved for ${subject.name} - ${section.name}.` });
}));

app.get("/api/reports/summary", asyncHandler(async (req, res) => {
  const dateFilter = buildDateFilter(req.query);
  const subjectId = req.query.subjectId;
  const sectionId = req.query.sectionId;
  const students = await getStudentsBySection(sectionId);
  const studentIds = students.map((student) => student._id);
  const attendanceQuery = {};

  if (Object.keys(dateFilter).length) {
    attendanceQuery.date = dateFilter;
  }

  if (subjectId) {
    attendanceQuery.subject = new mongoose.Types.ObjectId(subjectId);
  }

  if (studentIds.length > 0) {
    attendanceQuery.student = { $in: studentIds };
  } else if (sectionId) {
    attendanceQuery.student = { $in: [] };
  }

  const [subjects, section, totalSessions, presentCounts] = await Promise.all([
    subjectId ? Subject.find({ _id: subjectId }) : Subject.find().sort({ name: 1 }),
    sectionId ? Section.findById(sectionId) : null,
    countSessions(attendanceQuery),
    Attendance.aggregate([
      {
        $match: {
          ...attendanceQuery,
          status: "present"
        }
      },
      {
        $group: {
          _id: "$student",
          presentCount: { $sum: 1 }
        }
      }
    ])
  ]);

  const recordMap = new Map(
    presentCounts.map((item) => [String(item._id), item.presentCount])
  );
  const summary = students.map((student) =>
    buildAttendanceRow(student, recordMap, totalSessions)
  );

  res.json({
    totalSessions,
    studentCount: students.length,
    subjectLabel: subjects.length === 1 ? subjects[0].name : "All Subjects",
    sectionLabel: section ? section.name : "All Sections",
    summary
  });
}));

app.get("/api/reports/export", asyncHandler(async (req, res) => {
  const dateFilter = buildDateFilter(req.query);
  const subjectId = req.query.subjectId;
  const sectionId = req.query.sectionId;
  const students = await getStudentsBySection(sectionId);
  const studentIds = students.map((student) => student._id);
  const attendanceQuery = {};

  if (Object.keys(dateFilter).length) {
    attendanceQuery.date = dateFilter;
  }

  if (subjectId) {
    attendanceQuery.subject = new mongoose.Types.ObjectId(subjectId);
  }

  if (studentIds.length > 0) {
    attendanceQuery.student = { $in: studentIds };
  } else if (sectionId) {
    attendanceQuery.student = { $in: [] };
  }

  const [totalSessions, presentCounts, subject, section] = await Promise.all([
    countSessions(attendanceQuery),
    Attendance.aggregate([
      {
        $match: {
          ...attendanceQuery,
          status: "present"
        }
      },
      {
        $group: {
          _id: "$student",
          presentCount: { $sum: 1 }
        }
      }
    ]),
    subjectId ? Subject.findById(subjectId) : null,
    sectionId ? Section.findById(sectionId) : null
  ]);

  const recordMap = new Map(
    presentCounts.map((item) => [String(item._id), item.presentCount])
  );
  const rows = students.map((student) =>
    buildAttendanceRow(student, recordMap, totalSessions)
  );
  const subjectLabel = subject ? subject.name : "All Subjects";
  const sectionLabel = section ? section.name : "All Sections";
  const csvLines = [
    ["Section", "Subject", "Name", "Roll Number", "Present Days", "Total Sessions", "Attendance %"].join(","),
    ...rows.map((row) =>
      [
        `"${sectionLabel.replace(/"/g, '""')}"`,
        `"${subjectLabel.replace(/"/g, '""')}"`,
        `"${row.name.replace(/"/g, '""')}"`,
        row.rollNumber,
        row.presentCount,
        row.totalSessions,
        row.percentage
      ].join(",")
    )
  ];

  res.setHeader("Content-Type", "text/csv");
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="attendance-report.csv"'
  );
  res.send(csvLines.join("\n"));
}));

app.post("/api/auth/register", asyncHandler(async (req, res) => {
  const { rollNumber, password } = req.body;

  if (!rollNumber || !password) {
    return res.status(400).json({ message: "Roll number and password are required." });
  }

  const normalizedRollNumber = String(rollNumber).trim().toUpperCase();
  const student = await Student.findOne({ rollNumber: normalizedRollNumber }).populate("section");

  if (!student) {
    return res.status(403).json({
      message: "This roll number is not registered by the college yet."
    });
  }

  const existingUser = await User.findOne({ rollNumber: normalizedRollNumber });

  if (existingUser) {
    return res.status(409).json({ message: "An account already exists for this roll number." });
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const passwordHash = hashPassword(password, salt);
  const sessionToken = createSessionToken();

  const user = await User.create({
    student: student._id,
    rollNumber: normalizedRollNumber,
    passwordHash,
    passwordSalt: salt,
    sessionToken
  });

  res.status(201).json({
    token: user.sessionToken,
    student: {
      id: student._id,
      name: student.name,
      rollNumber: student.rollNumber,
      section: student.section?.name || ""
    }
  });
}));

app.post("/api/admin/login", asyncHandler(async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ message: "Username and password are required." });
  }

  if (username !== ADMIN_USERNAME || password !== ADMIN_PASSWORD) {
    return res.status(401).json({ message: "Invalid teacher credentials." });
  }

  const token = createSessionToken();
  adminSessions.add(token);

  res.json({
    token,
    admin: {
      username: ADMIN_USERNAME
    }
  });
}));

app.get("/api/admin/me", adminMiddleware, asyncHandler(async (_req, res) => {
  res.json({
    admin: {
      username: ADMIN_USERNAME
    }
  });
}));

app.post("/api/admin/logout", adminMiddleware, asyncHandler(async (req, res) => {
  adminSessions.delete(req.adminToken);
  res.json({ message: "Teacher logged out successfully." });
}));

app.post("/api/auth/login", asyncHandler(async (req, res) => {
  const { rollNumber, password } = req.body;

  if (!rollNumber || !password) {
    return res.status(400).json({ message: "Roll number and password are required." });
  }

  const normalizedRollNumber = String(rollNumber).trim().toUpperCase();
  const user = await User.findOne({ rollNumber: normalizedRollNumber }).populate({
    path: "student",
    populate: {
      path: "section"
    }
  });

  if (!user) {
    return res.status(401).json({ message: "Invalid roll number or password." });
  }

  const passwordHash = hashPassword(password, user.passwordSalt);

  if (passwordHash !== user.passwordHash) {
    return res.status(401).json({ message: "Invalid roll number or password." });
  }

  user.sessionToken = createSessionToken();
  await user.save();

  res.json({
    token: user.sessionToken,
    student: {
      id: user.student._id,
      name: user.student.name,
      rollNumber: user.student.rollNumber,
      section: user.student.section?.name || ""
    }
  });
}));

app.get("/api/auth/me", authMiddleware, asyncHandler(async (req, res) => {
  res.json({
    student: {
      id: req.user.student._id,
      name: req.user.student.name,
      rollNumber: req.user.student.rollNumber,
      section: req.user.student.section?.name || ""
    }
  });
}));

app.post("/api/auth/logout", authMiddleware, asyncHandler(async (req, res) => {
  req.user.sessionToken = null;
  await req.user.save();
  res.json({ message: "Logged out successfully." });
}));

app.get("/api/student/reports/summary", authMiddleware, asyncHandler(async (req, res) => {
  const dateFilter = buildDateFilter(req.query);
  const match = {
    student: req.user.student._id
  };

  if (Object.keys(dateFilter).length) {
    match.date = dateFilter;
  }

  const [subjects, sessionsBySubject, presentBySubject] = await Promise.all([
    Subject.find().sort({ name: 1 }),
    Attendance.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$subject",
          totalSessions: { $sum: 1 }
        }
      }
    ]),
    Attendance.aggregate([
      {
        $match: {
          ...match,
          status: "present"
        }
      },
      {
        $group: {
          _id: "$subject",
          presentCount: { $sum: 1 }
        }
      }
    ])
  ]);

  const sessionsMap = new Map(
    sessionsBySubject.map((item) => [String(item._id), item.totalSessions])
  );
  const presentMap = new Map(
    presentBySubject.map((item) => [String(item._id), item.presentCount])
  );
  const summary = subjects.map((subject) => {
    const totalSessions = sessionsMap.get(String(subject._id)) || 0;
    const presentCount = presentMap.get(String(subject._id)) || 0;
    const percentage =
      totalSessions === 0 ? 0 : Number(((presentCount / totalSessions) * 100).toFixed(2));

    return {
      id: subject._id,
      name: subject.name,
      presentCount,
      totalSessions,
      percentage
    };
  });

  res.json({
    student: {
      name: req.user.student.name,
      rollNumber: req.user.student.rollNumber,
      section: req.user.student.section?.name || ""
    },
    summary
  });
}));

app.use((err, _req, res, _next) => {
  if (err?.code === 11000) {
    return res.status(409).json({ message: "This record already exists." });
  }

  if (err?.name === "MongooseServerSelectionError") {
    return res.status(503).json({
      message: "MongoDB is not connected yet. Start MongoDB and try again."
    });
  }

  if (err?.name === "CastError") {
    return res.status(400).json({ message: "Invalid request data." });
  }

  res.status(500).json({
    message: err.message || "Something went wrong on the server."
  });
});

let isRetryScheduled = false;

async function connectToDatabase() {
  try {
    await mongoose.connect(MONGODB_URI);
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);

    if (!isRetryScheduled) {
      isRetryScheduled = true;
      setTimeout(() => {
        isRetryScheduled = false;
        connectToDatabase().catch(() => {});
      }, DB_RETRY_DELAY_MS);
    }
  }
}

app.listen(PORT, () => {
  console.log(`Attendance tracker running on http://localhost:${PORT}`);
  connectToDatabase().catch(() => {});
});
