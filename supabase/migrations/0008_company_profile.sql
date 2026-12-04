-- =====================================================================
--  DevisPro V2 — 0008_company_profile.sql
--  Profil de l'entreprise pour l'IMPRESSION des devis : coordonnées, logo, couleur, mentions,
--  moyens de paiement et modèle d'impression par défaut.
--
--  - Une ligne par entreprise (clé = tenant_id). Lecture : tout membre. Écriture : propriétaire/administrateur
--    (comme `tenants`). Pas de suppression (la ligne disparaît avec l'entreprise).
--  - Le logo est stocké en data-URL (PNG/JPEG/WebP seulement, jamais SVG : un SVG peut contenir du script),
--    plafonné à ~190 Ko ; l'application le réduit avant envoi (≈ 20-60 Ko). Pas de Storage : aucune URL publique,
--    aucune politique de fichier à maintenir, et l'impression ne dépend d'aucun téléchargement externe.
--  - Le nom du modèle d'impression est libre côté base (3-20 lettres minuscules) : ajouter un modèle plus tard ne demande
--    pas de migration ; l'application retombe sur « classique » si le nom est inconnu.
--  Règle : aucun droit par défaut ; tout est accordé colonne par colonne en bas de fichier.
-- =====================================================================
create table public.company_profiles (
  tenant_id         uuid primary key references public.tenants(id) on delete cascade,
  legal_name        text check (char_length(legal_name) <= 160),        -- raison sociale (sinon : nom de l'entreprise)
  tagline           text check (char_length(tagline) <= 160),           -- « Électricité · Plomberie · Maçonnerie »
  address           text check (char_length(address) <= 400),
  phone             text check (char_length(phone) <= 60),
  email             text check (char_length(email) <= 254),
  website           text check (char_length(website) <= 200),
  tax_id            text check (char_length(tax_id) <= 60),             -- NIF / IFU
  registration_no   text check (char_length(registration_no) <= 60),    -- RCCM
  payment_info      text check (char_length(payment_info) <= 600),      -- banque, Mobile Money…
  footer_text       text check (char_length(footer_text) <= 600),       -- mentions légales / conditions de pied de page
  logo              text check (logo is null or (char_length(logo) <= 262144 and logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$')),
  accent            text not null default '#1e3a8a' check (accent ~ '^#[0-9a-fA-F]{6}$'),
  template          text not null default 'classique' check (template ~ '^[a-z]{3,20}$'),
  show_signature    boolean not null default true,                      -- cadres « Pour l'entreprise » / « Bon pour accord »
  show_amount_words boolean not null default true,                      -- « Arrêté le présent devis à la somme de … »
  show_breakdown    boolean not null default false,                     -- annexe « détail des prix » des lignes qui en ont un
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create trigger trg_touch before update on public.company_profiles
  for each row execute function private.touch_updated_at();

alter table public.company_profiles enable row level security;
create policy company_select on public.company_profiles for select to authenticated using (private.is_member(tenant_id));
create policy company_insert on public.company_profiles for insert to authenticated
  with check (private.has_role(tenant_id, array['owner','admin']::public.tenant_role[]));
create policy company_update on public.company_profiles for update to authenticated
  using (private.has_role(tenant_id, array['owner','admin']::public.tenant_role[]))
  with check (private.has_role(tenant_id, array['owner','admin']::public.tenant_role[]));

revoke all on public.company_profiles from public, anon, authenticated;
grant select on public.company_profiles to authenticated;
grant insert (tenant_id, legal_name, tagline, address, phone, email, website, tax_id, registration_no, payment_info, footer_text,
              logo, accent, template, show_signature, show_amount_words, show_breakdown)
  on public.company_profiles to authenticated;
grant update (legal_name, tagline, address, phone, email, website, tax_id, registration_no, payment_info, footer_text,
              logo, accent, template, show_signature, show_amount_words, show_breakdown)
  on public.company_profiles to authenticated;
