-- ================================================================
--  DEVISPRO — PATCH RAPIDE audit_logs
--  Exécuter ce fichier seul si vous avez l'erreur:
--  "column new_values of relation audit_logs does not exist"
--  
--  Supabase → SQL Editor → New query → Coller → Run
-- ================================================================

ALTER TABLE public.audit_logs 
  ADD COLUMN IF NOT EXISTS old_values    JSONB,
  ADD COLUMN IF NOT EXISTS new_values    JSONB,
  ADD COLUMN IF NOT EXISTS resource_type VARCHAR(50),
  ADD COLUMN IF NOT EXISTS resource_id   UUID,
  ADD COLUMN IF NOT EXISTS ip_address    INET,
  ADD COLUMN IF NOT EXISTS user_agent    TEXT;

-- Nouvelles tables support si elles n'existent pas
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID         REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id       UUID         REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email    VARCHAR(255),
  user_name     VARCHAR(255),
  title         VARCHAR(500) NOT NULL DEFAULT '',
  category      VARCHAR(50)  NOT NULL DEFAULT 'general'
                CHECK (category IN ('bug','feature','billing','question','urgent','feedback','other','general')),
  status        VARCHAR(20)  NOT NULL DEFAULT 'open'
                CHECK (status IN ('open','in_progress','resolved','closed')),
  priority      VARCHAR(10)  NOT NULL DEFAULT 'normal'
                CHECK (priority IN ('low','normal','high','urgent')),
  is_read_admin BOOLEAN      NOT NULL DEFAULT false,
  is_read_user  BOOLEAN      NOT NULL DEFAULT true,
  resolved_at   TIMESTAMPTZ,
  resolved_by   UUID         REFERENCES auth.users(id) ON DELETE SET NULL,
  rating        INT          CHECK (rating BETWEEN 1 AND 5),
  plan          VARCHAR(20)  DEFAULT 'free',
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.support_messages (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id   UUID         NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_id   UUID         REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_role VARCHAR(10)  NOT NULL DEFAULT 'user'
              CHECK (sender_role IN ('user','admin','system')),
  sender_name VARCHAR(255),
  content     TEXT         NOT NULL,
  is_internal BOOLEAN      NOT NULL DEFAULT false,
  is_read     BOOLEAN      NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_backups (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID         NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id     UUID         REFERENCES auth.users(id) ON DELETE SET NULL,
  label       VARCHAR(255) NOT NULL DEFAULT '',
  backup_type VARCHAR(20)  NOT NULL DEFAULT 'auto',
  settings    JSONB        DEFAULT '{}',
  clients     JSONB        DEFAULT '[]',
  devis       JSONB        DEFAULT '[]',
  devis_items JSONB        DEFAULT '[]',
  catalogue   JSONB        DEFAULT '[]',
  nb_devis    INT          DEFAULT 0,
  nb_clients  INT          DEFAULT 0,
  nb_articles INT          DEFAULT 0,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_notifications (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID         REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id     UUID         REFERENCES auth.users(id) ON DELETE CASCADE,
  type        VARCHAR(50)  NOT NULL,
  title       VARCHAR(255) NOT NULL,
  body        TEXT         NOT NULL DEFAULT '',
  is_read     BOOLEAN      NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.support_tickets    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_backups       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

-- Policies support_tickets
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='support_tickets' AND policyname='tickets_own') THEN
    CREATE POLICY "tickets_own" ON public.support_tickets FOR ALL
      USING (user_id = auth.uid() OR tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid()));
  END IF;
END $$;

-- Policies support_messages
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='support_messages' AND policyname='messages_ticket') THEN
    CREATE POLICY "messages_ticket" ON public.support_messages FOR SELECT
      USING (is_internal = false AND ticket_id IN (
        SELECT id FROM public.support_tickets WHERE user_id = auth.uid()
          OR tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      ));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='support_messages' AND policyname='messages_insert') THEN
    CREATE POLICY "messages_insert" ON public.support_messages FOR INSERT WITH CHECK (sender_id = auth.uid());
  END IF;
END $$;

-- Policies backups et notifications
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='user_backups' AND policyname='backups_own') THEN
    CREATE POLICY "backups_own" ON public.user_backups FOR ALL
      USING (tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='user_notifications' AND policyname='notifs_own') THEN
    CREATE POLICY "notifs_own" ON public.user_notifications FOR ALL USING (user_id = auth.uid());
  END IF;
END $$;

-- RPC create_support_ticket
CREATE OR REPLACE FUNCTION public.create_support_ticket(
  p_title TEXT, p_category VARCHAR(50), p_priority VARCHAR(10), p_message TEXT
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user_id   UUID := auth.uid();
  v_profile   RECORD;
  v_ticket_id UUID;
BEGIN
  SELECT p.tenant_id, p.email, p.first_name, p.last_name, t.plan
  INTO v_profile
  FROM public.profiles p JOIN public.tenants t ON t.id = p.tenant_id
  WHERE p.id = v_user_id;
  IF v_profile IS NULL THEN RETURN jsonb_build_object('success',false,'error','Profil introuvable'); END IF;

  INSERT INTO public.support_tickets (tenant_id, user_id, user_email, user_name, title, category, priority, status, plan, is_read_admin, is_read_user)
  VALUES (v_profile.tenant_id, v_user_id, v_profile.email,
    COALESCE(NULLIF(TRIM(v_profile.first_name||' '||v_profile.last_name),' '), v_profile.email),
    p_title, p_category, p_priority, 'open', v_profile.plan, false, true)
  RETURNING id INTO v_ticket_id;

  INSERT INTO public.support_messages (ticket_id, sender_id, sender_role, sender_name, content, is_read)
  VALUES (v_ticket_id, v_user_id, 'user',
    COALESCE(NULLIF(TRIM(v_profile.first_name||' '||v_profile.last_name),' '), v_profile.email),
    p_message, true);

  -- Log avec vérification colonnes
  BEGIN
    INSERT INTO public.audit_logs (tenant_id, user_id, action, resource_type, new_values)
    VALUES (v_profile.tenant_id, v_user_id, 'TICKET_CREATED', 'support',
      jsonb_build_object('ticket_id', v_ticket_id, 'title', p_title));
  EXCEPTION WHEN undefined_column THEN NULL; END;

  RETURN jsonb_build_object('success', true, 'ticket_id', v_ticket_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.create_support_ticket(TEXT,VARCHAR,VARCHAR,TEXT) TO authenticated;

-- RPC send_support_message
CREATE OR REPLACE FUNCTION public.send_support_message(p_ticket_id UUID, p_content TEXT, p_is_admin BOOLEAN DEFAULT false)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile RECORD;
  v_ticket  RECORD;
  v_is_adm  BOOLEAN;
  v_msg_id  UUID;
BEGIN
  SELECT p.email, p.first_name, p.last_name, p.tenant_id INTO v_profile FROM public.profiles p WHERE p.id = v_user_id;
  SELECT * INTO v_ticket FROM public.support_tickets WHERE id = p_ticket_id;
  IF v_ticket IS NULL THEN RETURN jsonb_build_object('success',false,'error','Ticket introuvable'); END IF;
  v_is_adm := EXISTS (SELECT 1 FROM public.platform_admins WHERE id = v_user_id);
  IF NOT v_is_adm AND v_ticket.user_id != v_user_id THEN
    RETURN jsonb_build_object('success',false,'error','Accès refusé'); END IF;
  INSERT INTO public.support_messages (ticket_id, sender_id, sender_role, sender_name, content, is_read)
  VALUES (p_ticket_id, v_user_id, CASE WHEN v_is_adm THEN 'admin' ELSE 'user' END,
    COALESCE(NULLIF(TRIM(v_profile.first_name||' '||v_profile.last_name),' '), v_profile.email),
    p_content, v_is_adm)
  RETURNING id INTO v_msg_id;
  UPDATE public.support_tickets SET updated_at=now(),
    is_read_admin=CASE WHEN v_is_adm THEN true ELSE false END,
    is_read_user=CASE WHEN v_is_adm THEN false ELSE true END
  WHERE id = p_ticket_id;
  RETURN jsonb_build_object('success', true, 'message_id', v_msg_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.send_support_message(UUID,TEXT,BOOLEAN) TO authenticated;

-- RPC get_my_tickets
CREATE OR REPLACE FUNCTION public.get_my_tickets()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN (
    SELECT jsonb_agg(row_to_json(t) ORDER BY t.updated_at DESC)
    FROM (
      SELECT st.*,
        (SELECT COUNT(*) FROM public.support_messages sm WHERE sm.ticket_id = st.id) AS msg_count,
        (SELECT jsonb_agg(row_to_json(m) ORDER BY m.created_at)
         FROM public.support_messages m WHERE m.ticket_id = st.id AND m.is_internal = false) AS messages
      FROM public.support_tickets st
      WHERE st.user_id = auth.uid()
        OR st.tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      ORDER BY st.updated_at DESC LIMIT 50
    ) t
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_my_tickets() TO authenticated;

-- Activer Realtime (sécurisé — ignore si déjà membre)
DO $$ BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_notifications;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
END $$;

-- Résultat
SELECT 'Patch OK ✅' AS status,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='audit_logs') AS audit_cols,
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public' AND table_name='support_tickets') AS support_ok;
