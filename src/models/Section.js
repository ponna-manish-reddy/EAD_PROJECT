const mongoose = require("mongoose");

const sectionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      unique: true
    },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true
    },
    subjects: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Subject"
      }
    ]
  },
  {
    timestamps: true
  }
);

sectionSchema.pre("save", function normalizeSubjects(next) {
  if (Array.isArray(this.subjects)) {
    const uniqueIds = [...new Set(this.subjects.map((subject) => String(subject)))];
    this.subjects = uniqueIds;
  }

  next();
});

module.exports = mongoose.model("Section", sectionSchema);
