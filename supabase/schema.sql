-- ============================================================================
-- Anti Proxy Era — Clean 5-Table Supabase Schema (Branch: feat/supabase-backend)
-- Project: smart-attendance-ai
-- Roles: strictly 'teacher' and 'student'
--
-- WARNING: TEMPORARY LOGIN-FREE MODE IS CURRENTLY ACTIVE.
-- Permissive anon/authenticated RLS policies (`temp_open_*`) are enabled on
-- all 5 tables so Teacher and Student portals work directly without login.
-- DO NOT deploy this configuration to production; restore the commented
-- auth-based RLS policies at the bottom of this file before going live.
-- ============================================================================

-- 1. Core tables
CREATE TABLE public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  email text UNIQUE NOT NULL,
  role text NOT NULL CHECK (role IN ('teacher', 'student')),
  roll_no text,
  face_embedding jsonb,
  face_enrolled_at timestamptz,
  voice_embedding jsonb,
  voice_enrolled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Enforce case-insensitive email uniqueness for pre-registered student linking
CREATE UNIQUE INDEX users_email_lower_idx ON public.users (lower(email));
CREATE INDEX users_auth_id_idx ON public.users (auth_id);
CREATE INDEX users_role_idx ON public.users (role);

CREATE TABLE public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  name text NOT NULL,
  class_type text NOT NULL DEFAULT 'lecture' CHECK (class_type IN ('lecture', 'lab')),
  join_code text UNIQUE NOT NULL,
  teacher_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX subjects_teacher_id_idx ON public.subjects (teacher_id);
CREATE UNIQUE INDEX subjects_join_code_upper_idx ON public.subjects (upper(join_code));

CREATE TABLE public.enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, subject_id)
);

CREATE INDEX enrollments_student_id_idx ON public.enrollments (student_id);
CREATE INDEX enrollments_subject_id_idx ON public.enrollments (subject_id);

CREATE TABLE public.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_date date NOT NULL DEFAULT CURRENT_DATE,
  mode text NOT NULL DEFAULT 'photo' CHECK (mode IN ('photo', 'video', 'manual')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sessions_subject_id_idx ON public.sessions (subject_id);
CREATE INDEX sessions_teacher_id_idx ON public.sessions (teacher_id);

CREATE TABLE public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('present', 'manual_present', 'voice_present', 'absent', 'medical', 'fest')),
  confidence_score real,
  override_note text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, student_id)
);

CREATE INDEX attendance_session_id_idx ON public.attendance (session_id);
CREATE INDEX attendance_student_id_idx ON public.attendance (student_id);

-- 2. Triggers
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_attendance_updated_at
  BEFORE UPDATE ON public.attendance
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically create or link a public.users row when someone signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(NEW.email);
  v_meta_name text := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(v_email, '@', 1)
  );
  v_role text := CASE
    WHEN NEW.raw_user_meta_data->>'role' IN ('teacher', 'student')
      THEN NEW.raw_user_meta_data->>'role'
    ELSE 'student'
  END;
  v_roll_no text := NULLIF(upper(trim(COALESCE(NEW.raw_user_meta_data->>'roll_no', ''))), '');
  v_existing_id uuid;
BEGIN
  -- If a teacher pre-registered this email with auth_id IS NULL, link instead of duplicating
  SELECT id INTO v_existing_id
  FROM public.users
  WHERE lower(email) = v_email
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.users
    SET
      auth_id = COALESCE(auth_id, NEW.id),
      name = CASE WHEN COALESCE(trim(name), '') = '' THEN v_meta_name ELSE name END,
      roll_no = COALESCE(roll_no, v_roll_no)
    WHERE id = v_existing_id AND auth_id IS NULL;
    RETURN NEW;
  END IF;

  INSERT INTO public.users (auth_id, name, email, role, roll_no)
  VALUES (NEW.id, v_meta_name, v_email, v_role, v_roll_no)
  ON CONFLICT (auth_id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- 3. Non-recursive SECURITY DEFINER helpers for RLS policies
CREATE OR REPLACE FUNCTION public.my_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.users WHERE auth_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users WHERE auth_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_subject_teacher(p_subject_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.subjects
    WHERE id = p_subject_id
      AND teacher_id = public.my_user_id()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_subject_student(p_subject_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.enrollments
    WHERE subject_id = p_subject_id
      AND student_id = public.my_user_id()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_session_teacher(p_session_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.sessions
    WHERE id = p_session_id
      AND teacher_id = public.my_user_id()
  );
$$;

-- Safe helper RPC called after OAuth / first sign-in to ensure profile exists & links pre-registered row
CREATE OR REPLACE FUNCTION public.ensure_user_profile(
  p_role text DEFAULT NULL,
  p_name text DEFAULT NULL,
  p_roll_no text DEFAULT NULL
)
RETURNS public.users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_email text;
  v_row public.users;
  v_clean_role text := CASE WHEN p_role IN ('teacher', 'student') THEN p_role ELSE 'student' END;
  v_clean_name text;
  v_clean_roll text := NULLIF(upper(trim(COALESCE(p_roll_no, ''))), '');
  v_has_data boolean;
BEGIN
  IF v_auth_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_row FROM public.users WHERE auth_id = v_auth_uid LIMIT 1;

  IF v_row.id IS NOT NULL THEN
    -- Allow setting initial role on brand-new OAuth account before any subjects/enrollments exist
    IF p_role IN ('teacher', 'student') AND v_row.role <> p_role AND v_row.created_at > now() - interval '5 minutes' THEN
      SELECT EXISTS (SELECT 1 FROM public.subjects WHERE teacher_id = v_row.id)
          OR EXISTS (SELECT 1 FROM public.enrollments WHERE student_id = v_row.id)
      INTO v_has_data;

      IF NOT v_has_data THEN
        UPDATE public.users
        SET
          role = p_role,
          roll_no = COALESCE(v_clean_roll, roll_no)
        WHERE id = v_row.id
        RETURNING * INTO v_row;
      END IF;
    END IF;
    RETURN v_row;
  END IF;

  SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_auth_uid;
  v_clean_name := COALESCE(NULLIF(trim(COALESCE(p_name, '')), ''), split_part(v_email, '@', 1));

  -- Check pre-registered student row by email
  SELECT * INTO v_row FROM public.users WHERE lower(email) = v_email LIMIT 1;
  IF v_row.id IS NOT NULL AND v_row.auth_id IS NULL THEN
    UPDATE public.users
    SET
      auth_id = v_auth_uid,
      roll_no = COALESCE(roll_no, v_clean_roll)
    WHERE id = v_row.id
    RETURNING * INTO v_row;
    RETURN v_row;
  END IF;

  INSERT INTO public.users (auth_id, name, email, role, roll_no)
  VALUES (v_auth_uid, v_clean_name, v_email, v_clean_role, v_clean_roll)
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- Safe RPC for students to look up and join a subject by exact 6-char join_code
CREATE OR REPLACE FUNCTION public.join_subject_by_code(p_join_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id uuid := public.my_user_id();
  v_role text := public.my_role();
  v_code text := upper(trim(COALESCE(p_join_code, '')));
  v_subject public.subjects;
BEGIN
  IF v_student_id IS NULL OR v_role <> 'student' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only signed-in students can join a class.');
  END IF;

  IF length(v_code) < 4 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Enter a valid 6-character class join code.');
  END IF;

  SELECT * INTO v_subject FROM public.subjects WHERE upper(join_code) = v_code LIMIT 1;
  IF v_subject.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', format('No subject matches join code "%s".', v_code));
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.enrollments
    WHERE student_id = v_student_id AND subject_id = v_subject.id
  ) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'info', format('You are already enrolled in %s · %s.', v_subject.code, v_subject.name)
    );
  END IF;

  INSERT INTO public.enrollments (student_id, subject_id)
  VALUES (v_student_id, v_subject.id);

  RETURN jsonb_build_object(
    'ok', true,
    'subject', jsonb_build_object(
      'id', v_subject.id,
      'code', v_subject.code,
      'name', v_subject.name,
      'class_type', v_subject.class_type,
      'join_code', v_subject.join_code
    )
  );
END;
$$;

-- 4. Enable Row Level Security on all 5 tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- TEMPORARY LOGIN-FREE RLS POLICIES (INSECURE FOR PRODUCTION)
-- Applied via migration `temporary_login_free_rls`.
-- TODO: drop these policies and uncomment the original auth-based policies
-- below when re-enabling login.
-- ============================================================================
CREATE POLICY temp_open_users
  ON public.users FOR ALL TO anon, authenticated
  USING (true) WITH CHECK (true);

CREATE POLICY temp_open_subjects
  ON public.subjects FOR ALL TO anon, authenticated
  USING (true) WITH CHECK (true);

CREATE POLICY temp_open_enrollments
  ON public.enrollments FOR ALL TO anon, authenticated
  USING (true) WITH CHECK (true);

CREATE POLICY temp_open_sessions
  ON public.sessions FOR ALL TO anon, authenticated
  USING (true) WITH CHECK (true);

CREATE POLICY temp_open_attendance
  ON public.attendance FOR ALL TO anon, authenticated
  USING (true) WITH CHECK (true);

-- Explicit execution grants (never allow anon to invoke SECURITY DEFINER functions)
REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.join_subject_by_code(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.ensure_user_profile(text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.my_user_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.my_role() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_subject_teacher(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_subject_student(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_session_teacher(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.join_subject_by_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_user_profile(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_user_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_subject_teacher(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_subject_student(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_session_teacher(uuid) TO authenticated;

-- ============================================================================
-- ORIGINAL AUTH-BASED RLS POLICIES (RESTORE WHEN RE-ENABLING LOGIN)
-- ============================================================================
/*
-- ---- Drop temporary permissive policies first ----
DROP POLICY IF EXISTS temp_open_users ON public.users;
DROP POLICY IF EXISTS temp_open_subjects ON public.subjects;
DROP POLICY IF EXISTS temp_open_enrollments ON public.enrollments;
DROP POLICY IF EXISTS temp_open_sessions ON public.sessions;
DROP POLICY IF EXISTS temp_open_attendance ON public.attendance;

-- ---- users policies ----
CREATE POLICY users_select_self
  ON public.users FOR SELECT TO authenticated
  USING (auth_id = auth.uid());

CREATE POLICY users_select_students_for_teacher
  ON public.users FOR SELECT TO authenticated
  USING (public.my_role() = 'teacher' AND role = 'student');

CREATE POLICY users_insert_self
  ON public.users FOR INSERT TO authenticated
  WITH CHECK (auth_id = auth.uid());

CREATE POLICY users_insert_prereg_student_by_teacher
  ON public.users FOR INSERT TO authenticated
  WITH CHECK (public.my_role() = 'teacher' AND role = 'student' AND auth_id IS NULL);

CREATE POLICY users_update_self
  ON public.users FOR UPDATE TO authenticated
  USING (auth_id = auth.uid())
  WITH CHECK (auth_id = auth.uid() AND role = public.my_role());

-- ---- subjects policies ----
CREATE POLICY subjects_select_teacher_own
  ON public.subjects FOR SELECT TO authenticated
  USING (teacher_id = public.my_user_id());

CREATE POLICY subjects_select_student_enrolled
  ON public.subjects FOR SELECT TO authenticated
  USING (public.is_subject_student(id));

CREATE POLICY subjects_insert_teacher
  ON public.subjects FOR INSERT TO authenticated
  WITH CHECK (public.my_role() = 'teacher' AND teacher_id = public.my_user_id());

CREATE POLICY subjects_update_teacher
  ON public.subjects FOR UPDATE TO authenticated
  USING (public.my_role() = 'teacher' AND teacher_id = public.my_user_id())
  WITH CHECK (public.my_role() = 'teacher' AND teacher_id = public.my_user_id());

CREATE POLICY subjects_delete_teacher
  ON public.subjects FOR DELETE TO authenticated
  USING (public.my_role() = 'teacher' AND teacher_id = public.my_user_id());

-- ---- enrollments policies ----
CREATE POLICY enrollments_select_teacher_or_self
  ON public.enrollments FOR SELECT TO authenticated
  USING (
    student_id = public.my_user_id()
    OR public.is_subject_teacher(subject_id)
  );

CREATE POLICY enrollments_insert_teacher
  ON public.enrollments FOR INSERT TO authenticated
  WITH CHECK (public.my_role() = 'teacher' AND public.is_subject_teacher(subject_id));

CREATE POLICY enrollments_insert_student_self
  ON public.enrollments FOR INSERT TO authenticated
  WITH CHECK (public.my_role() = 'student' AND student_id = public.my_user_id());

CREATE POLICY enrollments_delete_teacher
  ON public.enrollments FOR DELETE TO authenticated
  USING (public.my_role() = 'teacher' AND public.is_subject_teacher(subject_id));

-- ---- sessions policies (teachers CRUD, students READ-ONLY for enrolled subjects) ----
CREATE POLICY sessions_select_teacher_or_enrolled_student
  ON public.sessions FOR SELECT TO authenticated
  USING (
    teacher_id = public.my_user_id()
    OR public.is_subject_student(subject_id)
  );

CREATE POLICY sessions_insert_teacher
  ON public.sessions FOR INSERT TO authenticated
  WITH CHECK (
    public.my_role() = 'teacher'
    AND teacher_id = public.my_user_id()
    AND public.is_subject_teacher(subject_id)
  );

CREATE POLICY sessions_update_teacher
  ON public.sessions FOR UPDATE TO authenticated
  USING (public.my_role() = 'teacher' AND teacher_id = public.my_user_id())
  WITH CHECK (public.my_role() = 'teacher' AND teacher_id = public.my_user_id());

CREATE POLICY sessions_delete_teacher
  ON public.sessions FOR DELETE TO authenticated
  USING (public.my_role() = 'teacher' AND teacher_id = public.my_user_id());

-- ---- attendance policies (teachers CRUD, students STRICTLY READ-ONLY for own rows) ----
CREATE POLICY attendance_select_teacher_or_self
  ON public.attendance FOR SELECT TO authenticated
  USING (
    student_id = public.my_user_id()
    OR public.is_session_teacher(session_id)
  );

CREATE POLICY attendance_insert_teacher
  ON public.attendance FOR INSERT TO authenticated
  WITH CHECK (public.my_role() = 'teacher' AND public.is_session_teacher(session_id));

CREATE POLICY attendance_update_teacher
  ON public.attendance FOR UPDATE TO authenticated
  USING (public.my_role() = 'teacher' AND public.is_session_teacher(session_id))
  WITH CHECK (public.my_role() = 'teacher' AND public.is_session_teacher(session_id));

CREATE POLICY attendance_delete_teacher
  ON public.attendance FOR DELETE TO authenticated
  USING (public.my_role() = 'teacher' AND public.is_session_teacher(session_id));
*/
