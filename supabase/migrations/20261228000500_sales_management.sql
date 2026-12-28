-- ClientFlow 05: apply once after the first four migrations.
BEGIN;

CREATE TABLE public.leads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (btrim(name) <> ''),
    company_name text,
    email text,
    phone text,
    website text,
    source text,
    notes text,
    stage text NOT NULL DEFAULT 'new'
      CHECK (stage IN ('new','contacted','qualified','proposal_sent','negotiation','won','lost')),
    estimated_value numeric(14,2) CHECK (estimated_value >= 0),
    currency text NOT NULL DEFAULT 'INR' CHECK (currency ~ '^[A-Z]{3}$'),
    follow_up_at timestamptz,
    converted_client_id uuid UNIQUE,
    converted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id,user_id),
    FOREIGN KEY (converted_client_id,user_id) REFERENCES public.clients(id,user_id),
    CHECK ((stage = 'won') = (converted_client_id IS NOT NULL)),
    CHECK ((stage = 'won') = (converted_at IS NOT NULL))
);

CREATE TABLE public.proposals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    lead_id uuid NOT NULL,
    title text NOT NULL CHECK (btrim(title) <> ''),
    scope text,
    amount numeric(14,2) NOT NULL CHECK (amount >= 0),
    currency text NOT NULL DEFAULT 'INR' CHECK (currency ~ '^[A-Z]{3}$'),
    status text NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft','sent','accepted','rejected','withdrawn','expired')),
    valid_until date,
    sent_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (lead_id,user_id) REFERENCES public.leads(id,user_id) ON DELETE CASCADE
);

CREATE INDEX leads_pipeline ON public.leads(user_id,stage,updated_at DESC);
CREATE INDEX leads_followups ON public.leads(user_id,follow_up_at) WHERE follow_up_at IS NOT NULL;
CREATE INDEX proposals_lead ON public.proposals(user_id,lead_id,created_at DESC);

CREATE TRIGGER leads_updated_at BEFORE UPDATE ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.leads FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.leads TO authenticated;
GRANT INSERT (name,company_name,email,phone,website,source,notes,stage,estimated_value,currency,follow_up_at) ON public.leads TO authenticated;
GRANT UPDATE (name,company_name,email,phone,website,source,notes,stage,estimated_value,currency,follow_up_at) ON public.leads TO authenticated;

CREATE POLICY read_owned ON public.leads FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);
CREATE POLICY insert_owned ON public.leads FOR INSERT TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY update_owned ON public.leads FOR UPDATE TO authenticated
USING ((SELECT auth.uid()) = user_id)
WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE TRIGGER proposals_updated_at BEFORE UPDATE ON public.proposals
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.proposals FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.proposals TO authenticated;
GRANT INSERT (lead_id,title,scope,amount,currency,status,valid_until,sent_at) ON public.proposals TO authenticated;
GRANT UPDATE (title,scope,amount,currency,status,valid_until,sent_at) ON public.proposals TO authenticated;

CREATE POLICY read_owned ON public.proposals FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);
CREATE POLICY insert_owned ON public.proposals FOR INSERT TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY update_owned ON public.proposals FOR UPDATE TO authenticated
USING ((SELECT auth.uid()) = user_id)
WITH CHECK ((SELECT auth.uid()) = user_id);

-- Marking a lead won creates its client in the same transaction.
-- The row update serializes concurrent conversions. Repeat saves reuse the link.
CREATE FUNCTION public.clientflow_lead_won()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
    IF OLD.stage = 'won' AND NEW.stage <> 'won' THEN
        RAISE EXCEPTION 'A converted lead cannot be reopened';
    END IF;
    IF NEW.stage = 'won' AND OLD.stage <> 'won' THEN
        INSERT INTO public.clients
            (user_id,name,company_name,client_type,email,phone,website,source,currency)
        VALUES (NEW.user_id,NEW.name,NEW.company_name,
            CASE WHEN nullif(btrim(NEW.company_name),'') IS NULL THEN 'individual' ELSE 'company' END,
            NEW.email,NEW.phone,NEW.website,NEW.source,NEW.currency)
        RETURNING id INTO NEW.converted_client_id;
        NEW.converted_at := now();
        NEW.follow_up_at := NULL;
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.clientflow_lead_won() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER convert_won_lead BEFORE UPDATE OF stage ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.clientflow_lead_won();

COMMIT;

-- Expected: two rows with rls_enabled true and three policies each.
SELECT t.tablename,t.rowsecurity AS rls_enabled,count(p.policyname) AS policies
FROM pg_tables t LEFT JOIN pg_policies p USING (schemaname,tablename)
WHERE t.schemaname='public' AND t.tablename IN ('leads','proposals')
GROUP BY t.tablename,t.rowsecurity ORDER BY t.tablename;
