-- ClientFlow 06. Run once after migrations 01 through 05.
BEGIN;

CREATE TABLE public.activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  action text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  activity_id uuid UNIQUE REFERENCES public.activities(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (btrim(title) <> ''),
  message text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX activities_feed ON public.activities(user_id,created_at DESC,id);
CREATE INDEX notifications_feed ON public.notifications(user_id,created_at DESC,id);
CREATE INDEX notifications_unread ON public.notifications(user_id,created_at DESC)
  WHERE read_at IS NULL;

ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.activities,public.notifications FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.activities,public.notifications TO authenticated;
GRANT UPDATE(read_at) ON public.notifications TO authenticated;

CREATE POLICY read_my_history ON public.activities FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY read_my_notifications ON public.notifications FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY mark_my_notifications ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- Only the trigger writes feed entries. Avoid copying client names or payment details.
CREATE FUNCTION public.clientflow_record_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  event_id uuid;
  event_action text := 'created';
  heading text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF TG_TABLE_NAME = 'leads' THEN
      IF NEW.stage IS NOT DISTINCT FROM OLD.stage THEN RETURN NEW; END IF;
      event_action := 'stage_changed';
      IF NEW.stage = 'won' THEN heading := 'Lead converted to client'; END IF;
    ELSE
      IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
      event_action := 'status_changed';
      IF TG_TABLE_NAME = 'projects' AND NEW.status = 'completed' THEN
        heading := 'Project completed';
      ELSIF TG_TABLE_NAME = 'proposals' AND NEW.status = 'accepted' THEN
        heading := 'Proposal accepted';
      END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'payments' THEN
    heading := 'Payment recorded';
  END IF;

  INSERT INTO public.activities(user_id,entity_type,entity_id,action)
    VALUES (NEW.user_id,TG_TABLE_NAME,NEW.id,event_action) RETURNING id INTO event_id;
  IF heading IS NOT NULL THEN
    INSERT INTO public.notifications(user_id,activity_id,title)
      VALUES (NEW.user_id,event_id,heading);
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.clientflow_record_event() FROM PUBLIC,anon,authenticated;

CREATE TRIGGER clientflow_feed AFTER INSERT ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.clientflow_record_event();
CREATE TRIGGER clientflow_feed AFTER INSERT ON public.communications
  FOR EACH ROW EXECUTE FUNCTION public.clientflow_record_event();
CREATE TRIGGER clientflow_feed AFTER INSERT OR UPDATE OF status ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.clientflow_record_event();
CREATE TRIGGER clientflow_feed AFTER INSERT OR UPDATE OF status ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.clientflow_record_event();
CREATE TRIGGER clientflow_feed AFTER INSERT ON public.attachments
  FOR EACH ROW EXECUTE FUNCTION public.clientflow_record_event();
CREATE TRIGGER clientflow_feed AFTER INSERT OR UPDATE OF status ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.clientflow_record_event();
CREATE TRIGGER clientflow_feed AFTER INSERT ON public.invoice_items
  FOR EACH ROW EXECUTE FUNCTION public.clientflow_record_event();
CREATE TRIGGER clientflow_feed AFTER INSERT ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.clientflow_record_event();
CREATE TRIGGER clientflow_feed AFTER INSERT ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.clientflow_record_event();
CREATE TRIGGER clientflow_feed AFTER INSERT OR UPDATE OF stage ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.clientflow_record_event();
CREATE TRIGGER clientflow_feed AFTER INSERT OR UPDATE OF status ON public.proposals
  FOR EACH ROW EXECUTE FUNCTION public.clientflow_record_event();
COMMIT;

-- Verification: missing tables show up explicitly.
WITH expected(name) AS (
  SELECT unnest(ARRAY['profiles','user_settings','clients','communications','projects',
    'tasks','attachments','invoices','invoice_items','payments','expenses',
    'leads','proposals','activities','notifications'])
)
SELECT e.name AS tablename, t.tablename IS NOT NULL AS present,
  t.rowsecurity AS rls_enabled,
  (SELECT count(*) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=e.name) AS policies,
  EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid=to_regclass('public.'||e.name)
    AND g.tgname='clientflow_feed' AND g.tgenabled <> 'D') AS feed_trigger
FROM expected e LEFT JOIN pg_tables t ON t.schemaname='public' AND t.tablename=e.name
ORDER BY e.name;
