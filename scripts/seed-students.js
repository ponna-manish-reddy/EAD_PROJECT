const mongoose = require("mongoose");

const Section = require("../src/models/Section");
const Student = require("../src/models/Student");

const MONGODB_URI =
  process.env.MONGODB_URI ||
  "mongodb://127.0.0.1:27017/student_attendance_tracker";
const ROLL_NUMBER_PREFIX = "160124737";
const START_NUMBER = 1;
const END_NUMBER = 206;

function padRollSuffix(number) {
  return String(number).padStart(3, "0");
}

function getSectionConfig(number) {
  if (number >= 1 && number <= 69) {
    return { name: "IT-1", code: "IT-1" };
  }

  if (number >= 70 && number <= 140) {
    return { name: "IT-2", code: "IT-2" };
  }

  return { name: "IT-3", code: "IT-3" };
}

async function seedStudents() {
  await mongoose.connect(MONGODB_URI);

  let createdCount = 0;
  let updatedCount = 0;

  for (let index = START_NUMBER; index <= END_NUMBER; index += 1) {
    const suffix = padRollSuffix(index);
    const rollNumber = `${ROLL_NUMBER_PREFIX}${suffix}`;
    const sectionConfig = getSectionConfig(index);

    let section = await Section.findOne({
      $or: [{ code: sectionConfig.code }, { name: sectionConfig.name }]
    });

    if (!section) {
      section = await Section.create(sectionConfig);
    } else {
      section.name = sectionConfig.name;
      section.code = sectionConfig.code;
      await section.save();
    }

    const exists = await Student.findOne({ rollNumber });

    if (exists) {
      exists.section = section._id;
      if (!exists.name || exists.name.startsWith("Student ")) {
        exists.name = `Student ${suffix}`;
      }
      await exists.save();
      updatedCount += 1;
      continue;
    }

    await Student.create({
      name: `Student ${suffix}`,
      rollNumber,
      section: section._id
    });

    createdCount += 1;
  }

  console.log(
    `Seed complete. Created ${createdCount} students and updated ${updatedCount} students.`
  );
}

seedStudents()
  .catch((error) => {
    console.error("Failed to seed students:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
