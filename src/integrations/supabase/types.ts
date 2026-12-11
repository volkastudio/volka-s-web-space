export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      project_inquiries: {
        Row: {
          budget_range: string
          challenge: string | null
          company: string | null
          created_at: string
          email: string
          id: string
          name: string
          offer: string
          phone: string | null
          preferred_channel: string
          referral_source: string | null
          timeline: string
          vision: string
          internal_notes: string | null
          ip_hash: string | null
          locale: string | null
          notified_at: string | null
          notify_error: string | null
          status: string
          user_agent: string | null
          follow_up_at: string | null
          deal_value_eur: number | null
          lost_reason: string | null
          last_contacted_at: string | null
          first_response_at: string | null
          status_changed_at: string
          first_source: string | null
          first_referrer_host: string | null
          first_campaign: string | null
          first_landing_path: string | null
        }
        Insert: {
          budget_range: string
          challenge?: string | null
          company?: string | null
          created_at?: string
          email: string
          id?: string
          name: string
          offer: string
          phone?: string | null
          preferred_channel?: string
          referral_source?: string | null
          timeline: string
          vision: string
          internal_notes?: string | null
          ip_hash?: string | null
          locale?: string | null
          notified_at?: string | null
          notify_error?: string | null
          status?: string
          user_agent?: string | null
          follow_up_at?: string | null
          deal_value_eur?: number | null
          lost_reason?: string | null
          last_contacted_at?: string | null
          first_response_at?: string | null
          status_changed_at?: string
          first_source?: string | null
          first_referrer_host?: string | null
          first_campaign?: string | null
          first_landing_path?: string | null
        }
        Update: {
          budget_range?: string
          challenge?: string | null
          company?: string | null
          created_at?: string
          email?: string
          id?: string
          name?: string
          offer?: string
          phone?: string | null
          preferred_channel?: string
          referral_source?: string | null
          timeline?: string
          vision?: string
          internal_notes?: string | null
          ip_hash?: string | null
          locale?: string | null
          notified_at?: string | null
          notify_error?: string | null
          status?: string
          user_agent?: string | null
          follow_up_at?: string | null
          deal_value_eur?: number | null
          lost_reason?: string | null
          last_contacted_at?: string | null
          first_response_at?: string | null
          status_changed_at?: string
          first_source?: string | null
          first_referrer_host?: string | null
          first_campaign?: string | null
          first_landing_path?: string | null
        }
        Relationships: []
      }
      inquiry_activity: {
        Row: {
          id: string
          inquiry_id: string
          kind: string
          body: string
          meta: Json
          actor_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          inquiry_id: string
          kind: string
          body?: string
          meta?: Json
          actor_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          inquiry_id?: string
          kind?: string
          body?: string
          meta?: Json
          actor_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          user_id: string
          role: 'owner' | 'admin' | 'sales' | 'editor' | 'viewer'
          active: boolean
          display_name: string | null
          invited_by: string | null
          created_at: string
        }
        Insert: {
          user_id: string
          role?: 'owner' | 'admin' | 'sales' | 'editor' | 'viewer'
          active?: boolean
          display_name?: string | null
          invited_by?: string | null
          created_at?: string
        }
        Update: {
          user_id?: string
          role?: 'owner' | 'admin' | 'sales' | 'editor' | 'viewer'
          active?: boolean
          display_name?: string | null
          invited_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          key: string
          value: Json
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          key: string
          value: Json
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          key?: string
          value?: Json
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      site_events: {
        Row: {
          id: string
          event_name: string
          path: string
          entity_type: string | null
          entity_id: string | null
          visitor_hash: string
          session_id: string | null
          source: string | null
          referrer: string | null
          referrer_host: string | null
          utm_source: string | null
          utm_medium: string | null
          utm_campaign: string | null
          utm_content: string | null
          country: string | null
          device_class: string | null
          browser_family: string | null
          locale: string | null
          duration_seconds: number
          scroll_depth: number
          metadata: Json
          created_at: string
        }
        Insert: {
          id?: string
          event_name: string
          path: string
          entity_type?: string | null
          entity_id?: string | null
          visitor_hash: string
          session_id?: string | null
          source?: string | null
          referrer?: string | null
          referrer_host?: string | null
          utm_source?: string | null
          utm_medium?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          country?: string | null
          device_class?: string | null
          browser_family?: string | null
          locale?: string | null
          duration_seconds?: number
          scroll_depth?: number
          metadata?: Json
          created_at?: string
        }
        Update: {
          id?: string
          event_name?: string
          path?: string
          entity_type?: string | null
          entity_id?: string | null
          visitor_hash?: string
          session_id?: string | null
          source?: string | null
          referrer?: string | null
          referrer_host?: string | null
          utm_source?: string | null
          utm_medium?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          country?: string | null
          device_class?: string | null
          browser_family?: string | null
          locale?: string | null
          duration_seconds?: number
          scroll_depth?: number
          metadata?: Json
          created_at?: string
        }
        Relationships: []
      }
      daily_stats: {
        Row: {
          date: string
          views: number
          visitors: number
          reads: number
          bounces: number
          avg_duration_seconds: number
          updated_at: string
        }
        Insert: {
          date: string
          views?: number
          visitors?: number
          reads?: number
          bounces?: number
          avg_duration_seconds?: number
          updated_at?: string
        }
        Update: {
          date?: string
          views?: number
          visitors?: number
          reads?: number
          bounces?: number
          avg_duration_seconds?: number
          updated_at?: string
        }
        Relationships: []
      }
      daily_sources: {
        Row: {
          id: number
          date: string
          source: string
          referrer_host: string
          utm_campaign: string
          views: number
          visitors: number
          reads: number
          updated_at: string
        }
        Insert: {
          id?: number
          date: string
          source: string
          referrer_host?: string
          utm_campaign?: string
          views?: number
          visitors?: number
          reads?: number
          updated_at?: string
        }
        Update: {
          id?: number
          date?: string
          source?: string
          referrer_host?: string
          utm_campaign?: string
          views?: number
          visitors?: number
          reads?: number
          updated_at?: string
        }
        Relationships: []
      }
      daily_entity_stats: {
        Row: {
          id: number
          date: string
          entity_type: string
          entity_id: string
          views: number
          visitors: number
          reads: number
          total_reading_time_seconds: number
          cta_clicks: number
          social_clicks: number
          updated_at: string
        }
        Insert: {
          id?: number
          date: string
          entity_type: string
          entity_id: string
          views?: number
          visitors?: number
          reads?: number
          total_reading_time_seconds?: number
          cta_clicks?: number
          social_clicks?: number
          updated_at?: string
        }
        Update: {
          id?: number
          date?: string
          entity_type?: string
          entity_id?: string
          views?: number
          visitors?: number
          reads?: number
          total_reading_time_seconds?: number
          cta_clicks?: number
          social_clicks?: number
          updated_at?: string
        }
        Relationships: []
      }
      admin_audit_log: {
        Row: {
          id: string
          actor_id: string | null
          action: string
          entity: string
          entity_id: string | null
          diff: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          actor_id?: string | null
          action: string
          entity: string
          entity_id?: string | null
          diff?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          actor_id?: string | null
          action?: string
          entity?: string
          entity_id?: string | null
          diff?: Json | null
          created_at?: string
        }
        Relationships: []
      }
      case_studies: {
        Row: {
          id: string
          slug: string
          kind: 'concept' | 'client'
          status: 'draft' | 'published'
          sort_order: number
          featured: boolean
          client: string
          year: string
          location: string
          offer: string | null
          cover_path: string | null
          gallery: Json
          translations: Json
          published_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          slug: string
          kind?: 'concept' | 'client'
          status?: 'draft' | 'published'
          sort_order?: number
          featured?: boolean
          client: string
          year: string
          location: string
          offer?: string | null
          cover_path?: string | null
          gallery?: Json
          translations: Json
          published_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          slug?: string
          kind?: 'concept' | 'client'
          status?: 'draft' | 'published'
          sort_order?: number
          featured?: boolean
          client?: string
          year?: string
          location?: string
          offer?: string | null
          cover_path?: string | null
          gallery?: Json
          translations?: Json
          published_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      posts: {
        Row: {
          id: string
          slug: string
          status: 'draft' | 'published'
          published_at: string | null
          cover_path: string | null
          tags: string[]
          reading_time_minutes: number
          social_links: Json
          translations: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          slug: string
          status?: 'draft' | 'published'
          published_at?: string | null
          cover_path?: string | null
          tags?: string[]
          reading_time_minutes?: number
          social_links?: Json
          translations: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          slug?: string
          status?: 'draft' | 'published'
          published_at?: string | null
          cover_path?: string | null
          tags?: string[]
          reading_time_minutes?: number
          social_links?: Json
          translations?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      security_events: {
        Row: {
          id: number
          ts: string
          type: string
          severity: 'info' | 'warning' | 'critical'
          actor_id: string | null
          ip_hash: string | null
          path: string | null
          details: Json | null
        }
        Insert: {
          id?: number
          ts?: string
          type: string
          severity: 'info' | 'warning' | 'critical'
          actor_id?: string | null
          ip_hash?: string | null
          path?: string | null
          details?: Json | null
        }
        Update: {
          id?: number
          ts?: string
          type?: string
          severity?: 'info' | 'warning' | 'critical'
          actor_id?: string | null
          ip_hash?: string | null
          path?: string | null
          details?: Json | null
        }
        Relationships: []
      }
      health_checks: {
        Row: {
          key: string
          group_name: string
          status: 'ok' | 'warning' | 'error'
          detail: string
          hint: string | null
          checked_at: string
        }
        Insert: {
          key: string
          group_name?: string
          status: 'ok' | 'warning' | 'error'
          detail: string
          hint?: string | null
          checked_at?: string
        }
        Update: {
          key?: string
          group_name?: string
          status?: 'ok' | 'warning' | 'error'
          detail?: string
          hint?: string | null
          checked_at?: string
        }
        Relationships: []
      }
      login_attempts: {
        Row: {
          id: number
          ts: string
          email_hash: string
          ip_hash: string
          success: boolean
        }
        Insert: {
          id?: number
          ts?: string
          email_hash: string
          ip_hash: string
          success?: boolean
        }
        Update: {
          id?: number
          ts?: string
          email_hash?: string
          ip_hash?: string
          success?: boolean
        }
        Relationships: []
      }
      audit_requests: {
        Row: {
          id: string
          created_at: string
          updated_at: string
          status: 'pending_verification' | 'queued' | 'waitlist' | 'reviewing' | 'completed' | 'rejected'
          track: 'website' | 'marketing' | 'sales' | 'general'
          contact_name: string
          contact_email: string
          contact_phone: string
          company_name: string
          activity_sector: string
          country: string
          team_size: string
          website_url: string | null
          specific_answers: Json
          verification_token: string
          verification_token_expires_at: string
          verified_at: string | null
          is_entitled: boolean
          privacy_consent: boolean
          admin_notes: string | null
          sent_at: string | null
          due_at: string | null
          hashed_ip: string | null
          assigned_to: string | null
          minutes_spent: number | null
          locale: string | null
        }
        Insert: {
          id?: string
          created_at?: string
          updated_at?: string
          status?: 'pending_verification' | 'queued' | 'waitlist' | 'reviewing' | 'completed' | 'rejected'
          track?: 'website' | 'marketing' | 'sales' | 'general'
          contact_name: string
          contact_email: string
          contact_phone: string
          company_name: string
          activity_sector: string
          country: string
          team_size: string
          website_url?: string | null
          specific_answers?: Json
          verification_token: string
          verification_token_expires_at: string
          verified_at?: string | null
          is_entitled?: boolean
          privacy_consent?: boolean
          admin_notes?: string | null
          sent_at?: string | null
          due_at?: string | null
          hashed_ip?: string | null
          assigned_to?: string | null
          minutes_spent?: number | null
          locale?: string | null
        }
        Update: {
          id?: string
          created_at?: string
          updated_at?: string
          status?: 'pending_verification' | 'queued' | 'waitlist' | 'reviewing' | 'completed' | 'rejected'
          track?: 'website' | 'marketing' | 'sales' | 'general'
          contact_name?: string
          contact_email?: string
          contact_phone?: string
          company_name?: string
          activity_sector?: string
          country?: string
          team_size?: string
          website_url?: string | null
          specific_answers?: Json
          verification_token?: string
          verification_token_expires_at?: string
          verified_at?: string | null
          is_entitled?: boolean
          privacy_consent?: boolean
          admin_notes?: string | null
          sent_at?: string | null
          due_at?: string | null
          hashed_ip?: string | null
          assigned_to?: string | null
          minutes_spent?: number | null
          locale?: string | null
        }
        Relationships: []
      }
      digital_products: {
        Row: {
          id: string
          created_at: string
          updated_at: string
          slug: string
          title: string
          headline: string
          cover_image: string | null
          description: string
          features: Json
          faq: Json
          status: 'draft' | 'published' | 'archived'
          trigger_keyword: string | null
          views_count: number
          cta_clicks_count: number
          outbound_clicks_count: number
        }
        Insert: {
          id?: string
          created_at?: string
          updated_at?: string
          slug: string
          title: string
          headline: string
          cover_image?: string | null
          description: string
          features?: Json
          faq?: Json
          status?: 'draft' | 'published' | 'archived'
          trigger_keyword?: string | null
          views_count?: number
          cta_clicks_count?: number
          outbound_clicks_count?: number
        }
        Update: {
          id?: string
          created_at?: string
          updated_at?: string
          slug?: string
          title?: string
          headline?: string
          cover_image?: string | null
          description?: string
          features?: Json
          faq?: Json
          status?: 'draft' | 'published' | 'archived'
          trigger_keyword?: string | null
          views_count?: number
          cta_clicks_count?: number
          outbound_clicks_count?: number
        }
        Relationships: []
      }
      product_regions: {
        Row: {
          id: string
          product_id: string
          region_key: string
          label_fr: string
          label_en: string
          checkout_url: string
          platform_name: string
          sort_order: number
          is_active: boolean
        }
        Insert: {
          id?: string
          product_id: string
          region_key: string
          label_fr: string
          label_en: string
          checkout_url: string
          platform_name?: string
          sort_order?: number
          is_active?: boolean
        }
        Update: {
          id?: string
          product_id?: string
          region_key?: string
          label_fr?: string
          label_en?: string
          checkout_url?: string
          platform_name?: string
          sort_order?: number
          is_active?: boolean
        }
        Relationships: []
      }
      buyers: {
        Row: {
          id: string
          created_at: string
          email: string
          name: string | null
          country: string | null
          product_id: string | null
          product_title: string
          platform: string
          platform_order_ref: string | null
          amount_cents: number | null
          currency: string | null
          marketing_consent: 'yes' | 'no' | 'unknown'
          consent_note: string | null
          source_tag: string | null
          lead_id: string | null
          import_batch_id: string | null
          purchased_at: string | null
          region_key: string | null
        }
        Insert: {
          id?: string
          created_at?: string
          email: string
          name?: string | null
          country?: string | null
          product_id?: string | null
          product_title: string
          platform: string
          platform_order_ref?: string | null
          amount_cents?: number | null
          currency?: string | null
          marketing_consent?: 'yes' | 'no' | 'unknown'
          consent_note?: string | null
          source_tag?: string | null
          lead_id?: string | null
          import_batch_id?: string | null
          purchased_at?: string | null
          region_key?: string | null
        }
        Update: {
          id?: string
          created_at?: string
          email?: string
          name?: string | null
          country?: string | null
          product_id?: string | null
          product_title?: string
          platform?: string
          platform_order_ref?: string | null
          amount_cents?: number | null
          currency?: string | null
          marketing_consent?: 'yes' | 'no' | 'unknown'
          consent_note?: string | null
          source_tag?: string | null
          lead_id?: string | null
          import_batch_id?: string | null
          purchased_at?: string | null
          region_key?: string | null
        }
        Relationships: []
      }
      email_suppressions: {
        Row: {
          email: string
          reason: 'unsubscribe' | 'bounce' | 'complaint' | 'manual'
          suppressed_at: string
        }
        Insert: {
          email: string
          reason: 'unsubscribe' | 'bounce' | 'complaint' | 'manual'
          suppressed_at?: string
        }
        Update: {
          email?: string
          reason?: 'unsubscribe' | 'bounce' | 'complaint' | 'manual'
          suppressed_at?: string
        }
        Relationships: []
      }
      audit_findings_library: {
        Row: {
          id: string
          track: 'website' | 'marketing' | 'sales' | 'general'
          pillar: string | null
          title_fr: string
          title_en: string
          why_fr: string
          why_en: string
          fix_fr: string
          fix_en: string
          impact: number
          effort: number
          suggested_offer: string | null
          active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          track: 'website' | 'marketing' | 'sales' | 'general'
          pillar?: string | null
          title_fr: string
          title_en?: string
          why_fr?: string
          why_en?: string
          fix_fr?: string
          fix_en?: string
          impact?: number
          effort?: number
          suggested_offer?: string | null
          active?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          track?: 'website' | 'marketing' | 'sales' | 'general'
          pillar?: string | null
          title_fr?: string
          title_en?: string
          why_fr?: string
          why_en?: string
          fix_fr?: string
          fix_en?: string
          impact?: number
          effort?: number
          suggested_offer?: string | null
          active?: boolean
          created_at?: string
        }
        Relationships: []
      }
      audit_reports: {
        Row: {
          id: string
          audit_request_id: string
          token_hash: string
          expires_at: string
          revoked_at: string | null
          locale: string
          scorecard: Json
          findings: Json
          quick_wins: Json
          recommendation: Json
          sent_at: string | null
          first_viewed_at: string | null
          view_count: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          audit_request_id: string
          token_hash: string
          expires_at?: string
          revoked_at?: string | null
          locale?: string
          scorecard?: Json
          findings?: Json
          quick_wins?: Json
          recommendation?: Json
          sent_at?: string | null
          first_viewed_at?: string | null
          view_count?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          audit_request_id?: string
          token_hash?: string
          expires_at?: string
          revoked_at?: string | null
          locale?: string
          scorecard?: Json
          findings?: Json
          quick_wins?: Json
          recommendation?: Json
          sent_at?: string | null
          first_viewed_at?: string | null
          view_count?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      import_batches: {
        Row: {
          id: string
          filename: string
          platform: string
          row_count: number
          imported_count: number
          skipped_count: number
          created_by: string | null
          created_at: string
          undone_at: string | null
        }
        Insert: {
          id?: string
          filename: string
          platform: string
          row_count?: number
          imported_count?: number
          skipped_count?: number
          created_by?: string | null
          created_at?: string
          undone_at?: string | null
        }
        Update: {
          id?: string
          filename?: string
          platform?: string
          row_count?: number
          imported_count?: number
          skipped_count?: number
          created_by?: string | null
          created_at?: string
          undone_at?: string | null
        }
        Relationships: []
      }
      email_sequences: {
        Row: {
          id: string
          key: string
          name: string
          scope: Json
          active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          key: string
          name: string
          scope?: Json
          active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          key?: string
          name?: string
          scope?: Json
          active?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_sequence_steps: {
        Row: {
          id: string
          sequence_id: string
          position: number
          delay_days: number
          subject_fr: string
          subject_en: string
          body_fr: string
          body_en: string
          stop_on_reply: boolean
          created_at: string
        }
        Insert: {
          id?: string
          sequence_id: string
          position?: number
          delay_days?: number
          subject_fr: string
          subject_en?: string
          body_fr: string
          body_en?: string
          stop_on_reply?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          sequence_id?: string
          position?: number
          delay_days?: number
          subject_fr?: string
          subject_en?: string
          body_fr?: string
          body_en?: string
          stop_on_reply?: boolean
          created_at?: string
        }
        Relationships: []
      }
      email_sends: {
        Row: {
          id: string
          sequence_step_id: string
          buyer_id: string
          status: 'scheduled' | 'sent' | 'failed' | 'skipped' | 'cancelled'
          scheduled_at: string
          sent_at: string | null
          error: string | null
          message_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          sequence_step_id: string
          buyer_id: string
          status?: 'scheduled' | 'sent' | 'failed' | 'skipped' | 'cancelled'
          scheduled_at: string
          sent_at?: string | null
          error?: string | null
          message_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          sequence_step_id?: string
          buyer_id?: string
          status?: 'scheduled' | 'sent' | 'failed' | 'skipped' | 'cancelled'
          scheduled_at?: string
          sent_at?: string | null
          error?: string | null
          message_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      webhook_events: {
        Row: {
          id: string
          platform: string
          received_at: string
          signature_ok: boolean
          processed_at: string | null
          payload: Json
        }
        Insert: {
          id: string
          platform: string
          received_at?: string
          signature_ok?: boolean
          processed_at?: string | null
          payload?: Json
        }
        Update: {
          id?: string
          platform?: string
          received_at?: string
          signature_ok?: boolean
          processed_at?: string | null
          payload?: Json
        }
        Relationships: []
      }
      ig_connection: {
        Row: {
          id: string
          ig_user_id: string | null
          page_id: string | null
          username: string | null
          access_token: string | null
          token_expires_at: string | null
          scopes: string[]
          webhook_last_received_at: string | null
          is_paused: boolean
          daily_cap: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          ig_user_id?: string | null
          page_id?: string | null
          username?: string | null
          access_token?: string | null
          token_expires_at?: string | null
          scopes?: string[]
          webhook_last_received_at?: string | null
          is_paused?: boolean
          daily_cap?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          ig_user_id?: string | null
          page_id?: string | null
          username?: string | null
          access_token?: string | null
          token_expires_at?: string | null
          scopes?: string[]
          webhook_last_received_at?: string | null
          is_paused?: boolean
          daily_cap?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      ig_automations: {
        Row: {
          id: string
          name: string
          is_active: boolean
          trigger: 'comment' | 'story_reply'
          target_mode: 'any' | 'selected'
          match_mode: 'word' | 'contains' | 'exact' | 'starts_with'
          keywords: string[]
          exclude_keywords: string[]
          dm_text: string
          public_reply_variants: string[]
          product_id: string | null
          link_src_tag: string | null
          one_per_user: boolean
          cooldown_hours: number
          starts_at: string | null
          ends_at: string | null
          position: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          is_active?: boolean
          trigger?: 'comment' | 'story_reply'
          target_mode?: 'any' | 'selected'
          match_mode?: 'word' | 'contains' | 'exact' | 'starts_with'
          keywords?: string[]
          exclude_keywords?: string[]
          dm_text: string
          public_reply_variants?: string[]
          product_id?: string | null
          link_src_tag?: string | null
          one_per_user?: boolean
          cooldown_hours?: number
          starts_at?: string | null
          ends_at?: string | null
          position?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          is_active?: boolean
          trigger?: 'comment' | 'story_reply'
          target_mode?: 'any' | 'selected'
          match_mode?: 'word' | 'contains' | 'exact' | 'starts_with'
          keywords?: string[]
          exclude_keywords?: string[]
          dm_text?: string
          public_reply_variants?: string[]
          product_id?: string | null
          link_src_tag?: string | null
          one_per_user?: boolean
          cooldown_hours?: number
          starts_at?: string | null
          ends_at?: string | null
          position?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      ig_automation_targets: {
        Row: {
          id: string
          automation_id: string
          media_id: string
          media_type: 'post' | 'reel' | 'story'
          permalink: string | null
          caption_excerpt: string | null
          thumbnail_url: string | null
          created_at: string
        }
        Insert: {
          id?: string
          automation_id: string
          media_id: string
          media_type?: 'post' | 'reel' | 'story'
          permalink?: string | null
          caption_excerpt?: string | null
          thumbnail_url?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          automation_id?: string
          media_id?: string
          media_type?: 'post' | 'reel' | 'story'
          permalink?: string | null
          caption_excerpt?: string | null
          thumbnail_url?: string | null
          created_at?: string
        }
        Relationships: []
      }
      ig_events: {
        Row: {
          id: string
          kind: 'comment' | 'story_reply' | 'story_mention'
          external_id: string
          ig_user_id: string | null
          username: string | null
          text: string | null
          media_id: string | null
          parent_comment_id: string | null
          payload: Json
          received_at: string
          status: 'received' | 'matched' | 'sent' | 'skipped' | 'failed'
          automation_id: string | null
          skip_reason: string | null
          error: string | null
          attempts: number
          sent_at: string | null
        }
        Insert: {
          id?: string
          kind?: 'comment' | 'story_reply' | 'story_mention'
          external_id: string
          ig_user_id?: string | null
          username?: string | null
          text?: string | null
          media_id?: string | null
          parent_comment_id?: string | null
          payload?: Json
          received_at?: string
          status?: 'received' | 'matched' | 'sent' | 'skipped' | 'failed'
          automation_id?: string | null
          skip_reason?: string | null
          error?: string | null
          attempts?: number
          sent_at?: string | null
        }
        Update: {
          id?: string
          kind?: 'comment' | 'story_reply' | 'story_mention'
          external_id?: string
          ig_user_id?: string | null
          username?: string | null
          text?: string | null
          media_id?: string | null
          parent_comment_id?: string | null
          payload?: Json
          received_at?: string
          status?: 'received' | 'matched' | 'sent' | 'skipped' | 'failed'
          automation_id?: string | null
          skip_reason?: string | null
          error?: string | null
          attempts?: number
          sent_at?: string | null
        }
        Relationships: []
      }
      ig_contacts: {
        Row: {
          ig_user_id: string
          username: string | null
          first_seen_at: string
          last_event_at: string
          events_count: number
          blocked: boolean
        }
        Insert: {
          ig_user_id: string
          username?: string | null
          first_seen_at?: string
          last_event_at?: string
          events_count?: number
          blocked?: boolean
        }
        Update: {
          ig_user_id?: string
          username?: string | null
          first_seen_at?: string
          last_event_at?: string
          events_count?: number
          blocked?: boolean
        }
        Relationships: []
      }
      mail_accounts: {
        Row: {
          id: string
          email: string
          display_name: string
          smtp_host: string
          smtp_port: number
          smtp_secure: boolean
          imap_host: string
          imap_port: number
          imap_secure: boolean
          username: string
          password_encrypted: string | null
          uses_env_fallback: boolean
          daily_limit: number
          warmup_enabled: boolean
          warmup_started_at: string | null
          status: string
          pause_reason: string | null
          last_uid: number
          last_sent_uid: number
          last_synced_at: string | null
          last_error: string | null
          dns_status: Json
          is_default: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          email: string
          display_name?: string
          smtp_host?: string
          smtp_port?: number
          smtp_secure?: boolean
          imap_host?: string
          imap_port?: number
          imap_secure?: boolean
          username: string
          password_encrypted?: string | null
          uses_env_fallback?: boolean
          daily_limit?: number
          warmup_enabled?: boolean
          warmup_started_at?: string | null
          status?: string
          pause_reason?: string | null
          last_uid?: number
          last_sent_uid?: number
          last_synced_at?: string | null
          last_error?: string | null
          dns_status?: Json
          is_default?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          display_name?: string
          smtp_host?: string
          smtp_port?: number
          smtp_secure?: boolean
          imap_host?: string
          imap_port?: number
          imap_secure?: boolean
          username?: string
          password_encrypted?: string | null
          uses_env_fallback?: boolean
          daily_limit?: number
          warmup_enabled?: boolean
          warmup_started_at?: string | null
          status?: string
          pause_reason?: string | null
          last_uid?: number
          last_sent_uid?: number
          last_synced_at?: string | null
          last_error?: string | null
          dns_status?: Json
          is_default?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      mail_signatures: {
        Row: {
          id: string
          account_id: string | null
          name: string
          html_body: string
          text_body: string
          is_default: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          account_id?: string | null
          name: string
          html_body?: string
          text_body?: string
          is_default?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          account_id?: string | null
          name?: string
          html_body?: string
          text_body?: string
          is_default?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      mail_templates: {
        Row: {
          id: string
          name: string
          category: string
          language: string
          subject: string
          html_body: string
          text_body: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          category?: string
          language?: string
          subject?: string
          html_body?: string
          text_body?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          category?: string
          language?: string
          subject?: string
          html_body?: string
          text_body?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      prospects: {
        Row: {
          id: string
          email: string
          first_name: string
          last_name: string
          company: string
          job_title: string
          website: string | null
          linkedin_url: string | null
          instagram_handle: string | null
          phone: string | null
          country: string
          city: string | null
          language: string
          sector: string | null
          company_size: string | null
          source: string
          collected_at: string
          legal_basis: string
          tags: string[]
          status: string
          priority: string
          email_status: string
          custom_first_line: string
          internal_notes: string | null
          preferred_account_id: string | null
          last_contacted_at: string | null
          last_replied_at: string | null
          follow_up_at: string | null
          import_batch_id: string | null
          linked_inquiry_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          email: string
          first_name?: string
          last_name?: string
          company?: string
          job_title?: string
          website?: string | null
          linkedin_url?: string | null
          instagram_handle?: string | null
          phone?: string | null
          country: string
          city?: string | null
          language?: string
          sector?: string | null
          company_size?: string | null
          source: string
          collected_at?: string
          legal_basis?: string
          tags?: string[]
          status?: string
          priority?: string
          email_status?: string
          custom_first_line?: string
          internal_notes?: string | null
          preferred_account_id?: string | null
          last_contacted_at?: string | null
          last_replied_at?: string | null
          follow_up_at?: string | null
          import_batch_id?: string | null
          linked_inquiry_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          first_name?: string
          last_name?: string
          company?: string
          job_title?: string
          website?: string | null
          linkedin_url?: string | null
          instagram_handle?: string | null
          phone?: string | null
          country?: string
          city?: string | null
          language?: string
          sector?: string | null
          company_size?: string | null
          source?: string
          collected_at?: string
          legal_basis?: string
          tags?: string[]
          status?: string
          priority?: string
          email_status?: string
          custom_first_line?: string
          internal_notes?: string | null
          preferred_account_id?: string | null
          last_contacted_at?: string | null
          last_replied_at?: string | null
          follow_up_at?: string | null
          import_batch_id?: string | null
          linked_inquiry_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      prospect_activity: {
        Row: {
          id: string
          prospect_id: string
          kind: string
          body: string
          meta: Json
          actor_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          prospect_id: string
          kind: string
          body?: string
          meta?: Json
          actor_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          prospect_id?: string
          kind?: string
          body?: string
          meta?: Json
          actor_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      mail_messages: {
        Row: {
          id: string
          account_id: string
          folder: string
          uid: number
          message_id: string | null
          in_reply_to: string | null
          references_ids: string[]
          thread_key: string
          direction: string
          from_name: string
          from_address: string
          to_addresses: Json
          reply_to_address: string | null
          contact_address: string
          subject: string
          snippet: string
          sent_at: string | null
          seen: boolean
          flagged: boolean
          kind: string
          prospect_id: string | null
          inquiry_id: string | null
          buyer_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          account_id: string
          folder?: string
          uid: number
          message_id?: string | null
          in_reply_to?: string | null
          references_ids?: string[]
          thread_key?: string
          direction?: string
          from_name?: string
          from_address?: string
          to_addresses?: Json
          reply_to_address?: string | null
          contact_address?: string
          subject?: string
          snippet?: string
          sent_at?: string | null
          seen?: boolean
          flagged?: boolean
          kind?: string
          prospect_id?: string | null
          inquiry_id?: string | null
          buyer_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          account_id?: string
          folder?: string
          uid?: number
          message_id?: string | null
          in_reply_to?: string | null
          references_ids?: string[]
          thread_key?: string
          direction?: string
          from_name?: string
          from_address?: string
          to_addresses?: Json
          reply_to_address?: string | null
          contact_address?: string
          subject?: string
          snippet?: string
          sent_at?: string | null
          seen?: boolean
          flagged?: boolean
          kind?: string
          prospect_id?: string | null
          inquiry_id?: string | null
          buyer_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      mail_thread_notes: {
        Row: {
          id: string
          thread_key: string
          contact_email: string | null
          body: string
          actor_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          thread_key: string
          contact_email?: string | null
          body: string
          actor_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          thread_key?: string
          contact_email?: string | null
          body?: string
          actor_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      country_rules: {
        Row: {
          country_code: string
          country_name: string
          regime: string
          note: string
          updated_at: string
        }
        Insert: {
          country_code: string
          country_name: string
          regime: string
          note?: string
          updated_at?: string
        }
        Update: {
          country_code?: string
          country_name?: string
          regime?: string
          note?: string
          updated_at?: string
        }
        Relationships: []
      }
      suppressed_domains: {
        Row: {
          domain: string
          reason: string
          created_at: string
        }
        Insert: {
          domain: string
          reason?: string
          created_at?: string
        }
        Update: {
          domain?: string
          reason?: string
          created_at?: string
        }
        Relationships: []
      }
      outreach_campaigns: {
        Row: {
          id: string
          name: string
          utm_campaign: string
          status: string
          account_ids: string[]
          daily_cap: number
          send_days: number[]
          send_window_start: string
          send_window_end: string
          timezone: string
          min_gap_minutes: number
          require_approval: boolean
          include_unsubscribe: boolean
          postal_address: string
          starts_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          utm_campaign: string
          status?: string
          account_ids?: string[]
          daily_cap?: number
          send_days?: number[]
          send_window_start?: string
          send_window_end?: string
          timezone?: string
          min_gap_minutes?: number
          require_approval?: boolean
          include_unsubscribe?: boolean
          postal_address?: string
          starts_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          utm_campaign?: string
          status?: string
          account_ids?: string[]
          daily_cap?: number
          send_days?: number[]
          send_window_start?: string
          send_window_end?: string
          timezone?: string
          min_gap_minutes?: number
          require_approval?: boolean
          include_unsubscribe?: boolean
          postal_address?: string
          starts_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      outreach_steps: {
        Row: {
          id: string
          campaign_id: string
          position: number
          delay_days: number
          step_type: string
          subject: string
          body_text: string
          body_html: string
          created_at: string
        }
        Insert: {
          id?: string
          campaign_id: string
          position: number
          delay_days?: number
          step_type?: string
          subject?: string
          body_text?: string
          body_html?: string
          created_at?: string
        }
        Update: {
          id?: string
          campaign_id?: string
          position?: number
          delay_days?: number
          step_type?: string
          subject?: string
          body_text?: string
          body_html?: string
          created_at?: string
        }
        Relationships: []
      }
      outreach_enrollments: {
        Row: {
          id: string
          campaign_id: string
          prospect_id: string
          account_id: string | null
          current_step: number
          status: string
          exclude_reason: string | null
          next_run_at: string | null
          enrolled_at: string
          stopped_at: string | null
        }
        Insert: {
          id?: string
          campaign_id: string
          prospect_id: string
          account_id?: string | null
          current_step?: number
          status?: string
          exclude_reason?: string | null
          next_run_at?: string | null
          enrolled_at?: string
          stopped_at?: string | null
        }
        Update: {
          id?: string
          campaign_id?: string
          prospect_id?: string
          account_id?: string | null
          current_step?: number
          status?: string
          exclude_reason?: string | null
          next_run_at?: string | null
          enrolled_at?: string
          stopped_at?: string | null
        }
        Relationships: []
      }
      outreach_sends: {
        Row: {
          id: string
          campaign_id: string
          enrollment_id: string
          step_id: string
          prospect_id: string
          account_id: string | null
          step_type: string
          status: string
          scheduled_at: string
          approved_at: string | null
          sent_at: string | null
          message_id: string | null
          rendered_subject: string
          rendered_body: string
          error: string | null
          created_at: string
        }
        Insert: {
          id?: string
          campaign_id: string
          enrollment_id: string
          step_id: string
          prospect_id: string
          account_id?: string | null
          step_type?: string
          status?: string
          scheduled_at?: string
          approved_at?: string | null
          sent_at?: string | null
          message_id?: string | null
          rendered_subject?: string
          rendered_body?: string
          error?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          campaign_id?: string
          enrollment_id?: string
          step_id?: string
          prospect_id?: string
          account_id?: string | null
          step_type?: string
          status?: string
          scheduled_at?: string
          approved_at?: string | null
          sent_at?: string | null
          message_id?: string | null
          rendered_subject?: string
          rendered_body?: string
          error?: string | null
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
