# Data Model — Firestore Şeması ve Güvenlik Tasarımı

PRD Bölüm 6.3 esas alınarak Firebase Cloud Firestore ve TypeScript uyumlu genişletilmiş veri şeması tanımlanmıştır.

## Koleksiyon Yapısı
1. `questions` — Sınav soruları (Bölüm 2, 3, 4; **adaylarca okunabilir**, ipucu/cevap anahtarı içermez)
2. `question_rules` — Beklenen format & denetim kuralları (**yalnızca admin okuyabilir**, "Bir Kez Söyle" kuralını teknik olarak korur)
3. `submissions` — Aday başvuruları ve özet verileri
4. `answers` (veya `submissions/{submissionId}/answers/{questionId}`) — Soru bazlı yanıtlar, format analiz çıktısı ve telemetri
5. `reviews` — Admin puanlama rubriği, seviye ataması ve iç notlar (**yalnızca admin**)
6. `admins` — Yetkili yönetici UID listesi (`admins/{uid}`)
7. `invite_codes` *(Opsiyonel — kullanıcı kararına bağlı)* — Tek kullanımlık veya grup bazlı davet kodları

> **Önemli Şema Kararı:** Firestore 1 MB belge limitini aşmamak ve partial auto-save maliyetini düşürmek için cevaplar **`submissions/{submissionId}/answers/{questionId}`** alt koleksiyonunda tutulur. (PRD'deki düz `answers` tablosuna kavramsal olarak birebir denktir; gerektiğinde `collectionGroup('answers')` ile sorgulanır.)

## Belge Şemaları & Alanlar

### 1. `questions/{questionId}`
```ts
export type QuestionStage = 2 | 3 | 4;
export type QuestionTier = 1 | 2 | 3 | 4;
export type QuestionType = 'archetype_mcq' | 'rich_translation' | 'continuity' | 'redaction';
export type ArchetypeKey = 'archivist' | 'balanced' | 'localizer';

export interface ArchetypeOption {
  id: string;                 // 'a' | 'b' | 'c'
  text: string;
  weights: Partial<Record<ArchetypeKey, number>>; // Örn: { localizer: 1 } veya { balanced: 0.7, archivist: 0.3 }
}

export interface QuestionDoc {
  id: string;
  order: number;              // Sınav içi gösterim sırası
  stage: QuestionStage;       // 2, 3 veya 4
  tier?: QuestionTier;        // Bölüm 3 için 1..4
  type: QuestionType;
  title: string;              // Kısa nötr başlık (örn. "Soru 3.2 — Panel Çevirisi") — ipucu içermez!
  prompt_note?: string;       // Nötr bağlam (örn. "Bu sayfayı soldan sağa çevirin." / Bölüm 4 redaksiyon metni)
  source_text_to_redact?: string; // Yalnızca type === 'redaction' için kasıtlı MT cümlesi
  image_urls: string[];       // Tek panel veya Bölüm 4 ardışık 3-4 panel URL'leri
  options?: ArchetypeOption[]; // Yalnızca type === 'archetype_mcq'
  active: boolean;
  updated_at: Timestamp;
}
```

### 2. `question_rules/{questionId}` *(Admin-Only)*
```ts
export interface ExpectedRulesDoc {
  question_id: string;
  expected_block_count: number;    // Beklenen balon/satır/metin bloğu
  block_tolerance?: number;        // Örn: ±1 tolerans
  requires_bold: boolean;
  requires_italic: boolean;
  requires_bold_italic: boolean;
  expected_colors: string[];       // Örn: ['#EF4444'] veya ['red']
  expected_tags: Array<'[SFX]' | '[ARKA PLAN]' | '[ÇN:]'>;
  has_background_text: boolean;
  has_omission_trap: boolean;
  has_visual_context_trap: boolean;
  internal_checklist_note?: string; // Admin'e özel hatırlatma (örn. "Köşedeki fısıltı balonu + kırmızı kelime")
}
```

### 3. `submissions/{submissionId}`
```ts
export type SubmissionStatus = 'draft' | 'pending' | 'reviewed' | 'accepted' | 'rejected';

export interface CandidateProfile {
  full_name: string;
  age: number;
  nickname: string;
  whatsapp_consent: boolean;
  whatsapp_contact?: string;       // İsteğe bağlı numara / kullanıcı adı
  has_experience: boolean;
  experience_details?: string;     // Önceki grup / alan
  education_status: string;        // Dil/edebiyat bölümü okuma/mezuniyet
  universes: string[];             // ['Marvel', 'DC', 'Image/Bağımsız', 'Manga/Webtoon', 'Avrupa']
  followed_series: string;
  self_rating: 1 | 2 | 3 | 4 | 5;
  weekly_capacity: string;         // Haftalık sayı / saat
  preferred_genres: string[];      // ['Komedi', 'Noir/Dram', 'Bilimkurgu', 'Süper Kahraman Aksiyonu']
}

export interface ArchetypeResult {
  primary: 'archivist' | 'balanced' | 'localizer' | 'hybrid';
  title_tr: string;                // "Arşivci (Sadık)" | "Dengeli Anlatıcı" | "Lokalizatör" | "Esnek / Hibrit"
  percentages: {
    archivist: number;
    balanced: number;
    localizer: number;
  };
  summary_tr: string;
  ideal_genres_tr: string;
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
  owner_uid: string;               // Firebase Auth anonim UID
  invite_code?: string | null;
  current_stage: 1 | 2 | 3 | 4;
  candidate_profile: CandidateProfile;
  archetype_result?: ArchetypeResult;
  format_overview?: {              // Özet Kartı için kural-bağımsız kullanım özeti
    used_bold: boolean;
    used_italic: boolean;
    used_color: boolean;
    used_tags: string[];
    total_blocks_created: number;
    panels_without_formatting: number;
  };
  total_duration_sec: number;
  telemetry_summary: TelemetrySummary;
  status: SubmissionStatus;
  assigned_tier?: 1 | 2 | 3 | 4;   // Admin incelemesi sonrası hızlı filtreleme denormalizasyonu
  document_craft_score?: number;   // Admin incelemesi sonrası denormalizasyon
  created_at: Timestamp;
  updated_at: Timestamp;
  submitted_at?: Timestamp;
}
```

### 4. `submissions/{submissionId}/answers/{questionId}`
```ts
export interface AutoFormatReport {
  block_count: number;
  plain_char_count: number;
  word_count: number;
  has_bold: boolean;
  bold_count: number;
  has_italic: boolean;
  italic_count: number;
  has_bold_italic: boolean;
  colors_used: string[];           // Normalize hex renkleri
  tags_used: string[];             // ['[SFX]', '[ARKA PLAN]', '[ÇN:]']
}

export interface AnswerDoc {
  question_id: string;
  stage: QuestionStage;
  type: QuestionType;
  selected_option?: string;        // Bölüm 2
  rich_text_html?: string;         // Bölüm 3 & 4 (sanitize edilebilir HTML)
  rich_text_json?: Record<string, unknown>; // Tiptap JSON (.docx export için en temiz kaynak)
  auto_format_report?: AutoFormatReport;
  duration_sec: number;
  paste_events_count: number;
  pasted_char_count: number;
  pasted_char_ratio: number;       // pasted_char_count / max(plain_char_count, 1)
  tab_blur_count: number;
  updated_at: Timestamp;
}
```

### 5. `reviews/{submissionId}` *(Admin-Only)*
```ts
export interface ReviewDoc {
  submission_id: string;
  reviewer_uid: string;
  reviewer_name: string;
  rubric_scores: {
    meaning_accuracy: 1 | 2 | 3 | 4 | 5;   // Anlam Doğruluğu
    turkish_fluency: 1 | 2 | 3 | 4 | 5;    // Türkçe Akıcılık
    style_tone_fit: 1 | 2 | 3 | 4 | 5;     // Üslup & Ton Uyumu
    document_craft: 1 | 2 | 3 | 4 | 5;     // Doküman & Biçimlendirme Özeni
    continuity: 1 | 2 | 3 | 4 | 5;         // Devamlılık
  };
  question_notes?: Record<string, string>; // Soru bazlı admin yorumu
  assigned_tier: 1 | 2 | 3 | 4;
  document_craft_score: number;            // 1..5 (ort. veya manuel override)
  tags: string[];                          // ['Hızlı', 'Komedi Güçlü', 'Editöre Uygun' vb.]
  internal_notes: string;
  updated_at: Timestamp;
}
```

## Firestore Güvenlik Kuralları Stratejisi (Taslak)
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }
    function isAdmin() {
      return isSignedIn() && exists(/databases/$(database)/documents/admins/$(request.auth.uid));
    }

    match /questions/{id} {
      allow read: if resource.data.active == true || isAdmin();
      allow write: if isAdmin();
    }

    match /question_rules/{id} {
      allow read, write: if isAdmin();
    }

    match /admins/{uid} {
      allow read: if isSignedIn() && request.auth.uid == uid;
      allow write: if false; // Yalnızca Firebase Console üzerinden yönetilir
    }

    match /submissions/{subId} {
      allow create: if isSignedIn()
        && request.resource.data.owner_uid == request.auth.uid
        && request.resource.data.status == 'draft';
      allow read: if isAdmin() || (isSignedIn() && resource.data.owner_uid == request.auth.uid);
      allow update: if isAdmin() || (
        isSignedIn()
        && resource.data.owner_uid == request.auth.uid
        && resource.data.status == 'draft'
        && request.resource.data.status in ['draft', 'pending']
        && request.resource.data.owner_uid == resource.data.owner_uid
      );
      allow delete: if isAdmin();

      match /answers/{qId} {
        allow read: if isAdmin() || (
          isSignedIn()
          && get(/databases/$(database)/documents/submissions/$(subId)).data.owner_uid == request.auth.uid
        );
        allow create, update: if isAdmin() || (
          isSignedIn()
          && get(/databases/$(database)/documents/submissions/$(subId)).data.owner_uid == request.auth.uid
          && get(/databases/$(database)/documents/submissions/$(subId)).data.status == 'draft'
        );
        allow delete: if isAdmin();
      }
    }

    match /reviews/{subId} {
      allow read, write: if isAdmin();
    }
  }
}
```

## Önerilen Kompozit İndeksler (Admin Dashboard — Faz 2)
- `submissions`: `status` (ASC) + `created_at` (DESC)
- `submissions`: `archetype_result.primary` (ASC) + `status` (ASC) + `created_at` (DESC)
- `submissions`: `assigned_tier` (ASC) + `created_at` (DESC)
- `submissions`: `telemetry_summary.suspicion_flag` (ASC) + `created_at` (DESC)
- `questions`: `active` (ASC) + `stage` (ASC) + `order` (ASC)
