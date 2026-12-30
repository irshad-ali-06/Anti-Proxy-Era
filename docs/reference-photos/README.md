# Demo Reference Photos

Place your 5 local test photos in this folder to run end-to-end classroom recognition demos:

1. **`student-1-rohan.png`** — Male portrait (navy polo) for Student Portal face enrollment
2. **`student-2-ananya.png`** — Female portrait (maroon top) for Student Portal face enrollment
3. **`student-3-vikram.png`** — Male portrait with glasses (olive shirt) for Student Portal face enrollment
4. **`classroom-4-students.png`** — 4-student classroom shot (3 enrolled + 1 unenrolled student in grey hoodie)
5. **`classroom-2-students.png`** — 2-student classroom shot (partial attendance + Medical/Fest override test)

## Recommended Test Workflow

1. Enroll **Rohan**, **Ananya**, and **Vikram** individually from **Student Portal** (`/student`) using photos 1–3.
2. Create a subject in **Teacher Portal** (`/teacher`) and have all 3 students join using its 6-character Join Code.
3. Upload **`classroom-4-students.png`** on **Take Attendance** to verify the 3 enrolled students match and the 4th unenrolled student is ignored.
4. Upload **`classroom-2-students.png`** in a second session to verify partial matching, then apply a `Manual`, `Medical`, or `Fest` override before saving.
5. Open **View Report** to verify live percentage updates, Excel `.xlsx` export, and WhatsApp summary preview.

> Raw photos uploaded to Anti Proxy Era are processed strictly in memory and are never saved permanently on disk or in Supabase Storage.
