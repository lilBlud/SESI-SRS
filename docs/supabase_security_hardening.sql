-- ═════════════════════════════════════════════════════════════════════
-- Supabase Row Level Security (RLS) Hardening & Secure RPCs for SESI SRS
-- ═════════════════════════════════════════════════════════════════════
-- Instructions: Run this script in Supabase Dashboard -> SQL Editor.
-- Replaces permissive USING(true)/WITH CHECK(true) policies with locked
-- policies, hides PasswordHash from anon SELECTs, and adds SECURITY DEFINER
-- RPCs for bcrypt login/signup, blind quiz delivery, server scoring, and
-- aggregated visitor statistics.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 0. Ensure required schema columns exist before RLS policies & RPCs reference them
ALTER TABLE IF EXISTS "StaffUsers" ADD COLUMN IF NOT EXISTS "Role" text NOT NULL DEFAULT 'Staff';
ALTER TABLE IF EXISTS "Infographics" ADD COLUMN IF NOT EXISTS "Division" text NOT NULL DEFAULT '';

UPDATE "StaffUsers"
SET "Role" = 'Admin'
WHERE lower("Email") IN ('azibdanish66@gmail.com', 'admin@test.com')
  AND "Role" <> 'Admin';

-- 1. Enable RLS on all core tables
ALTER TABLE IF EXISTS "StaffUsers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "EmployeeAwards" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "QuizQuestions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "GlossaryTerms" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "Infographics" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "VisitorLogs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "UserAnswers" ENABLE ROW LEVEL SECURITY;

-- 2. Column-level protection: never expose StaffUsers.PasswordHash via REST
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'StaffUsers') THEN
        REVOKE SELECT ("PasswordHash") ON "StaffUsers" FROM anon, authenticated;
    END IF;
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipped column REVOKE on StaffUsers.PasswordHash (run as table owner).';
END
$$;

-- 3. Drop legacy overly-permissive write & admin policies
DROP POLICY IF EXISTS "Allow public insert on StaffUsers for signup" ON "StaffUsers";
DROP POLICY IF EXISTS "Allow users to update own profile" ON "StaffUsers";
DROP POLICY IF EXISTS "Allow admin insert on GlossaryTerms" ON "GlossaryTerms";
DROP POLICY IF EXISTS "Allow admin update on GlossaryTerms" ON "GlossaryTerms";
DROP POLICY IF EXISTS "Allow admin delete on GlossaryTerms" ON "GlossaryTerms";
DROP POLICY IF EXISTS "Allow admin insert on QuizQuestions" ON "QuizQuestions";
DROP POLICY IF EXISTS "Allow admin update on QuizQuestions" ON "QuizQuestions";
DROP POLICY IF EXISTS "Allow admin delete on QuizQuestions" ON "QuizQuestions";
DROP POLICY IF EXISTS "Allow admin insert on Infographics" ON "Infographics";
DROP POLICY IF EXISTS "Allow admin update on Infographics" ON "Infographics";
DROP POLICY IF EXISTS "Allow admin delete on Infographics" ON "Infographics";
DROP POLICY IF EXISTS "Allow admin insert on EmployeeAwards" ON "EmployeeAwards";
DROP POLICY IF EXISTS "Allow admin update on EmployeeAwards" ON "EmployeeAwards";
DROP POLICY IF EXISTS "Allow admin delete on EmployeeAwards" ON "EmployeeAwards";
DROP POLICY IF EXISTS "Allow admin write on GlossaryTerms" ON "GlossaryTerms";
DROP POLICY IF EXISTS "Allow admin write on QuizQuestions" ON "QuizQuestions";
DROP POLICY IF EXISTS "Allow admin write on Infographics" ON "Infographics";
DROP POLICY IF EXISTS "Allow owner or admin update on StaffUsers" ON "StaffUsers";

-- 4. Scoped Read Policies & Service-Role / Authenticated Admin Policies
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public select on QuizQuestions') THEN
        CREATE POLICY "Allow public select on QuizQuestions" ON "QuizQuestions" FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public select on GlossaryTerms') THEN
        CREATE POLICY "Allow public select on GlossaryTerms" ON "GlossaryTerms" FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public select on Infographics') THEN
        CREATE POLICY "Allow public select on Infographics" ON "Infographics" FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public select on VisitorLogs') THEN
        CREATE POLICY "Allow public select on VisitorLogs" ON "VisitorLogs" FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public insert on VisitorLogs') THEN
        CREATE POLICY "Allow public insert on VisitorLogs" ON "VisitorLogs" FOR INSERT WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public select on UserAnswers') THEN
        CREATE POLICY "Allow public select on UserAnswers" ON "UserAnswers" FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public insert on UserAnswers') THEN
        CREATE POLICY "Allow public insert on UserAnswers" ON "UserAnswers" FOR INSERT WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public select on StaffUsers') THEN
        CREATE POLICY "Allow public select on StaffUsers" ON "StaffUsers" FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public select on EmployeeAwards') THEN
        CREATE POLICY "Allow public select on EmployeeAwards" ON "EmployeeAwards" FOR SELECT USING (true);
    END IF;

    -- Require authenticated JWT + Admin role row (or service_role) for admin mutations
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow admin write on GlossaryTerms') THEN
        CREATE POLICY "Allow admin write on GlossaryTerms" ON "GlossaryTerms"
            FOR ALL USING (
                auth.role() = 'service_role' OR EXISTS (
                    SELECT 1 FROM "StaffUsers" s
                    WHERE lower(s."Email") = lower(coalesce(auth.jwt() ->> 'email', ''))
                      AND s."Division" <> 'DELETED'
                      AND s."Role" = 'Admin'
                )
            ) WITH CHECK (
                auth.role() = 'service_role' OR EXISTS (
                    SELECT 1 FROM "StaffUsers" s
                    WHERE lower(s."Email") = lower(coalesce(auth.jwt() ->> 'email', ''))
                      AND s."Division" <> 'DELETED'
                      AND s."Role" = 'Admin'
                )
            );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow admin write on QuizQuestions') THEN
        CREATE POLICY "Allow admin write on QuizQuestions" ON "QuizQuestions"
            FOR ALL USING (
                auth.role() = 'service_role' OR EXISTS (
                    SELECT 1 FROM "StaffUsers" s
                    WHERE lower(s."Email") = lower(coalesce(auth.jwt() ->> 'email', ''))
                      AND s."Division" <> 'DELETED'
                      AND s."Role" = 'Admin'
                )
            ) WITH CHECK (
                auth.role() = 'service_role' OR EXISTS (
                    SELECT 1 FROM "StaffUsers" s
                    WHERE lower(s."Email") = lower(coalesce(auth.jwt() ->> 'email', ''))
                      AND s."Division" <> 'DELETED'
                      AND s."Role" = 'Admin'
                )
            );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow admin write on Infographics') THEN
        CREATE POLICY "Allow admin write on Infographics" ON "Infographics"
            FOR ALL USING (
                auth.role() = 'service_role' OR EXISTS (
                    SELECT 1 FROM "StaffUsers" s
                    WHERE lower(s."Email") = lower(coalesce(auth.jwt() ->> 'email', ''))
                      AND s."Division" <> 'DELETED'
                      AND s."Role" = 'Admin'
                )
            ) WITH CHECK (
                auth.role() = 'service_role' OR EXISTS (
                    SELECT 1 FROM "StaffUsers" s
                    WHERE lower(s."Email") = lower(coalesce(auth.jwt() ->> 'email', ''))
                      AND s."Division" <> 'DELETED'
                      AND s."Role" = 'Admin'
                )
            );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow owner or admin update on StaffUsers') THEN
        CREATE POLICY "Allow owner or admin update on StaffUsers" ON "StaffUsers"
            FOR UPDATE USING (
                auth.role() = 'service_role'
                OR lower("Email") = lower(coalesce(auth.jwt() ->> 'email', ''))
                OR EXISTS (
                    SELECT 1 FROM "StaffUsers" s
                    WHERE lower(s."Email") = lower(coalesce(auth.jwt() ->> 'email', ''))
                      AND s."Division" <> 'DELETED'
                      AND s."Role" = 'Admin'
                )
            );
    END IF;
END
$$;

-- 5. SECURITY DEFINER RPC: Login with bcrypt verification + legacy plaintext upgrade
CREATE OR REPLACE FUNCTION public.sesi_login(p_identifier text, p_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user record;
    v_id text := trim(coalesce(p_identifier, ''));
    v_matched boolean := false;
BEGIN
    IF v_id = '' OR coalesce(p_password, '') = '' THEN
        RETURN jsonb_build_object('status', 'invalid');
    END IF;

    SELECT "Id", "FullName", "PreferredName", "Email", "Division", "StaffId", "ProfilePicture", "Role", "CreatedAt", "PasswordHash"
    INTO v_user
    FROM "StaffUsers"
    WHERE "Division" <> 'DELETED'
      AND "Email" NOT LIKE 'deleted\_%' ESCAPE '\'
      AND (
          lower("Email") = lower(v_id)
          OR lower("StaffId") = lower(v_id)
          OR lower(coalesce("PreferredName", '')) = lower(v_id)
      )
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'invalid');
    END IF;

    IF coalesce(v_user."PasswordHash", '') = '' OR v_user."PasswordHash" = '__AD_AUTH__' THEN
        RETURN jsonb_build_object('status', 'needs_password');
    END IF;

    IF v_user."PasswordHash" LIKE '$2a$%' OR v_user."PasswordHash" LIKE '$2b$%' OR v_user."PasswordHash" LIKE '$2y$%' THEN
        v_matched := (v_user."PasswordHash" = crypt(p_password, v_user."PasswordHash"));
    ELSE
        v_matched := (v_user."PasswordHash" = p_password);
        IF v_matched THEN
            UPDATE "StaffUsers"
            SET "PasswordHash" = crypt(p_password, gen_salt('bf'))
            WHERE "Id" = v_user."Id";
        END IF;
    END IF;

    IF NOT v_matched THEN
        RETURN jsonb_build_object('status', 'invalid');
    END IF;

    RETURN jsonb_build_object(
        'status', 'ok',
        'user', jsonb_build_object(
            'Id', v_user."Id",
            'FullName', v_user."FullName",
            'PreferredName', v_user."PreferredName",
            'Email', v_user."Email",
            'Division', v_user."Division",
            'StaffId', v_user."StaffId",
            'ProfilePicture', v_user."ProfilePicture",
            'Role', v_user."Role",
            'CreatedAt', v_user."CreatedAt"
        )
    );
END;
$$;

-- 6. SECURITY DEFINER RPC: Signup with bcrypt password storage
CREATE OR REPLACE FUNCTION public.sesi_signup(
    p_email text,
    p_full_name text,
    p_preferred_name text,
    p_password text,
    p_division text,
    p_staff_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_email text := lower(trim(coalesce(p_email, '')));
    v_existing record;
    v_saved record;
    v_pref text := left(trim(coalesce(p_preferred_name, '')), 10);
BEGIN
    IF v_email = '' OR position('@' IN v_email) = 0 OR length(coalesce(p_password, '')) < 4 THEN
        RETURN jsonb_build_object('status', 'invalid');
    END IF;

    SELECT "Id", "FullName", "PreferredName", "Division", "StaffId", "PasswordHash"
    INTO v_existing
    FROM "StaffUsers"
    WHERE lower("Email") = v_email AND "Division" <> 'DELETED'
    LIMIT 1;

    IF FOUND THEN
        IF coalesce(v_existing."PasswordHash", '') <> '' AND v_existing."PasswordHash" <> '__AD_AUTH__' THEN
            RETURN jsonb_build_object('status', 'exists');
        END IF;

        UPDATE "StaffUsers"
        SET "PasswordHash" = crypt(p_password, gen_salt('bf')),
            "FullName" = coalesce(nullif(trim(p_full_name), ''), v_existing."FullName"),
            "PreferredName" = coalesce(nullif(v_pref, ''), v_existing."PreferredName", ''),
            "Division" = coalesce(nullif(trim(p_division), ''), v_existing."Division", ''),
            "StaffId" = coalesce(nullif(trim(p_staff_id), ''), v_existing."StaffId", '')
        WHERE "Id" = v_existing."Id"
        RETURNING "Id", "FullName", "PreferredName", "Email", "Division", "StaffId", "ProfilePicture", "Role", "CreatedAt"
        INTO v_saved;
    ELSE
        INSERT INTO "StaffUsers" ("FullName", "PreferredName", "Email", "PasswordHash", "Division", "StaffId", "ProfilePicture", "Role", "CreatedAt")
        VALUES (
            trim(coalesce(p_full_name, '')),
            v_pref,
            v_email,
            crypt(p_password, gen_salt('bf')),
            trim(coalesce(p_division, '')),
            trim(coalesce(p_staff_id, '')),
            '',
            'Staff',
            now()
        )
        RETURNING "Id", "FullName", "PreferredName", "Email", "Division", "StaffId", "ProfilePicture", "Role", "CreatedAt"
        INTO v_saved;
    END IF;

    RETURN jsonb_build_object(
        'status', 'ok',
        'user', jsonb_build_object(
            'Id', v_saved."Id",
            'FullName', v_saved."FullName",
            'PreferredName', v_saved."PreferredName",
            'Email', v_saved."Email",
            'Division', v_saved."Division",
            'StaffId', v_saved."StaffId",
            'ProfilePicture', v_saved."ProfilePicture",
            'Role', v_saved."Role",
            'CreatedAt', v_saved."CreatedAt"
        )
    );
END;
$$;

-- 7. SECURITY DEFINER RPCs: Blind Quiz Delivery & Server-Side Verification / Scoring
CREATE OR REPLACE FUNCTION public.sesi_get_quiz_questions(p_month text)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
        'Id', q."Id",
        'Month', q."Month",
        'QuestionText', q."QuestionText",
        'OptionA', q."OptionA",
        'OptionB', q."OptionB",
        'OptionC', q."OptionC",
        'OptionD', q."OptionD"
    ) ORDER BY q."Id"), '[]'::jsonb)
    FROM "QuizQuestions" q
    WHERE q."Month" = p_month;
$$;

CREATE OR REPLACE FUNCTION public.sesi_verify_quiz_option(p_question_id integer, p_selected_option text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_q record;
    v_opt_key text;
    v_correct_text text;
    v_correct_idx integer;
    v_chosen text := trim(coalesce(p_selected_option, ''));
    v_is_correct boolean;
BEGIN
    SELECT "OptionA", "OptionB", "OptionC", "OptionD", "CorrectOption"
    INTO v_q
    FROM "QuizQuestions"
    WHERE "Id" = p_question_id
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    v_opt_key := upper(trim(coalesce(v_q."CorrectOption", 'A')));
    v_correct_idx := CASE v_opt_key WHEN 'A' THEN 0 WHEN 'B' THEN 1 WHEN 'C' THEN 2 WHEN 'D' THEN 3 ELSE 0 END;
    v_correct_text := CASE v_opt_key WHEN 'A' THEN v_q."OptionA" WHEN 'B' THEN v_q."OptionB" WHEN 'C' THEN v_q."OptionC" WHEN 'D' THEN v_q."OptionD" ELSE '' END;

    v_is_correct := (lower(v_chosen) = lower(trim(coalesce(v_correct_text, ''))) OR upper(v_chosen) = v_opt_key);

    RETURN jsonb_build_object(
        'isCorrect', v_is_correct,
        'correctIndex', v_correct_idx
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.sesi_submit_quiz_answer(
    p_username text,
    p_preferred_name text,
    p_division text,
    p_month text,
    p_question_id integer,
    p_question_text text,
    p_selected_option text,
    p_time_taken_seconds integer,
    p_staff_id integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_check jsonb;
    v_is_correct boolean := false;
    v_correct_idx integer := 0;
    v_clamped_time integer := least(greatest(coalesce(p_time_taken_seconds, 0), 0), 3600);
    v_points integer := 0;
    v_existing record;
    v_already_exists boolean := false;
BEGIN
    SELECT "IsCorrect", "PointsAwarded"
    INTO v_existing
    FROM "UserAnswers"
    WHERE "Month" = p_month
      AND "QuestionId" = p_question_id
      AND (
          lower("Username") = lower(trim(coalesce(p_username, '')))
          OR (p_staff_id IS NOT NULL AND "staff_id" = p_staff_id)
      )
    LIMIT 1;
    v_already_exists := FOUND;

    v_check := public.sesi_verify_quiz_option(p_question_id, p_selected_option);
    IF v_check IS NOT NULL THEN
        v_correct_idx := (v_check ->> 'correctIndex')::integer;
        v_is_correct := (v_check ->> 'isCorrect')::boolean;
    END IF;

    IF v_already_exists THEN
        RETURN jsonb_build_object(
            'isCorrect', v_existing."IsCorrect",
            'pointsAwarded', v_existing."PointsAwarded",
            'correctIndex', v_correct_idx
        );
    END IF;

    IF v_is_correct THEN
        v_points := greatest(500, 1000 - (v_clamped_time * 10));
    END IF;

    INSERT INTO "UserAnswers" (
        "Username", "PreferredName", "Division", "Month", "QuestionId", "QuestionText",
        "SelectedOption", "IsCorrect", "TimeTakenSeconds", "PointsAwarded", "DateAnswered", "staff_id"
    )
    VALUES (
        trim(coalesce(p_username, '')),
        trim(coalesce(p_preferred_name, '')),
        trim(coalesce(p_division, '')),
        trim(coalesce(p_month, '')),
        p_question_id,
        coalesce(p_question_text, ''),
        trim(coalesce(p_selected_option, '')),
        v_is_correct,
        v_clamped_time,
        v_points,
        now(),
        p_staff_id
    );

    RETURN jsonb_build_object(
        'isCorrect', v_is_correct,
        'pointsAwarded', v_points,
        'correctIndex', v_correct_idx
    );
END;
$$;

-- 8. SECURITY DEFINER RPC: Aggregated Visitor Statistics (replaces 5,000-row client scan)
CREATE OR REPLACE FUNCTION public.sesi_get_visitor_stats(p_include_recent boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_today_start timestamptz := (date_trunc('day', now() AT TIME ZONE 'Asia/Kuala_Lumpur') AT TIME ZONE 'Asia/Kuala_Lumpur');
    v_total integer;
    v_today integer;
    v_unique integer;
    v_breakdown jsonb;
    v_recent jsonb := '[]'::jsonb;
BEGIN
    WITH valid_logs AS (
        SELECT "Id", "VisitorId", "Username", "Division", "VisitedAt"
        FROM "VisitorLogs"
        WHERE coalesce("VisitorId", '') NOT LIKE 'v_seed_%'
          AND lower(trim(coalesce("Username", ''))) NOT IN ('', 'anonymous visitor', 'demo user', 'test user', 'test_admin_user', 'test_role_probe', 'cameron')
    )
    SELECT
        count(*),
        count(DISTINCT lower(trim("Username"))) FILTER (WHERE "VisitedAt" >= v_today_start)
    INTO v_total, v_today
    FROM valid_logs;

    SELECT count(*)
    INTO v_unique
    FROM "StaffUsers"
    WHERE "Division" <> 'DELETED'
      AND "Email" NOT LIKE 'deleted\_%' ESCAPE '\'
      AND lower(trim(coalesce("FullName", ''))) NOT LIKE '[deleted user]%';

    SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_breakdown
    FROM (
        SELECT trim("Division") AS division, count(*)::integer AS count
        FROM "VisitorLogs"
        WHERE coalesce("VisitorId", '') NOT LIKE 'v_seed_%'
          AND lower(trim(coalesce("Username", ''))) NOT IN ('', 'anonymous visitor', 'demo user', 'test user', 'test_admin_user', 'test_role_probe', 'cameron')
          AND trim(coalesce("Division", '')) NOT IN ('', 'General')
          AND upper(trim(coalesce("Division", ''))) <> 'IDD'
        GROUP BY trim("Division")
        ORDER BY count(*) DESC
        LIMIT 8
    ) t;

    IF p_include_recent THEN
        SELECT coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb)
        INTO v_recent
        FROM (
            SELECT
                "Id" AS id,
                coalesce("VisitorId", '') AS "visitorId",
                "Username" AS username,
                coalesce(nullif(trim("Division"), ''), 'General') AS division,
                "VisitedAt" AS "visitedAt"
            FROM "VisitorLogs"
            WHERE coalesce("VisitorId", '') NOT LIKE 'v_seed_%'
              AND lower(trim(coalesce("Username", ''))) NOT IN ('', 'anonymous visitor', 'demo user', 'test user', 'test_admin_user', 'test_role_probe', 'cameron')
            ORDER BY "VisitedAt" DESC
            LIMIT 25
        ) r;
    END IF;

    RETURN jsonb_build_object(
        'totalVisits', coalesce(v_total, 0),
        'todayVisits', coalesce(v_today, 0),
        'uniqueVisitors', coalesce(v_unique, 0),
        'divisionBreakdown', coalesce(v_breakdown, '[]'::jsonb),
        'recentVisits', coalesce(v_recent, '[]'::jsonb)
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.sesi_login(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sesi_signup(text, text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sesi_get_quiz_questions(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sesi_verify_quiz_option(integer, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sesi_submit_quiz_answer(text, text, text, text, integer, text, text, integer, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sesi_get_visitor_stats(boolean) TO anon, authenticated;

-- 9. Clean up legacy Demo User quiz records:
DELETE FROM "UserAnswers" WHERE "Username" ILIKE '%demo%' OR "PreferredName" ILIKE '%demo%';
