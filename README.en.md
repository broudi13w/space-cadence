# Space Cadence · 1.1.7

[Русский](README.md) · **English**

Space Cadence is a workspace for one-to-one tutoring. It covers the day-to-day workflow from booking a lesson to reviewing homework and recording what to do next. Tutors manage lessons and attendance, students work through assignments, and parents follow lessons and receive feedback.

[Open the demo](https://broudi13w.github.io/space-cadence/) · [Release 1.1.7](https://github.com/broudi13w/space-cadence/releases/tag/v1.1.7)

## Student profile in 1.1.7

Open **Students → Maria Volkova (Мария Волкова)** in the tutor demo, or use **Профиль ученика** beside the selected student in Schedule. On a phone, open the menu with **•••**.

The summary shows the next lesson, attendance for the last 30 days, submitted homework and the remaining lesson balance. Unmarked lessons have their own count. In the full history, filter by attendance and, when there are multiple months, by month. Use the shortcuts to review homework, record a payment or check which parents are linked. The demo uses sample data and resets when reloaded.

## Dashboard guide

The light navigation bar stays available in the profile. Jump directly to the schedule, overview, assignments or payments. On mobile, tap ••• for sections, profile and notifications. Chat is available to tutors and students.

| Section | What you can do |
| --- | --- |
| **Students** | Search by name. Select a card for lesson history, assignment statuses, prepaid lessons and linked parent names. Each card shows a photo or initials, attendance over 30 days, homework counts and remaining lessons. Open the learner’s schedule, homework or chat directly. |
| **Schedule** | Book a lesson, check booked dates, and view the week across students. Parents can confirm attendance, report an absence, or request a reschedule. Tutors record actual attendance in lesson history. |
| **Overview** | See the next lesson, homework status, and remaining prepaid lessons. Tutors can also see reschedule requests, work awaiting review, and a 30-day attendance summary. |
| **Homework** | Assign work, open a submitted photo, and accept the work or request a revision with feedback. Students can resubmit. Parents can see the status. |
| **Chat** | Discuss lessons in a private tutor–student conversation. Students can submit a homework photo, and tutors can open the review from its message card. |
| **Lesson summaries** | Once attendance is recorded, add what was covered and what to check next. The tutor and linked parent can view the summary and the separate parent comment. |
| **Lesson payments** | Tutors record the date, amount in rubles and lesson count in a student profile. Lessons are added to the balance. Parents can view the ledger under Payments. With one or fewer lessons left, students and parents see a renewal reminder and transfer details. Payment takes place outside the site. |
| **Profile** | Use the top bar to open personal details or sign out in the server edition. Preview your photo and name before saving. On mobile the preview sits above the form. Tutors can also enter their subject and transfer details, such as a phone number for Russia’s Faster Payments System or a bank card number. The demo uses a sample bank. |
| **Notifications** | Follow updates on lessons, homework reviews, and package renewals. |

## Try a complete workflow

1. Open the demo, select «Перейти в кабинет» (Open dashboard), and switch to the **student** role.
2. Open «Чат» (Chat), select «Сдать домашку» (Submit homework), and attach a sample photo to «Дроби» (Fractions).
3. In the same browser tab, switch to **tutor**, open Maria Volkova’s chat, and open the review from the submission card.
4. Switch to **parent** and open «Домашние задания» (Homework) to check the assignment status.

The demo requires no registration, uses sample data, and resets when you reload. The demo interface is in Russian.

## Technology and project structure

| Layer | Technology and purpose |
| --- | --- |
| Frontend | HTML, CSS, and JavaScript for the dashboard pages and browser workflows. |
| Backend | Python, FastAPI, and Uvicorn for the dashboard API, accounts, and invitations in the local server build. |
| Storage | SQLite for accounts, schedules, messages, submissions, and lesson summaries in server mode. |
| Telegram | aiogram for the bot and Telegram Mini App notifications. |
| Testing | Python unittest and Playwright for API, role-based access, and browser workflows. |
| Hosting | GitHub Pages serves the public demo from the website files. |

The public repository contains the static website, font licenses and documentation. Releases are published manually after testing. The server, private keys and database stay outside this repository.

## Roadmap

- **Pilot access.** Deploy the backend with individual accounts, invitations, and a shared database. Test the complete workflow across devices.
- **Telegram Mini App.** Test real account access and delivery of lesson, message, and homework notifications.
- **Payment tracking.** Extend the bank list and validate the lesson package renewal workflow with tutors and parents.
- **Student progress.** Add a parent view showing changes in attendance and completed assignments over time.

## Local setup and feedback

Open `tutor-app/welcome.html` to preview the demo locally. The developer guide (`tutor-app/README.md`) contains server setup and test commands.

When reporting a problem, include the role, section, steps, and expected result. When proposing a feature, describe the tutoring workflow you would like to simplify.
