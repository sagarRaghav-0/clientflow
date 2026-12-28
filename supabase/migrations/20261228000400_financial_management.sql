BEGIN;

-- ==========================================
-- 01. PROJECT AND CLIENT RELATIONSHIP
-- ==========================================

ALTER TABLE public.projects
ADD CONSTRAINT projects_client_owner_unique
UNIQUE (id, client_id, user_id);

-- ==========================================
-- 02. INVOICES
-- ==========================================

CREATE TABLE public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL DEFAULT auth.uid()
        REFERENCES public.profiles(id)
        ON DELETE CASCADE,

    client_id UUID NOT NULL,
    project_id UUID,

    invoice_number BIGINT
        GENERATED ALWAYS AS IDENTITY UNIQUE,

    invoice_prefix TEXT NOT NULL DEFAULT 'INV',

    title TEXT NOT NULL
        CHECK (length(trim(title)) > 0),

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN (
            'draft',
            'issued',
            'cancelled'
        )),

    issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE NOT NULL,

    currency TEXT NOT NULL DEFAULT 'INR'
        CHECK (currency ~ '^[A-Z]{3}$'),

    discount_rate NUMERIC(5,2) NOT NULL DEFAULT 0
        CHECK (discount_rate BETWEEN 0 AND 100),

    tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0
        CHECK (tax_rate BETWEEN 0 AND 100),

    notes TEXT,
    terms TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (id, user_id),

    FOREIGN KEY (client_id, user_id)
        REFERENCES public.clients(id, user_id),

    FOREIGN KEY (project_id, client_id, user_id)
        REFERENCES public.projects(id, client_id, user_id),

    CHECK (due_date >= issue_date)
);

-- ==========================================
-- 03. INVOICE ITEMS
-- ==========================================

CREATE TABLE public.invoice_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL DEFAULT auth.uid()
        REFERENCES public.profiles(id)
        ON DELETE CASCADE,

    invoice_id UUID NOT NULL,

    description TEXT NOT NULL
        CHECK (length(trim(description)) > 0),

    quantity NUMERIC(12,2) NOT NULL DEFAULT 1
        CHECK (quantity > 0),

    unit_price NUMERIC(14,2) NOT NULL
        CHECK (unit_price >= 0),

    line_total NUMERIC(26,2)
        GENERATED ALWAYS AS (
            ROUND(quantity * unit_price, 2)
        ) STORED,

    position INTEGER NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    FOREIGN KEY (invoice_id, user_id)
        REFERENCES public.invoices(id, user_id)
        ON DELETE CASCADE
);

-- ==========================================
-- 04. PAYMENTS
-- ==========================================

CREATE TABLE public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL DEFAULT auth.uid()
        REFERENCES public.profiles(id)
        ON DELETE CASCADE,

    invoice_id UUID NOT NULL,

    amount NUMERIC(14,2) NOT NULL
        CHECK (amount > 0),

    payment_method TEXT NOT NULL
        CHECK (payment_method IN (
            'cash',
            'upi',
            'bank_transfer',
            'credit_card',
            'debit_card',
            'paypal',
            'stripe',
            'razorpay',
            'other'
        )),

    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,

    reference_number TEXT,

    notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    FOREIGN KEY (invoice_id, user_id)
        REFERENCES public.invoices(id, user_id)
);

-- ==========================================
-- 05. EXPENSES
-- ==========================================

CREATE TABLE public.expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL DEFAULT auth.uid()
        REFERENCES public.profiles(id)
        ON DELETE CASCADE,

    project_id UUID,

    title TEXT NOT NULL
        CHECK (length(trim(title)) > 0),

    description TEXT,

    category TEXT NOT NULL
        CHECK (category IN (
            'software',
            'hosting',
            'domain',
            'hardware',
            'marketing',
            'travel',
            'internet',
            'freelancer',
            'subscription',
            'office',
            'education',
            'other'
        )),

    amount NUMERIC(14,2) NOT NULL
        CHECK (amount > 0),

    currency TEXT NOT NULL DEFAULT 'INR'
        CHECK (currency ~ '^[A-Z]{3}$'),

    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,

    vendor TEXT,

    receipt_path TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,

    FOREIGN KEY (project_id, user_id)
        REFERENCES public.projects(id, user_id)
);

-- ==========================================
-- 06. PERFORMANCE INDEXES
-- ==========================================

CREATE INDEX idx_invoices_client
ON public.invoices(user_id, client_id);

CREATE INDEX idx_invoices_project
ON public.invoices(user_id, project_id);

CREATE INDEX idx_invoices_status
ON public.invoices(user_id, status);

CREATE INDEX idx_invoices_due_date
ON public.invoices(user_id, due_date);

CREATE INDEX idx_invoice_items_invoice
ON public.invoice_items(user_id, invoice_id);

CREATE INDEX idx_payments_invoice
ON public.payments(user_id, invoice_id);

CREATE INDEX idx_payments_date
ON public.payments(user_id, payment_date DESC);

CREATE INDEX idx_expenses_date
ON public.expenses(user_id, expense_date DESC)
WHERE deleted_at IS NULL;

CREATE INDEX idx_expenses_project
ON public.expenses(user_id, project_id);

-- ==========================================
-- 07. AUTOMATIC TIMESTAMPS
-- ==========================================

CREATE TRIGGER invoices_updated_at
BEFORE UPDATE ON public.invoices
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER invoice_items_updated_at
BEFORE UPDATE ON public.invoice_items
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER expenses_updated_at
BEFORE UPDATE ON public.expenses
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- ==========================================
-- 08. ROW LEVEL SECURITY
-- ==========================================

ALTER TABLE public.invoices
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.invoice_items
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.payments
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.expenses
ENABLE ROW LEVEL SECURITY;

-- ==========================================
-- 09. DATABASE PERMISSIONS
-- ==========================================

REVOKE ALL ON
    public.invoices,
    public.invoice_items,
    public.payments,
    public.expenses
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT
ON public.invoices
TO authenticated;

GRANT UPDATE (
    title,
    status,
    issue_date,
    due_date,
    discount_rate,
    tax_rate,
    notes,
    terms
)
ON public.invoices
TO authenticated;

GRANT SELECT, INSERT, DELETE
ON public.invoice_items
TO authenticated;

GRANT UPDATE (
    description,
    quantity,
    unit_price,
    position
)
ON public.invoice_items
TO authenticated;

GRANT SELECT, INSERT
ON public.payments
TO authenticated;

GRANT SELECT, INSERT
ON public.expenses
TO authenticated;

GRANT UPDATE (
    project_id,
    title,
    description,
    category,
    amount,
    currency,
    expense_date,
    vendor,
    receipt_path,
    deleted_at
)
ON public.expenses
TO authenticated;

-- ==========================================
-- 10. INVOICE POLICIES
-- ==========================================

CREATE POLICY "View own invoices"
ON public.invoices
FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Create own invoices"
ON public.invoices
FOR INSERT TO authenticated
WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND status = 'draft'
);

CREATE POLICY "Update own invoices"
ON public.invoices
FOR UPDATE TO authenticated
USING (
    (SELECT auth.uid()) = user_id
    AND status = 'draft'
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

-- ==========================================
-- 11. INVOICE ITEM POLICIES
-- ==========================================

CREATE POLICY "View own invoice items"
ON public.invoice_items
FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Create draft invoice items"
ON public.invoice_items
FOR INSERT TO authenticated
WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
        SELECT 1
        FROM public.invoices i
        WHERE i.id = invoice_items.invoice_id
        AND i.user_id = (SELECT auth.uid())
        AND i.status = 'draft'
    )
);

CREATE POLICY "Update draft invoice items"
ON public.invoice_items
FOR UPDATE TO authenticated
USING (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
        SELECT 1
        FROM public.invoices i
        WHERE i.id = invoice_items.invoice_id
        AND i.user_id = (SELECT auth.uid())
        AND i.status = 'draft'
    )
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
);

CREATE POLICY "Delete draft invoice items"
ON public.invoice_items
FOR DELETE TO authenticated
USING (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
        SELECT 1
        FROM public.invoices i
        WHERE i.id = invoice_items.invoice_id
        AND i.user_id = (SELECT auth.uid())
        AND i.status = 'draft'
    )
);

-- ==========================================
-- 12. PAYMENT POLICIES
-- ==========================================

CREATE POLICY "View own payments"
ON public.payments
FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Record own payments"
ON public.payments
FOR INSERT TO authenticated
WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
        SELECT 1
        FROM public.invoices i
        WHERE i.id = payments.invoice_id
        AND i.user_id = (SELECT auth.uid())
        AND i.status = 'issued'
    )
);

-- ==========================================
-- 13. EXPENSE POLICIES
-- ==========================================

CREATE POLICY "View own expenses"
ON public.expenses
FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Create own expenses"
ON public.expenses
FOR INSERT TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Update own expenses"
ON public.expenses
FOR UPDATE TO authenticated
USING ((SELECT auth.uid()) = user_id)
WITH CHECK ((SELECT auth.uid()) = user_id);

-- ==========================================
-- 14. AUTOMATIC INVOICE CALCULATIONS
-- ==========================================

CREATE VIEW public.invoice_summary
WITH (security_invoker = true)
AS

WITH invoice_totals AS (
    SELECT
        invoice_id,
        SUM(line_total) AS subtotal
    FROM public.invoice_items
    GROUP BY invoice_id
),

payment_totals AS (
    SELECT
        invoice_id,
        SUM(amount) AS amount_paid
    FROM public.payments
    GROUP BY invoice_id
),

base AS (
    SELECT
        i.*,
        COALESCE(it.subtotal, 0) AS subtotal,
        COALESCE(pt.amount_paid, 0) AS amount_paid
    FROM public.invoices i
    LEFT JOIN invoice_totals it
        ON i.id = it.invoice_id
    LEFT JOIN payment_totals pt
        ON i.id = pt.invoice_id
),

discounted AS (
    SELECT
        *,
        ROUND(
            subtotal * discount_rate / 100,
            2
        ) AS discount_amount
    FROM base
),

taxed AS (
    SELECT
        *,
        ROUND(
            (subtotal - discount_amount)
            * tax_rate / 100,
            2
        ) AS tax_amount
    FROM discounted
),

totals AS (
    SELECT
        *,
        subtotal - discount_amount
            + tax_amount AS grand_total
    FROM taxed
)

SELECT
    *,

    invoice_prefix || '-' ||
    LPAD(
        invoice_number::TEXT,
        GREATEST(
            6,
            LENGTH(invoice_number::TEXT)
        ),
        '0'
    ) AS invoice_code,

    CASE
        WHEN status = 'issued'
        THEN GREATEST(grand_total - amount_paid, 0)
        ELSE 0
    END AS balance_due,

    GREATEST(
        amount_paid - grand_total, 0
    ) AS overpaid_amount,

    CASE
        WHEN status = 'cancelled'
            THEN 'cancelled'

        WHEN status = 'draft'
            THEN 'draft'

        WHEN amount_paid >= grand_total
            THEN 'paid'

        WHEN due_date < CURRENT_DATE
            THEN 'overdue'

        WHEN amount_paid > 0
            THEN 'partially_paid'

        ELSE 'unpaid'

    END AS payment_status

FROM totals;

REVOKE ALL ON public.invoice_summary
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.invoice_summary
TO authenticated;

COMMIT;