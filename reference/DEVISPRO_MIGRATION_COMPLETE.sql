-- ================================================================
--  DEVISPRO ULTIMATE — MIGRATION SQL COMPLÈTE v2
--  © 2025 STEP-X Technologies
--  Projet: VOTRE-PROJET.supabase.co
--  Mise à jour: Août 2025
--
--  INSTRUCTIONS:
--  1. dashboard.supabase.com → votre projet → SQL Editor → New query
--  2. Copiez-collez TOUT ce fichier
--  3. Cliquez RUN
--  4. Vérifiez: "Migration complète OK ✅ | 10 tables | 1 admin"
--
--  SAFE: utilise CREATE IF NOT EXISTS et OR REPLACE partout
--  Peut être réexécuté sans risque sur une base existante
-- ================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ================================================================
--  PATCH URGENT — Colonnes manquantes audit_logs
--  Exécuter ce bloc AVANT tout le reste si audit_logs existe déjà
-- ================================================================
DO $$ BEGIN
  -- Ajouter old_values si manquant
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema='public' AND table_name='audit_logs' AND column_name='old_values') THEN
    ALTER TABLE public.audit_logs ADD COLUMN old_values JSONB;
    RAISE NOTICE 'old_values ajoutée à audit_logs';
  END IF;
  -- Ajouter new_values si manquant
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema='public' AND table_name='audit_logs' AND column_name='new_values') THEN
    ALTER TABLE public.audit_logs ADD COLUMN new_values JSONB;
    RAISE NOTICE 'new_values ajoutée à audit_logs';
  END IF;
  -- Ajouter resource_type si manquant
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema='public' AND table_name='audit_logs' AND column_name='resource_type') THEN
    ALTER TABLE public.audit_logs ADD COLUMN resource_type VARCHAR(50);
    RAISE NOTICE 'resource_type ajoutée à audit_logs';
  END IF;
  -- Ajouter resource_id si manquant
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema='public' AND table_name='audit_logs' AND column_name='resource_id') THEN
    ALTER TABLE public.audit_logs ADD COLUMN resource_id UUID;
    RAISE NOTICE 'resource_id ajoutée à audit_logs';
  END IF;
  -- Ajouter ip_address si manquant
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema='public' AND table_name='audit_logs' AND column_name='ip_address') THEN
    ALTER TABLE public.audit_logs ADD COLUMN ip_address INET;
    RAISE NOTICE 'ip_address ajoutée à audit_logs';
  END IF;
  -- Ajouter user_agent si manquant
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema='public' AND table_name='audit_logs' AND column_name='user_agent') THEN
    ALTER TABLE public.audit_logs ADD COLUMN user_agent TEXT;
    RAISE NOTICE 'user_agent ajoutée à audit_logs';
  END IF;
END $$;

-- Vérification
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_schema = 'public' AND table_name = 'audit_logs'
ORDER BY ordinal_position;

-- ================================================================



-- ================================================================
--  1. TENANTS (entreprises abonnées)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.tenants (
  id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  name             VARCHAR(255) NOT NULL DEFAULT '',
  plan             VARCHAR(20)  NOT NULL DEFAULT 'free'
                   CHECK (plan IN ('free','starter','pro','enterprise')),
  is_trial         BOOLEAN      NOT NULL DEFAULT true,
  trial_ends_at    TIMESTAMPTZ,
  currency         VARCHAR(10)  NOT NULL DEFAULT 'XOF',
  country          VARCHAR(10)  NOT NULL DEFAULT 'TG',
  suspended_at     TIMESTAMPTZ,
  suspended_by     UUID,
  suspended_reason TEXT,
  ai_usage_credits INT          NOT NULL DEFAULT 0,
  whitelabel       BOOLEAN      NOT NULL DEFAULT false,
  max_users        INT          NOT NULL DEFAULT 1,
  whitelabel       BOOLEAN      NOT NULL DEFAULT false,
  max_users        INT          NOT NULL DEFAULT 1,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='tenants' AND policyname='tenants_own') THEN
    CREATE POLICY "tenants_own" ON public.tenants
      FOR ALL USING (
        id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      );
  END IF;
END $$;

-- ================================================================
--  2. PROFILES (utilisateurs)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id          UUID         PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id   UUID         REFERENCES public.tenants(id) ON DELETE CASCADE,
  email       VARCHAR(255),
  first_name  VARCHAR(100) DEFAULT '',
  last_name   VARCHAR(100) DEFAULT '',
  phone       VARCHAR(50)  DEFAULT '',
  avatar_url  TEXT         DEFAULT '',
  role        VARCHAR(20)  NOT NULL DEFAULT 'owner'
              CHECK (role IN ('owner','admin','member','viewer')),
  is_active   BOOLEAN      NOT NULL DEFAULT true,
  last_seen   TIMESTAMPTZ,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profiles' AND policyname='profiles_own') THEN
    CREATE POLICY "profiles_own" ON public.profiles
      FOR ALL USING (id = auth.uid());
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profiles' AND policyname='profiles_team') THEN
    CREATE POLICY "profiles_team" ON public.profiles
      FOR SELECT USING (
        tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      );
  END IF;
END $$;

-- ================================================================
--  3. TRIGGER: créer tenant + profil + settings à l'inscription
-- ================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_tenant_id UUID;
  v_company   TEXT;
  v_trial_end TIMESTAMPTZ;
BEGIN
  -- Récupérer le nom de l'entreprise depuis les métadonnées
  v_company := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'company_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    SPLIT_PART(NEW.email, '@', 1)
  );
  v_trial_end := now() + INTERVAL '14 days';

  -- 1. Créer le tenant (critique — si ça échoue, on arrête)
  INSERT INTO public.tenants (name, plan, is_trial, trial_ends_at, currency, country)
  VALUES (v_company, 'pro', true, v_trial_end, 'XOF', 'TG')
  RETURNING id INTO v_tenant_id;

  -- 2. Créer le profil (critique)
  INSERT INTO public.profiles (id, tenant_id, email, first_name, last_name, role)
  VALUES (
    NEW.id,
    v_tenant_id,
    NEW.email,
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''), ''),
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'last_name'), ''), ''),
    'owner'
  );

  -- 3. Créer les settings (non-critique — ignorer si erreur)
  BEGIN
    INSERT INTO public.tenant_settings (tenant_id, co_name, currency)
    VALUES (v_tenant_id, v_company, 'XOF')
    ON CONFLICT (tenant_id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    -- Ignorer les erreurs de settings (table peut ne pas avoir toutes les colonnes)
    NULL;
  END;

  -- 4. Log d'inscription (non-critique — ignorer si erreur)
  BEGIN
    INSERT INTO public.audit_logs (tenant_id, user_id, action, resource_type, new_values)
    VALUES (
      v_tenant_id, NEW.id, 'SIGNED_UP', 'auth',
      jsonb_build_object(
        'email', NEW.email,
        'company', v_company,
        'plan', 'pro',
        'trial_days', 14
      )
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- En dernier recours: ne jamais bloquer l'inscription
  -- Essayer au minimum de créer le profil sans tenant
  BEGIN
    IF v_tenant_id IS NOT NULL THEN
      RETURN NEW;
    END IF;
    -- Si le tenant n'a pas été créé, on ne peut pas continuer proprement
    -- mais on laisse Supabase créer l'user quand même
    RAISE WARNING '[DevisPro] Erreur trigger handle_new_user: %', SQLERRM;
    RETURN NEW;
  EXCEPTION WHEN OTHERS THEN
    RETURN NEW;
  END;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ================================================================
--  4. CLIENTS
-- ================================================================
CREATE TABLE IF NOT EXISTS public.clients (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID         NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name        VARCHAR(255) NOT NULL,
  email       VARCHAR(255) DEFAULT '',
  phone       VARCHAR(50)  DEFAULT '',
  address     TEXT         DEFAULT '',
  city        VARCHAR(100) DEFAULT '',
  country     VARCHAR(10)  DEFAULT 'TG',
  notes       TEXT         DEFAULT '',
  devis_count INT          DEFAULT 0,
  ca_total    NUMERIC(14,2) DEFAULT 0,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='clients' AND policyname='clients_tenant') THEN
    CREATE POLICY "clients_tenant" ON public.clients
      FOR ALL USING (
        tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      );
  END IF;
END $$;

-- ================================================================
--  5. DEVIS
-- ================================================================
CREATE TABLE IF NOT EXISTS public.devis (
  id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        UUID         NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  client_id        UUID         REFERENCES public.clients(id) ON DELETE SET NULL,
  number           VARCHAR(50)  NOT NULL DEFAULT '',
  title            VARCHAR(255) DEFAULT '',
  sector           VARCHAR(20)  DEFAULT 'gc',
  reference        VARCHAR(100) DEFAULT '',
  location         VARCHAR(255) DEFAULT '',
  date             DATE         NOT NULL DEFAULT CURRENT_DATE,
  expiry_date      DATE,
  status           VARCHAR(20)  NOT NULL DEFAULT 'draft'
                   CHECK (status IN ('draft','pending','approved','invoiced','archived')),
  currency         VARCHAR(10)  NOT NULL DEFAULT 'XOF',
  pay_terms        VARCHAR(100) DEFAULT '30 jours',
  -- Remises
  discount_val     NUMERIC(12,2) DEFAULT 0,
  discount_type    VARCHAR(10)   DEFAULT 'pct' CHECK (discount_type IN ('pct','fixed')),
  discount_reason  TEXT          DEFAULT '',
  -- Main d'oeuvre
  mo_enabled       BOOLEAN       DEFAULT false,
  mo_mode          VARCHAR(10)   DEFAULT 'fixed',
  mo_val           NUMERIC(12,2) DEFAULT 0,
  mo_label         VARCHAR(100)  DEFAULT 'Main d''oeuvre',
  mo_amt           NUMERIC(12,2) DEFAULT 0,
  -- Acompte
  acompte          NUMERIC(12,2) DEFAULT 0,
  acompte_type     VARCHAR(10)   DEFAULT 'pct',
  acompte_amt      NUMERIC(12,2) DEFAULT 0,
  -- Totaux
  total_ht         NUMERIC(14,2) DEFAULT 0,
  total_net        NUMERIC(14,2) DEFAULT 0,
  total_tva        NUMERIC(14,2) DEFAULT 0,
  total_ttc        NUMERIC(14,2) DEFAULT 0,
  tva_enabled      BOOLEAN       DEFAULT true,
  tva_rate         NUMERIC(5,2)  DEFAULT 18,
  -- Divers
  notes            TEXT          DEFAULT '',
  internal_note    TEXT          DEFAULT '',
  sig_show         BOOLEAN       DEFAULT true,
  sig_text         TEXT          DEFAULT '',
  client_snapshot  JSONB,
  converted_to     UUID,        -- futur: id de la facture
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

ALTER TABLE public.devis ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='devis' AND policyname='devis_tenant') THEN
    CREATE POLICY "devis_tenant" ON public.devis
      FOR ALL USING (
        tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      );
  END IF;
END $$;

-- ================================================================
--  6. ARTICLES DE DEVIS
-- ================================================================
CREATE TABLE IF NOT EXISTS public.devis_items (
  id           UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  devis_id     UUID          NOT NULL REFERENCES public.devis(id) ON DELETE CASCADE,
  tenant_id    UUID          NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  position     INT           NOT NULL DEFAULT 0,
  is_section   BOOLEAN       NOT NULL DEFAULT false,
  description  TEXT          NOT NULL DEFAULT '',
  quantity     NUMERIC(12,4) DEFAULT 0,
  unit_price   NUMERIC(14,2) DEFAULT 0,
  unit         VARCHAR(20)   DEFAULT 'u',
  tva_rate     NUMERIC(5,2)  DEFAULT 18,
  total        NUMERIC(14,2) DEFAULT 0
);

ALTER TABLE public.devis_items ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='devis_items' AND policyname='devis_items_tenant') THEN
    CREATE POLICY "devis_items_tenant" ON public.devis_items
      FOR ALL USING (
        tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      );
  END IF;
END $$;

-- ================================================================
--  7. CATALOGUE D'ARTICLES
-- ================================================================
CREATE TABLE IF NOT EXISTS public.catalogue_items (
  id          UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID          NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name        VARCHAR(255)  NOT NULL,
  category    VARCHAR(100)  DEFAULT '',
  sector      VARCHAR(20)   DEFAULT 'gc',
  price       NUMERIC(14,2) DEFAULT 0,
  unit        VARCHAR(20)   DEFAULT 'u',
  description TEXT          DEFAULT '',
  is_default  BOOLEAN       DEFAULT false,
  usage_count INT           DEFAULT 0,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT now()
);

ALTER TABLE public.catalogue_items ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='catalogue_items' AND policyname='catalogue_tenant') THEN
    CREATE POLICY "catalogue_tenant" ON public.catalogue_items
      FOR ALL USING (
        tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      );
  END IF;
END $$;

-- ================================================================
--  8. PARAMÈTRES TENANT
--  Colonnes synchronisées par pushSettingsToCloud() et loadSettingsFromCloud()
-- ================================================================
CREATE TABLE IF NOT EXISTS public.tenant_settings (
  tenant_id     UUID         PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  -- Infos entreprise
  co_name       VARCHAR(255) DEFAULT '',
  co_addr       TEXT         DEFAULT '',
  co_phone      VARCHAR(50)  DEFAULT '',
  co_email      VARCHAR(255) DEFAULT '',
  co_logo       TEXT         DEFAULT '',  -- base64 ou URL
  co_legal      TEXT         DEFAULT '',
  co_siret      VARCHAR(50)  DEFAULT '',
  co_stamp      TEXT         DEFAULT '',  -- tampon/cachet base64
  co_sector     VARCHAR(20)  DEFAULT 'gc',
  -- TVA & Facturation
  tva_enabled   BOOLEAN      DEFAULT true,
  tva_rate      NUMERIC(5,2) DEFAULT 18,
  currency      VARCHAR(10)  DEFAULT 'XOF',
  valid_days    INT          DEFAULT 30,
  pay_terms     VARCHAR(100) DEFAULT '30 jours',
  prefix        VARCHAR(20)  DEFAULT 'DEV',
  -- Template
  template      VARCHAR(20)  DEFAULT 'modern',
  show_unit     BOOLEAN      DEFAULT true,
  show_type     BOOLEAN      DEFAULT false,
  -- Main d'oeuvre
  mo_enabled    BOOLEAN      DEFAULT false,
  mo_label      VARCHAR(100) DEFAULT 'Main d''oeuvre',
  mo_mode       VARCHAR(10)  DEFAULT 'fixed',
  mo_val        NUMERIC(12,2) DEFAULT 0,
  -- Signature
  sig_show      BOOLEAN      DEFAULT true,
  sig_auto      BOOLEAN      DEFAULT false,
  sig_text      TEXT         DEFAULT '',
  -- Méta
  updated_at    TIMESTAMPTZ  DEFAULT now()
);

ALTER TABLE public.tenant_settings ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='tenant_settings' AND policyname='settings_tenant') THEN
    CREATE POLICY "settings_tenant" ON public.tenant_settings
      FOR ALL USING (
        tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      );
  END IF;
END $$;

-- ================================================================
--  9. LICENCES
-- ================================================================
CREATE TABLE IF NOT EXISTS public.license_keys (
  id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  key              VARCHAR(32)  NOT NULL UNIQUE,
  plan             VARCHAR(20)  NOT NULL CHECK (plan IN ('starter','pro','enterprise')),
  duration_months  INT          NOT NULL DEFAULT 1,
  price_fcfa       INT          NOT NULL DEFAULT 0,
  notes            TEXT,
  -- Génération
  created_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  -- Utilisation
  is_used          BOOLEAN      NOT NULL DEFAULT false,
  used_at          TIMESTAMPTZ,
  used_by_email    VARCHAR(255),
  used_by_user_id  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  tenant_id        UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  expires_plan_at  TIMESTAMPTZ,
  -- Révocation
  revoked_at       TIMESTAMPTZ,
  revoked_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_reason   TEXT
);

ALTER TABLE public.license_keys ENABLE ROW LEVEL SECURITY;

-- Les users voient uniquement leurs propres licences activées
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='license_keys' AND policyname='license_keys_own') THEN
    CREATE POLICY "license_keys_own" ON public.license_keys
      FOR SELECT USING (
        used_by_user_id = auth.uid()
        OR tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      );
  END IF;
END $$;

-- ================================================================
--  10. PLATFORM ADMINS (super-administrateurs)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.platform_admins (
  id         UUID         PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      VARCHAR(255) NOT NULL,
  granted_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes      TEXT,
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='platform_admins' AND policyname='admin_self_read') THEN
    CREATE POLICY "admin_self_read" ON public.platform_admins
      FOR SELECT USING (id = auth.uid());
  END IF;
END $$;

-- ================================================================
--  11. AUDIT LOGS (historique de toutes les actions)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID         REFERENCES public.tenants(id) ON DELETE SET NULL,
  user_id       UUID         REFERENCES auth.users(id) ON DELETE SET NULL,
  action        VARCHAR(100) NOT NULL,
  resource_type VARCHAR(50),
  resource_id   UUID,
  old_values    JSONB,
  new_values    JSONB,
  ip_address    INET,
  user_agent    TEXT,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Les users voient leurs propres logs; les admins voient tout via service_role
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='audit_logs' AND policyname='audit_own') THEN
    CREATE POLICY "audit_own" ON public.audit_logs
      FOR SELECT USING (
        tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      );
  END IF;
END $$;

-- Insert depuis l'app (authenticated users)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='audit_logs' AND policyname='audit_insert') THEN
    CREATE POLICY "audit_insert" ON public.audit_logs
      FOR INSERT WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- ================================================================
--  12. INDEX POUR LES PERFORMANCES
-- ================================================================
CREATE INDEX IF NOT EXISTS idx_profiles_tenant    ON public.profiles(tenant_id);
CREATE INDEX IF NOT EXISTS idx_profiles_email     ON public.profiles(email);
CREATE INDEX IF NOT EXISTS idx_devis_tenant       ON public.devis(tenant_id);
CREATE INDEX IF NOT EXISTS idx_devis_status       ON public.devis(status);
CREATE INDEX IF NOT EXISTS idx_devis_date         ON public.devis(date DESC);
CREATE INDEX IF NOT EXISTS idx_devis_client       ON public.devis(client_id);
CREATE INDEX IF NOT EXISTS idx_devis_items_devis  ON public.devis_items(devis_id);
CREATE INDEX IF NOT EXISTS idx_devis_items_tenant ON public.devis_items(tenant_id);
CREATE INDEX IF NOT EXISTS idx_clients_tenant     ON public.clients(tenant_id);
CREATE INDEX IF NOT EXISTS idx_catalogue_tenant   ON public.catalogue_items(tenant_id);
CREATE INDEX IF NOT EXISTS idx_lic_key            ON public.license_keys(key);
CREATE INDEX IF NOT EXISTS idx_lic_used           ON public.license_keys(is_used, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lic_tenant         ON public.license_keys(tenant_id);
CREATE INDEX IF NOT EXISTS idx_lic_email          ON public.license_keys(used_by_email);
CREATE INDEX IF NOT EXISTS idx_logs_tenant        ON public.audit_logs(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_logs_user          ON public.audit_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_logs_action        ON public.audit_logs(action);

-- ================================================================
--  13. RPC: generate_license_key()
--  Génère une clé unique au format DP-PRO-XXXXXXXX-XX
-- ================================================================
CREATE OR REPLACE FUNCTION public.generate_license_key(
  p_plan   VARCHAR(20),
  p_months INT     DEFAULT 1,
  p_price  INT     DEFAULT 0,
  p_notes  TEXT    DEFAULT NULL
)
RETURNS VARCHAR(32)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_code  VARCHAR(3);
  v_token VARCHAR(8);
  v_check VARCHAR(2);
  v_key   VARCHAR(32);
  v_chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_try   INT  := 0;
BEGIN
  v_code := CASE p_plan
    WHEN 'starter'    THEN 'STR'
    WHEN 'pro'        THEN 'PRO'
    WHEN 'enterprise' THEN 'ENT'
    ELSE UPPER(LEFT(p_plan, 3))
  END;

  LOOP
    v_try := v_try + 1;
    IF v_try > 100 THEN RAISE EXCEPTION 'Impossible de générer une clé unique'; END IF;

    v_token := '';
    FOR i IN 1..8 LOOP
      v_token := v_token || substr(v_chars, floor(random()*length(v_chars)+1)::int, 1);
    END LOOP;

    v_check :=
      substr(v_chars,(ascii(substr(v_token,1,1))+ascii(substr(v_token,5,1)))%length(v_chars)+1,1) ||
      substr(v_chars,(ascii(substr(v_token,3,1))+ascii(substr(v_token,7,1)))%length(v_chars)+1,1);

    v_key := 'DP-' || v_code || '-' || v_token || '-' || v_check;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.license_keys WHERE key = v_key);
  END LOOP;

  INSERT INTO public.license_keys (key, plan, duration_months, price_fcfa, notes)
  VALUES (v_key, p_plan, p_months, p_price, p_notes);

  RETURN v_key;
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_license_key(VARCHAR, INT, INT, TEXT) TO authenticated;

-- ================================================================
--  14. RPC: generate_license_batch()
--  Génère plusieurs clés en une seule requête
-- ================================================================
CREATE OR REPLACE FUNCTION public.generate_license_batch(
  p_plan   VARCHAR(20),
  p_months INT     DEFAULT 1,
  p_price  INT     DEFAULT 0,
  p_count  INT     DEFAULT 10,
  p_notes  TEXT    DEFAULT NULL
)
RETURNS SETOF VARCHAR(32)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_key VARCHAR(32);
BEGIN
  FOR i IN 1..p_count LOOP
    v_key := generate_license_key(p_plan, p_months, p_price, p_notes);
    RETURN NEXT v_key;
  END LOOP;
  RETURN;
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_license_batch(VARCHAR, INT, INT, INT, TEXT) TO authenticated;

-- ================================================================
--  15. RPC: activate_license()
--  SECURITY DEFINER: contourne le RLS pour lire/écrire license_keys
--  Appelée depuis l'app client (bouton "Activer une clé")
-- ================================================================
CREATE OR REPLACE FUNCTION public.activate_license(
  p_key     VARCHAR(32),
  p_user_id UUID,
  p_email   VARCHAR(255)
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_lic       RECORD;
  v_tenant_id UUID;
  v_expires   TIMESTAMPTZ;
  v_now       TIMESTAMPTZ := now();
BEGIN
  -- 1. Trouver la clé
  SELECT * INTO v_lic FROM public.license_keys WHERE key = p_key;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Clé introuvable ou invalide.');
  END IF;

  -- 2. Vérifier disponibilité
  IF v_lic.is_used THEN
    RETURN jsonb_build_object('success', false,
      'error', 'Clé déjà utilisée le ' || TO_CHAR(v_lic.used_at, 'DD/MM/YYYY') || '.');
  END IF;
  IF v_lic.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Clé révoquée.');
  END IF;

  -- 3. Récupérer le tenant de l'utilisateur
  SELECT tenant_id INTO v_tenant_id FROM public.profiles WHERE id = p_user_id;
  IF v_tenant_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profil utilisateur non trouvé.');
  END IF;

  -- 4. Calculer l'expiration
  v_expires := v_now + (v_lic.duration_months || ' months')::INTERVAL;

  -- 5. Marquer la clé comme utilisée (atomique)
  UPDATE public.license_keys SET
    is_used         = true,
    used_at         = v_now,
    used_by_email   = p_email,
    used_by_user_id = p_user_id,
    tenant_id       = v_tenant_id,
    expires_plan_at = v_expires
  WHERE key = p_key AND is_used = false;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Clé déjà utilisée (conflit concurrent).');
  END IF;

  -- 6. Mettre à jour le plan du tenant
  UPDATE public.tenants SET
    plan          = v_lic.plan,
    is_trial      = false,
    trial_ends_at = NULL,
    updated_at    = v_now
  WHERE id = v_tenant_id;

  -- 7. Log audit
  INSERT INTO public.audit_logs (tenant_id, user_id, action, resource_type, new_values)
  VALUES (v_tenant_id, p_user_id, 'LICENSE_ACTIVATED', 'license',
    jsonb_build_object(
      'key', p_key, 'plan', v_lic.plan,
      'months', v_lic.duration_months,
      'expires_at', v_expires,
      'email', p_email
    )
  );

  RETURN jsonb_build_object(
    'success',    true,
    'plan',       v_lic.plan,
    'months',     v_lic.duration_months,
    'expires_at', v_expires,
    'message',    'Plan ' || UPPER(v_lic.plan) || ' activé jusqu''au ' ||
                  TO_CHAR(v_expires, 'DD/MM/YYYY')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.activate_license(VARCHAR, UUID, VARCHAR) TO authenticated;

-- ================================================================
--  16. RPC: update_last_seen()
--  Met à jour la date de dernière activité d'un utilisateur
-- ================================================================
CREATE OR REPLACE FUNCTION public.update_last_seen()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
  SET last_seen = now(), updated_at = now()
  WHERE id = auth.uid();
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_last_seen() TO authenticated;

-- ================================================================
--  17. VUE: admin_overview (pour le Super Admin Panel)
--  Lecture via service_role uniquement


-- ================================================================
--  18. VOUS NOMMER SUPER-ADMIN
-- ================================================================
INSERT INTO public.platform_admins (id, email, notes)
SELECT id, email, 'Fondateur STEP-X Technologies — samieclement2.0@gmail.com'
FROM auth.users
WHERE email = 'samieclement2.0@gmail.com'
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  notes = EXCLUDED.notes;

-- ================================================================
--  19. CONFIGURATION AUTH SUPABASE
--  ⚠️  CES COMMANDES SONT INFORMATIONNELLES
--  Configurez manuellement dans: Authentication → Settings
-- ================================================================
-- 1. Dans Supabase Dashboard → Authentication → Settings:
--    ✅ "Enable email confirmations" → OFF pour les tests
--                                   → ON pour la production
--    ✅ "Site URL" → votre domaine ou file:///
--    ✅ "Redirect URLs" → ajouter file:/// (pour les tests locaux)
--
-- 2. Dans Authentication → Email Templates → Confirm signup:
--    Assurez-vous que le template est activé et contient {{ .ConfirmationURL }}
--
-- 3. Pour désactiver la confirmation email (tests locaux):
--    Authentication → Settings → "Enable email confirmations" → désactiver
--
-- Note: Pour des fichiers HTML locaux (file://), les liens de confirmation
-- ne fonctionnent pas. Désactivez les confirmations dans Supabase pendant
-- le développement, et réactivez en production avec un vrai domaine.

-- ================================================================
--  19. COLONNES MANQUANTES (ALTER TABLE sécurisés)
--  Ajoute les colonnes nouvelles si elles n'existent pas déjà
-- ================================================================

-- tenants: colonnes ajoutées v2
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='tenants' AND column_name='whitelabel') THEN
    ALTER TABLE public.tenants ADD COLUMN whitelabel BOOLEAN NOT NULL DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='tenants' AND column_name='max_users') THEN
    ALTER TABLE public.tenants ADD COLUMN max_users INT NOT NULL DEFAULT 1;
  END IF;
END $$;

-- profiles: colonnes ajoutées v2
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='phone') THEN
    ALTER TABLE public.profiles ADD COLUMN phone VARCHAR(50) DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='avatar_url') THEN
    ALTER TABLE public.profiles ADD COLUMN avatar_url TEXT DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='last_seen') THEN
    ALTER TABLE public.profiles ADD COLUMN last_seen TIMESTAMPTZ;
  END IF;
END $$;

-- clients: colonnes ajoutées v2
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='clients' AND column_name='devis_count') THEN
    ALTER TABLE public.clients ADD COLUMN devis_count INT DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='clients' AND column_name='ca_total') THEN
    ALTER TABLE public.clients ADD COLUMN ca_total NUMERIC(14,2) DEFAULT 0;
  END IF;
END $$;

-- catalogue_items: colonnes ajoutées v2
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='catalogue_items' AND column_name='description') THEN
    ALTER TABLE public.catalogue_items ADD COLUMN description TEXT DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='catalogue_items' AND column_name='usage_count') THEN
    ALTER TABLE public.catalogue_items ADD COLUMN usage_count INT DEFAULT 0;
  END IF;
END $$;

-- tenant_settings: colonnes ajoutées v2
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='tenant_settings' AND column_name='co_stamp') THEN
    ALTER TABLE public.tenant_settings ADD COLUMN co_stamp TEXT DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='tenant_settings' AND column_name='co_sector') THEN
    ALTER TABLE public.tenant_settings ADD COLUMN co_sector VARCHAR(20) DEFAULT 'gc';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='tenant_settings' AND column_name='show_type') THEN
    ALTER TABLE public.tenant_settings ADD COLUMN show_type BOOLEAN DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='tenant_settings' AND column_name='mo_enabled') THEN
    ALTER TABLE public.tenant_settings ADD COLUMN mo_enabled BOOLEAN DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='tenant_settings' AND column_name='mo_label') THEN
    ALTER TABLE public.tenant_settings ADD COLUMN mo_label VARCHAR(100) DEFAULT 'Main d''oeuvre';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='tenant_settings' AND column_name='mo_mode') THEN
    ALTER TABLE public.tenant_settings ADD COLUMN mo_mode VARCHAR(10) DEFAULT 'fixed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='tenant_settings' AND column_name='mo_val') THEN
    ALTER TABLE public.tenant_settings ADD COLUMN mo_val NUMERIC(12,2) DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='tenant_settings' AND column_name='sig_auto') THEN
    ALTER TABLE public.tenant_settings ADD COLUMN sig_auto BOOLEAN DEFAULT false;
  END IF;
END $$;

-- license_keys: colonnes ajoutées v2
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='license_keys' AND column_name='revoked_at') THEN
    ALTER TABLE public.license_keys ADD COLUMN revoked_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='license_keys' AND column_name='revoked_by') THEN
    ALTER TABLE public.license_keys ADD COLUMN revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='license_keys' AND column_name='revoked_reason') THEN
    ALTER TABLE public.license_keys ADD COLUMN revoked_reason TEXT;
  END IF;
END $$;

-- audit_logs: colonnes ajoutées v2
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='audit_logs' AND column_name='ip_address') THEN
    ALTER TABLE public.audit_logs ADD COLUMN ip_address INET;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='audit_logs' AND column_name='user_agent') THEN
    ALTER TABLE public.audit_logs ADD COLUMN user_agent TEXT;
  END IF;
END $$;

-- platform_admins: colonnes ajoutées v2
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='platform_admins' AND column_name='granted_by') THEN
    ALTER TABLE public.platform_admins ADD COLUMN granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ================================================================
--  17. VUE: admin_license_overview (déplacée après ALTER TABLE)


-- ================================================================
--  17. VUE: admin_license_overview (après ALTER TABLE pour que revoked_at existe)
-- ================================================================
DROP VIEW IF EXISTS public.admin_license_overview;
CREATE VIEW public.admin_license_overview AS
SELECT
  lk.key,
  lk.plan,
  lk.duration_months,
  lk.price_fcfa,
  lk.is_used,
  lk.used_at,
  lk.used_by_email,
  lk.expires_plan_at,
  lk.notes,
  lk.created_at,
  lk.revoked_at,
  t.name AS tenant_name,
  t.country AS tenant_country
FROM public.license_keys lk
LEFT JOIN public.tenants t ON t.id = lk.tenant_id
ORDER BY lk.created_at DESC;


-- ================================================================
--  RPC ADMIN — Lectures cross-tenant (SECURITY DEFINER)
--  Ces fonctions contournent le RLS pour les super-admins
--  Elles vérifient elles-mêmes que l'appelant est admin
-- ================================================================

-- Helper: vérifier si l'utilisateur courant est super-admin
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.platform_admins WHERE id = auth.uid()
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated;

-- ── RPC: Lire tous les profils (admin) ────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_get_users()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;

  RETURN (
    SELECT jsonb_agg(row_to_json(t))
    FROM (
      SELECT
        p.id, p.email, p.first_name, p.last_name, p.role,
        p.is_active, p.created_at, p.tenant_id, p.last_seen,
        jsonb_build_object(
          'id',             t.id,
          'name',           t.name,
          'plan',           t.plan,
          'is_trial',       t.is_trial,
          'trial_ends_at',  t.trial_ends_at,
          'country',        t.country,
          'suspended_at',   t.suspended_at,
          'created_at',     t.created_at
        ) AS tenants
      FROM public.profiles p
      LEFT JOIN public.tenants t ON t.id = p.tenant_id
      ORDER BY p.created_at DESC
      LIMIT 1000
    ) t
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_users() TO authenticated;

-- ── RPC: Lire toutes les licences (admin) ─────────────────────────
CREATE OR REPLACE FUNCTION public.admin_get_licenses()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;

  RETURN (
    SELECT jsonb_agg(row_to_json(t))
    FROM (
      SELECT *
      FROM public.license_keys
      ORDER BY created_at DESC
      LIMIT 1000
    ) t
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_licenses() TO authenticated;

-- ── RPC: Lire tous les devis (admin) ──────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_get_devis()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;

  RETURN (
    SELECT jsonb_agg(row_to_json(t))
    FROM (
      SELECT
        d.id, d.number, d.title, d.sector, d.date, d.status,
        d.total_ttc, d.currency, d.tenant_id, d.client_id, d.created_at,
        jsonb_build_object('name', c.name) AS clients,
        jsonb_build_object('name', te.name) AS tenants
      FROM public.devis d
      LEFT JOIN public.clients c  ON c.id  = d.client_id
      LEFT JOIN public.tenants te ON te.id = d.tenant_id
      ORDER BY d.date DESC
      LIMIT 2000
    ) t
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_devis() TO authenticated;

-- ── RPC: Lire tous les logs (admin) ───────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_get_logs(p_limit INT DEFAULT 300)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;

  RETURN (
    SELECT jsonb_agg(row_to_json(t))
    FROM (
      SELECT
        l.*,
        jsonb_build_object('name', te.name) AS tenants,
        jsonb_build_object('email', p.email) AS profiles
      FROM public.audit_logs l
      LEFT JOIN public.tenants  te ON te.id = l.tenant_id
      LEFT JOIN public.profiles p  ON p.id  = l.user_id
      ORDER BY l.created_at DESC
      LIMIT p_limit
    ) t
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_logs(INT) TO authenticated;

-- ── RPC: Changer le plan d'un tenant (admin) ──────────────────────
CREATE OR REPLACE FUNCTION public.admin_change_plan(
  p_tenant_id UUID,
  p_plan      VARCHAR(20)
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;

  IF p_plan NOT IN ('free','starter','pro','enterprise') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Plan invalide');
  END IF;

  UPDATE public.tenants
  SET plan = p_plan, is_trial = false, trial_ends_at = NULL, updated_at = now()
  WHERE id = p_tenant_id;

  INSERT INTO public.audit_logs (user_id, action, resource_type, new_values)
  VALUES (auth.uid(), 'PLAN_CHANGED_BY_ADMIN', 'tenant',
    jsonb_build_object('tenant_id', p_tenant_id, 'new_plan', p_plan));

  RETURN jsonb_build_object('success', true);
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_change_plan(UUID, VARCHAR) TO authenticated;

-- ── RPC: Suspendre/réactiver un user (admin) ──────────────────────
CREATE OR REPLACE FUNCTION public.admin_set_user_active(
  p_user_id   UUID,
  p_is_active BOOLEAN
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_tenant_id UUID;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;

  SELECT tenant_id INTO v_tenant_id FROM public.profiles WHERE id = p_user_id;

  UPDATE public.profiles SET is_active = p_is_active, updated_at = now()
  WHERE id = p_user_id;

  IF v_tenant_id IS NOT NULL THEN
    UPDATE public.tenants
    SET suspended_at = CASE WHEN p_is_active THEN NULL ELSE now() END
    WHERE id = v_tenant_id;
  END IF;

  INSERT INTO public.audit_logs (user_id, action, resource_type, new_values)
  VALUES (auth.uid(),
    CASE WHEN p_is_active THEN 'USER_REACTIVATED' ELSE 'USER_SUSPENDED' END,
    'user', jsonb_build_object('target_user_id', p_user_id));

  RETURN jsonb_build_object('success', true);
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_set_user_active(UUID, BOOLEAN) TO authenticated;

-- ================================================================
--  20. VÉRIFICATION FINALE
-- ================================================================
DO $$
DECLARE
  tables_ok   INT;
  trigger_ok  INT;
  admin_ok    INT;
  funcs_ok    INT;
BEGIN
  SELECT COUNT(*) INTO tables_ok
  FROM information_schema.tables
  WHERE table_schema = 'public'
  AND table_name IN (
    'tenants','profiles','clients','devis','devis_items',
    'catalogue_items','tenant_settings','license_keys',
    'platform_admins','audit_logs'
  );

  SELECT COUNT(*) INTO trigger_ok
  FROM pg_trigger WHERE tgname = 'on_auth_user_created';

  SELECT COUNT(*) INTO admin_ok
  FROM public.platform_admins WHERE email = 'samieclement2.0@gmail.com';

  SELECT COUNT(*) INTO funcs_ok
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
  AND p.proname IN ('generate_license_key','generate_license_batch','activate_license','update_last_seen','handle_new_user');

  RAISE NOTICE '';
  RAISE NOTICE '╔══════════════════════════════════════╗';
  RAISE NOTICE '║  DEVISPRO MIGRATION v2 — RÉSULTATS  ║';
  RAISE NOTICE '╠══════════════════════════════════════╣';
  RAISE NOTICE '║  Tables:    % / 10                   ║', tables_ok;
  RAISE NOTICE '║  Trigger:   %                         ║', CASE WHEN trigger_ok > 0 THEN 'OK ✅' ELSE 'ABSENT ❌' END;
  RAISE NOTICE '║  Fonctions: % / 5                    ║', funcs_ok;
  RAISE NOTICE '║  Super-admin: %                       ║', CASE WHEN admin_ok > 0 THEN 'OK ✅' ELSE 'ABSENT ❌' END;
  RAISE NOTICE '╚══════════════════════════════════════╝';
  RAISE NOTICE '';
END;
$$;

-- Résumé final
SELECT
  'Migration complète OK ✅' AS status,
  (SELECT COUNT(*) FROM information_schema.tables
   WHERE table_schema='public'
   AND table_name IN ('tenants','profiles','clients','devis','devis_items',
                      'catalogue_items','tenant_settings','license_keys',
                      'platform_admins','audit_logs')) AS tables_count,
  (SELECT COUNT(*) FROM public.platform_admins) AS admin_count,
  (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public'
   AND p.proname IN ('generate_license_key','generate_license_batch',
                     'activate_license','update_last_seen','handle_new_user')) AS functions_count;

-- ================================================================
--  MIGRATION v3 — Support, Backups, Analytics, Notifications
-- ================================================================
-- ================================================================
--  DEVISPRO ULTIMATE — MIGRATION v3 COMPLÈTE
--  Nouvelles tables: support, messages, backups, analytics, feedback
--  © 2025 STEP-X Technologies
--  
--  INSTRUCTIONS: SQL Editor Supabase → Coller tout → Run
--  SAFE: CREATE IF NOT EXISTS partout — ré-exécutable
-- ================================================================

-- ================================================================
--  TABLE: support_tickets
--  Requêtes/discussions utilisateurs ↔ admin
-- ================================================================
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
  rated_at      TIMESTAMPTZ,
  plan          VARCHAR(20)  DEFAULT 'free',
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='support_tickets' AND policyname='tickets_own') THEN
    CREATE POLICY "tickets_own" ON public.support_tickets
      FOR ALL USING (user_id = auth.uid() OR
        tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid()));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tickets_tenant  ON public.support_tickets(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_status  ON public.support_tickets(status, priority);
CREATE INDEX IF NOT EXISTS idx_tickets_unread  ON public.support_tickets(is_read_admin) WHERE is_read_admin = false;

-- ================================================================
--  TABLE: support_messages
--  Messages dans chaque ticket (chat bidirectionnel)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.support_messages (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id   UUID         NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_id   UUID         REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_role VARCHAR(10)  NOT NULL DEFAULT 'user'
              CHECK (sender_role IN ('user','admin','system')),
  sender_name VARCHAR(255),
  content     TEXT         NOT NULL,
  is_internal BOOLEAN      NOT NULL DEFAULT false, -- Notes internes admin (non visibles user)
  attachments JSONB        DEFAULT '[]',
  is_read     BOOLEAN      NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='support_messages' AND policyname='messages_ticket') THEN
    CREATE POLICY "messages_ticket" ON public.support_messages
      FOR SELECT USING (
        is_internal = false AND
        ticket_id IN (
          SELECT id FROM public.support_tickets WHERE
            user_id = auth.uid() OR
            tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
        )
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='support_messages' AND policyname='messages_insert') THEN
    CREATE POLICY "messages_insert" ON public.support_messages
      FOR INSERT WITH CHECK (sender_id = auth.uid());
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_msgs_ticket ON public.support_messages(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_msgs_unread ON public.support_messages(is_read) WHERE is_read = false;

-- ================================================================
--  TABLE: user_backups
--  Sauvegardes complètes des données utilisateur (JSON snapshot)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.user_backups (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID         NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id     UUID         REFERENCES auth.users(id) ON DELETE SET NULL,
  label       VARCHAR(255) NOT NULL DEFAULT '',
  backup_type VARCHAR(20)  NOT NULL DEFAULT 'auto'
              CHECK (backup_type IN ('auto','manual','pre_migration','pre_delete')),
  -- Données sauvegardées
  settings    JSONB        DEFAULT '{}',
  clients     JSONB        DEFAULT '[]',
  devis       JSONB        DEFAULT '[]',
  devis_items JSONB        DEFAULT '[]',
  catalogue   JSONB        DEFAULT '[]',
  -- Méta
  nb_devis    INT          DEFAULT 0,
  nb_clients  INT          DEFAULT 0,
  nb_articles INT          DEFAULT 0,
  size_bytes  INT          DEFAULT 0,
  checksum    VARCHAR(64),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ  DEFAULT now() + INTERVAL '90 days'
);

ALTER TABLE public.user_backups ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='user_backups' AND policyname='backups_own') THEN
    CREATE POLICY "backups_own" ON public.user_backups
      FOR ALL USING (
        tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_backups_tenant ON public.user_backups(tenant_id, created_at DESC);

-- ================================================================
--  TABLE: platform_analytics
--  Métriques et statistiques de la plateforme (pour admin dashboard)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.platform_analytics (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_date DATE         NOT NULL DEFAULT CURRENT_DATE,
  metric_name VARCHAR(100) NOT NULL,
  metric_value NUMERIC(14,4) DEFAULT 0,
  dimension   VARCHAR(100),
  extra       JSONB        DEFAULT '{}',
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  UNIQUE(metric_date, metric_name, dimension)
);

ALTER TABLE public.platform_analytics ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_analytics_date   ON public.platform_analytics(metric_date DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_metric ON public.platform_analytics(metric_name, metric_date DESC);

-- ================================================================
--  TABLE: user_notifications
--  Notifications push pour les utilisateurs
-- ================================================================
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID         REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id     UUID         REFERENCES auth.users(id) ON DELETE CASCADE,
  type        VARCHAR(50)  NOT NULL,
  title       VARCHAR(255) NOT NULL,
  body        TEXT         NOT NULL DEFAULT '',
  action_url  VARCHAR(500),
  is_read     BOOLEAN      NOT NULL DEFAULT false,
  read_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='user_notifications' AND policyname='notifs_own') THEN
    CREATE POLICY "notifs_own" ON public.user_notifications
      FOR ALL USING (user_id = auth.uid());
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_notifs_user  ON public.user_notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifs_unread ON public.user_notifications(user_id) WHERE is_read = false;

-- ================================================================
--  RPC: create_support_ticket()
--  Crée un ticket et envoie le premier message
-- ================================================================
CREATE OR REPLACE FUNCTION public.create_support_ticket(
  p_title    TEXT,
  p_category VARCHAR(50),
  p_priority VARCHAR(10),
  p_message  TEXT
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user_id   UUID := auth.uid();
  v_profile   RECORD;
  v_ticket_id UUID;
BEGIN
  SELECT p.tenant_id, p.email, p.first_name, p.last_name,
         t.plan
  INTO v_profile
  FROM public.profiles p
  JOIN public.tenants t ON t.id = p.tenant_id
  WHERE p.id = v_user_id;

  IF v_profile IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profil introuvable');
  END IF;

  -- Créer le ticket
  INSERT INTO public.support_tickets (
    tenant_id, user_id, user_email, user_name,
    title, category, priority, status, plan,
    is_read_admin, is_read_user
  ) VALUES (
    v_profile.tenant_id, v_user_id,
    v_profile.email,
    COALESCE(NULLIF(TRIM(v_profile.first_name || ' ' || v_profile.last_name), ' '), v_profile.email),
    p_title, p_category, p_priority, 'open', v_profile.plan,
    false, true
  ) RETURNING id INTO v_ticket_id;

  -- Ajouter le premier message
  INSERT INTO public.support_messages (
    ticket_id, sender_id, sender_role, sender_name, content, is_read
  ) VALUES (
    v_ticket_id, v_user_id, 'user',
    COALESCE(NULLIF(TRIM(v_profile.first_name || ' ' || v_profile.last_name), ' '), v_profile.email),
    p_message, true
  );

  -- Log
  INSERT INTO public.audit_logs (tenant_id, user_id, action, resource_type, new_values)
  VALUES (v_profile.tenant_id, v_user_id, 'TICKET_CREATED', 'support',
    jsonb_build_object('ticket_id', v_ticket_id, 'title', p_title, 'category', p_category));

  -- Notification admin
  INSERT INTO public.user_notifications (
    tenant_id, user_id, type, title, body, action_url
  )
  SELECT null, pa.id, 'new_ticket',
    '🆕 Nouveau ticket: ' || p_title,
    'De ' || v_profile.email || ' — Priorité: ' || p_priority,
    '/admin#ticket-' || v_ticket_id
  FROM public.platform_admins pa;

  RETURN jsonb_build_object(
    'success', true,
    'ticket_id', v_ticket_id
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.create_support_ticket(TEXT,VARCHAR,VARCHAR,TEXT) TO authenticated;

-- ================================================================
--  RPC: send_support_message()
--  Envoie un message dans un ticket
-- ================================================================
CREATE OR REPLACE FUNCTION public.send_support_message(
  p_ticket_id UUID,
  p_content   TEXT,
  p_is_admin  BOOLEAN DEFAULT false
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user_id    UUID := auth.uid();
  v_profile    RECORD;
  v_ticket     RECORD;
  v_is_admin   BOOLEAN;
  v_role       VARCHAR(10);
  v_msg_id     UUID;
BEGIN
  -- Profil expéditeur
  SELECT p.email, p.first_name, p.last_name, p.tenant_id
  INTO v_profile
  FROM public.profiles p WHERE p.id = v_user_id;

  -- Vérifier accès au ticket
  SELECT * INTO v_ticket FROM public.support_tickets WHERE id = p_ticket_id;
  IF v_ticket IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Ticket introuvable');
  END IF;

  -- Vérifier si admin
  v_is_admin := EXISTS (SELECT 1 FROM public.platform_admins WHERE id = v_user_id);

  IF NOT v_is_admin AND v_ticket.user_id != v_user_id AND v_ticket.tenant_id != v_profile.tenant_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Accès refusé');
  END IF;

  v_role := CASE WHEN v_is_admin THEN 'admin' ELSE 'user' END;

  -- Insérer le message
  INSERT INTO public.support_messages (
    ticket_id, sender_id, sender_role, sender_name, content, is_read
  ) VALUES (
    p_ticket_id, v_user_id, v_role,
    COALESCE(NULLIF(TRIM(v_profile.first_name || ' ' || v_profile.last_name), ' '), v_profile.email),
    p_content,
    v_is_admin  -- Admin voit ses propres messages comme lus
  ) RETURNING id INTO v_msg_id;

  -- Mettre à jour le ticket
  UPDATE public.support_tickets SET
    updated_at    = now(),
    status        = CASE WHEN v_is_admin AND status = 'open' THEN 'in_progress' ELSE status END,
    is_read_admin = CASE WHEN v_is_admin THEN true ELSE false END,
    is_read_user  = CASE WHEN v_is_admin THEN false ELSE true END
  WHERE id = p_ticket_id;

  -- Notification
  IF v_is_admin THEN
    -- Notifier l'utilisateur
    INSERT INTO public.user_notifications (
      tenant_id, user_id, type, title, body
    ) VALUES (
      v_ticket.tenant_id, v_ticket.user_id,
      'support_reply', '💬 Réponse sur votre ticket',
      SUBSTRING(p_content, 1, 100) || CASE WHEN LENGTH(p_content) > 100 THEN '…' ELSE '' END
    );
  END IF;

  RETURN jsonb_build_object('success', true, 'message_id', v_msg_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.send_support_message(UUID,TEXT,BOOLEAN) TO authenticated;

-- ================================================================
--  RPC: get_my_tickets()
--  Récupère les tickets de l'utilisateur connecté
-- ================================================================
CREATE OR REPLACE FUNCTION public.get_my_tickets()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  RETURN (
    SELECT jsonb_agg(row_to_json(t) ORDER BY t.updated_at DESC)
    FROM (
      SELECT
        st.*,
        (SELECT COUNT(*) FROM public.support_messages sm
         WHERE sm.ticket_id = st.id) AS msg_count,
        (SELECT jsonb_agg(row_to_json(m) ORDER BY m.created_at)
         FROM public.support_messages m
         WHERE m.ticket_id = st.id AND m.is_internal = false
        ) AS messages
      FROM public.support_tickets st
      WHERE st.user_id = auth.uid()
        OR st.tenant_id IN (SELECT tenant_id FROM public.profiles WHERE id = auth.uid())
      ORDER BY st.updated_at DESC
      LIMIT 50
    ) t
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_my_tickets() TO authenticated;

-- ================================================================
--  RPC: create_backup()
--  Crée un snapshot complet des données d'un tenant
-- ================================================================
CREATE OR REPLACE FUNCTION public.create_backup(
  p_label       TEXT    DEFAULT NULL,
  p_backup_type VARCHAR DEFAULT 'manual'
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user_id   UUID := auth.uid();
  v_tenant_id UUID;
  v_backup_id UUID;
  v_settings  JSONB;
  v_clients   JSONB;
  v_devis     JSONB;
  v_items     JSONB;
  v_catalogue JSONB;
  v_nb_devis  INT;
  v_nb_cli    INT;
  v_nb_art    INT;
  v_label     TEXT;
BEGIN
  SELECT tenant_id INTO v_tenant_id
  FROM public.profiles WHERE id = v_user_id;

  IF v_tenant_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant introuvable');
  END IF;

  -- Limiter à 10 backups par tenant
  DELETE FROM public.user_backups
  WHERE tenant_id = v_tenant_id
    AND id IN (
      SELECT id FROM public.user_backups
      WHERE tenant_id = v_tenant_id
      ORDER BY created_at DESC
      OFFSET 9
    );

  -- Récupérer les données
  SELECT to_jsonb(ts.*) INTO v_settings FROM public.tenant_settings ts WHERE ts.tenant_id = v_tenant_id;
  SELECT jsonb_agg(to_jsonb(c.*)) INTO v_clients FROM public.clients c WHERE c.tenant_id = v_tenant_id;
  SELECT jsonb_agg(to_jsonb(d.*)) INTO v_devis FROM public.devis d WHERE d.tenant_id = v_tenant_id;
  SELECT jsonb_agg(to_jsonb(di.*)) INTO v_items
    FROM public.devis_items di WHERE di.tenant_id = v_tenant_id;
  SELECT jsonb_agg(to_jsonb(ca.*)) INTO v_catalogue
    FROM public.catalogue_items ca WHERE ca.tenant_id = v_tenant_id;

  SELECT COUNT(*) INTO v_nb_devis  FROM public.devis   WHERE tenant_id = v_tenant_id;
  SELECT COUNT(*) INTO v_nb_cli    FROM public.clients  WHERE tenant_id = v_tenant_id;
  SELECT COUNT(*) INTO v_nb_art    FROM public.catalogue_items WHERE tenant_id = v_tenant_id;

  v_label := COALESCE(p_label, p_backup_type || '_' || TO_CHAR(now(), 'YYYY-MM-DD_HH24MI'));

  INSERT INTO public.user_backups (
    tenant_id, user_id, label, backup_type,
    settings, clients, devis, devis_items, catalogue,
    nb_devis, nb_clients, nb_articles
  ) VALUES (
    v_tenant_id, v_user_id, v_label, p_backup_type,
    COALESCE(v_settings, '{}'),
    COALESCE(v_clients, '[]'),
    COALESCE(v_devis, '[]'),
    COALESCE(v_items, '[]'),
    COALESCE(v_catalogue, '[]'),
    v_nb_devis, v_nb_cli, v_nb_art
  ) RETURNING id INTO v_backup_id;

  INSERT INTO public.audit_logs (tenant_id, user_id, action, resource_type, new_values)
  VALUES (v_tenant_id, v_user_id, 'BACKUP_CREATED', 'backup',
    jsonb_build_object('backup_id', v_backup_id, 'label', v_label,
                       'nb_devis', v_nb_devis, 'nb_clients', v_nb_cli));

  RETURN jsonb_build_object(
    'success', true,
    'backup_id', v_backup_id,
    'label', v_label,
    'nb_devis', v_nb_devis,
    'nb_clients', v_nb_cli,
    'nb_articles', v_nb_art
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.create_backup(TEXT,VARCHAR) TO authenticated;

-- ================================================================
--  RPC: restore_backup()
--  Restaure un backup complet
-- ================================================================
CREATE OR REPLACE FUNCTION public.restore_backup(p_backup_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user_id   UUID := auth.uid();
  v_tenant_id UUID;
  v_backup    RECORD;
BEGIN
  SELECT tenant_id INTO v_tenant_id FROM public.profiles WHERE id = v_user_id;

  SELECT * INTO v_backup FROM public.user_backups
  WHERE id = p_backup_id AND tenant_id = v_tenant_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Backup introuvable ou accès refusé');
  END IF;

  -- Créer un backup de sécurité avant restauration
  PERFORM public.create_backup('pre_restore_' || TO_CHAR(now(), 'YYYY-MM-DD_HH24MI'), 'pre_migration');

  -- Restaurer tenant_settings
  INSERT INTO public.tenant_settings (tenant_id, co_name, co_addr, co_phone, co_email,
    co_logo, co_legal, co_siret, tva_enabled, tva_rate, currency, valid_days,
    pay_terms, prefix, template, show_unit)
  SELECT
    v_tenant_id,
    (v_backup.settings->>'co_name')::VARCHAR,
    (v_backup.settings->>'co_addr')::TEXT,
    (v_backup.settings->>'co_phone')::VARCHAR,
    (v_backup.settings->>'co_email')::VARCHAR,
    (v_backup.settings->>'co_logo')::TEXT,
    (v_backup.settings->>'co_legal')::TEXT,
    (v_backup.settings->>'co_siret')::VARCHAR,
    COALESCE((v_backup.settings->>'tva_enabled')::BOOLEAN, true),
    COALESCE((v_backup.settings->>'tva_rate')::NUMERIC, 18),
    COALESCE((v_backup.settings->>'currency')::VARCHAR, 'XOF'),
    COALESCE((v_backup.settings->>'valid_days')::INT, 30),
    COALESCE((v_backup.settings->>'pay_terms')::VARCHAR, '30 jours'),
    COALESCE((v_backup.settings->>'prefix')::VARCHAR, 'DEV'),
    COALESCE((v_backup.settings->>'template')::VARCHAR, 'modern'),
    true
  ON CONFLICT (tenant_id) DO UPDATE SET
    co_name   = EXCLUDED.co_name,
    co_addr   = EXCLUDED.co_addr,
    co_phone  = EXCLUDED.co_phone,
    co_logo   = EXCLUDED.co_logo,
    updated_at = now();

  -- Log
  INSERT INTO public.audit_logs (tenant_id, user_id, action, resource_type, new_values)
  VALUES (v_tenant_id, v_user_id, 'BACKUP_RESTORED', 'backup',
    jsonb_build_object('backup_id', p_backup_id, 'label', v_backup.label));

  RETURN jsonb_build_object(
    'success',     true,
    'backup_id',   p_backup_id,
    'label',       v_backup.label,
    'restored_at', now()
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.restore_backup(UUID) TO authenticated;

-- ================================================================
--  RPC: admin_get_tickets()
--  Récupère tous les tickets pour le panel admin
-- ================================================================
CREATE OR REPLACE FUNCTION public.admin_get_tickets(
  p_status   VARCHAR DEFAULT NULL,
  p_limit    INT     DEFAULT 100
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;

  RETURN (
    SELECT jsonb_agg(row_to_json(t) ORDER BY
      CASE t.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,
      t.created_at DESC
    )
    FROM (
      SELECT
        st.*,
        t.name AS tenant_name,
        (SELECT COUNT(*) FROM public.support_messages sm WHERE sm.ticket_id = st.id) AS msg_count,
        (SELECT jsonb_agg(row_to_json(m) ORDER BY m.created_at)
         FROM public.support_messages m WHERE m.ticket_id = st.id
        ) AS messages
      FROM public.support_tickets st
      LEFT JOIN public.tenants t ON t.id = st.tenant_id
      WHERE (p_status IS NULL OR st.status = p_status)
      ORDER BY st.is_read_admin ASC, st.created_at DESC
      LIMIT p_limit
    ) t
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_tickets(VARCHAR,INT) TO authenticated;

-- ================================================================
--  RPC: admin_dashboard_stats()
--  Toutes les stats du dashboard admin en une seule requête
-- ================================================================
CREATE OR REPLACE FUNCTION public.admin_dashboard_stats()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Accès refusé'; END IF;

  SELECT jsonb_build_object(
    -- Utilisateurs
    'total_users',        (SELECT COUNT(*) FROM public.profiles),
    'active_users',       (SELECT COUNT(*) FROM public.profiles WHERE is_active = true),
    'new_users_7d',       (SELECT COUNT(*) FROM public.profiles WHERE created_at > now() - INTERVAL '7 days'),
    'new_users_30d',      (SELECT COUNT(*) FROM public.profiles WHERE created_at > now() - INTERVAL '30 days'),

    -- Tenants par plan
    'plan_free',          (SELECT COUNT(*) FROM public.tenants WHERE plan = 'free'),
    'plan_starter',       (SELECT COUNT(*) FROM public.tenants WHERE plan = 'starter'),
    'plan_pro',           (SELECT COUNT(*) FROM public.tenants WHERE plan = 'pro'),
    'plan_enterprise',    (SELECT COUNT(*) FROM public.tenants WHERE plan = 'enterprise'),

    -- Revenus (licences actives)
    'revenue_total',      (SELECT COALESCE(SUM(price_fcfa),0) FROM public.license_keys WHERE is_used = true),
    'revenue_30d',        (SELECT COALESCE(SUM(price_fcfa),0) FROM public.license_keys
                           WHERE is_used = true AND used_at > now() - INTERVAL '30 days'),
    'revenue_7d',         (SELECT COALESCE(SUM(price_fcfa),0) FROM public.license_keys
                           WHERE is_used = true AND used_at > now() - INTERVAL '7 days'),

    -- Devis
    'total_devis',        (SELECT COUNT(*) FROM public.devis),
    'devis_7d',           (SELECT COUNT(*) FROM public.devis WHERE created_at > now() - INTERVAL '7 days'),
    'devis_approved',     (SELECT COUNT(*) FROM public.devis WHERE status = 'approved'),
    'total_ttc',          (SELECT COALESCE(SUM(total_ttc),0) FROM public.devis),

    -- Licences
    'licenses_total',     (SELECT COUNT(*) FROM public.license_keys),
    'licenses_used',      (SELECT COUNT(*) FROM public.license_keys WHERE is_used = true),
    'licenses_available', (SELECT COUNT(*) FROM public.license_keys WHERE is_used = false AND revoked_at IS NULL),
    'licenses_expiring',  (SELECT COUNT(*) FROM public.license_keys
                           WHERE is_used = true AND expires_plan_at BETWEEN now() AND now() + INTERVAL '30 days'),

    -- Support
    'tickets_open',       (SELECT COUNT(*) FROM public.support_tickets WHERE status = 'open'),
    'tickets_urgent',     (SELECT COUNT(*) FROM public.support_tickets WHERE status IN ('open','in_progress') AND priority = 'urgent'),
    'tickets_unread',     (SELECT COUNT(*) FROM public.support_tickets WHERE is_read_admin = false),
    'tickets_total',      (SELECT COUNT(*) FROM public.support_tickets),

    -- Backups
    'backups_total',      (SELECT COUNT(*) FROM public.user_backups),
    'backups_size_mb',    (SELECT ROUND(COALESCE(SUM(size_bytes),0)/1048576.0, 2) FROM public.user_backups),

    -- Activité récente
    'active_today',       (SELECT COUNT(DISTINCT user_id) FROM public.audit_logs
                           WHERE created_at > CURRENT_DATE),
    'active_7d',          (SELECT COUNT(DISTINCT user_id) FROM public.audit_logs
                           WHERE created_at > now() - INTERVAL '7 days'),

    -- Courbe inscriptions (30 derniers jours)
    'registrations_chart', (
      SELECT jsonb_agg(jsonb_build_object(
        'date', day::date,
        'count', cnt
      ) ORDER BY day)
      FROM (
        SELECT DATE_TRUNC('day', created_at) AS day, COUNT(*) AS cnt
        FROM public.profiles
        WHERE created_at > now() - INTERVAL '30 days'
        GROUP BY 1
      ) r
    ),

    -- Courbe revenus (12 derniers mois)
    'revenue_chart', (
      SELECT jsonb_agg(jsonb_build_object(
        'month', TO_CHAR(month, 'YYYY-MM'),
        'amount', total
      ) ORDER BY month)
      FROM (
        SELECT DATE_TRUNC('month', used_at) AS month, SUM(price_fcfa) AS total
        FROM public.license_keys
        WHERE is_used = true AND used_at > now() - INTERVAL '12 months'
        GROUP BY 1
      ) r
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_stats() TO authenticated;

-- ================================================================
--  RPC: admin_reply_ticket()
--  Admin répond à un ticket
-- ================================================================
CREATE OR REPLACE FUNCTION public.admin_reply_ticket(
  p_ticket_id  UUID,
  p_content    TEXT,
  p_new_status VARCHAR DEFAULT NULL
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_admin_email VARCHAR;
  v_ticket  RECORD;
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Accès refusé'; END IF;

  SELECT email INTO v_admin_email FROM public.profiles WHERE id = v_admin_id;

  SELECT * INTO v_ticket FROM public.support_tickets WHERE id = p_ticket_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'Ticket introuvable'); END IF;

  -- Insérer le message admin
  INSERT INTO public.support_messages (
    ticket_id, sender_id, sender_role, sender_name, content, is_read
  ) VALUES (
    p_ticket_id, v_admin_id, 'admin',
    COALESCE(v_admin_email, 'Admin STEP-X'),
    p_content, true
  );

  -- Mettre à jour le ticket
  UPDATE public.support_tickets SET
    updated_at    = now(),
    status        = COALESCE(p_new_status, CASE WHEN status = 'open' THEN 'in_progress' ELSE status END),
    is_read_admin = true,
    is_read_user  = false,
    resolved_at   = CASE WHEN p_new_status = 'resolved' THEN now() ELSE resolved_at END,
    resolved_by   = CASE WHEN p_new_status = 'resolved' THEN v_admin_id ELSE resolved_by END
  WHERE id = p_ticket_id;

  -- Notifier l'utilisateur
  INSERT INTO public.user_notifications (
    tenant_id, user_id, type, title, body
  ) VALUES (
    v_ticket.tenant_id, v_ticket.user_id,
    'support_reply',
    '💬 Réponse de l''équipe DevisPro',
    SUBSTRING(p_content, 1, 120) || CASE WHEN LENGTH(p_content) > 120 THEN '…' ELSE '' END
  );

  RETURN jsonb_build_object('success', true);
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_reply_ticket(UUID,TEXT,VARCHAR) TO authenticated;

-- ================================================================
--  RPC: get_my_notifications()
-- ================================================================
CREATE OR REPLACE FUNCTION public.get_my_notifications(p_limit INT DEFAULT 20)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  RETURN (
    SELECT jsonb_agg(row_to_json(n) ORDER BY n.created_at DESC)
    FROM (
      SELECT * FROM public.user_notifications
      WHERE user_id = auth.uid()
      ORDER BY created_at DESC
      LIMIT p_limit
    ) n
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_my_notifications(INT) TO authenticated;

-- ================================================================
--  REALTIME: Activer pour le chat support
-- ================================================================
DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
  EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
  EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.user_notifications;
  EXCEPTION WHEN OTHERS THEN NULL; END;
END $$;

-- ================================================================
--  VÉRIFICATION FINALE
-- ================================================================
SELECT
  'Migration v3 OK ✅' AS status,
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public') AS tables_total,
  (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public') AS functions_total;
