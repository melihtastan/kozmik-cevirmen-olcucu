/**
 * Çizgi Roman Çevirmen Değerlendirme Platformu — Veri Şeması Tipleri
 * Kaynak: memory-bank/dataModel.md ile %100 uyumlu.
 *
 * Not: Tarih alanları hem Cloud Firestore hem de localStorage'da sorunsuz
 * serileştirme için `TimestampLike` (ISO 8601 string veya epoch ms) olarak tutulur.
 * Firestore servis katmanı gerekirse `Timestamp` ↔ ISO string dönüşümünü yapar.
 */

export type TimestampLike = string | number;

/* ============================================================================
 * 1. questions/{questionId}
 * ============================================================================ */
export type QuestionStage = 2 | 3 | 4;
export type QuestionTier = 1 | 2 | 3 | 4;
export type QuestionType =
  | 'archetype_mcq'
  | 'rich_translation'
  | 'continuity'
  | 'redaction';

export type ArchetypeKey = 'archivist' | 'balanced' | 'localizer';
export type ArchetypePrimary = ArchetypeKey | 'hybrid';

export interface ArchetypeOption {
  id: string; // 'a' | 'b' | 'c'
  text: string;
  weights: Partial<Record<ArchetypeKey, number>>;
}

export interface QuestionDoc {
  id: string;
  order: number; // Sınav içi gösterim sırası
  stage: QuestionStage; // 2, 3 veya 4
  tier?: QuestionTier; // Bölüm 3 için 1..4
  type: QuestionType;
  title: string; // Kısa nötr başlık — ipucu içermez
  prompt_note?: string; // Nötr bağlam / yönerge
  source_text_to_redact?: string; // Yalnızca type === 'redaction' için kasıtlı MT cümlesi
  image_urls: string[]; // Tek panel veya Bölüm 4 ardışık 3-4 panel URL'leri
  options?: ArchetypeOption[]; // Yalnızca type === 'archetype_mcq'
  active: boolean;
  updated_at: TimestampLike;
}

/* ============================================================================
 * 2. question_rules/{questionId} (Admin-Only)
 * ============================================================================ */
export type ExpectedTag = '[SFX]' | '[ARKA PLAN]' | '[ÇN:]';

export interface ExpectedRulesDoc {
  question_id: string;
  expected_block_count: number; // Beklenen balon/satır/metin bloğu
  block_tolerance?: number; // Örn: ±1 tolerans
  requires_bold: boolean;
  requires_italic: boolean;
  requires_bold_italic: boolean;
  expected_colors: string[]; // Örn: ['#EF4444']
  expected_tags: ExpectedTag[];
  has_background_text: boolean;
  has_omission_trap: boolean;
  has_visual_context_trap: boolean;
  internal_checklist_note?: string;
}

/* ============================================================================
 * 3. submissions/{submissionId}
 * ============================================================================ */
export type SubmissionStatus =
  | 'draft'
  | 'pending'
  | 'reviewed'
  | 'accepted'
  | 'rejected';

export interface CandidateProfile {
  full_name: string;
  age: number;
  nickname: string;
  whatsapp_consent: boolean;
  whatsapp_contact?: string;
  has_experience: boolean;
  experience_details?: string;
  education_status: string;
  universes: string[];
  followed_series: string;
  self_rating: 1 | 2 | 3 | 4 | 5;
  weekly_capacity: string;
  preferred_genres: string[];
}

export interface ArchetypeResult {
  primary: ArchetypePrimary;
  title_tr: string;
  percentages: {
    archivist: number;
    balanced: number;
    localizer: number;
  };
  summary_tr: string;
  ideal_genres_tr: string;
}

export interface FormatOverview {
  used_bold: boolean;
  used_italic: boolean;
  used_color: boolean;
  used_tags: string[];
  total_blocks_created: number;
  panels_without_formatting: number;
}

export interface TelemetrySummary {
  total_paste_events: number;
  max_pasted_char_ratio: number;
  avg_pasted_char_ratio: number;
  total_tab_blurs: number;
  writing_integrity_label: 'direct' | 'minor_paste' | 'high_paste';
  suspicion_flag: boolean;
  stage_durations_sec: {
    stage1: number;
    stage2: number;
    stage3: number;
    stage4: number;
  };
}

export interface SubmissionDoc {
  id: string;
  owner_uid: string;
  invite_code?: string | null;
  current_stage: 1 | 2 | 3 | 4;
  candidate_profile: CandidateProfile;
  archetype_result?: ArchetypeResult;
  format_overview?: FormatOverview;
  total_duration_sec: number;
  telemetry_summary: TelemetrySummary;
  status: SubmissionStatus;
  assigned_tier?: 1 | 2 | 3 | 4;
  document_craft_score?: number;
  created_at: TimestampLike;
  updated_at: TimestampLike;
  submitted_at?: TimestampLike;
}

/* ============================================================================
 * 4. submissions/{submissionId}/answers/{questionId}
 * ============================================================================ */
export interface AutoFormatReport {
  block_count: number;
  plain_char_count: number;
  word_count: number;
  has_bold: boolean;
  bold_count: number;
  has_italic: boolean;
  italic_count: number;
  has_bold_italic: boolean;
  colors_used: string[];
  tags_used: string[];
}

export interface AnswerDoc {
  question_id: string;
  stage: QuestionStage;
  type: QuestionType;
  selected_option?: string;
  rich_text_html?: string;
  rich_text_json?: Record<string, unknown>;
  auto_format_report?: AutoFormatReport;
  duration_sec: number;
  paste_events_count: number;
  pasted_char_count: number;
  pasted_char_ratio: number;
  tab_blur_count: number;
  updated_at: TimestampLike;
}

/* ============================================================================
 * 5. reviews/{submissionId} (Admin-Only)
 * ============================================================================ */
export interface ReviewDoc {
  submission_id: string;
  reviewer_uid: string;
  reviewer_name: string;
  rubric_scores: {
    meaning_accuracy: 1 | 2 | 3 | 4 | 5;
    turkish_fluency: 1 | 2 | 3 | 4 | 5;
    style_tone_fit: 1 | 2 | 3 | 4 | 5;
    document_craft: 1 | 2 | 3 | 4 | 5;
    continuity: 1 | 2 | 3 | 4 | 5;
  };
  question_notes?: Record<string, string>;
  assigned_tier: 1 | 2 | 3 | 4;
  document_craft_score: number;
  tags: string[];
  internal_notes: string;
  updated_at: TimestampLike;
}

/* ============================================================================
 * 6. invite_codes/{code}
 * ============================================================================ */
export interface InviteCodeDoc {
  code: string; // Büyük harf, boşluksuz, normalize — örn. CR-8K4M-2P9X (Firestore doc ID)
  label?: string; // Adminin adaya/gruba özel notu
  max_uses: number | null; // 1 tek kullanımlık, 5 vb., null sınırsız
  used_count: number;
  active: boolean;
  created_by: string;
  created_at: TimestampLike;
  last_used_at?: TimestampLike;
  used_submission_ids: string[];
}

/* ============================================================================
 * 7. Yarı Otomatik Format Denetimi & Admin Tipleri
 * ============================================================================ */
export type DiagnosticSeverity = 'ok' | 'warning' | 'error';

export interface FormatDiagnostic {
  id: string;
  severity: DiagnosticSeverity;
  label: string;
  detail: string;
}

export interface QuestionFormatAudit {
  question_id: string;
  diagnostics: FormatDiagnostic[];
  has_errors: boolean;
  has_warnings: boolean;
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  mode: 'firebase' | 'local';
}

export interface SubmissionWithDetails {
  submission: SubmissionDoc;
  answers: Record<string, AnswerDoc>;
  review?: ReviewDoc | null;
}

/* ============================================================================
 * İstemci Durum & Otomatik Kayıt Tipleri
 * ============================================================================ */
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'offline' | 'error';

export interface ExamDraftState {
  submission_id: string;
  owner_uid: string;
  invite_code: string | null;
  current_stage: 1 | 2 | 3 | 4;
  guide_acknowledged: boolean;
  candidate_profile: Partial<CandidateProfile>;
  answers: Record<string, AnswerDoc>;
  stage_durations_sec: {
    stage1: number;
    stage2: number;
    stage3: number;
    stage4: number;
  };
  status: SubmissionStatus;
  archetype_result?: ArchetypeResult;
  format_overview?: FormatOverview;
  telemetry_summary?: TelemetrySummary;
  created_at: TimestampLike;
  updated_at: TimestampLike;
  submitted_at?: TimestampLike;
}
