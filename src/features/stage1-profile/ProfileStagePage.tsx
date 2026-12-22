import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight } from 'lucide-react';
import {
  AppShell,
  Button,
  Chip,
  FormField,
  SelectField,
  TextArea,
  TextInput,
  type ExamStage,
  type SelectOption,
} from '@/components/ui';
import { useExamSession } from '@/hooks/useExamSession';
import { useQuestionTimer } from '@/hooks/useQuestionTimer';
import type { CandidateProfile, SaveStatus } from '@/types/schema';

const EDUCATION_OPTIONS: SelectOption[] = [
  { value: 'none', label: 'İlgili bölüm değil / Kendi çabamla öğrendim' },
  { value: 'high_school', label: 'Lise / Üniversite öncesi' },
  { value: 'translation_student', label: 'Çeviribilim / Mütercim Tercümanlık (Öğrenci)' },
  { value: 'translation_grad', label: 'Çeviribilim / Mütercim Tercümanlık (Mezun)' },
  { value: 'literature_student', label: 'İngiliz / Amerikan Dili ve Edebiyatı (Öğrenci)' },
  { value: 'literature_grad', label: 'İngiliz / Amerikan Dili ve Edebiyatı (Mezun)' },
  { value: 'other_lang', label: 'Diğer Dil / Edebiyat Bölümü' },
];

const UNIVERSE_OPTIONS = [
  'Marvel',
  'DC',
  'Image/Bağımsız',
  'Manga/Webtoon',
  'Avrupa',
  'Diğer',
] as const;

const WEEKLY_CAPACITY_OPTIONS: SelectOption[] = [
  { value: '2-4 saat (Ayda 1–2 sayı)', label: 'Haftada 2–4 saat (Ayda 1–2 sayı)' },
  { value: '5-8 saat (Ayda 3–4 sayı)', label: 'Haftada 5–8 saat (Ayda 3–4 sayı)' },
  { value: '9-14 saat (Haftada 1–2 sayı)', label: 'Haftada 9–14 saat (Haftada 1–2 sayı)' },
  { value: '15+ saat (Düzenli yüksek tempo)', label: 'Haftada 15+ saat (Düzenli yüksek tempo)' },
];

const GENRE_OPTIONS = [
  'Komedi',
  'Noir/Dram',
  'Bilimkurgu',
  'Süper Kahraman Aksiyonu',
  'Fantastik / Korku',
  'Gündelik Yaşam',
] as const;

const SELF_RATING_LEVELS: readonly {
  value: 1 | 2 | 3 | 4 | 5;
  label: string;
  description: string;
}[] = [
  { value: 1, label: 'Başlangıç', description: 'Yeni merak sardım, temel terimleri öğreniyorum.' },
  { value: 2, label: 'Meraklı Okur', description: 'Popüler serileri ve ana hikâyeleri takip ediyorum.' },
  { value: 3, label: 'Düzenli Takipçi', description: 'Farklı evrenlerde düzenli okuma ve temel lore bilgim var.' },
  { value: 4, label: 'İleri Düzey', description: 'Dönemler, yazarlar ve terim tutarlılığına hakimim.' },
  { value: 5, label: 'Referans Düzeyi', description: 'Geniş arşiv bilgisi ve süreklilik takibi yapabiliyorum.' },
] as const;

type FormErrors = Partial<Record<keyof CandidateProfile, string>>;

function buildInitialProfile(partial?: Partial<CandidateProfile>): CandidateProfile {
  return {
    full_name: partial?.full_name ?? '',
    age: partial?.age && partial.age > 0 ? partial.age : 0,
    nickname: partial?.nickname ?? '',
    whatsapp_consent: Boolean(partial?.whatsapp_consent),
    whatsapp_contact: partial?.whatsapp_contact ?? '',
    has_experience: Boolean(partial?.has_experience),
    experience_details: partial?.experience_details ?? '',
    education_status: partial?.education_status ?? '',
    universes: Array.isArray(partial?.universes) ? partial.universes : [],
    followed_series: partial?.followed_series ?? '',
    self_rating:
      partial?.self_rating && partial.self_rating >= 1 && partial.self_rating <= 5
        ? partial.self_rating
        : 3,
    weekly_capacity: partial?.weekly_capacity ?? '',
    preferred_genres: Array.isArray(partial?.preferred_genres)
      ? partial.preferred_genres
      : [],
  };
}

function stageToRoute(stage: ExamStage): string {
  switch (stage) {
    case 1:
      return '/exam/profile';
    case 2:
      return '/exam/archetype';
    case 3:
      return '/exam/translation';
    case 4:
      return '/exam/continuity';
  }
}

function validateProfile(profile: CandidateProfile): FormErrors {
  const errors: FormErrors = {};

  if (profile.full_name.trim().length < 2) {
    errors.full_name = 'Lütfen adınızı ve soyadınızı eksiksiz girin.';
  }

  if (!Number.isInteger(profile.age) || profile.age < 13 || profile.age > 99) {
    errors.age = 'Lütfen 13 ile 99 arasında geçerli bir yaş girin.';
  }

  if (profile.nickname.trim().length < 2) {
    errors.nickname = 'Lütfen en az 2 karakterlik bir mahlas / nick belirleyin.';
  }

  if (profile.whatsapp_consent && !(profile.whatsapp_contact ?? '').trim()) {
    errors.whatsapp_contact =
      'Gruba katılımı işaretlediğiniz için telefon numaranızı veya kullanıcı adınızı girin.';
  }

  if (!profile.education_status) {
    errors.education_status = 'Lütfen eğitim / bölüm durumunuzu seçin.';
  }

  if (profile.universes.length === 0) {
    errors.universes = 'Lütfen en az bir çizgi roman evreni seçin.';
  }

  if (!profile.weekly_capacity) {
    errors.weekly_capacity = 'Lütfen haftalık ayırabileceğiniz kapasiteyi seçin.';
  }

  if (profile.preferred_genres.length === 0) {
    errors.preferred_genres = 'Lütfen tercih ettiğiniz en az bir tür seçin.';
  }

  return errors;
}

export function ProfileStagePage() {
  const navigate = useNavigate();
  const { draft, saveStatus, updateProfile, setCurrentStage } = useExamSession();

  const [profile, setProfile] = useState<CandidateProfile>(() =>
    buildInitialProfile(draft?.candidate_profile),
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [hasSubmittedOnce, setHasSubmittedOnce] = useState(false);

  const profileRef = useRef(profile);
  profileRef.current = profile;

  const flushedSecondsRef = useRef(0);
  const draftActive = Boolean(draft && draft.status === 'draft' && draft.invite_code);

  const { getSnapshot } = useQuestionTimer({
    questionId: 'stage1-profile',
    initialDurationSec: 0,
    enabled: draftActive,
  });

  const getSnapshotRef = useRef(getSnapshot);
  getSnapshotRef.current = getSnapshot;

  const flushStageDuration = useCallback(
    (currentProfile?: CandidateProfile) => {
      const snap = getSnapshotRef.current();
      const delta = Math.max(0, snap.duration_sec - flushedSecondsRef.current);
      flushedSecondsRef.current = snap.duration_sec;
      updateProfile(currentProfile ?? profileRef.current, delta);
    },
    [updateProfile],
  );

  // Sayfadan ayrılırken biriken süreyi kaydet
  useEffect(() => {
    return () => {
      if (draftActive) {
        flushStageDuration();
      }
    };
  }, [draftActive, flushStageDuration]);

  if (!draftActive) {
    return <Navigate to="/" replace />;
  }

  const mappedSaveStatus: SaveStatus =
    saveStatus === 'local-only' ? 'offline' : saveStatus;

  const commitChange = <K extends keyof CandidateProfile>(
    field: K,
    value: CandidateProfile[K],
  ) => {
    const next: CandidateProfile = {
      ...profile,
      [field]: value,
    };
    setProfile(next);
    updateProfile(next, 0);

    if (hasSubmittedOnce) {
      const nextErrors = validateProfile(next);
      setErrors((prev) => ({
        ...prev,
        [field]: nextErrors[field],
        ...(field === 'whatsapp_consent'
          ? { whatsapp_contact: nextErrors.whatsapp_contact }
          : {}),
      }));
    } else if (
      errors[field] ||
      (field === 'whatsapp_consent' && !value && errors.whatsapp_contact)
    ) {
      setErrors((prev) => ({
        ...prev,
        [field]: undefined,
        ...(field === 'whatsapp_consent' && !value
          ? { whatsapp_contact: undefined }
          : {}),
      }));
    }
  };

  const toggleMultiItem = (
    field: 'universes' | 'preferred_genres',
    item: string,
    selected: boolean,
  ) => {
    const current = profile[field];
    const nextList = selected
      ? current.includes(item)
        ? current
        : [...current, item]
      : current.filter((v) => v !== item);
    commitChange(field, nextList);
  };

  const handleStageSelect = (stage: ExamStage) => {
    flushStageDuration(profile);
    navigate(stageToRoute(stage));
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setHasSubmittedOnce(true);

    const validationErrors = validateProfile(profile);
    setErrors(validationErrors);

    const errorKeys = Object.keys(validationErrors) as (keyof CandidateProfile)[];
    if (errorKeys.length > 0) {
      const firstId = `field-${errorKeys[0]}`;
      const el = document.getElementById(firstId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    flushStageDuration({
      ...profile,
      full_name: profile.full_name.trim(),
      nickname: profile.nickname.trim(),
      whatsapp_contact: profile.whatsapp_contact?.trim() ?? '',
      experience_details: profile.experience_details?.trim() ?? '',
      followed_series: profile.followed_series.trim(),
    });
    const nextStage = (
      draft && draft.current_stage > 2 ? draft.current_stage : 2
    ) as ExamStage;
    setCurrentStage(nextStage);
    navigate('/exam/archetype');
  };

  const selectedRatingMeta =
    SELF_RATING_LEVELS.find((lvl) => lvl.value === profile.self_rating) ??
    SELF_RATING_LEVELS[2];

  const errorCount = Object.values(errors).filter(Boolean).length;

  return (
    <AppShell
      currentStage={1}
      maxReachedStage={draft?.current_stage ?? 1}
      onStageSelect={handleStageSelect}
      saveStatus={mappedSaveStatus}
      onBrandClick={() => {
        flushStageDuration(profile);
        navigate('/');
      }}
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col">
        {/* Açık Tuval Başlık */}
        <header className="pb-8 border-b border-[var(--border-subtle)]">
          <p className="nav-label-upper text-[var(--ink-muted)] mb-2">
            Bölüm 1 / 4
          </p>
          <h1 className="font-serif text-3xl sm:text-[2.2rem] font-bold leading-[1.18] tracking-[-0.02em] text-[var(--ink-heading)]">
            Profil &amp; Ekip Uyumu
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm sm:text-[0.95rem] leading-relaxed text-[var(--ink-body)]">
            Bu bilgiler sizi en uygun seri ve türlerle eşleştirebilmemiz için kullanılır.
            Her değişiklik otomatik olarak taslağınıza kaydedilir.
          </p>
        </header>

        {/* 01 KİMLİK */}
        <section className="py-9 border-b border-[var(--border-subtle)] grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="nav-label-upper text-[var(--brand-tag)] mb-1">01 · KİMLİK</p>
            <h2 className="font-serif text-xl font-bold text-[var(--ink-heading)]">
              Kimlik &amp; İletişim
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
              İnceleme sonucu iletişim kanalınız üzerinden paylaşılacaktır.
            </p>
          </div>

          <div className="lg:col-span-8 flex flex-col gap-6">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-12">
              <FormField
                id="field-full_name"
                label="Ad - Soyad"
                required
                error={errors.full_name}
                className="sm:col-span-6"
              >
                {({ inputId, errorId }) => (
                  <TextInput
                    id={inputId}
                    value={profile.full_name}
                    hasError={Boolean(errors.full_name)}
                    aria-describedby={errorId}
                    onChange={(e) => commitChange('full_name', e.target.value)}
                    placeholder="Örn: Deniz Kaya"
                    autoComplete="name"
                  />
                )}
              </FormField>

              <FormField
                id="field-nickname"
                label="Mahlas / Nick"
                required
                hint="Yayınlarda bu isimle yer alabilir."
                error={errors.nickname}
                className="sm:col-span-4"
              >
                {({ inputId, hintId, errorId }) => (
                  <TextInput
                    id={inputId}
                    value={profile.nickname}
                    hasError={Boolean(errors.nickname)}
                    aria-describedby={errorId ?? hintId}
                    onChange={(e) => commitChange('nickname', e.target.value)}
                    placeholder="Örn: NightReader"
                  />
                )}
              </FormField>

              <FormField
                id="field-age"
                label="Yaş"
                required
                error={errors.age}
                className="sm:col-span-2"
              >
                {({ inputId, errorId }) => (
                  <TextInput
                    id={inputId}
                    type="number"
                    inputMode="numeric"
                    min={13}
                    max={99}
                    value={profile.age > 0 ? profile.age : ''}
                    hasError={Boolean(errors.age)}
                    aria-describedby={errorId}
                    onChange={(e) => {
                      const parsed = Number.parseInt(e.target.value, 10);
                      commitChange('age', Number.isNaN(parsed) ? 0 : parsed);
                    }}
                    placeholder="22"
                    className="font-mono tabular-nums"
                  />
                )}
              </FormField>
            </div>

            <div className="flex flex-col gap-4 border-t border-[var(--border-subtle)] pt-5">
              <label
                id="field-whatsapp_consent"
                className="flex cursor-pointer items-start gap-3"
              >
                <input
                  type="checkbox"
                  checked={profile.whatsapp_consent}
                  onChange={(e) => commitChange('whatsapp_consent', e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#7c5cff]"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold text-[var(--ink-heading)]">
                    Ekip WhatsApp grubuna katılmak istiyorum (isteğe bağlı)
                  </span>
                  <span className="text-xs leading-relaxed text-[var(--ink-muted)]">
                    Sayı dağıtımı, editör notları ve duyurular WhatsApp grubu üzerinden yürütülür.
                  </span>
                </span>
              </label>

              <FormField
                id="field-whatsapp_contact"
                label="İletişim Numarası veya Kullanıcı Adı"
                required={profile.whatsapp_consent}
                hint={
                  profile.whatsapp_consent
                    ? 'Ekip WhatsApp grubuna ekleyebilmemiz için telefon numaranızı veya kullanıcı adınızı yazın.'
                    : 'Gruba katılım işaretli değilse isteğe bağlıdır; sonuç bildirimi için ekleyebilirsiniz.'
                }
                error={errors.whatsapp_contact}
                className="sm:max-w-sm"
              >
                {({ inputId, hintId, errorId }) => (
                  <TextInput
                    id={inputId}
                    type="text"
                    value={profile.whatsapp_contact ?? ''}
                    hasError={Boolean(errors.whatsapp_contact)}
                    aria-describedby={errorId ?? hintId}
                    onChange={(e) => commitChange('whatsapp_contact', e.target.value)}
                    placeholder="Örn: 05XX XXX XX XX veya @kullanici"
                    className="font-mono text-sm tabular-nums"
                  />
                )}
              </FormField>
            </div>
          </div>
        </section>

        {/* 02 DENEYİM */}
        <section className="py-9 border-b border-[var(--border-subtle)] grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="nav-label-upper text-[var(--brand-tag)] mb-1">02 · DENEYİM</p>
            <h2 className="font-serif text-xl font-bold text-[var(--ink-heading)]">
              Deneyim &amp; Eğitim
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
              Deneyimsiz adaylar da başvurabilir; bu alan yalnızca bağlam sağlar.
            </p>
          </div>

          <div className="lg:col-span-8 flex flex-col gap-6">
            <div className="flex flex-col gap-2.5">
              <span className="text-sm font-semibold text-[var(--ink-strong)]">
                Daha önce çevirmenlik deneyiminiz var mı?
              </span>
              <div
                role="radiogroup"
                aria-label="Daha önce çevirmenlik deneyiminiz var mı?"
                className="flex flex-wrap gap-2"
              >
                <Chip
                  selected={profile.has_experience === true}
                  onToggle={() => commitChange('has_experience', true)}
                >
                  Evet, var
                </Chip>
                <Chip
                  selected={profile.has_experience === false}
                  onToggle={() => commitChange('has_experience', false)}
                >
                  Hayır, ilk deneyimim olacak
                </Chip>
              </div>
            </div>

            {profile.has_experience && (
              <FormField
                id="field-experience_details"
                label="Önceki Grup / Seri / Çeviri Alanı"
                hint="Hangi ekiplerde veya türlerde (çizgi roman, altyazı, makale vb.) çalıştığınızı kısaca yazın."
              >
                {({ inputId, hintId }) => (
                  <TextArea
                    id={inputId}
                    rows={3}
                    value={profile.experience_details ?? ''}
                    aria-describedby={hintId}
                    onChange={(e) => commitChange('experience_details', e.target.value)}
                    placeholder="Örn: Kısa süre bağımsız bir ekipte Spider-Man ve webtoon çevirisi yaptım…"
                  />
                )}
              </FormField>
            )}

            <FormField
              id="field-education_status"
              label="Dil / Edebiyat Eğitimi Durumu"
              required
              error={errors.education_status}
              className="sm:max-w-lg"
            >
              {({ inputId, errorId }) => (
                <SelectField
                  id={inputId}
                  options={EDUCATION_OPTIONS}
                  placeholder="Bir seçenek belirleyin…"
                  value={profile.education_status}
                  hasError={Boolean(errors.education_status)}
                  aria-describedby={errorId}
                  onChange={(e) => commitChange('education_status', e.target.value)}
                />
              )}
            </FormField>
          </div>
        </section>

        {/* 03 HAKİMİYET */}
        <section className="py-9 border-b border-[var(--border-subtle)] grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="nav-label-upper text-[var(--brand-tag)] mb-1">03 · HAKİMİYET</p>
            <h2 className="font-serif text-xl font-bold text-[var(--ink-heading)]">
              Çizgi Roman Hakimiyeti
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
              Hangi evrenlerde ve anlatı tarzlarında kendinizi rahat hissettiğinizi belirtin.
            </p>
          </div>

          <div className="lg:col-span-8 flex flex-col gap-6">
            <div id="field-universes" className="flex flex-col gap-2.5">
              <span className="text-sm font-semibold text-[var(--ink-strong)]">
                Hakim Olduğunuz Evrenler{' '}
                <span className="text-[var(--semantic-error)]" aria-hidden="true">
                  *
                </span>
              </span>
              <div
                role="group"
                aria-label="Hakim olduğunuz çizgi roman evrenleri"
                className="flex flex-wrap gap-2"
              >
                {UNIVERSE_OPTIONS.map((universe) => (
                  <Chip
                    key={universe}
                    selected={profile.universes.includes(universe)}
                    onToggle={(next) => toggleMultiItem('universes', universe, next)}
                  >
                    {universe}
                  </Chip>
                ))}
              </div>
              {errors.universes && (
                <p role="alert" className="text-xs font-medium text-[var(--semantic-error)]">
                  {errors.universes}
                </p>
              )}
            </div>

            <FormField
              id="field-followed_series"
              label="Yakından Takip Ettiğiniz Seriler"
              hint="Sevdiğiniz yazar, karakter veya güncel serileri yazabilirsiniz."
            >
              {({ inputId, hintId }) => (
                <TextArea
                  id={inputId}
                  rows={3}
                  value={profile.followed_series}
                  aria-describedby={hintId}
                  onChange={(e) => commitChange('followed_series', e.target.value)}
                  placeholder="Örn: Daredevil, Saga, Ultimate Spider-Man, Invincible, Berserk…"
                />
              )}
            </FormField>

            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--ink-strong)]">
                  Çizgi Roman Kültürü Öz-Değerlendirme
                </span>
                <span className="font-mono text-xs text-[var(--brand-tag)] tabular-nums">
                  {profile.self_rating} / 5 — {selectedRatingMeta.label}
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="1 ile 5 arası çizgi roman hakimiyeti öz-değerlendirme"
                className="grid grid-cols-5 gap-2"
              >
                {SELF_RATING_LEVELS.map((level) => {
                  const isSelected = profile.self_rating === level.value;
                  return (
                    <button
                      key={level.value}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => commitChange('self_rating', level.value)}
                      className={[
                        'flex flex-col items-center justify-center gap-1 rounded-[4px] border px-2 py-3 text-center transition-colors cursor-pointer',
                        isSelected
                          ? 'border-[var(--brand-tag)] bg-[var(--bg-elevated)] text-[var(--ink-heading)]'
                          : 'border-[var(--border-subtle)] bg-transparent text-[var(--ink-body)] hover:border-[var(--border-strong)] hover:text-[var(--ink-heading)]',
                      ].join(' ')}
                    >
                      <span className="font-mono text-base font-bold tabular-nums">
                        {level.value}
                      </span>
                      <span className="hidden sm:block text-[11px] font-medium leading-tight text-[var(--ink-muted)]">
                        {level.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                {selectedRatingMeta.description}
              </p>
            </div>
          </div>
        </section>

        {/* 04 KAPASİTE */}
        <section className="py-9 border-b border-[var(--border-subtle)] grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="nav-label-upper text-[var(--brand-tag)] mb-1">04 · KAPASİTE</p>
            <h2 className="font-serif text-xl font-bold text-[var(--ink-heading)]">
              Operasyonel Kapasite &amp; Türler
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
              Sürdürülebilir bir yayın temposu için gerçekçi bir aralık seçin.
            </p>
          </div>

          <div className="lg:col-span-8 flex flex-col gap-6">
            <FormField
              id="field-weekly_capacity"
              label="Haftalık Ayırabileceğiniz Süre / Sayı Miktarı"
              required
              error={errors.weekly_capacity}
              className="sm:max-w-lg"
            >
              {({ inputId, errorId }) => (
                <SelectField
                  id={inputId}
                  options={WEEKLY_CAPACITY_OPTIONS}
                  placeholder="Haftalık kapasitenizi seçin…"
                  value={profile.weekly_capacity}
                  hasError={Boolean(errors.weekly_capacity)}
                  aria-describedby={errorId}
                  onChange={(e) => commitChange('weekly_capacity', e.target.value)}
                />
              )}
            </FormField>

            <div id="field-preferred_genres" className="flex flex-col gap-2.5">
              <span className="text-sm font-semibold text-[var(--ink-strong)]">
                Tercih Ettiğiniz Türler{' '}
                <span className="text-[var(--semantic-error)]" aria-hidden="true">
                  *
                </span>
              </span>
              <div
                role="group"
                aria-label="Tercih ettiğiniz çizgi roman türleri"
                className="flex flex-wrap gap-2"
              >
                {GENRE_OPTIONS.map((genre) => (
                  <Chip
                    key={genre}
                    selected={profile.preferred_genres.includes(genre)}
                    onToggle={(next) => toggleMultiItem('preferred_genres', genre, next)}
                  >
                    {genre}
                  </Chip>
                ))}
              </div>
              {errors.preferred_genres && (
                <p role="alert" className="text-xs font-medium text-[var(--semantic-error)]">
                  {errors.preferred_genres}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Doğrulama Özeti + Geçiş */}
        {hasSubmittedOnce && errorCount > 0 && (
          <div
            role="alert"
            className="mt-6 flex items-center gap-2.5 border-l-2 border-[var(--semantic-error)] pl-4 py-1 text-sm font-medium text-[var(--semantic-error)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Devam etmeden önce işaretlenen {errorCount} zorunlu alanı kontrol edin.
            </span>
          </div>
        )}

        <div className="pt-8 pb-4 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            size="md"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
            onClick={() => {
              flushStageDuration(profile);
              navigate('/guide');
            }}
          >
            Format Rehberi
          </Button>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            rightIcon={<ArrowRight className="h-4 w-4" />}
            className="rounded-[4px]"
          >
            Kaydet ve Bölüm 2&apos;ye Geç
          </Button>
        </div>
      </form>
    </AppShell>
  );
}
