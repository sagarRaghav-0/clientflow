BEGIN;

-- ==========================================
-- 01. CLIENTS TABLE
-- ==========================================

CREATE TABLE public.clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        DEFAULT auth.uid()
        REFERENCES public.profiles(id)
        ON DELETE CASCADE,

    name TEXT NOT NULL
        CHECK (length(trim(name)) > 0),

    company_name TEXT,

    client_type TEXT NOT NULL DEFAULT 'individual'
        CHECK (client_type IN (
            'individual',
            'company'
        )),

    email TEXT,
    phone TEXT,
    website TEXT,
    avatar_url TEXT,

    address TEXT,
    city TEXT,
    state TEXT,
    country TEXT,
    postal_code TEXT,

    tax_id TEXT,

    currency TEXT NOT NULL DEFAULT 'INR'
        CHECK (currency ~ '^[A-Z]{3}$'),

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN (
            'active',
            'inactive',
            'archived'
        )),

    source TEXT,
    notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,

    UNIQUE (id, user_id)
);

-- ==========================================
-- 02. COMMUNICATIONS TABLE
-- ==========================================

CREATE TABLE public.communications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        DEFAULT auth.uid()
        REFERENCES public.profiles(id)
        ON DELETE CASCADE,

    client_id UUID NOT NULL,

    type TEXT NOT NULL
        CHECK (type IN (
            'email',
            'phone',
            'whatsapp',
            'meeting',
            'video_call',
            'note',
            'other'
        )),

    subject TEXT,

    description TEXT NOT NULL
        CHECK (length(trim(description)) > 0),

    communication_date TIMESTAMPTZ
        NOT NULL DEFAULT NOW(),

    follow_up_date TIMESTAMPTZ,

    follow_up_completed BOOLEAN
        NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    FOREIGN KEY (client_id, user_id)
        REFERENCES public.clients(id, user_id)
        ON DELETE CASCADE
);

-- ==========================================
-- 03. PERFORMANCE INDEXES
-- ==========================================

CREATE INDEX idx_clients_user_created
ON public.clients(user_id, created_at DESC);

CREATE INDEX idx_clients_status
ON public.clients(user_id, status)
WHERE deleted_at IS NULL;

CREATE INDEX idx_clients_name
ON public.clients(user_id, lower(name));

CREATE INDEX idx_clients_email
ON public.clients(user_id, lower(email));

CREATE INDEX idx_communications_client
ON public.communications(
    user_id,
    client_id,
    communication_date DESC
);

CREATE INDEX idx_communications_follow_up
ON public.communications(user_id, follow_up_date)
WHERE follow_up_completed = FALSE
AND follow_up_date IS NOT NULL;

-- ==========================================
-- 04. AUTOMATIC TIMESTAMPS
-- ==========================================

CREATE TRIGGER clients_updated_at
BEFORE UPDATE ON public.clients
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER communications_updated_at
BEFORE UPDATE ON public.communications
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- ==========================================
-- 05. ROW LEVEL SECURITY
-- ==========================================

ALTER TABLE public.clients
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.communications
ENABLE ROW LEVEL SECURITY;

-- ==========================================
-- 06. DATABASE PERMISSIONS
-- ==========================================

REVOKE ALL ON public.clients
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.communications
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT
ON public.clients
TO authenticated;

GRANT UPDATE (
    name,
    company_name,
    client_type,
    email,
    phone,
    website,
    avatar_url,
    address,
    city,
    state,
    country,
    postal_code,
    tax_id,
    currency,
    status,
    source,
    notes,
    deleted_at
)
ON public.clients
TO authenticated;

GRANT SELECT, INSERT, DELETE
ON public.communications
TO authenticated;

GRANT UPDATE (
    client_id,
    type,
    subject,
    description,
    communication_date,
    follow_up_date,
    follow_up_completed
)
ON public.communications
TO authenticated;

-- ==========================================
-- 07. CLIENT SECURITY POLICIES
-- ==========================================

CREATE POLICY "Users can view own clients"
ON public.clients
FOR SELECT
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Users can create own clients"
ON public.clients
FOR INSERT
TO authenticated
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Users can update own clients"
ON public.clients
FOR UPDATE
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

-- ==========================================
-- 08. COMMUNICATION SECURITY POLICIES
-- ==========================================

CREATE POLICY "Users can view own communications"
ON public.communications
FOR SELECT
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Users can create own communications"
ON public.communications
FOR INSERT
TO authenticated
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Users can update own communications"
ON public.communications
FOR UPDATE
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Users can delete own communications"
ON public.communications
FOR DELETE
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
);

COMMIT;