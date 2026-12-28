BEGIN;

-- ==========================================
-- 01. PROJECTS TABLE
-- ==========================================

CREATE TABLE public.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        DEFAULT auth.uid()
        REFERENCES public.profiles(id)
        ON DELETE CASCADE,

    client_id UUID NOT NULL,

    name TEXT NOT NULL
        CHECK (length(trim(name)) > 0),

    description TEXT,

    status TEXT NOT NULL DEFAULT 'planning'
        CHECK (status IN (
            'planning',
            'in_progress',
            'on_hold',
            'completed',
            'cancelled',
            'archived'
        )),

    priority TEXT NOT NULL DEFAULT 'medium'
        CHECK (priority IN (
            'low',
            'medium',
            'high',
            'urgent'
        )),

    budget NUMERIC(14,2)
        CHECK (budget >= 0),

    currency TEXT NOT NULL DEFAULT 'INR'
        CHECK (currency ~ '^[A-Z]{3}$'),

    start_date DATE,
    due_date DATE,
    completed_at TIMESTAMPTZ,

    color TEXT DEFAULT '#6366F1'
        CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),

    notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,

    UNIQUE (id, user_id),

    FOREIGN KEY (client_id, user_id)
        REFERENCES public.clients(id, user_id),

    CHECK (
        due_date IS NULL
        OR start_date IS NULL
        OR due_date >= start_date
    )
);

-- ==========================================
-- 02. TASKS TABLE
-- ==========================================

CREATE TABLE public.tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        DEFAULT auth.uid()
        REFERENCES public.profiles(id)
        ON DELETE CASCADE,

    project_id UUID NOT NULL,

    title TEXT NOT NULL
        CHECK (length(trim(title)) > 0),

    description TEXT,

    status TEXT NOT NULL DEFAULT 'todo'
        CHECK (status IN (
            'backlog',
            'todo',
            'in_progress',
            'in_review',
            'done'
        )),

    priority TEXT NOT NULL DEFAULT 'medium'
        CHECK (priority IN (
            'low',
            'medium',
            'high',
            'urgent'
        )),

    position NUMERIC(20,8) NOT NULL DEFAULT 0,

    start_date DATE,
    due_date DATE,

    estimated_hours NUMERIC(10,2)
        CHECK (estimated_hours >= 0),

    actual_hours NUMERIC(10,2)
        CHECK (actual_hours >= 0),

    completed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,

    UNIQUE (id, user_id),
    UNIQUE (id, project_id, user_id),

    FOREIGN KEY (project_id, user_id)
        REFERENCES public.projects(id, user_id)
        ON DELETE CASCADE,

    CHECK (
        due_date IS NULL
        OR start_date IS NULL
        OR due_date >= start_date
    )
);

-- ==========================================
-- 03. ATTACHMENTS TABLE
-- ==========================================

CREATE TABLE public.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        DEFAULT auth.uid()
        REFERENCES public.profiles(id)
        ON DELETE CASCADE,

    project_id UUID NOT NULL,

    task_id UUID,

    file_name TEXT NOT NULL
        CHECK (length(trim(file_name)) > 0),

    file_path TEXT NOT NULL UNIQUE,

    file_size BIGINT NOT NULL
        CHECK (file_size > 0),

    mime_type TEXT NOT NULL,

    description TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    FOREIGN KEY (project_id, user_id)
        REFERENCES public.projects(id, user_id)
        ON DELETE CASCADE,

    FOREIGN KEY (task_id, project_id, user_id)
        REFERENCES public.tasks(id, project_id, user_id)
        ON DELETE CASCADE,

    CHECK (
        split_part(file_path, '/', 1) = user_id::TEXT
    )
);

-- ==========================================
-- 04. PERFORMANCE INDEXES
-- ==========================================

CREATE INDEX idx_projects_user_status
ON public.projects(user_id, status)
WHERE deleted_at IS NULL;

CREATE INDEX idx_projects_client
ON public.projects(user_id, client_id);

CREATE INDEX idx_projects_due_date
ON public.projects(user_id, due_date)
WHERE deleted_at IS NULL;

CREATE INDEX idx_projects_created
ON public.projects(user_id, created_at DESC);

CREATE INDEX idx_tasks_kanban
ON public.tasks(
    user_id,
    project_id,
    status,
    position,
    id
)
WHERE deleted_at IS NULL;

CREATE INDEX idx_tasks_due_date
ON public.tasks(user_id, due_date)
WHERE deleted_at IS NULL;

CREATE INDEX idx_tasks_priority
ON public.tasks(user_id, priority)
WHERE deleted_at IS NULL;

CREATE INDEX idx_attachments_project
ON public.attachments(user_id, project_id);

CREATE INDEX idx_attachments_task
ON public.attachments(user_id, task_id);

-- ==========================================
-- 05. AUTOMATIC UPDATED TIMESTAMPS
-- ==========================================

CREATE TRIGGER projects_updated_at
BEFORE UPDATE ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER tasks_updated_at
BEFORE UPDATE ON public.tasks
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- ==========================================
-- 06. AUTOMATIC TASK COMPLETION TIME
-- ==========================================

CREATE OR REPLACE FUNCTION public.set_task_completion()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN

    IF NEW.status = 'done' THEN

        IF TG_OP = 'INSERT' THEN
            NEW.completed_at = NOW();

        ELSIF OLD.status IS DISTINCT FROM 'done' THEN
            NEW.completed_at = NOW();

        ELSE
            NEW.completed_at = OLD.completed_at;
        END IF;

    ELSE
        NEW.completed_at = NULL;
    END IF;

    RETURN NEW;

END;
$$;

CREATE TRIGGER task_completion_trigger
BEFORE INSERT OR UPDATE ON public.tasks
FOR EACH ROW
EXECUTE FUNCTION public.set_task_completion();

-- ==========================================
-- 07. AUTOMATIC PROJECT COMPLETION TIME
-- ==========================================

CREATE OR REPLACE FUNCTION public.set_project_completion()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN

    IF NEW.status = 'completed' THEN

        IF TG_OP = 'INSERT' THEN
            NEW.completed_at = NOW();

        ELSIF OLD.status IS DISTINCT FROM 'completed' THEN
            NEW.completed_at = NOW();

        ELSE
            NEW.completed_at = OLD.completed_at;
        END IF;

    ELSE
        NEW.completed_at = NULL;
    END IF;

    RETURN NEW;

END;
$$;

CREATE TRIGGER project_completion_trigger
BEFORE INSERT OR UPDATE ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.set_project_completion();

-- ==========================================
-- 08. ENABLE ROW LEVEL SECURITY
-- ==========================================

ALTER TABLE public.projects
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.tasks
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.attachments
ENABLE ROW LEVEL SECURITY;

-- ==========================================
-- 09. DATABASE PERMISSIONS
-- ==========================================

REVOKE ALL ON public.projects
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.tasks
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.attachments
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT
ON public.projects
TO authenticated;

GRANT UPDATE (
    client_id,
    name,
    description,
    status,
    priority,
    budget,
    currency,
    start_date,
    due_date,
    color,
    notes,
    deleted_at
)
ON public.projects
TO authenticated;

GRANT SELECT, INSERT
ON public.tasks
TO authenticated;

GRANT UPDATE (
    title,
    description,
    status,
    priority,
    position,
    start_date,
    due_date,
    estimated_hours,
    actual_hours,
    deleted_at
)
ON public.tasks
TO authenticated;

GRANT SELECT, INSERT, DELETE
ON public.attachments
TO authenticated;

GRANT UPDATE (description)
ON public.attachments
TO authenticated;

-- ==========================================
-- 10. PROJECT SECURITY POLICIES
-- ==========================================

CREATE POLICY "Users can view own projects"
ON public.projects
FOR SELECT
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Users can create own projects"
ON public.projects
FOR INSERT
TO authenticated
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Users can update own projects"
ON public.projects
FOR UPDATE
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

-- ==========================================
-- 11. TASK SECURITY POLICIES
-- ==========================================

CREATE POLICY "Users can view own tasks"
ON public.tasks
FOR SELECT
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Users can create own tasks"
ON public.tasks
FOR INSERT
TO authenticated
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Users can update own tasks"
ON public.tasks
FOR UPDATE
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

-- ==========================================
-- 12. ATTACHMENT SECURITY POLICIES
-- ==========================================

CREATE POLICY "Users can view own attachments"
ON public.attachments
FOR SELECT
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Users can create own attachments"
ON public.attachments
FOR INSERT
TO authenticated
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Users can update own attachments"
ON public.attachments
FOR UPDATE
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Users can delete own attachments"
ON public.attachments
FOR DELETE
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
);

COMMIT;