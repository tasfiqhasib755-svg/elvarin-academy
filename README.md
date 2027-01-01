# ELVARIN OS · Academy Management

Minimal public website and role-based academy management software. Built with Next.js App Router, React, TypeScript and Supabase. The original ELVARIN image assets and legacy admin routes are retained.

## Working Copy (iPhone/iPad) — আপডেট করার নিয়ম

1. প্রথমে Working Copy-তে বর্তমান GitHub repository clone/open করুন; Pull করে সর্বশেষ main branch নিন। আপনার স্থানীয় পরিবর্তন থাকলে backup/commit করুন।
2. ELVARIN_OS_WorkingCopy.zip ফাইলটি Files অ্যাপে Extract করুন। ZIP-এর ভেতরেই repository root-এর সব source file আছে (আলাদা project folder বা node_modules নেই)।
3. Extract করা ফোল্ডারের ভেতরের সব ফাইল ও ফোল্ডার বিদ্যমান repository-এর root-এ copy/import করুন। Existing files replace করতে সম্মতি দিন। পুরোনো .git metadata মুছবেন না। Hidden .gitignore, .env.example রাখুন।
4. Working Copy-তে Changes দেখুন। README, app, components, lib, supabase, public, package.json/lock যাচাই করুন। সব প্রয়োজনীয় changed/new files stage করে commit করুন, যেমন: ELVARIN OS: compact portal and admin studio.
5. Push করুন। GitHub/Vercel deployment pipeline আগে থেকে configured থাকলে পুনরায় build হবে।
6. নতুন database schema দরকার হলে deployment-এর আগে নিচের Supabase setup সম্পন্ন করুন। শুধু GitHub push করলেই database migration হয় না। Existing production data থাকলে প্রথমে backup/staging-এ পরীক্ষা করুন।

## Run locally

Requires Node.js 20+ (current LTS recommended), npm, and a Supabase project for real data.

    npm ci
    npm run dev

Open http://localhost:3000. Run npm run build for the production build and npm start to serve it.

### Demo mode
If public Supabase URL or anon key is missing, the app explicitly shows DEMO MODE and uses browser-local sample records. No credentials needed: open the admin or user portal demo. Changes persist per browser profile; they are NOT shared, secure accounts, or real data. Do not enter real students' information or payments. Clear the site's storage to reset sample records.

### Live setup (Supabase)
1. Back up the original database; test the migration on a separate/staging project first. The SQL retains existing students and attendance rows and adds columns. It requires UUID primary keys and attendance.student_id referencing the student UUID. It creates unique indexes for student codes and attendance (student, date). Resolve any duplicates or incompatible legacy types first. **It replaces RLS policies on the managed tables** and the legacy attendance status check; confirm this is appropriate before applying. Other tables are not modified.
2. Supabase Dashboard → SQL Editor → execute the complete supabase/001_elvarin_os.sql in a single migration. This does not create login passwords. The first admin is bootstrapped manually:
   - Authentication → Users → Add user; use a real email, strong password and appropriate confirmation.
   - Copy that user's UUID; replace the example UUID in this SQL and execute it as the project owner:

    insert into public.ea_profiles(user_id,display_name,role)
    values ('REPLACE-WITH-AUTH-USER-UUID', 'Administrator', 'admin')
    on conflict(user_id) do update set role='admin';

   Existing legacy admin accounts must be assigned an ea_profiles admin role before first login. Existing is_admin function is not modified or trusted by the new code.
3. Set your project URL and **anon/public key** in .env.local (copy .env.example) and in deployment environment variables. Never use or commit a service-role key, password, or real student data.
4. Rebuild/redeploy. No Demo Mode warning should appear. Log in with your new administrator account.
5. Admin → Access & settings: for each teacher/student/guardian, create a real account in Supabase Authentication first; add their user UUID and role. Assign teacher classes or link student/guardian accounts to the appropriate student records. Only assigned records will appear. No public self-signup is provided.
6. Publish verified courses and correct institutional contact via Website Studio. Public pages do not claim unverified facilities/results. Notice publishing is an independent action in the Notices module.

## Main usage
- Public home: compact E logo with seven ELVARIN values. No filler blocks or decorative images. Retained image assets are available for future use.
- Public: /courses, /admissions, /notices, /portal. Submit a short application, then Admin → Applications → Approve. Approval atomically creates a student record in live mode; no application details are publicly readable.
- Admin: /admin, /admin/dashboard, /admin/students, /admin/admissions, /admin/teachers, /admin/batches, /admin/attendance, /admin/attendance/report, /admin/exams, /admin/homework, /admin/routines, /admin/fees, /admin/notices, /admin/studio, /admin/settings.
- Website Studio: change logo/name, preset theme, values, contact, admission access, course data, nav labels, order and visibility; add/edit/remove custom text pages. Review the actual public renderer using desktop/mobile preview. Save draft to keep it private; Publish atomically updates the public version. Versions retain earlier public configurations; restore to draft then republish. Logo upload supports small PNG/JPEG/WebP images. Notice content is managed separately.
- Admin can archive student/teacher records, mark attendance and generate monthly CSV/print reports, enter exam marks, manage homework, routine and manual fee invoices; record/reverse actual payments only after confirming them independently.
- Teacher can access assigned classes, mark attendance, manage class exams/results/homework. Student/guardian can read only linked pupil records. Admin access is backed by Supabase RLS, not just hidden buttons.
- Presence rate counts present + late as attended, divided by recorded days. Unmarked days are excluded. Fee summaries refer to all currently loaded fee records, not monthly accounting totals.
- PWA manifest/icons are provided for supported installation/standalone browser use. Offline live record synchronization is not implemented.

## Production checklist / boundaries
- Apply the SQL migration and bootstrap roles before production launch; test permissions with separate real accounts in staging before storing personal data. SQL includes basic per-phone application throttling only; add server-side bot protection and IP-based rate limits before advertising public admissions.
- Review legacy data, third-party policies/grants and retention/consent requirements. Schedule Supabase backups and protect admin accounts. Configure email confirmation/recovery within Supabase.
- Portal access is assigned by administrators, not automatically created on approval. There is no real payment gateway, SMS sender or bulk mail, automatic account invitation, online test engine or automated PDF certificate generation. The fees module records manual transactions. CSV files can be opened in Excel.
- Public navigation and key admission labels can be Bengali or English; admin and most operational labels are currently English. All core operations use database data when configured, not demo placeholders.
- UI is responsive and focused on everyday administration; custom pages support plain text, not arbitrary executable HTML. The code and original images are included; deployed database rows, environment secrets, dependencies and .git metadata are deliberately excluded.

## Private setup link reliability update

- Create or reissue a portal account in Admin → Access & settings. Copy the ELVARIN setup link (not a direct Supabase verification URL). The private credential is in the URL fragment, and the recipient must explicitly press Verify setup link. A normal HTTP link-preview request cannot consume the fragment.
- If the messaging app strips the fragment or the link does not open, share the displayed private setup code only with the verified recipient; they enter it and their login email at https://elvarin-academy.vercel.app/portal/setup. Link and code are the same one-time recovery credential, not two independent attempts. If used/expired, reissue access. Previously issued direct Supabase links should be replaced.
- Account setup uses a separate, tab-scoped authentication session; normal portal/admin login is not replaced. The recipient should complete setup on their own device and sign in using their chosen password.
- Incomplete account creation form fields are restored for up to 30 minutes within the same browser tab (subject to browser storage availability). This does not persist the verification checkbox, passwords or generated credentials. Sign-out and successful creation clear drafts. Close the tab when finished on a shared device.
- Email is not automatically sent by this change. For automatic email delivery, separately configure a production SMTP provider and an explicit delivery workflow. Do not put credentials in source control.
- On a new database, after the original SQL migration, also run the optional service-account grants migration in supabase/002_portal_account_service_grants.sql. These grants are for the server role only; user-facing RLS remains unchanged.
