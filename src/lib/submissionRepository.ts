import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import { DEFAULT_QUESTIONS } from '@/data/defaultQuestions';
import {
  ensureAnonymousUser,
  getFirebaseServices,
  isFirebaseConfigured,
} from '@/lib/firebase';
import type {
  AnswerDoc,
  InviteCodeDoc,
  QuestionDoc,
  SubmissionDoc,
} from '@/types/schema';

export const LOCAL_QUESTIONS_KEY = 'cevirmen_local_questions_v1';
export const LOCAL_RULES_KEY = 'cevirmen_local_rules_v1';
export const LOCAL_INVITES_KEY = 'cevirmen_local_invites_v1';
export const LOCAL_SUBMISSIONS_INDEX_KEY = 'cevirmen_local_submissions_index_v1';
export const LOCAL_REVIEWS_KEY = 'cevirmen_local_reviews_v1';

const SUBMISSION_PREFIX = 'cevirmen_submission_';
const ANSWERS_PREFIX = 'cevirmen_submission_answers_';

export function submissionKey(submissionId: string): string {
  return `${SUBMISSION_PREFIX}${submissionId}`;
}

export function answersKey(submissionId: string): string {
  return `${ANSWERS_PREFIX}${submissionId}`;
}

/**
 * Firestore `undefined` alan değerlerini reddettiği için serileştirme öncesi temizler.
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (entry !== undefined) {
        cleaned[key] = stripUndefined(entry);
      }
    }
    return cleaned as T;
  }
  return value;
}

export function writeLocalJson(key: string, data: unknown): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(data));
    }
  } catch (error) {
    console.warn('[repository] localStorage yazma hatası:', error);
  }
}

export function readLocalJson<T>(key: string): T | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(key);
      if (!raw) {
        return null;
      }
      return JSON.parse(raw) as T;
    }
  } catch (error) {
    console.warn('[repository] localStorage okuma hatası:', error);
  }
  return null;
}

/**
 * Davet kodunu büyük harf, boşluksuz normalize formata çevirir.
 */
export function normalizeInviteCode(rawCode: string): string {
  if (!rawCode || typeof rawCode !== 'string') {
    return '';
  }
  return rawCode.trim().replace(/\s+/g, '').toUpperCase();
}

function normalizeInviteDoc(codeId: string, data: Partial<InviteCodeDoc>): InviteCodeDoc {
  const normalizedCode = normalizeInviteCode(data.code ?? codeId);
  return {
    code: normalizedCode,
    label: data.label,
    max_uses: typeof data.max_uses === 'number' ? data.max_uses : null,
    used_count: typeof data.used_count === 'number' && Number.isFinite(data.used_count)
      ? Math.max(0, Math.floor(data.used_count))
      : 0,
    active: Boolean(data.active),
    created_by: typeof data.created_by === 'string' ? data.created_by : '',
    created_at: data.created_at ?? new Date().toISOString(),
    last_used_at: data.last_used_at,
    used_submission_ids: Array.isArray(data.used_submission_ids)
      ? data.used_submission_ids.filter((id): id is string => typeof id === 'string')
      : [],
  };
}

export interface InviteValidationResult {
  valid: boolean;
  code?: InviteCodeDoc;
  reason?: string;
}

/**
 * Saf davet kodu doğrulama kuralı (hem Firestore/local katmanı hem de birim testleri için).
 */
export function evaluateInviteCode(
  rawCode: string,
  invite: InviteCodeDoc | null | undefined,
): InviteValidationResult {
  const normalized = normalizeInviteCode(rawCode);
  if (!normalized) {
    return {
      valid: false,
      reason: 'Lütfen sınava başlamadan önce bir davet kodu girin.',
    };
  }

  if (!invite) {
    return {
      valid: false,
      reason: 'Geçersiz davet kodu. Lütfen kodu kontrol edip tekrar deneyin.',
    };
  }

  const normalizedInvite = normalizeInviteDoc(invite.code, invite);
  if (!normalizedInvite.active) {
    return {
      valid: false,
      reason: 'Bu davet kodu pasif duruma getirilmiş.',
    };
  }

  if (
    normalizedInvite.max_uses !== null &&
    normalizedInvite.used_count >= normalizedInvite.max_uses
  ) {
    return {
      valid: false,
      reason: 'Bu davet kodunun kullanım limiti dolmuş.',
    };
  }

  return {
    valid: true,
    code: normalizedInvite,
  };
}

export function addSubmissionToLocalIndex(submissionId: string): void {
  if (!submissionId) {
    return;
  }
  const existing = readLocalJson<string[]>(LOCAL_SUBMISSIONS_INDEX_KEY) ?? [];
  if (!existing.includes(submissionId)) {
    writeLocalJson(LOCAL_SUBMISSIONS_INDEX_KEY, [submissionId, ...existing]);
  }
}

function hasLocalStorageKey(key: string): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      Boolean(window.localStorage) &&
      window.localStorage.getItem(key) !== null
    );
  } catch {
    return false;
  }
}

function getDefaultActiveQuestions(): QuestionDoc[] {
  return DEFAULT_QUESTIONS.filter((question) => question.active)
    .map((question) => ({
      ...question,
      image_urls: [...question.image_urls],
      options: question.options
        ? question.options.map((opt) => ({
            ...opt,
            weights: { ...opt.weights },
          }))
        : undefined,
    }))
    .sort((a, b) => a.order - b.order);
}

/**
 * Aktif soruları çeker:
 * - Firebase yapılandırılmışsa Firestore `questions` (`active == true`, `order` ASC) sorgular;
 *   koleksiyon henüz tamamen boşsa (`snapshot.empty`) `DEFAULT_QUESTIONS` içindeki aktif soruları döndürür.
 * - Yerel modda `LOCAL_QUESTIONS_KEY` hiç yazılmamışsa (`null`) `DEFAULT_QUESTIONS` döndürür;
 *   admin CMS'ten kayıt yapıldıysa kaydedilen listeyi (yalnızca `active === true`) döndürür.
 */
export async function fetchActiveQuestions(): Promise<QuestionDoc[]> {
  const services = getFirebaseServices();
  if (!services) {
    if (!hasLocalStorageKey(LOCAL_QUESTIONS_KEY)) {
      return getDefaultActiveQuestions();
    }
    const localQuestions = readLocalJson<QuestionDoc[]>(LOCAL_QUESTIONS_KEY) ?? [];
    return localQuestions
      .filter((question) => question && question.active)
      .sort((a, b) => a.order - b.order);
  }

  try {
    // Tek alanlı filtre + istemci sıralama: ekstra kompozit indeks gerektirmez.
    const q = query(collection(services.db, 'questions'), where('active', '==', true));
    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      return getDefaultActiveQuestions();
    }

    const questions: QuestionDoc[] = snapshot.docs.map((docSnap) => ({
      ...(docSnap.data() as QuestionDoc),
      id: docSnap.id,
    }));
    questions.sort((a, b) => a.order - b.order);
    return questions;
  } catch (error) {
    console.warn('[repository] Sorular Firestore’dan alınamadı:', error);
    return [];
  }
}

/**
 * Davet kodunu Firestore (`invite_codes/{code}`) veya yerel depoda (`LOCAL_INVITES_KEY`) doğrular.
 */
export async function validateInviteCode(rawCode: string): Promise<InviteValidationResult> {
  const normalized = normalizeInviteCode(rawCode);
  if (!normalized) {
    return evaluateInviteCode(rawCode, null);
  }

  const services = getFirebaseServices();
  if (!services) {
    const invites = readLocalJson<Record<string, InviteCodeDoc>>(LOCAL_INVITES_KEY) ?? {};
    return evaluateInviteCode(normalized, invites[normalized]);
  }

  try {
    // firestore.rules `allow get: if isSignedIn()` gereksinimi için anonim oturum hazırla.
    await ensureAnonymousUser();
    const docSnap = await getDoc(doc(services.db, 'invite_codes', normalized));
    if (!docSnap.exists()) {
      return evaluateInviteCode(normalized, null);
    }
    const invite = normalizeInviteDoc(docSnap.id, docSnap.data() as Partial<InviteCodeDoc>);
    return evaluateInviteCode(normalized, invite);
  } catch (error) {
    console.warn('[repository] Davet kodu doğrulanamadı:', error);
    return {
      valid: false,
      reason: 'Davet kodu şu anda doğrulanamadı. Lütfen bağlantınızı kontrol edip tekrar deneyin.',
    };
  }
}

/**
 * Sınav gönderildiğinde davet kodunun kullanım sayacını 1 artırır ve submission ID'sini kaydeder.
 * Aynı submissionId için idempotent davranır.
 */
export async function consumeInviteCode(code: string, submissionId: string): Promise<void> {
  const normalized = normalizeInviteCode(code);
  if (!normalized || !submissionId) {
    return;
  }

  const now = new Date().toISOString();
  const services = getFirebaseServices();

  if (!services) {
    const invites = readLocalJson<Record<string, InviteCodeDoc>>(LOCAL_INVITES_KEY) ?? {};
    const existing = invites[normalized];
    if (!existing) {
      return;
    }
    const current = normalizeInviteDoc(normalized, existing);
    if (current.used_submission_ids.includes(submissionId)) {
      return;
    }
    invites[normalized] = stripUndefined<InviteCodeDoc>({
      ...current,
      used_count: current.used_count + 1,
      last_used_at: now,
      used_submission_ids: [...current.used_submission_ids, submissionId],
    });
    writeLocalJson(LOCAL_INVITES_KEY, invites);
    return;
  }

  await ensureAnonymousUser();
  const inviteRef = doc(services.db, 'invite_codes', normalized);
  await runTransaction(services.db, async (tx) => {
    const snap = await tx.get(inviteRef);
    if (!snap.exists()) {
      return;
    }
    const current = normalizeInviteDoc(snap.id, snap.data() as Partial<InviteCodeDoc>);
    if (current.used_submission_ids.includes(submissionId)) {
      return;
    }
    if (!current.active) {
      throw new Error('Bu davet kodu pasif duruma getirilmiş.');
    }
    if (current.max_uses !== null && current.used_count >= current.max_uses) {
      throw new Error('Bu davet kodunun kullanım limiti dolmuş.');
    }

    tx.update(inviteRef, {
      used_count: current.used_count + 1,
      last_used_at: now,
      used_submission_ids: [...current.used_submission_ids, submissionId],
    });
  });
}

/**
 * Başvuru taslağını kaydeder (önce yerel ayna + indeks, Firebase aktifse Firestore merge).
 */
export async function saveSubmissionDraft(submission: SubmissionDoc): Promise<void> {
  const payload = stripUndefined(submission);
  writeLocalJson(submissionKey(submission.id), payload);
  addSubmissionToLocalIndex(submission.id);

  const services = getFirebaseServices();
  if (!services) {
    return;
  }

  await setDoc(doc(services.db, 'submissions', submission.id), payload, {
    merge: true,
  });
}

/**
 * Tek bir sorunun cevabını kaydeder (önce yerel ayna, Firebase aktifse alt koleksiyon merge).
 */
export async function saveQuestionAnswer(
  submissionId: string,
  answer: AnswerDoc,
): Promise<void> {
  const payload = stripUndefined(answer);
  const existingLocal = readLocalJson<Record<string, AnswerDoc>>(answersKey(submissionId)) ?? {};
  existingLocal[answer.question_id] = payload;
  writeLocalJson(answersKey(submissionId), existingLocal);

  const services = getFirebaseServices();
  if (!services) {
    return;
  }

  await setDoc(
    doc(services.db, 'submissions', submissionId, 'answers', answer.question_id),
    payload,
    { merge: true },
  );
}

/**
 * Sınavı tamamlar: tüm cevapları Firestore güvenlik kurallarına uygun şekilde
 * `status: 'pending'` güncellemesinden ÖNCE kaydeder.
 */
export async function finalizeSubmission(
  submission: SubmissionDoc,
  answers: Record<string, AnswerDoc>,
): Promise<void> {
  const cleanSubmission = stripUndefined<SubmissionDoc>({
    ...submission,
    status: 'pending',
    submitted_at: submission.submitted_at ?? new Date().toISOString(),
  });
  const cleanAnswers: Record<string, AnswerDoc> = {};
  for (const [qId, ans] of Object.entries(answers)) {
    cleanAnswers[qId] = stripUndefined(ans);
  }

  // Yerel kopyayı ve indeksi daima sakla (Özet Kartı F5 yenilemelerine ve yerel admin listesine dayanıklı).
  writeLocalJson(answersKey(submission.id), cleanAnswers);
  writeLocalJson(submissionKey(submission.id), cleanSubmission);
  addSubmissionToLocalIndex(submission.id);

  const services = getFirebaseServices();
  if (!services) {
    return;
  }

  // ÖNEMLİ: firestore.rules `isSubmissionDraft(subId)` kuralı nedeniyle
  // tüm yanıtlar submission durumu 'pending' yapılmadan ÖNCE yazılmalıdır.
  const answerWrites = Object.entries(cleanAnswers).map(([qId, ans]) =>
    setDoc(doc(services.db, 'submissions', submission.id, 'answers', qId), ans, {
      merge: true,
    }),
  );
  await Promise.all(answerWrites);

  await setDoc(doc(services.db, 'submissions', submission.id), cleanSubmission, {
    merge: true,
  });
}

/**
 * Başvuruyu ve yanıtlarını ID'ye göre yükler (F5 yenilemede Özet Kartı için).
 * Önce Firestore'u dener; yoksa veya başarısız olursa localStorage'a bakar.
 */
export async function loadSubmissionById(
  submissionId: string,
): Promise<{ submission: SubmissionDoc; answers: Record<string, AnswerDoc> } | null> {
  if (!submissionId) {
    return null;
  }

  if (isFirebaseConfigured) {
    const services = getFirebaseServices();
    if (services) {
      try {
        const subRef = doc(services.db, 'submissions', submissionId);
        const subSnap = await getDoc(subRef);
        if (subSnap.exists()) {
          const submission: SubmissionDoc = {
            ...(subSnap.data() as SubmissionDoc),
            id: subSnap.id,
          };
          const ansSnap = await getDocs(
            collection(services.db, 'submissions', submissionId, 'answers'),
          );
          const answers: Record<string, AnswerDoc> = {};
          for (const docItem of ansSnap.docs) {
            answers[docItem.id] = docItem.data() as AnswerDoc;
          }
          return { submission, answers };
        }
      } catch (error) {
        console.warn('[repository] Firestore yükleme hatası, yerel kayıt deneniyor:', error);
      }
    }
  }

  const localSubmission = readLocalJson<SubmissionDoc>(submissionKey(submissionId));
  if (!localSubmission) {
    return null;
  }
  const localAnswers = readLocalJson<Record<string, AnswerDoc>>(answersKey(submissionId)) ?? {};
  return { submission: localSubmission, answers: localAnswers };
}
