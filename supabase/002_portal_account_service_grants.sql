-- Required for the server-only portal account provisioner.
-- Apply after 001_elvarin_os.sql on new databases. Idempotent.
GRANT SELECT, INSERT ON public.ea_profiles, public.ea_student_links TO service_role;
GRANT SELECT (id, status, class_name) ON public.students TO service_role;
GRANT SELECT (id, name) ON public.ea_batches TO service_role;
GRANT INSERT ON public.ea_teacher_classes TO service_role;
NOTIFY pgrst, 'reload schema';
