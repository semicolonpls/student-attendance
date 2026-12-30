# RollCall — Student Attendance App

A clean, zero-dependency student attendance web app built with HTML, CSS, and vanilla JavaScript. Everything runs locally in your browser with automatic `localStorage` persistence—no installation or server required.

## How to Open

Simply double-click **`index.html`** to launch the app in any modern browser (Chrome, Edge, Firefox, Safari).

## Demo Login Accounts

- **Teacher:** `teacher@school.edu` / `teacher123`
- **Admin:** `admin@school.edu` / `admin123`

You can also create new local accounts from the **Create account** tab on the login page.

## Features

1. **Login Page**
   - Sign in or create a local account
   - Show/hide password toggle and inline validation
   - One-click demo account fill buttons
   - Session persistence ("Keep me signed in") and Sign out
2. **Record Attendance**
   - Select any class and date (with previous/next day and Today shortcuts)
   - Mark students as **Present**, **Absent**, **Late**, or **Excused**, plus optional notes
   - Bulk quick actions: **Mark all present**, **Mark all absent**, **Clear**
   - Live counters and unsaved-changes indicator
   - Add new classes or add/remove students
   - Re-open and edit previously saved sessions
3. **View Attendance**
   - KPI summary cards (Attendance rate, recorded entries, absences, students below 80%)
   - Filter by class, date range, status, or student search
   - Three views: **Daily records**, **Student summary** (click any student for full history), and **Attendance matrix**
   - Export filtered records to **CSV** and print-friendly layout

## Data Storage & Security Note

All accounts, classes, students, and attendance records are stored locally in your browser's `localStorage` for demonstration purposes. Passwords use a lightweight client-side hash; for production multi-user deployment, back this UI with a server and proper database/authentication.
