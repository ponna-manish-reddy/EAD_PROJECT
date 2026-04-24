const mongoose = require("mongoose");

require("../src/models/Section");
const Student = require("../src/models/Student");

const MONGODB_URI =
  process.env.MONGODB_URI ||
  "mongodb://127.0.0.1:27017/student_attendance_tracker";
const rollNumbers = [
  "160124737069",
  "160124737070",
  "160124737140",
  "160124737141"
];

async function run() {
  await mongoose.connect(MONGODB_URI);

  const students = await Student.find({ rollNumber: { $in: rollNumbers } })
    .populate("section")
    .sort({ rollNumber: 1 });

  console.log(
    JSON.stringify(
      students.map((student) => ({
        rollNumber: student.rollNumber,
        section: student.section?.name || null
      })),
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
