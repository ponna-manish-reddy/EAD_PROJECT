const mongoose = require("mongoose");

require("../src/models/Section");
const Student = require("../src/models/Student");
const User = require("../src/models/User");

const MONGODB_URI =
  process.env.MONGODB_URI ||
  "mongodb://127.0.0.1:27017/student_attendance_tracker";
const rollNumber = process.argv[2];

async function run() {
  if (!rollNumber) {
    throw new Error("Pass a roll number, for example: node scripts/check-account.js 160124737141");
  }

  await mongoose.connect(MONGODB_URI);

  const [student, user] = await Promise.all([
    Student.findOne({ rollNumber }).populate("section"),
    User.findOne({ rollNumber })
  ]);

  console.log(
    JSON.stringify(
      {
        rollNumber,
        studentExists: Boolean(student),
        studentName: student?.name || null,
        section: student?.section?.name || null,
        userExists: Boolean(user)
      },
      null,
      2
    )
  );
}

run()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
