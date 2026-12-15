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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          changes: Json | null
          created_at: string
          id: number
          record_id: string | null
          table_name: string
          user_email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          changes?: Json | null
          created_at?: string
          id?: never
          record_id?: string | null
          table_name: string
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          changes?: Json | null
          created_at?: string
          id?: never
          record_id?: string | null
          table_name?: string
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      ged_audit_logs: {
        Row: {
          action: string
          created_at: string
          details: NonNullable<Json>
          document_id: string | null
          id: number
          user_email: string | null
          user_id: string | null
          version_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: NonNullable<Json>
          document_id?: string | null
          id?: never
          user_email?: string | null
          user_id?: string | null
          version_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: NonNullable<Json>
          document_id?: string | null
          id?: never
          user_email?: string | null
          user_id?: string | null
          version_id?: string | null
        }
        Relationships: []
      }
      ged_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          parent_id: string | null
          retention_days: number | null
          review_interval_days: number | null
          template_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          parent_id?: string | null
          retention_days?: number | null
          review_interval_days?: number | null
          template_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          parent_id?: string | null
          retention_days?: number | null
          review_interval_days?: number | null
          template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ged_categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "ged_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_categories_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "ged_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_category_attributes: {
        Row: {
          category_id: string
          id: string
          name: string
          options: NonNullable<Json>
          position: number
          required: boolean
          type: string
          validation_rule: string | null
        }
        ComputedFields: never
        Insert: {
          category_id: string
          id?: string
          name: string
          options?: NonNullable<Json>
          position?: number
          required?: boolean
          type: string
          validation_rule?: string | null
        }
        Update: {
          category_id?: string
          id?: string
          name?: string
          options?: NonNullable<Json>
          position?: number
          required?: boolean
          type?: string
          validation_rule?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ged_category_attributes_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "ged_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_category_permissions: {
        Row: {
          can_admin: boolean
          can_approve: boolean
          can_dispose: boolean
          can_download: boolean
          can_edit: boolean
          can_read: boolean
          can_share: boolean
          category_id: string
          group_id: string | null
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          can_admin?: boolean
          can_approve?: boolean
          can_dispose?: boolean
          can_download?: boolean
          can_edit?: boolean
          can_read?: boolean
          can_share?: boolean
          category_id: string
          group_id?: string | null
          id?: string
          user_id?: string | null
        }
        Update: {
          can_admin?: boolean
          can_approve?: boolean
          can_dispose?: boolean
          can_download?: boolean
          can_edit?: boolean
          can_read?: boolean
          can_share?: boolean
          category_id?: string
          group_id?: string | null
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ged_category_permissions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "ged_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_category_permissions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "ged_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_category_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_document_metadata: {
        Row: {
          attribute_id: string
          document_id: string
          id: string
          value: string
        }
        ComputedFields: never
        Insert: {
          attribute_id: string
          document_id: string
          id?: string
          value?: string
        }
        Update: {
          attribute_id?: string
          document_id?: string
          id?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "ged_document_metadata_attribute_id_fkey"
            columns: ["attribute_id"]
            isOneToOne: false
            referencedRelation: "ged_category_attributes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_document_metadata_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "ged_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_document_versions: {
        Row: {
          author_id: string
          created_at: string
          document_id: string
          file_name: string
          file_path: string
          file_sha256: string | null
          id: string
          is_published: boolean
          mime_type: string | null
          ocr_content: string | null
          published_at: string | null
          reason: string | null
          size_bytes: number | null
          status: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          document_id: string
          file_name: string
          file_path: string
          file_sha256?: string | null
          id?: string
          is_published?: boolean
          mime_type?: string | null
          ocr_content?: string | null
          published_at?: string | null
          reason?: string | null
          size_bytes?: number | null
          status?: string
          version_number: number
        }
        Update: {
          author_id?: string
          created_at?: string
          document_id?: string
          file_name?: string
          file_path?: string
          file_sha256?: string | null
          id?: string
          is_published?: boolean
          mime_type?: string | null
          ocr_content?: string | null
          published_at?: string | null
          reason?: string | null
          size_bytes?: number | null
          status?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "ged_document_versions_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_document_versions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "ged_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_documents: {
        Row: {
          archived_at: string | null
          author_id: string
          category_id: string
          confidentiality: string
          created_at: string
          id: string
          published_version_id: string | null
          review_date: string | null
          status: string
          template_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          author_id: string
          category_id: string
          confidentiality: string
          created_at?: string
          id?: string
          published_version_id?: string | null
          review_date?: string | null
          status?: string
          template_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          author_id?: string
          category_id?: string
          confidentiality?: string
          created_at?: string
          id?: string
          published_version_id?: string | null
          review_date?: string | null
          status?: string
          template_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ged_documents_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_documents_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "ged_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_documents_published_version_fk"
            columns: ["published_version_id"]
            isOneToOne: false
            referencedRelation: "ged_document_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_documents_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "ged_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_group_members: {
        Row: {
          created_at: string
          group_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ged_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "ged_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_groups: {
        Row: {
          created_at: string
          department: string | null
          description: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department?: string | null
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          department?: string | null
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      ged_ocr_jobs: {
        Row: {
          error_message: string | null
          id: string
          processed_at: string | null
          status: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          error_message?: string | null
          id?: string
          processed_at?: string | null
          status?: string
          version_id: string
        }
        Update: {
          error_message?: string | null
          id?: string
          processed_at?: string | null
          status?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ged_ocr_jobs_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: true
            referencedRelation: "ged_document_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_report_schedules: {
        Row: {
          active: boolean
          created_at: string
          created_by: string
          filters: NonNullable<Json>
          format: string
          frequency: string
          id: string
          last_sent_at: string | null
          recipients: NonNullable<Json>
          report_type: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string
          filters?: NonNullable<Json>
          format?: string
          frequency: string
          id?: string
          last_sent_at?: string | null
          recipients?: NonNullable<Json>
          report_type: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string
          filters?: NonNullable<Json>
          format?: string
          frequency?: string
          id?: string
          last_sent_at?: string | null
          recipients?: NonNullable<Json>
          report_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "ged_report_schedules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_retention: {
        Row: {
          approved_by: string | null
          disposal_date: string | null
          disposal_status: string
          document_id: string
          id: string
          legal_hold: boolean
          notes: string | null
          retention_days: number
          retention_end: string
          retention_start: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          disposal_date?: string | null
          disposal_status?: string
          document_id: string
          id?: string
          legal_hold?: boolean
          notes?: string | null
          retention_days: number
          retention_end: string
          retention_start?: string
        }
        Update: {
          approved_by?: string | null
          disposal_date?: string | null
          disposal_status?: string
          document_id?: string
          id?: string
          legal_hold?: boolean
          notes?: string | null
          retention_days?: number
          retention_end?: string
          retention_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "ged_retention_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_retention_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "ged_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_review_history: {
        Row: {
          comments: string | null
          document_id: string
          id: string
          next_review_date: string | null
          review_date: string
          reviewer_id: string | null
          status: string
          version_id: string | null
        }
        ComputedFields: never
        Insert: {
          comments?: string | null
          document_id: string
          id?: string
          next_review_date?: string | null
          review_date?: string
          reviewer_id?: string | null
          status: string
          version_id?: string | null
        }
        Update: {
          comments?: string | null
          document_id?: string
          id?: string
          next_review_date?: string | null
          review_date?: string
          reviewer_id?: string | null
          status?: string
          version_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ged_review_history_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "ged_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_review_history_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_review_history_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "ged_document_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_settings: {
        Row: {
          allowed_extensions: NonNullable<Json>
          approval_alert_days: number
          auto_disposal: boolean
          id: string
          integrations: NonNullable<Json>
          max_upload_mb: number
          notifications_enabled: boolean
          ocr_enabled: boolean
          retention_days: number
          review_alert_days: number
          signature_provider: string
          singleton: boolean
          storage_provider: string
          updated_at: string
          updated_by: string | null
          watermark_enabled: boolean
          watermark_text: string
        }
        ComputedFields: never
        Insert: {
          allowed_extensions?: NonNullable<Json>
          approval_alert_days?: number
          auto_disposal?: boolean
          id?: string
          integrations?: NonNullable<Json>
          max_upload_mb?: number
          notifications_enabled?: boolean
          ocr_enabled?: boolean
          retention_days?: number
          review_alert_days?: number
          signature_provider?: string
          singleton?: boolean
          storage_provider?: string
          updated_at?: string
          updated_by?: string | null
          watermark_enabled?: boolean
          watermark_text?: string
        }
        Update: {
          allowed_extensions?: NonNullable<Json>
          approval_alert_days?: number
          auto_disposal?: boolean
          id?: string
          integrations?: NonNullable<Json>
          max_upload_mb?: number
          notifications_enabled?: boolean
          ocr_enabled?: boolean
          retention_days?: number
          review_alert_days?: number
          signature_provider?: string
          singleton?: boolean
          storage_provider?: string
          updated_at?: string
          updated_by?: string | null
          watermark_enabled?: boolean
          watermark_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "ged_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_share_access_logs: {
        Row: {
          access_origin: string | null
          access_result: string
          accessed_at: string
          id: number
          share_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_origin?: string | null
          access_result: string
          accessed_at?: string
          id?: never
          share_id?: string | null
        }
        Update: {
          access_origin?: string | null
          access_result?: string
          accessed_at?: string
          id?: never
          share_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ged_share_access_logs_share_id_fkey"
            columns: ["share_id"]
            isOneToOne: false
            referencedRelation: "ged_shares"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_shares: {
        Row: {
          allow_download: boolean
          created_at: string
          created_by: string
          document_id: string
          expires_at: string
          id: string
          password_hash: string | null
          revoked_at: string | null
          token_hash: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          allow_download?: boolean
          created_at?: string
          created_by: string
          document_id: string
          expires_at: string
          id?: string
          password_hash?: string | null
          revoked_at?: string | null
          token_hash: string
          version_id: string
        }
        Update: {
          allow_download?: boolean
          created_at?: string
          created_by?: string
          document_id?: string
          expires_at?: string
          id?: string
          password_hash?: string | null
          revoked_at?: string | null
          token_hash?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ged_shares_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_shares_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "ged_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_shares_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "ged_document_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_signatures: {
        Row: {
          id: string
          requested_at: string
          requested_by: string
          signature_hash: string | null
          signed_at: string | null
          signer_email: string
          signer_id: string
          statement: string | null
          status: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          requested_at?: string
          requested_by: string
          signature_hash?: string | null
          signed_at?: string | null
          signer_email: string
          signer_id: string
          statement?: string | null
          status?: string
          version_id: string
        }
        Update: {
          id?: string
          requested_at?: string
          requested_by?: string
          signature_hash?: string | null
          signed_at?: string | null
          signer_email?: string
          signer_id?: string
          statement?: string | null
          status?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ged_signatures_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_signatures_signer_id_fkey"
            columns: ["signer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_signatures_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "ged_document_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_templates: {
        Row: {
          active: boolean
          content: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          updated_at: string
          variables: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          content?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          updated_at?: string
          variables?: NonNullable<Json>
        }
        Update: {
          active?: boolean
          content?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
          variables?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "ged_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_workflow_steps: {
        Row: {
          comments: string | null
          deadline: string | null
          decided_at: string | null
          decided_by: string | null
          id: string
          name: string
          responsible_id: string
          status: string
          step_order: number
          workflow_id: string
        }
        ComputedFields: never
        Insert: {
          comments?: string | null
          deadline?: string | null
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          name: string
          responsible_id: string
          status?: string
          step_order: number
          workflow_id: string
        }
        Update: {
          comments?: string | null
          deadline?: string | null
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          name?: string
          responsible_id?: string
          status?: string
          step_order?: number
          workflow_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ged_workflow_steps_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_workflow_steps_responsible_id_fkey"
            columns: ["responsible_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_workflow_steps_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "ged_workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      ged_workflows: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string
          current_step: number
          document_id: string
          id: string
          requires_signature: boolean
          status: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by: string
          current_step?: number
          document_id: string
          id?: string
          requires_signature?: boolean
          status?: string
          version_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string
          current_step?: number
          document_id?: string
          id?: string
          requires_signature?: boolean
          status?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ged_workflows_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_workflows_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "ged_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ged_workflows_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "ged_document_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          area: string | null
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          area?: string | null
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
        }
        Update: {
          active?: boolean
          area?: string | null
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          allowed: boolean
          id: string
          module: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed?: boolean
          id?: string
          module: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          allowed?: boolean
          id?: string
          module?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      user_registrations: {
        Row: {
          active: boolean
          cargo: string
          created_at: string
          email: string
          full_name: string
          id: string
          linked_user_id: string | null
          revoked: boolean
          role: Database["public"]["Enums"]["app_role"]
          setor: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          cargo?: string
          created_at?: string
          email: string
          full_name: string
          id?: string
          linked_user_id?: string | null
          revoked?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          setor?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          cargo?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          linked_user_id?: string | null
          revoked?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          setor?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      access_can_edit_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: boolean
      }
      access_can_manage_user: { Args: { _target: string }; Returns: boolean }
      access_control_rule_version: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      admin_update_user: {
        Args: {
          _active: boolean
          _area: string
          _full_name: string
          _id: string
          _role: Database["public"]["Enums"]["app_role"]
        }
        Returns: undefined
      }
      director_email: { Args: Record<PropertyKey, never>; Returns: string }
      ged_approve_disposal: { Args: { _document: string }; Returns: undefined }
      ged_archive_document: { Args: { _document: string }; Returns: undefined }
      ged_can_download: { Args: { _document: string }; Returns: boolean }
      ged_can_edit: { Args: { _document: string }; Returns: boolean }
      ged_can_read: { Args: { _document: string }; Returns: boolean }
      ged_can_share: { Args: { _document: string }; Returns: boolean }
      ged_cancel_incomplete: { Args: { _version: string }; Returns: undefined }
      ged_complete_ocr: {
        Args: {
          _error: string
          _status: string
          _text: string
          _version: string
        }
        Returns: undefined
      }
      ged_create_document: { Args: { _input: Json }; Returns: string }
      ged_create_share: { Args: { _input: Json }; Returns: string }
      ged_create_version: { Args: { _input: Json }; Returns: string }
      ged_decide_step: {
        Args: { _comments: string; _decision: string; _step: string }
        Returns: undefined
      }
      ged_dispose_document: { Args: { _document: string }; Returns: undefined }
      ged_emit_daily_alerts: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      ged_explicit_permission: {
        Args: { _action: string; _category: string; _uid: string }
        Returns: boolean
      }
      ged_finalize_upload: {
        Args: { _sha256: string; _version: string }
        Returns: undefined
      }
      ged_global: { Args: { _module: string }; Returns: boolean }
      ged_has_explicit_permission: {
        Args: { _category: string; _uid: string }
        Returns: boolean
      }
      ged_is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      ged_path_version: { Args: { _name: string }; Returns: string }
      ged_publish_version: { Args: { _version: string }; Returns: undefined }
      ged_reassign_step: {
        Args: { _reason: string; _responsible: string; _step: string }
        Returns: undefined
      }
      ged_report_readable_documents: {
        Args: { _ids: string[]; _uid: string }
        Returns: {
          document_id: string
        }[]
      }
      ged_request_disposal: {
        Args: { _document: string; _notes: string }
        Returns: undefined
      }
      ged_request_signatures: {
        Args: { _signers: string[]; _version: string }
        Returns: undefined
      }
      ged_resolve_share: {
        Args: { _password: string; _token_hash: string }
        Returns: {
          allow_download: boolean
          document_title: string
          expires_at: string
          file_name: string
          file_path: string
          mime_type: string
          share_id: string
          version_number: number
        }[]
      }
      ged_retry_ocr: { Args: { _version: string }; Returns: undefined }
      ged_revoke_share: { Args: { _share: string }; Returns: undefined }
      ged_set_legal_hold: {
        Args: { _document: string; _hold: boolean; _notes: string }
        Returns: undefined
      }
      ged_sign: {
        Args: { _signer_name: string; _statement: string; _version: string }
        Returns: undefined
      }
      ged_start_workflow: { Args: { _input: Json }; Returns: string }
      ged_validate_metadata: {
        Args: { _category: string; _metadata: Json }
        Returns: undefined
      }
      ged_version_document: { Args: { _version: string }; Returns: string }
      has_permission: {
        Args: { _module: string; _uid: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_active_user: { Args: { _uid: string }; Returns: boolean }
      is_corporate: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_director: { Args: { _uid: string }; Returns: boolean }
      meddoc_remove_user: {
        Args: { _email: string; _registration_id?: string; _user_id?: string }
        Returns: undefined
      }
      meddoc_save_user: {
        Args: {
          _active: boolean
          _cargo?: string
          _email: string
          _full_name: string
          _registration_id?: string
          _role: Database["public"]["Enums"]["app_role"]
          _setor?: string
          _user_id?: string
        }
        Returns: string
      }
      record_platform_activity: {
        Args: { p_action: string; p_module: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "gestao"
        | "alta_direcao"
        | "colaborador"
        | "analista"
        | "gerente"
        | "adm_ti"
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
    Enums: {
      app_role: [
        "admin",
        "gestao",
        "alta_direcao",
        "colaborador",
        "analista",
        "gerente",
        "adm_ti",
      ],
    },
  },
} as const
