import type {
  CaseRow,
  DocumentChunkRow,
  DocumentRow,
  PolicyFileRow,
  ReviewResultPayloadRow,
  ReviewResultRow,
  HumanReviewEventRow,
  ReviewRuleRow,
  ReviewTaskRow,
  SystemHealthRow,
  UserRoleRow,
} from "@/types/database";

export type AppDatabase = {
  public: {
    Tables: {
      system_health: {
        Row: SystemHealthRow;
        Insert: {
          id?: number;
          status: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      documents: {
        Row: DocumentRow;
        Insert: Omit<DocumentRow, "id" | "created_at" | "updated_at"> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<DocumentRow>;
        Relationships: [];
      };
      cases: {
        Row: CaseRow;
        Insert: Omit<CaseRow, "id" | "created_at" | "updated_at"> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<CaseRow>;
        Relationships: [];
      };
      review_rules: {
        Row: ReviewRuleRow;
        Insert: Omit<ReviewRuleRow, "id" | "created_at" | "updated_at"> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<ReviewRuleRow>;
        Relationships: [];
      };
      review_tasks: {
        Row: ReviewTaskRow;
        Insert: {
          id?: string;
          user_id?: string;
          task_code?: string;
          policy_name: string;
          issuing_authority?: string | null;
          policy_type?: string | null;
          status?: string;
          scope_status?: string | null;
          scope_reason?: string | null;
          overall_risk?: string | null;
          overall_conclusion?: string | null;
          risk_clause_count?: number;
          missing_fact_count?: number;
          citation_count?: number;
          model_provider?: string | null;
          model_name?: string | null;
          prompt_version?: string | null;
          error_message?: string | null;
          policy_text_hash?: string | null;
          policy_text_char_count?: number | null;
          retrieval_count?: number;
          used_source_count?: number;
          created_at?: string;
          started_at?: string | null;
          completed_at?: string | null;
          failed_at?: string | null;
          updated_at?: string;
          request_key?: string | null;
        };
        Update: Partial<ReviewTaskRow>;
        Relationships: [];
      };
      review_results: {
        Row: ReviewResultRow;
        Insert: {
          id?: string;
          task_id: string;
          sequence_number: number;
          original_clause: string;
          risk_type: string;
          review_category?: string | null;
          risk_level: string;
          analysis?: string | null;
          legal_basis?: string | null;
          exception_analysis?: string | null;
          missing_facts?: string[];
          revision_suggestion?: string | null;
          citations?: unknown;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<ReviewResultRow>;
        Relationships: [];
      };
      review_result_payloads: {
        Row: ReviewResultPayloadRow;
        Insert: {
          id?: string;
          task_id: string;
          result_json: unknown;
          citations_json?: unknown;
          summary: string;
          model_name?: string | null;
          generated_at?: string;
          human_review_status?: string;
          human_review_note?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<ReviewResultPayloadRow>;
        Relationships: [];
      };
      human_review_events: {
        Row: HumanReviewEventRow;
        Insert: {
          id?: string;
          review_task_id: string;
          user_id: string;
          previous_status?: string | null;
          new_status: string;
          comment?: string | null;
          created_at?: string;
        };
        Update: Partial<HumanReviewEventRow>;
        Relationships: [];
      };
      document_chunks: {
        Row: DocumentChunkRow;
        Insert: {
          id?: string;
          document_id: string;
          chunk_index: number;
          section_title?: string | null;
          section_path?: string | null;
          article_number?: string | null;
          paragraph_number?: string | null;
          content: string;
          content_hash: string;
          source_page_start?: number | null;
          source_page_end?: number | null;
          token_count?: number | null;
          embedding?: number[] | string | null;
          embedding_model?: string | null;
          embedding_dimensions?: number | null;
          embedding_status?: string;
          embedding_error?: string | null;
          embedding_attempt_count?: number;
          embedding_last_attempt_at?: string | null;
          metadata?: DocumentChunkRow["metadata"];
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<DocumentChunkRow>;
        Relationships: [];
      };
      user_roles: {
        Row: UserRoleRow;
        Insert: {
          id?: string;
          user_id: string;
          role: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<UserRoleRow>;
        Relationships: [];
      };
      policy_files: {
        Row: PolicyFileRow;
        Insert: {
          id?: string;
          user_id?: string;
          review_task_id?: string | null;
          bucket_id?: string;
          object_path: string;
          original_filename: string;
          stored_filename: string;
          mime_type: string;
          file_extension: string;
          size_bytes: number;
          sha256: string;
          upload_status?: string;
          parse_status?: string;
          parse_error_code?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: Partial<PolicyFileRow>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_knowledge_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      claim_document_chunks_for_embedding: {
        Args: {
          p_limit?: number;
          p_retry_failed?: boolean;
        };
        Returns: Array<{
          id: string;
          document_id: string;
          chunk_index: number;
          content: string;
          embedding_attempt_count: number;
        }>;
      };
      complete_document_chunk_embeddings: {
        Args: {
          p_results: Array<{
            id: string;
            embedding: string;
            model: string;
            dimensions: number;
          }>;
        };
        Returns: number;
      };
      fail_document_chunk_embeddings: {
        Args: {
          p_chunk_ids: string[];
          p_error_code: string;
        };
        Returns: number;
      };
      match_document_chunks: {
        Args: {
          p_query_embedding: string;
          p_match_count?: number;
          p_min_similarity?: number;
          p_document_id?: string | null;
          p_document_type?: string | null;
          p_validity_status?: string | null;
          p_include_repealed?: boolean;
        };
        Returns: Array<{
          chunk_id: string;
          document_id: string;
          chunk_index: number;
          section_title: string | null;
          section_path: string | null;
          article_number: string | null;
          paragraph_number: string | null;
          content: string;
          source_page_start: number | null;
          source_page_end: number | null;
          similarity: number;
          document_title: string;
          document_type: string | null;
          issuing_authority: string | null;
          validity_status: string | null;
          publish_date: string | null;
          effective_date: string | null;
          source_url: string | null;
        }>;
      };
      create_review_task_idempotent: {
        Args: {
          p_request_key: string;
          p_policy_name: string;
          p_issuing_authority: string;
          p_policy_type: string;
          p_policy_text_hash: string;
          p_policy_text_char_count: number;
        };
        Returns: {
          task_id: string;
          task_code: string;
          status: string;
          created: boolean;
        };
      };
      complete_review_task: {
        Args: {
          p_task_id: string;
          p_result_json: unknown;
          p_citations_json: unknown;
          p_summary: string;
          p_risk_level: string;
          p_issue_count: number;
          p_citation_count: number;
          p_missing_fact_count: number;
          p_retrieval_count: number;
          p_used_source_count: number;
          p_model: string | null;
          p_policy_text_hash: string;
          p_policy_text_char_count: number;
        };
        Returns: string;
      };
      fail_review_task: {
        Args: {
          p_task_id: string;
          p_error_code: string;
        };
        Returns: undefined;
      };
      fail_stale_review_tasks: {
        Args: Record<string, never>;
        Returns: number;
      };
      update_review_human_status: {
        Args: {
          p_task_id: string;
          p_status: string;
          p_note?: string | null;
          p_expected_previous_status?: string | null;
        };
        Returns: Array<{
          task_id: string;
          human_review_status: string;
          human_review_note: string | null;
          reviewed_at: string | null;
          updated_at: string;
        }>;
      };
      register_policy_file: {
        Args: {
          p_original_filename: string;
          p_mime_type: string;
          p_file_extension: string;
          p_size_bytes: number;
          p_sha256: string;
          p_review_task_id?: string | null;
        };
        Returns: Array<{
          file_id: string;
          object_path: string;
          stored_filename: string;
          bucket_id: string;
        }>;
      };
      mark_policy_file_uploaded: {
        Args: {
          p_file_id: string;
        };
        Returns: Array<{
          id: string;
          review_task_id: string | null;
          original_filename: string;
          mime_type: string;
          file_extension: string;
          size_bytes: number;
          upload_status: string;
          parse_status: string;
          created_at: string;
          updated_at: string;
        }>;
      };
      mark_policy_file_failed: {
        Args: {
          p_file_id: string;
          p_safe_error_code: string;
        };
        Returns: undefined;
      };
      soft_delete_policy_file: {
        Args: {
          p_file_id: string;
        };
        Returns: undefined;
      };
      link_policy_file_to_review_task: {
        Args: {
          p_file_id: string;
          p_review_task_id: string;
        };
        Returns: undefined;
      };
      update_policy_file_parse_status: {
        Args: {
          p_file_id: string;
          p_parse_status: string;
          p_parse_error_code?: string | null;
        };
        Returns: Array<{
          id: string;
          review_task_id: string | null;
          original_filename: string;
          mime_type: string;
          file_extension: string;
          size_bytes: number;
          upload_status: string;
          parse_status: string;
          created_at: string;
          updated_at: string;
        }>;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
