# Student Attendance Tracker

A simple full-stack attendance system for teachers and administrators to:

- mark daily attendance
- store attendance records in MongoDB
- calculate attendance percentage automatically
- view reports
- export report data as CSV

## Tech Stack

- HTML
- CSS
- JavaScript
- Node.js with Express
- MongoDB with Mongoose

## SDGs

- SDG 4: Quality Education
- SDG 9: Industry, Innovation and Infrastructure

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` values into your environment if needed:

   - `PORT=5000`
   - `MONGODB_URI=mongodb://127.0.0.1:27017/student_attendance_tracker`

3. Start MongoDB locally.

4. Run the app:

   ```bash
   npm start
   ```

5. Open `http://localhost:5000`

## Features

- Add students
- Mark attendance as present or absent
- View attendance summary with percentages
- Filter reports by date range
- Export summary data as CSV
