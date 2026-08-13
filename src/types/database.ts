export type DocumentValidityStatus =
  | "effective"
  | "repealed"
  | "pending_verification"
  | "historical";

export type DocumentProcessingStatus =
  | "completed"
  | "pending"
  | "verification_required"
  | "historical_only";

export type ReviewRuleStatus =
  | "enabled"
  | "draft"
  | "needs_review"
  | "disabled";

export type DocumentRow = {
  id: string;
  title: string;
  document_type: string;
  issuing_authority: string | null;
  publish_date: string | null;
  effective_date: string | null;
  expiry_date: string | null;
  validity_status: DocumentValidityStatus;
  source_url: string | null;
  article_count: number | null;
  processing_status: DocumentProcessingStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type CaseRow = {
  id: string;
  title: string;
  publishing_authority: string | null;
  policy_type: string;
  policy_clause: string | null;
  risk_type: string;
  applicable_rule: string | null;
  conclusion: string | null;
  rectification: string | null;
  publish_date: string | null;
  source_url: string | null;
  source_status: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type ReviewRuleRow = {
  id: string;
  rule_code: string;
  rule_name: string;
  review_category: string;
  risk_type: string;
  default_risk_level: string;
  keywords: string[];
  prohibited_conduct: string | null;
  conditions: string | null;
  exceptions: string | null;
  required_facts: string[];
  revision_guidance: string | null;
  legal_basis: string | null;
  status: ReviewRuleStatus;
  created_at: string;
  updated_at: string;
};

export type SystemHealthRow = {
  id: number;
  status: string;
  updated_at: string;
};

export type ReviewTaskRow = {
  id: string;
  user_id: string;
  task_code: string;
  policy_name: string;
  issuing_authority: string | null;
  policy_type: string | null;
  status: string;
  scope_status: string | null;
  scope_reason: string | null;
  overall_risk: string | null;
  overall_conclusion: string | null;
  risk_clause_count: number;
  missing_fact_count: number;
  citation_count: number;
  model_provider: string | null;
  model_name: string | null;
  prompt_version: string | null;
  error_message: string | null;
  policy_text_hash: string | null;
  policy_text_char_count: number | null;
  retrieval_count: number;
  used_source_count: number;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  failed_at: string | null;
  updated_at: string;
  request_key: string | null;
};

export interface ReviewCitationRow {
  sourceType?: string;
  sourceName?: string;
  referenceNumber?: string;
  summary?: string;
  sourceRecordId?: string;
}

export type ReviewResultRow = {
  id: string;
  task_id: string;
  sequence_number: number;
  original_clause: string;
  risk_type: string;
  review_category: string | null;
  risk_level: string;
  analysis: string | null;
  legal_basis: string | null;
  exception_analysis: string | null;
  missing_facts: string[];
  revision_suggestion: string | null;
  citations: unknown;
  created_at: string;
  updated_at: string;
};

export type ReviewResultPayloadRow = {
  id: string;
  task_id: string;
  result_json: unknown;
  citations_json: unknown;
  summary: string;
  model_name: string | null;
  generated_at: string;
  human_review_status: string;
  human_review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type HumanReviewEventRow = {
  id: string;
  review_task_id: string;
  user_id: string;
  previous_status: string | null;
  new_status: string;
  comment: string | null;
  created_at: string;
};

export type EmbeddingStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed"
  | "not_required";

export type DocumentChunkMetadata = {
  language?: string;
  chapterTag?: string;
  importBatchId?: string;
  verificationStatus?: string;
  [key: string]: string | number | boolean | null | undefined;
};

export type DocumentChunkRow = {
  id: string;
  document_id: string;
  chunk_index: number;
  section_title: string | null;
  section_path: string | null;
  article_number: string | null;
  paragraph_number: string | null;
  content: string;
  content_hash: string;
  source_page_start: number | null;
  source_page_end: number | null;
  token_count: number | null;
  /** Supabase/pgvector 可能以数组或字符串形式返回；选定模型前保持宽松。 */
  embedding: number[] | string | null;
  embedding_model: string | null;
  embedding_dimensions: number | null;
  embedding_status: EmbeddingStatus | string;
  embedding_error: string | null;
  embedding_attempt_count: number;
  embedding_last_attempt_at: string | null;
  metadata: DocumentChunkMetadata | Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type UserRoleName = "knowledge_admin" | "user";

export type UserRoleRow = {
  id: string;
  user_id: string;
  role: UserRoleName | string;
  created_at: string;
  updated_at: string;
};

export type PolicyFileRow = {
  id: string;
  user_id: string;
  review_task_id: string | null;
  bucket_id: string;
  object_path: string;
  original_filename: string;
  stored_filename: string;
  mime_type: string;
  file_extension: string;
  size_bytes: number;
  sha256: string;
  upload_status: string;
  parse_status: string;
  parse_error_code: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};
