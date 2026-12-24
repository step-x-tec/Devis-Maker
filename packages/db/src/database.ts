/**
 * Types de la base — ÉCRITS À LA MAIN pour correspondre à supabase/migrations/0001 à 0010.
 * Une fois le projet Supabase de dev créé, les régénérer : `npm run db:types`
 * (écrit database.generated.ts) puis remplacer cet export par le fichier généré.
 *
 * `license_keys.key_hash` est volontairement absent : cette colonne n'est jamais lisible côté client.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type TenantRole = 'owner' | 'admin' | 'member' | 'viewer';
type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';
type ThreadStatus = 'open' | 'pending' | 'closed';
type AuthorKind = 'user' | 'staff';

export interface Database {
  public: {
    Tables: {
      plans: {
        Row: {
          code: string;
          name: string;
          price_month_xof: number;
          price_year_xof: number;
          max_quotes: number | null;
          max_clients: number | null;
          max_members: number | null;
          ai_credits_month: number | null;
          cloud_sync: boolean;
          sort_order: number;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      tenants: {
        Row: {
          id: string;
          name: string;
          country: string;
          currency: string;
          plan_code: string;
          plan_expires_at: string | null;
          suspended_at: string | null;
          quote_seq: number;
          invoice_seq: number;
          amendment_seq: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: { name?: string; country?: string; currency?: string };
        Relationships: [];
      };
      memberships: {
        Row: { tenant_id: string; user_id: string; role: TenantRole; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      profiles: {
        Row: {
          user_id: string;
          display_name: string | null;
          phone: string | null;
          locale: 'fr' | 'en';
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: { display_name?: string | null; phone?: string | null; locale?: 'fr' | 'en' };
        Relationships: [];
      };
      clients: {
        Row: {
          id: string;
          tenant_id: string;
          name: string;
          email: string | null;
          phone: string | null;
          address: string | null;
          tax_id: string | null;
          notes: string | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          name: string;
          email?: string | null;
          phone?: string | null;
          address?: string | null;
          tax_id?: string | null;
          notes?: string | null;
        };
        Update: {
          name?: string;
          email?: string | null;
          phone?: string | null;
          address?: string | null;
          tax_id?: string | null;
          notes?: string | null;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      quotes: {
        Row: {
          id: string;
          tenant_id: string;
          client_id: string | null;
          number: string;
          title: string;
          status: QuoteStatus;
          currency: string;
          tva_rate: number;
          discount_pct: number;
          issued_on: string;
          valid_until: string | null;
          notes: string | null;
          numbering: 'none' | 'flat' | 'lot' | 'roman' | 'hundreds';
          subtotal: number;
          discount_amount: number;
          tax_amount: number;
          total: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          client_id?: string | null;
          title: string;
          status?: QuoteStatus;
          currency?: string;
          tva_rate?: number;
          discount_pct?: number;
          issued_on?: string;
          valid_until?: string | null;
          notes?: string | null;
          numbering?: 'none' | 'flat' | 'lot' | 'roman' | 'hundreds';
          created_by: string;
        };
        Update: {
          client_id?: string | null;
          title?: string;
          status?: QuoteStatus;
          currency?: string;
          tva_rate?: number;
          discount_pct?: number;
          issued_on?: string;
          valid_until?: string | null;
          notes?: string | null;
          numbering?: 'none' | 'flat' | 'lot' | 'roman' | 'hundreds';
        };
        Relationships: [
          {
            foreignKeyName: 'quotes_client_id_tenant_id_fkey';
            columns: ['client_id', 'tenant_id'];
            isOneToOne: false;
            referencedRelation: 'clients';
            referencedColumns: ['id', 'tenant_id'];
          },
        ];
      };
      quote_items: {
        Row: {
          id: string;
          tenant_id: string;
          quote_id: string;
          position: number;
          label: string;
          unit: string;
          qty: number;
          unit_price: number;
          breakdown: Json | null;
          kind: 'article' | 'labor';
          pct: number | null;
          client_supplied: boolean;
          metre: Json | null;
          section_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          quote_id: string;
          position?: number;
          label: string;
          unit?: string;
          qty?: number;
          unit_price?: number;
          breakdown?: Json | null;
          kind?: 'article' | 'labor';
          pct?: number | null;
          client_supplied?: boolean;
          metre?: Json | null;
          section_id?: string | null;
        };
        Update: { position?: number; label?: string; unit?: string; qty?: number; unit_price?: number; breakdown?: Json | null; kind?: 'article' | 'labor'; pct?: number | null; section_id?: string | null; client_supplied?: boolean; metre?: Json | null };
        Relationships: [];
      };
      proformas: {
        Row: {
          id: string;
          tenant_id: string;
          quote_id: string;
          number: string | null;
          status: 'draft' | 'issued' | 'converted' | 'void';
          valid_until: string | null;
          notes: string | null;
          issued_on: string | null;
          total: number | null;
          snapshot: Json | null;
          issuer: Json | null;
          recipient: Json | null;
          invoice_id: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: { id?: string; tenant_id: string; quote_id: string; valid_until?: string | null; notes?: string | null; created_by: string };
        Update: { valid_until?: string | null; notes?: string | null; status?: 'draft' | 'issued' | 'void' };
        Relationships: [];
      };
      price_requests: {
        // `token_hash` n'est lisible par personne côté client : toujours lister les colonnes (jamais select('*'))
        Row: {
          id: string;
          tenant_id: string;
          quote_id: string;
          supplier_name: string;
          title: string;
          note: string | null;
          markup_pct: number;
          auto_apply: boolean;
          status: 'open' | 'submitted' | 'applied' | 'revoked';
          expires_at: string;
          submitted_at: string | null;
          responder_name: string | null;
          responder_comment: string | null;
          offer_valid_until: string | null;
          applied_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: { supplier_name?: string; title?: string; note?: string | null; markup_pct?: number; auto_apply?: boolean };
        Relationships: [];
      };
      price_request_lines: {
        Row: {
          id: string;
          tenant_id: string;
          request_id: string;
          item_id: string | null;
          position: number;
          label: string;
          unit: string;
          qty: number;
          supplier_price: number | null;
          supplier_note: string | null;
          applied: boolean;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      quote_sections: {
        Row: { id: string; tenant_id: string; quote_id: string; title: string; position: number; created_at: string };
        Insert: { id?: string; tenant_id: string; quote_id: string; title: string; position?: number };
        Update: { title?: string; position?: number };
        Relationships: [];
      };
      license_keys: {
        Row: {
          id: string;
          key_hint: string;
          plan_code: string;
          duration_days: number;
          created_at: string;
          redeemed_by_tenant: string | null;
          redeemed_at: string | null;
          revoked_at: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      audit_log: {
        Row: {
          id: number;
          tenant_id: string | null;
          actor_id: string | null;
          action: string;
          entity: string | null;
          entity_id: string | null;
          meta: Json;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      support_threads: {
        Row: {
          id: string;
          tenant_id: string;
          created_by: string;
          subject: string;
          status: ThreadStatus;
          last_message_at: string;
          created_at: string;
        };
        Insert: { id?: string; tenant_id: string; created_by: string; subject: string };
        Update: { status?: ThreadStatus };
        Relationships: [];
      };
      support_messages: {
        Row: {
          id: string;
          thread_id: string;
          tenant_id: string;
          author_id: string;
          author_kind: AuthorKind;
          body: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          thread_id: string;
          tenant_id: string;
          author_id: string;
          author_kind?: AuthorKind;
          body: string;
        };
        Update: never;
        Relationships: [];
      };
      catalog_items: {
        Row: {
          id: string;
          tenant_id: string;
          label: string;
          unit: string;
          unit_price: number;
          category: string | null;
          label_en: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          label: string;
          unit?: string;
          unit_price?: number;
          category?: string | null;
          label_en?: string | null;
        };
        Update: { label?: string; unit?: string; unit_price?: number; category?: string | null; label_en?: string | null };
        Relationships: [];
      };
      labor_rates: {
        Row: { id: string; tenant_id: string; trade: string; unit: 'h' | 'j'; rate: number; created_at: string; updated_at: string };
        Insert: { id?: string; tenant_id: string; trade: string; unit?: 'h' | 'j'; rate?: number };
        Update: { trade?: string; unit?: 'h' | 'j'; rate?: number };
        Relationships: [];
      };
      quote_templates: {
        Row: { id: string; tenant_id: string; name: string; trade: string | null; notes: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; tenant_id: string; name: string; trade?: string | null; notes?: string | null };
        Update: { name?: string; trade?: string | null; notes?: string | null };
        Relationships: [];
      };
      quote_template_items: {
        Row: {
          id: string;
          tenant_id: string;
          template_id: string;
          position: number;
          label: string;
          unit: string;
          qty: number;
          unit_price: number;
          breakdown: Json | null;
          kind: 'article' | 'labor';
          pct: number | null;
          section: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          template_id: string;
          position?: number;
          label: string;
          unit?: string;
          qty?: number;
          unit_price?: number;
          breakdown?: Json | null;
          kind?: 'article' | 'labor';
          pct?: number | null;
          section?: string | null;
        };
        Update: { position?: number; label?: string; unit?: string; qty?: number; unit_price?: number; breakdown?: Json | null; kind?: 'article' | 'labor'; pct?: number | null; section?: string | null };
        Relationships: [];
      };
      company_profiles: {
        Row: {
          tenant_id: string;
          legal_name: string | null;
          tagline: string | null;
          address: string | null;
          phone: string | null;
          email: string | null;
          website: string | null;
          tax_id: string | null;
          registration_no: string | null;
          payment_info: string | null;
          footer_text: string | null;
          logo: string | null;
          accent: string;
          template: string;
          show_signature: boolean;
          show_amount_words: boolean;
          show_breakdown: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          tenant_id: string;
          legal_name?: string | null;
          tagline?: string | null;
          address?: string | null;
          phone?: string | null;
          email?: string | null;
          website?: string | null;
          tax_id?: string | null;
          registration_no?: string | null;
          payment_info?: string | null;
          footer_text?: string | null;
          logo?: string | null;
          accent?: string;
          template?: string;
          show_signature?: boolean;
          show_amount_words?: boolean;
          show_breakdown?: boolean;
        };
        Update: {
          legal_name?: string | null;
          tagline?: string | null;
          address?: string | null;
          phone?: string | null;
          email?: string | null;
          website?: string | null;
          tax_id?: string | null;
          registration_no?: string | null;
          payment_info?: string | null;
          footer_text?: string | null;
          logo?: string | null;
          accent?: string;
          template?: string;
          show_signature?: boolean;
          show_amount_words?: boolean;
          show_breakdown?: boolean;
        };
        Relationships: [];
      };
      invoices: {
        Row: {
          id: string;
          tenant_id: string;
          quote_id: string;
          number: string | null;
          label: string;
          position: number;
          mode: 'percent' | 'fixed' | 'balance';
          pct: number | null;
          requested: number | null;
          total: number;
          net: number;
          tax: number;
          paid: number;
          status: 'planned' | 'issued' | 'void';
          issued_on: string | null;
          due_on: string | null;
          notes: string | null;
          /** Instantané figé à l'émission (émetteur / client) : jamais écrit par le client. */
          issuer: Json | null;
          recipient: Json | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          quote_id: string;
          label: string;
          position?: number;
          mode: 'percent' | 'fixed' | 'balance';
          pct?: number | null;
          requested?: number | null;
          due_on?: string | null;
          notes?: string | null;
          created_by?: string | null;
        };
        Update: {
          label?: string;
          position?: number;
          mode?: 'percent' | 'fixed' | 'balance';
          pct?: number | null;
          requested?: number | null;
          due_on?: string | null;
          notes?: string | null;
          status?: 'planned' | 'issued' | 'void';
        };
        Relationships: [];
      };
      payments: {
        Row: {
          id: string;
          tenant_id: string;
          invoice_id: string;
          paid_on: string;
          method: 'cash' | 'mobile_money' | 'bank_transfer' | 'cheque';
          amount: number;
          provider: string | null;
          reference: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          invoice_id: string;
          paid_on?: string;
          method: 'cash' | 'mobile_money' | 'bank_transfer' | 'cheque';
          amount: number;
          provider?: string | null;
          reference?: string | null;
          created_by?: string | null;
        };
        Update: {
          paid_on?: string;
          method?: 'cash' | 'mobile_money' | 'bank_transfer' | 'cheque';
          amount?: number;
          provider?: string | null;
          reference?: string | null;
        };
        Relationships: [];
      };
      projects: {
        Row: {
          id: string;
          tenant_id: string;
          quote_id: string;
          name: string;
          status: 'active' | 'paused' | 'done';
          started_on: string;
          due_on: string | null;
          notes: string | null;
          /** Boutons de raccourci d'avancement choisis (null = 0/25/50/75/100). */
          quick_pcts: number[] | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          quote_id: string;
          name: string;
          status?: 'active' | 'paused' | 'done';
          started_on?: string;
          due_on?: string | null;
          notes?: string | null;
          created_by: string;
        };
        Update: { name?: string; status?: 'active' | 'paused' | 'done'; started_on?: string; due_on?: string | null; notes?: string | null; quick_pcts?: number[] | null };
        Relationships: [];
      };
      /** Créée par le serveur (trigger à la création du chantier) ; le client ne peut que modifier `pct`. */
      item_progress: {
        Row: {
          item_id: string;
          tenant_id: string;
          quote_id: string;
          project_id: string;
          pct: number;
          note: string | null;
          done_on: string | null;
          qty_purchased: number;
          qty_used: number;
          phase_id: string | null;
          updated_at: string;
        };
        Insert: never;
        Update: { pct?: number; note?: string | null; done_on?: string | null; qty_purchased?: number; qty_used?: number; phase_id?: string | null };
        Relationships: [];
      };
      /** Phases nommées d'un chantier (Fondations, Élévation…). */
      project_phases: {
        Row: { id: string; tenant_id: string; project_id: string; name: string; position: number; created_at: string };
        Insert: { id?: string; tenant_id: string; project_id: string; name: string; position?: number };
        Update: { name?: string; position?: number };
        Relationships: [];
      };
      /** Étapes d'une ligne : dès qu'il y en a, le % de la ligne est déduit des étapes cochées (par la base). */
      progress_steps: {
        Row: { id: string; tenant_id: string; project_id: string; item_id: string; label: string; position: number; done: boolean; created_at: string };
        Insert: { id?: string; tenant_id: string; project_id: string; item_id: string; label: string; position?: number; done?: boolean };
        Update: { label?: string; position?: number; done?: boolean };
        Relationships: [];
      };
      project_expenses: {
        Row: {
          id: string;
          tenant_id: string;
          project_id: string;
          incurred_on: string;
          kind: 'material' | 'labor' | 'equipment' | 'other';
          label: string;
          amount: number;
          qty: number | null;
          unit: string | null;
          supplier: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          project_id: string;
          incurred_on?: string;
          kind: 'material' | 'labor' | 'equipment' | 'other';
          label: string;
          amount: number;
          qty?: number | null;
          unit?: string | null;
          supplier?: string | null;
          created_by: string;
        };
        Update: {
          incurred_on?: string;
          kind?: 'material' | 'labor' | 'equipment' | 'other';
          label?: string;
          amount?: number;
          qty?: number | null;
          unit?: string | null;
          supplier?: string | null;
        };
        Relationships: [];
      };
      site_logs: {
        Row: {
          id: string;
          tenant_id: string;
          project_id: string;
          log_on: string;
          weather: 'sun' | 'cloud' | 'rain' | 'storm' | null;
          workers: number | null;
          summary: string;
          issues: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          project_id: string;
          log_on?: string;
          weather?: 'sun' | 'cloud' | 'rain' | 'storm' | null;
          workers?: number | null;
          summary: string;
          issues?: string | null;
          created_by: string;
        };
        Update: { log_on?: string; weather?: 'sun' | 'cloud' | 'rain' | 'storm' | null; workers?: number | null; summary?: string; issues?: string | null };
        Relationships: [];
      };
      amendments: {
        Row: {
          id: string;
          tenant_id: string;
          quote_id: string;
          number: string;
          title: string;
          reason: string | null;
          status: 'draft' | 'accepted' | 'rejected' | 'void';
          currency: string;
          tva_rate: number;
          issued_on: string;
          accepted_on: string | null;
          subtotal: number;
          tax_amount: number;
          total: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: { id?: string; tenant_id: string; quote_id: string; title: string; reason?: string | null; issued_on?: string; created_by: string };
        Update: { title?: string; reason?: string | null; issued_on?: string; status?: 'draft' | 'accepted' | 'rejected' | 'void'; accepted_on?: string | null };
        Relationships: [];
      };
      amendment_items: {
        Row: {
          id: string;
          tenant_id: string;
          amendment_id: string;
          position: number;
          label: string;
          unit: string;
          qty: number;
          unit_price: number;
          sign: 1 | -1;
          base_item_id: string | null;
          pct: number;
          note: string | null;
          done_on: string | null;
          qty_purchased: number;
          qty_used: number;
          created_at: string;
        };
        Insert: { id?: string; tenant_id: string; amendment_id: string; position?: number; label: string; unit?: string; qty?: number; unit_price?: number; sign?: 1 | -1; base_item_id?: string | null };
        Update: { position?: number; label?: string; unit?: string; qty?: number; unit_price?: number; sign?: 1 | -1; base_item_id?: string | null; pct?: number; note?: string | null; done_on?: string | null; qty_purchased?: number; qty_used?: number };
        Relationships: [];
      };
      project_images: {
        Row: { project_id: string; tenant_id: string; image: string; created_by: string | null; created_at: string; updated_at: string };
        Insert: { project_id: string; tenant_id: string; image: string; created_by: string };
        Update: { image?: string };
        Relationships: [];
      };
      site_snags: {
        Row: {
          id: string;
          tenant_id: string;
          project_id: string;
          title: string;
          detail: string | null;
          location: string | null;
          status: 'open' | 'resolved';
          raised_on: string;
          resolved_on: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: { id?: string; tenant_id: string; project_id: string; title: string; detail?: string | null; location?: string | null; raised_on?: string; created_by: string };
        Update: { title?: string; detail?: string | null; location?: string | null; status?: 'open' | 'resolved'; resolved_on?: string | null };
        Relationships: [];
      };
      tenant_glossary: {
        Row: { id: string; tenant_id: string; lang: 'en'; source: string; target: string; created_at: string };
        Insert: { id?: string; tenant_id: string; lang?: 'en'; source: string; target: string };
        Update: { source?: string; target?: string };
        Relationships: [];
      };
      quote_translations: {
        Row: {
          quote_id: string;
          tenant_id: string;
          lang: 'en';
          content: Json;
          source_hash: string;
          reviewed: boolean;
          model: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          quote_id: string;
          tenant_id: string;
          lang: 'en';
          content: Json;
          source_hash: string;
          reviewed?: boolean;
          model?: string | null;
        };
        Update: { content?: Json; source_hash?: string; reviewed?: boolean; model?: string | null };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      save_quote_as_template: {
        Args: { p_quote: string; p_name: string; p_trade?: string | null; p_template?: string };
        Returns: string;
      };
      duplicate_quote: {
        Args: { p_source: string; p_new_id?: string; p_title?: string | null };
        Returns: string;
      };
      create_price_request: {
        Args: {
          p_id: string;
          p_quote: string;
          p_supplier: string;
          p_title: string;
          p_note?: string | null;
          p_markup?: number;
          p_auto_apply?: boolean;
          p_expires_days?: number;
          p_items?: string[];
        };
        Returns: string;
      };
      rotate_price_request_token: { Args: { p_request: string; p_expires_days?: number | null }; Returns: string };
      revoke_price_request: { Args: { p_request: string }; Returns: undefined };
      apply_price_request: { Args: { p_request: string; p_markup?: number | null }; Returns: number };
      rfq_get: { Args: { p_token: string }; Returns: Json };
      rfq_submit: { Args: { p_token: string; p_prices: Json; p_name: string; p_comment?: string | null; p_valid_until?: string | null }; Returns: boolean };
      convert_proforma: {
        Args: { p_proforma: string; p_invoice?: string };
        Returns: string;
      };
      receive_payment: {
        Args: { p_quote: string; p_amount: number; p_method: string; p_paid_on?: string; p_label?: string | null; p_provider?: string | null; p_reference?: string | null; p_invoice?: string };
        Returns: string;
      };
      ai_consume: { Args: { p_tenant: string; p_kind: 'translate_quote' }; Returns: string };
      ai_refund: { Args: { p_event: string }; Returns: boolean };
      ai_credits: {
        Args: { p_tenant: string };
        Returns: { limit: number | null; used: number; remaining: number | null };
      };
      create_tenant: {
        Args: { p_name: string; p_country?: string; p_currency?: string };
        Returns: string;
      };
      redeem_license: {
        Args: { p_tenant: string; p_key: string };
        Returns: Json;
      };
      admin_generate_license_keys: {
        Args: { p_plan: string; p_duration_days: number; p_qty?: number };
        Returns: { license_key: string; hint: string }[];
      };
      admin_revoke_license_key: { Args: { p_id: string }; Returns: undefined };
      am_i_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      admin_dashboard_stats: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_list_tenants: {
        Args: { p_limit?: number; p_offset?: number };
        Returns: {
          id: string;
          name: string;
          country: string;
          plan_code: string;
          plan_expires_at: string | null;
          suspended_at: string | null;
          created_at: string;
          owner_email: string | null;
          members: number;
          clients_count: number;
          quotes_count: number;
        }[];
      };
      admin_set_tenant_suspended: {
        Args: { p_tenant: string; p_suspended: boolean; p_reason?: string };
        Returns: undefined;
      };
      admin_grant_plan: {
        Args: { p_tenant: string; p_plan: string; p_days: number; p_reason: string };
        Returns: undefined;
      };
    };
    Enums: {
      tenant_role: TenantRole;
      quote_status: QuoteStatus;
      amendment_status: 'draft' | 'accepted' | 'rejected' | 'void';
      thread_status: ThreadStatus;
      author_kind: AuthorKind;
    };
    CompositeTypes: { [_ in never]: never };
  };
}

type Tables = Database['public']['Tables'];
export type Row<T extends keyof Tables> = Tables[T]['Row'];
export type AdminTenantRow = Database['public']['Functions']['admin_list_tenants']['Returns'][number];
export interface AdminStats {
  tenants_total: number;
  tenants_suspended: number;
  users_total: number;
  quotes_total: number;
  open_threads: number;
  licenses_available: number;
  licenses_redeemed: number;
  tenants_by_plan: Record<string, number>;
}
