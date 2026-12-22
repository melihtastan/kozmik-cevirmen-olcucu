import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, getStorage, ref as storageRef, uploadBytes } from 'firebase/storage';
import { DEFAULT_QUESTIONS } from '@/data/defaultQuestions';
import { getFirebaseServices } from '@/lib/firebase';
import {
  LOCAL_INVITES_KEY,
  LOCAL_QUESTIONS_KEY,
  LOCAL_REVIEWS_KEY,
  LOCAL_RULES_KEY,
  LOCAL_SUBMISSIONS_INDEX_KEY,
  loadSubmissionById,
  normalizeInviteCode,
  readLocalJson,
  stripUndefined,
  submissionKey,
  writeLocalJson,
} from '@/lib/submissionRepository';
import type {
  AdminUser,
  ExpectedRulesDoc,
  InviteCodeDoc,
  QuestionDoc,
  ReviewDoc,
  SubmissionDoc,
  SubmissionStatus,
  SubmissionWithDetails,
} from '@/types/schema';

export const LOCAL_ADMIN_SESSION_KEY = 'cevirmen_local_admin_v1';

const MAX_PANEL_WIDTH = 1600;
const LOCAL_ADMIN_DEFAULT_PASSWORD = 'admin123';

type AuthListener = (user: AdminUser | null) => void;
const localAuthListeners = new Set<AuthListener>();

function getExpectedLocalAdminPassword(): string {
  const envVal = import.meta.env.VITE_LOCAL_ADMIN_PASSWORD;
  if (typeof envVal === 'string' && envVal.trim().length > 0) {
    return envVal.trim();
  }
  return LOCAL_ADMIN_DEFAULT_PASSWORD;
}

function readLocalAdminSession(): AdminUser | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return null;
    }
    const raw = window.sessionStorage.getItem(LOCAL_ADMIN_SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as AdminUser;
    if (!parsed?.uid || parsed.mode !== 'local') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalAdminSession(user: AdminUser | null): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return;
    }
    if (user) {
      window.sessionStorage.setItem(LOCAL_ADMIN_SESSION_KEY, JSON.stringify(user));
    } else {
      window.sessionStorage.removeItem(LOCAL_ADMIN_SESSION_KEY);
    }
  } catch {
    // sessionStorage erişilemezse sessiz geç
  }
  for (const listener of localAuthListeners) {
    listener(user);
  }
}

function toTimestampMs(value: string | number | undefined): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return 0;
}

function randomDigitSegment(length: number): string {
  const digits: string[] = [];
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(1);
    while (digits.length < length) {
      crypto.getRandomValues(buf);
      if (buf[0] < 250) {
        digits.push(String(buf[0] % 10));
      }
    }
    return digits.join('');
  }
  for (let i = 0; i < length; i += 1) {
    digits.push(String(Math.floor(Math.random() * 10)));
  }
  return digits.join('');
}

/**
 * KCR-000-000 şablonunda 6 haneli sayısal davet kodu üretir (örn. KCR-482-917).
 */
export function generateReadableInviteCode(): string {
  return `KCR-${randomDigitSegment(3)}-${randomDigitSegment(3)}`;
}

function buildDefaultInviteLabel(existingCount: number, maxUses: number | null): string {
  const sequence = String(existingCount + 1).padStart(3, '0');
  const limitSummary =
    maxUses === 1
      ? 'Tek Kullanımlık'
      : maxUses === null
        ? 'Sınırsız'
        : `${maxUses} Kullanım`;
  return `Davet #${sequence} · ${limitSummary}`;
}

async function resolveFirebaseAdmin(uid: string, fallbackEmail: string, fallbackName: string): Promise<AdminUser | null> {
  const services = getFirebaseServices();
  if (!services) {
    return null;
  }
  try {
    const adminSnap = await getDoc(doc(services.db, 'admins', uid));
    if (!adminSnap.exists()) {
      return null;
    }
    const data = adminSnap.data() as Record<string, unknown>;
    return {
      uid,
      email: (typeof data.email === 'string' && data.email) || fallbackEmail,
      displayName:
        (typeof data.displayName === 'string' && data.displayName) ||
        fallbackName ||
        fallbackEmail ||
        'Yönetici',
      mode: 'firebase',
    };
  } catch (error) {
    console.warn('[adminRepository] admins/{uid} doğrulanamadı:', error);
    return null;
  }
}

/* ============================================================================
 * 1. Admin Auth
 * ============================================================================ */

export async function signInAdmin(email: string, password: string): Promise<AdminUser> {
  const cleanEmail = email.trim();
  const services = getFirebaseServices();

  if (!services) {
    const expectedPassword = getExpectedLocalAdminPassword();
    if (!password || password !== expectedPassword) {
      throw new Error('Yönetici şifresi hatalı.');
    }
    const displayBase = cleanEmail.includes('@') ? cleanEmail.split('@')[0] : cleanEmail;
    const localUser: AdminUser = {
      uid: 'local_admin',
      email: cleanEmail || 'yerel-admin@local',
      displayName: displayBase || 'Yerel Yönetici',
      mode: 'local',
    };
    writeLocalAdminSession(localUser);
    return localUser;
  }

  if (!cleanEmail || !password) {
    throw new Error('E-posta ve şifre alanları zorunludur.');
  }

  const credential = await signInWithEmailAndPassword(services.auth, cleanEmail, password);
  const adminUser = await resolveFirebaseAdmin(
    credential.user.uid,
    credential.user.email ?? cleanEmail,
    credential.user.displayName ?? '',
  );

  if (!adminUser) {
    await signOut(services.auth);
    throw new Error('Bu hesabın yönetici yetkisi (admins/{uid}) bulunmuyor.');
  }

  return adminUser;
}

export async function signOutAdmin(): Promise<void> {
  const services = getFirebaseServices();
  if (services) {
    try {
      await signOut(services.auth);
    } catch (error) {
      console.warn('[adminRepository] Firebase çıkış hatası:', error);
    }
  }
  writeLocalAdminSession(null);
}

export async function getCurrentAdmin(): Promise<AdminUser | null> {
  const services = getFirebaseServices();
  if (!services) {
    return readLocalAdminSession();
  }

  try {
    if (typeof services.auth.authStateReady === 'function') {
      await services.auth.authStateReady();
    }
    const user = services.auth.currentUser;
    if (!user || user.isAnonymous) {
      return null;
    }
    return await resolveFirebaseAdmin(user.uid, user.email ?? '', user.displayName ?? '');
  } catch (error) {
    console.warn('[adminRepository] Mevcut yönetici oturumu alınamadı:', error);
    return null;
  }
}

export function subscribeAdminAuth(cb: (user: AdminUser | null) => void): () => void {
  const services = getFirebaseServices();
  if (!services) {
    cb(readLocalAdminSession());
    localAuthListeners.add(cb);
    return () => {
      localAuthListeners.delete(cb);
    };
  }

  let active = true;
  const unsubscribe = onAuthStateChanged(services.auth, (user) => {
    if (!user || user.isAnonymous) {
      if (active) {
        cb(null);
      }
      return;
    }
    void resolveFirebaseAdmin(user.uid, user.email ?? '', user.displayName ?? '').then(
      (adminUser) => {
        if (active) {
          cb(adminUser);
        }
      },
    );
  });

  return () => {
    active = false;
    unsubscribe();
  };
}

/* ============================================================================
 * 2. Invite Codes CRUD
 * ============================================================================ */

export async function listInviteCodes(): Promise<InviteCodeDoc[]> {
  const services = getFirebaseServices();
  let list: InviteCodeDoc[] = [];

  if (!services) {
    const map = readLocalJson<Record<string, InviteCodeDoc>>(LOCAL_INVITES_KEY) ?? {};
    list = Object.entries(map).map(([key, value]) => ({
      ...value,
      code: normalizeInviteCode(value.code || key),
      used_submission_ids: Array.isArray(value.used_submission_ids)
        ? value.used_submission_ids
        : [],
    }));
  } else {
    const snap = await getDocs(collection(services.db, 'invite_codes'));
    list = snap.docs.map((docSnap) => {
      const data = docSnap.data() as Partial<InviteCodeDoc>;
      return {
        code: normalizeInviteCode(data.code ?? docSnap.id),
        label: data.label,
        max_uses: typeof data.max_uses === 'number' ? data.max_uses : null,
        used_count: typeof data.used_count === 'number' ? data.used_count : 0,
        active: Boolean(data.active),
        created_by: typeof data.created_by === 'string' ? data.created_by : '',
        created_at: data.created_at ?? '',
        last_used_at: data.last_used_at,
        used_submission_ids: Array.isArray(data.used_submission_ids)
          ? data.used_submission_ids
          : [],
      };
    });
  }

  return list.sort((a, b) => toTimestampMs(b.created_at) - toTimestampMs(a.created_at));
}

export async function createInviteCode(input: {
  code?: string;
  label?: string;
  max_uses: number | null;
  created_by: string;
}): Promise<InviteCodeDoc> {
  const rawMax = input.max_uses;
  const maxUses =
    rawMax === null ? null : Math.max(1, Math.floor(Number.isFinite(rawMax) ? rawMax : 1));
  const customLabel = input.label?.trim() ?? '';
  const now = new Date().toISOString();
  const manualCode = normalizeInviteCode(input.code ?? '');

  const services = getFirebaseServices();

  if (!services) {
    const map = readLocalJson<Record<string, InviteCodeDoc>>(LOCAL_INVITES_KEY) ?? {};
    const label = customLabel || buildDefaultInviteLabel(Object.keys(map).length, maxUses);
    let code = manualCode;

    if (code) {
      if (map[code]) {
        throw new Error(`"${code}" davet kodu zaten mevcut.`);
      }
    } else {
      code = generateReadableInviteCode();
      for (let attempt = 0; attempt < 10 && map[code]; attempt += 1) {
        code = generateReadableInviteCode();
      }
    }

    const docData = stripUndefined<InviteCodeDoc>({
      code,
      label,
      max_uses: maxUses,
      used_count: 0,
      active: true,
      created_by: input.created_by,
      created_at: now,
      used_submission_ids: [],
    });

    map[code] = docData;
    writeLocalJson(LOCAL_INVITES_KEY, map);
    return docData;
  }

  let existingCount = 0;
  if (!customLabel) {
    try {
      const snap = await getDocs(collection(services.db, 'invite_codes'));
      existingCount = snap.size;
    } catch (error) {
      console.warn('[adminRepository] Mevcut davet kodu sayısı alınamadı:', error);
    }
  }
  const label = customLabel || buildDefaultInviteLabel(existingCount, maxUses);

  let code = manualCode;
  if (code) {
    const existing = await getDoc(doc(services.db, 'invite_codes', code));
    if (existing.exists()) {
      throw new Error(`"${code}" davet kodu zaten mevcut.`);
    }
  } else {
    code = generateReadableInviteCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const check = await getDoc(doc(services.db, 'invite_codes', code));
      if (!check.exists()) {
        break;
      }
      code = generateReadableInviteCode();
    }
  }

  const docData = stripUndefined<InviteCodeDoc>({
    code,
    label,
    max_uses: maxUses,
    used_count: 0,
    active: true,
    created_by: input.created_by,
    created_at: now,
    used_submission_ids: [],
  });

  await setDoc(doc(services.db, 'invite_codes', code), docData);
  return docData;
}

export async function toggleInviteCodeActive(code: string, active: boolean): Promise<void> {
  const normalized = normalizeInviteCode(code);
  if (!normalized) {
    return;
  }

  const services = getFirebaseServices();
  if (!services) {
    const map = readLocalJson<Record<string, InviteCodeDoc>>(LOCAL_INVITES_KEY) ?? {};
    if (!map[normalized]) {
      return;
    }
    map[normalized] = { ...map[normalized], active };
    writeLocalJson(LOCAL_INVITES_KEY, map);
    return;
  }

  await updateDoc(doc(services.db, 'invite_codes', normalized), { active });
}

export async function deleteInviteCode(code: string): Promise<void> {
  const normalized = normalizeInviteCode(code);
  if (!normalized) {
    return;
  }

  const services = getFirebaseServices();
  if (!services) {
    const map = readLocalJson<Record<string, InviteCodeDoc>>(LOCAL_INVITES_KEY) ?? {};
    delete map[normalized];
    writeLocalJson(LOCAL_INVITES_KEY, map);
    return;
  }

  await deleteDoc(doc(services.db, 'invite_codes', normalized));
}

/* ============================================================================
 * 3. Questions & Rules CMS CRUD
 * ============================================================================ */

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

function cloneDefaultQuestions(): QuestionDoc[] {
  return DEFAULT_QUESTIONS.map((q) => ({
    ...q,
    image_urls: [...q.image_urls],
    options: q.options
      ? q.options.map((opt) => ({
          ...opt,
          weights: { ...opt.weights },
        }))
      : undefined,
  }));
}

async function buildDefaultRulesMap(): Promise<Record<string, ExpectedRulesDoc>> {
  const { DEFAULT_QUESTION_RULES } = await import('@/data/defaultQuestionRules');
  const map: Record<string, ExpectedRulesDoc> = {};
  for (const rule of DEFAULT_QUESTION_RULES) {
    map[rule.question_id] = {
      ...rule,
      expected_colors: [...rule.expected_colors],
      expected_tags: [...rule.expected_tags],
    };
  }
  return map;
}

function readLocalQuestionsOrDefaults(): QuestionDoc[] {
  if (!hasLocalStorageKey(LOCAL_QUESTIONS_KEY)) {
    return cloneDefaultQuestions();
  }
  return [...(readLocalJson<QuestionDoc[]>(LOCAL_QUESTIONS_KEY) ?? [])];
}

async function readLocalRulesOrDefaults(): Promise<Record<string, ExpectedRulesDoc>> {
  if (!hasLocalStorageKey(LOCAL_RULES_KEY)) {
    return buildDefaultRulesMap();
  }
  return { ...(readLocalJson<Record<string, ExpectedRulesDoc>>(LOCAL_RULES_KEY) ?? {}) };
}

export async function listAllQuestionsAdmin(): Promise<QuestionDoc[]> {
  const services = getFirebaseServices();
  let questions: QuestionDoc[] = [];

  if (!services) {
    questions = readLocalQuestionsOrDefaults();
  } else {
    const snap = await getDocs(collection(services.db, 'questions'));
    questions = snap.docs.map((docSnap) => ({
      ...(docSnap.data() as QuestionDoc),
      id: docSnap.id,
    }));
  }

  return questions.sort((a, b) => {
    if (a.stage !== b.stage) {
      return a.stage - b.stage;
    }
    return a.order - b.order;
  });
}

export async function listAllQuestionRules(): Promise<Record<string, ExpectedRulesDoc>> {
  const services = getFirebaseServices();
  if (!services) {
    return await readLocalRulesOrDefaults();
  }

  const snap = await getDocs(collection(services.db, 'question_rules'));
  const result: Record<string, ExpectedRulesDoc> = {};
  for (const docSnap of snap.docs) {
    result[docSnap.id] = {
      ...(docSnap.data() as ExpectedRulesDoc),
      question_id: docSnap.id,
    };
  }
  return result;
}

/**
 * Varsayılan 16 soruyu ve Bölüm 3/4 gizli format kurallarını
 * aktif depoya (Firestore veya localStorage) yazar.
 */
export async function restoreDefaultQuestionBank(): Promise<number> {
  const now = new Date().toISOString();
  const questionsToSave = cloneDefaultQuestions().map((q) =>
    stripUndefined<QuestionDoc>({ ...q, updated_at: now }),
  );
  const rulesMap = await buildDefaultRulesMap();

  const services = getFirebaseServices();
  if (!services) {
    writeLocalJson(LOCAL_QUESTIONS_KEY, questionsToSave);
    writeLocalJson(LOCAL_RULES_KEY, stripUndefined(rulesMap));
    return questionsToSave.length;
  }

  const questionWrites = questionsToSave.map((q) =>
    setDoc(doc(services.db, 'questions', q.id), q),
  );
  const ruleWrites = Object.values(rulesMap).map((rule) =>
    setDoc(
      doc(services.db, 'question_rules', rule.question_id),
      stripUndefined<ExpectedRulesDoc>(rule),
    ),
  );
  await Promise.all([...questionWrites, ...ruleWrites]);
  return questionsToSave.length;
}

export async function saveQuestionWithRules(
  question: QuestionDoc,
  rules?: ExpectedRulesDoc | null,
): Promise<void> {
  const cleanQuestion = stripUndefined<QuestionDoc>({
    ...question,
    updated_at: new Date().toISOString(),
  });
  const cleanRules =
    rules !== undefined && rules !== null
      ? stripUndefined<ExpectedRulesDoc>({
          ...rules,
          question_id: cleanQuestion.id,
        })
      : undefined;

  const services = getFirebaseServices();
  if (!services) {
    const questions = readLocalQuestionsOrDefaults();
    const idx = questions.findIndex((q) => q.id === cleanQuestion.id);
    if (idx >= 0) {
      questions[idx] = cleanQuestion;
    } else {
      questions.push(cleanQuestion);
    }
    writeLocalJson(LOCAL_QUESTIONS_KEY, questions);

    if (cleanRules) {
      const rulesMap = await readLocalRulesOrDefaults();
      rulesMap[cleanQuestion.id] = cleanRules;
      writeLocalJson(LOCAL_RULES_KEY, rulesMap);
    } else if (rules === null) {
      const rulesMap = await readLocalRulesOrDefaults();
      delete rulesMap[cleanQuestion.id];
      writeLocalJson(LOCAL_RULES_KEY, rulesMap);
    }
    return;
  }

  await setDoc(doc(services.db, 'questions', cleanQuestion.id), cleanQuestion);

  if (cleanRules) {
    await setDoc(doc(services.db, 'question_rules', cleanQuestion.id), cleanRules);
  } else if (rules === null) {
    await deleteDoc(doc(services.db, 'question_rules', cleanQuestion.id));
  }
}

export async function deleteQuestionWithRules(questionId: string): Promise<void> {
  if (!questionId) {
    return;
  }

  const services = getFirebaseServices();
  if (!services) {
    const questions = readLocalQuestionsOrDefaults().filter((q) => q.id !== questionId);
    writeLocalJson(LOCAL_QUESTIONS_KEY, questions);

    const rulesMap = await readLocalRulesOrDefaults();
    delete rulesMap[questionId];
    writeLocalJson(LOCAL_RULES_KEY, rulesMap);
    return;
  }

  await Promise.all([
    deleteDoc(doc(services.db, 'questions', questionId)),
    deleteDoc(doc(services.db, 'question_rules', questionId)),
  ]);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Görsel okunamadı.'));
      }
    };
    reader.onerror = () => reject(new Error('Görsel dosyası okunurken hata oluştu.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Görsel çözümlenemedi.'));
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function optimizeImage(file: File): Promise<{
  dataUrl: string;
  blob: Blob | null;
  ext: 'webp' | 'jpg';
}> {
  const sourceDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(sourceDataUrl);

  const scale = img.naturalWidth > MAX_PANEL_WIDTH ? MAX_PANEL_WIDTH / img.naturalWidth : 1;
  const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: sourceDataUrl, blob: file, ext: 'jpg' };
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let dataUrl = canvas.toDataURL('image/webp', 0.82);
  let ext: 'webp' | 'jpg' = 'webp';
  let mime: 'image/webp' | 'image/jpeg' = 'image/webp';
  let quality = 0.82;

  if (!dataUrl.startsWith('data:image/webp')) {
    mime = 'image/jpeg';
    ext = 'jpg';
    dataUrl = canvas.toDataURL(mime, quality);
  }

  // Firestore 1 MB belge limitine yaklaşmamak için çok büyük data URL'lerde kaliteyi biraz düşür.
  if (dataUrl.length > 700_000) {
    quality = 0.66;
    dataUrl = canvas.toDataURL(mime, quality);
  }

  const blob = await canvasToBlob(canvas, mime, quality);
  return { dataUrl, blob, ext };
}

/**
 * Panel görselini tarayıcıda ~1600px genişliğe WebP/JPEG olarak optimize eder.
 * Firebase Storage yapılandırılmışsa yüklemeyi dener; aksi halde (veya Spark plan kısıtında)
 * optimize edilmiş güvenli data URL döndürür.
 */
export async function uploadPanelImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Lütfen geçerli bir görsel dosyası seçin (PNG, JPG, WebP).');
  }

  const optimized = await optimizeImage(file);
  const services = getFirebaseServices();
  const hasBucket =
    typeof import.meta.env.VITE_FIREBASE_STORAGE_BUCKET === 'string' &&
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET.trim().length > 0;

  if (services && hasBucket && optimized.blob) {
    try {
      const storage = getStorage(services.app);
      const safeName = file.name
        .replace(/\.[^.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'panel';
      const path = `panels/${Date.now()}_${safeName}.${optimized.ext}`;
      const fileRef = storageRef(storage, path);
      await uploadBytes(fileRef, optimized.blob, {
        contentType: optimized.ext === 'webp' ? 'image/webp' : 'image/jpeg',
      });
      return await getDownloadURL(fileRef);
    } catch (error) {
      console.warn(
        '[adminRepository] Firebase Storage yüklemesi başarısız, optimize data URL kullanılıyor:',
        error,
      );
    }
  }

  return optimized.dataUrl;
}

/* ============================================================================
 * 4. Submissions & Reviews
 * ============================================================================ */

export async function listAllSubmissionsAdmin(): Promise<SubmissionDoc[]> {
  const services = getFirebaseServices();
  let submissions: SubmissionDoc[] = [];

  if (!services) {
    const index = readLocalJson<string[]>(LOCAL_SUBMISSIONS_INDEX_KEY) ?? [];
    const seen = new Set<string>();
    for (const id of index) {
      if (!id || seen.has(id)) {
        continue;
      }
      seen.add(id);
      const sub = readLocalJson<SubmissionDoc>(submissionKey(id));
      if (sub) {
        submissions.push({ ...sub, id: sub.id || id });
      }
    }
  } else {
    const snap = await getDocs(collection(services.db, 'submissions'));
    submissions = snap.docs.map((docSnap) => ({
      ...(docSnap.data() as SubmissionDoc),
      id: docSnap.id,
    }));
  }

  return submissions.sort((a, b) => {
    const timeA = toTimestampMs(a.submitted_at ?? a.updated_at ?? a.created_at);
    const timeB = toTimestampMs(b.submitted_at ?? b.updated_at ?? b.created_at);
    return timeB - timeA;
  });
}

export async function loadSubmissionDetailsAdmin(
  submissionId: string,
): Promise<SubmissionWithDetails | null> {
  if (!submissionId) {
    return null;
  }

  const base = await loadSubmissionById(submissionId);
  if (!base) {
    return null;
  }

  let review: ReviewDoc | null = null;
  const services = getFirebaseServices();
  if (!services) {
    const reviewsMap = readLocalJson<Record<string, ReviewDoc>>(LOCAL_REVIEWS_KEY) ?? {};
    review = reviewsMap[submissionId] ?? null;
  } else {
    try {
      const reviewSnap = await getDoc(doc(services.db, 'reviews', submissionId));
      if (reviewSnap.exists()) {
        review = {
          ...(reviewSnap.data() as ReviewDoc),
          submission_id: reviewSnap.id,
        };
      }
    } catch (error) {
      console.warn('[adminRepository] Review yüklenemedi:', error);
    }
  }

  return {
    submission: base.submission,
    answers: base.answers,
    review,
  };
}

export async function saveReviewAndSubmissionStatus(params: {
  submissionId: string;
  review: ReviewDoc;
  status: SubmissionStatus;
}): Promise<void> {
  const { submissionId, review, status } = params;
  const now = new Date().toISOString();

  const cleanReview = stripUndefined<ReviewDoc>({
    ...review,
    submission_id: submissionId,
    updated_at: now,
  });

  const denormalizedUpdate = {
    status,
    assigned_tier: cleanReview.assigned_tier,
    document_craft_score: cleanReview.document_craft_score,
    updated_at: now,
  };

  const services = getFirebaseServices();
  if (!services) {
    const reviewsMap = readLocalJson<Record<string, ReviewDoc>>(LOCAL_REVIEWS_KEY) ?? {};
    reviewsMap[submissionId] = cleanReview;
    writeLocalJson(LOCAL_REVIEWS_KEY, reviewsMap);

    const existingSub = readLocalJson<SubmissionDoc>(submissionKey(submissionId));
    if (existingSub) {
      writeLocalJson(submissionKey(submissionId), {
        ...existingSub,
        ...denormalizedUpdate,
      });
    }
    return;
  }

  await Promise.all([
    setDoc(doc(services.db, 'reviews', submissionId), cleanReview, { merge: true }),
    setDoc(doc(services.db, 'submissions', submissionId), denormalizedUpdate, { merge: true }),
  ]);
}
