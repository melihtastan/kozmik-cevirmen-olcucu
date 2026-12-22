import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { calculateArchetype } from '@/lib/archetypeCalculator';
import { ensureAnonymousUser, isFirebaseConfigured } from '@/lib/firebase';
import { aggregateFormatOverview, analyzeRichText } from '@/lib/formatAnalyzer';
import {
  consumeInviteCode,
  fetchActiveQuestions,
  finalizeSubmission,
  saveQuestionAnswer,
  saveSubmissionDraft,
  validateInviteCode,
} from '@/lib/submissionRepository';
import { aggregateTelemetry } from '@/lib/telemetryAggregator';
import type {
  AnswerDoc,
  CandidateProfile,
  ExamDraftState,
  QuestionDoc,
  SubmissionDoc,
} from '@/types/schema';

export type SessionSaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'local-only';

const ACTIVE_DRAFT_KEY = 'cevirmen_active_draft_v1';
const CLOUD_SYNC_DEBOUNCE_MS = 2500;

const EMPTY_PROFILE: CandidateProfile = {
  full_name: '',
  age: 0,
  nickname: '',
  whatsapp_consent: false,
  has_experience: false,
  education_status: '',
  universes: [],
  followed_series: '',
  self_rating: 3,
  weekly_capacity: '',
  preferred_genres: [],
};

function generateSubmissionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sub_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function readStoredDraft(): ExamDraftState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(ACTIVE_DRAFT_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as ExamDraftState;
    if (!parsed?.submission_id || parsed.status !== 'draft') {
      return null;
    }
    return parsed;
  } catch (error) {
    console.warn('[session] Yerel taslak okunamadı:', error);
    return null;
  }
}

function writeStoredDraft(draft: ExamDraftState | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    if (draft) {
      window.localStorage.setItem(ACTIVE_DRAFT_KEY, JSON.stringify(draft));
    } else {
      window.localStorage.removeItem(ACTIVE_DRAFT_KEY);
    }
  } catch (error) {
    console.warn('[session] Yerel taslak yazılamadı:', error);
  }
}

function buildSubmissionFromDraft(draft: ExamDraftState): SubmissionDoc {
  const durations = draft.stage_durations_sec;
  const totalDurationSec =
    Math.max(0, Math.round(durations.stage1)) +
    Math.max(0, Math.round(durations.stage2)) +
    Math.max(0, Math.round(durations.stage3)) +
    Math.max(0, Math.round(durations.stage4));

  const mergedProfile: CandidateProfile = {
    ...EMPTY_PROFILE,
    ...draft.candidate_profile,
  };

  return {
    id: draft.submission_id,
    owner_uid: draft.owner_uid,
    invite_code: draft.invite_code ?? null,
    current_stage: draft.current_stage,
    candidate_profile: mergedProfile,
    archetype_result: draft.archetype_result,
    format_overview: draft.format_overview,
    total_duration_sec: totalDurationSec,
    telemetry_summary:
      draft.telemetry_summary ?? aggregateTelemetry(draft.answers, draft.stage_durations_sec),
    status: draft.status,
    created_at: draft.created_at,
    updated_at: draft.updated_at,
    submitted_at: draft.submitted_at,
  };
}

export interface ExamSessionContextValue {
  questions: QuestionDoc[];
  questionsLoading: boolean;
  draft: ExamDraftState | null;
  hasExistingDraft: boolean;
  saveStatus: SessionSaveStatus;
  isFirebaseLive: boolean;
  startNewExam: (inviteCode: string) => Promise<ExamDraftState>;
  refreshQuestions: () => Promise<void>;
  resetDraft: () => void;
  acceptGuide: () => void;
  updateProfile: (profile: CandidateProfile, stage1DurationDeltaSec?: number) => void;
  setCurrentStage: (stage: 1 | 2 | 3 | 4) => void;
  upsertAnswer: (answer: AnswerDoc) => void;
  addStageDuration: (stage: 1 | 2 | 3 | 4, deltaSec: number) => void;
  completeAndSubmitExam: () => Promise<SubmissionDoc>;
}

const ExamSessionContext = createContext<ExamSessionContextValue | null>(null);

export function ExamSessionProvider({ children }: { children: ReactNode }) {
  const [questions, setQuestions] = useState<QuestionDoc[]>([]);
  const [questionsLoading, setQuestionsLoading] = useState<boolean>(true);
  const [draft, setDraft] = useState<ExamDraftState | null>(() => readStoredDraft());
  const [saveStatus, setSaveStatus] = useState<SessionSaveStatus>(
    isFirebaseConfigured ? 'idle' : 'local-only',
  );
  const [isFirebaseLive, setIsFirebaseLive] = useState<boolean>(isFirebaseConfigured);

  const draftRef = useRef<ExamDraftState | null>(draft);
  draftRef.current = draft;

  const dirtyAnswerIdsRef = useRef<Set<string>>(new Set());
  const syncTimerRef = useRef<number | null>(null);
  const isSubmittingRef = useRef<boolean>(false);

  const refreshQuestions = useCallback(async (): Promise<void> => {
    setQuestionsLoading(true);
    try {
      const loaded = await fetchActiveQuestions();
      setQuestions(loaded);
    } catch (error) {
      console.warn('[session] Soru yenileme hatası:', error);
    } finally {
      setQuestionsLoading(false);
    }
  }, []);

  // İlk açılışta aktif soruları getir
  useEffect(() => {
    let cancelled = false;
    setQuestionsLoading(true);
    fetchActiveQuestions()
      .then((loaded) => {
        if (!cancelled) {
          setQuestions(loaded);
        }
      })
      .catch((error) => {
        console.warn('[session] Soru yükleme hatası:', error);
      })
      .finally(() => {
        if (!cancelled) {
          setQuestionsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const clearScheduledSync = useCallback(() => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
  }, []);

  const flushCloudSync = useCallback(
    async (targetDraft?: ExamDraftState | null) => {
      clearScheduledSync();
      if (isSubmittingRef.current) {
        return;
      }

      const activeDraft = targetDraft ?? draftRef.current;
      if (!activeDraft || activeDraft.status !== 'draft') {
        return;
      }

      const dirtyIds = Array.from(dirtyAnswerIdsRef.current);
      dirtyAnswerIdsRef.current.clear();

      if (!isFirebaseConfigured) {
        setSaveStatus('local-only');
        try {
          const submission = buildSubmissionFromDraft(activeDraft);
          await saveSubmissionDraft(submission);
          for (const qId of dirtyIds) {
            const ans = activeDraft.answers[qId];
            if (ans) {
              await saveQuestionAnswer(activeDraft.submission_id, ans);
            }
          }
        } catch {
          // Yerel ayna sessiz geçilir, localStorage katmanı zaten günceldir.
        }
        return;
      }

      setSaveStatus('saving');
      try {
        const submission = buildSubmissionFromDraft(activeDraft);
        await saveSubmissionDraft(submission);

        const answerPromises = dirtyIds
          .map((qId) => activeDraft.answers[qId])
          .filter((ans): ans is AnswerDoc => Boolean(ans))
          .map((ans) => saveQuestionAnswer(activeDraft.submission_id, ans));

        if (answerPromises.length > 0) {
          await Promise.all(answerPromises);
        }
        setSaveStatus('saved');
      } catch (error) {
        // Başarısız olan cevap ID'lerini yeniden kuyruğa ekle
        for (const qId of dirtyIds) {
          dirtyAnswerIdsRef.current.add(qId);
        }
        console.warn('[session] Bulut senkronizasyonu başarısız:', error);
        setSaveStatus('error');
      }
    },
    [clearScheduledSync],
  );

  const scheduleCloudSync = useCallback(() => {
    clearScheduledSync();
    syncTimerRef.current = window.setTimeout(() => {
      void flushCloudSync();
    }, CLOUD_SYNC_DEBOUNCE_MS);
  }, [clearScheduledSync, flushCloudSync]);

  // Katman 1 (Anlık) localStorage kaydı
  const commitDraft = useCallback(
    (nextDraft: ExamDraftState | null, syncMode: 'debounced' | 'immediate' | 'none' = 'debounced') => {
      draftRef.current = nextDraft;
      writeStoredDraft(nextDraft);
      setDraft(nextDraft);

      if (!nextDraft) {
        clearScheduledSync();
        return;
      }

      if (syncMode === 'immediate') {
        void flushCloudSync(nextDraft);
      } else if (syncMode === 'debounced') {
        if (!isFirebaseConfigured) {
          setSaveStatus('local-only');
        }
        scheduleCloudSync();
      }
    },
    [clearScheduledSync, flushCloudSync, scheduleCloudSync],
  );

  // Temizlik: bileşen kapanırken bekleyen zamanlayıcıyı temizle
  useEffect(() => {
    return () => {
      clearScheduledSync();
    };
  }, [clearScheduledSync]);

  const startNewExam = useCallback(
    async (inviteCode: string): Promise<ExamDraftState> => {
      const validation = await validateInviteCode(inviteCode);
      if (!validation.valid || !validation.code) {
        throw new Error(validation.reason ?? 'Geçerli bir davet kodu girilmelidir.');
      }

      isSubmittingRef.current = false;
      dirtyAnswerIdsRef.current.clear();

      const uid = await ensureAnonymousUser();
      setIsFirebaseLive(isFirebaseConfigured && !uid.startsWith('local_'));

      const now = new Date().toISOString();

      const freshDraft: ExamDraftState = {
        submission_id: generateSubmissionId(),
        owner_uid: uid,
        invite_code: validation.code.code,
        current_stage: 1,
        guide_acknowledged: false,
        candidate_profile: {},
        answers: {},
        stage_durations_sec: {
          stage1: 0,
          stage2: 0,
          stage3: 0,
          stage4: 0,
        },
        status: 'draft',
        created_at: now,
        updated_at: now,
      };

      commitDraft(freshDraft, 'immediate');
      return freshDraft;
    },
    [commitDraft],
  );

  const resetDraft = useCallback(() => {
    isSubmittingRef.current = false;
    dirtyAnswerIdsRef.current.clear();
    clearScheduledSync();
    commitDraft(null, 'none');
    setSaveStatus(isFirebaseConfigured ? 'idle' : 'local-only');
  }, [clearScheduledSync, commitDraft]);

  const acceptGuide = useCallback(() => {
    const current = draftRef.current;
    if (!current) {
      return;
    }
    const next: ExamDraftState = {
      ...current,
      guide_acknowledged: true,
      updated_at: new Date().toISOString(),
    };
    commitDraft(next, 'immediate');
  }, [commitDraft]);

  const updateProfile = useCallback(
    (profile: CandidateProfile, stage1DurationDeltaSec = 0) => {
      const current = draftRef.current;
      if (!current) {
        return;
      }
      const delta = Number.isFinite(stage1DurationDeltaSec)
        ? Math.max(0, Math.round(stage1DurationDeltaSec))
        : 0;
      const next: ExamDraftState = {
        ...current,
        candidate_profile: { ...profile },
        stage_durations_sec: {
          ...current.stage_durations_sec,
          stage1: current.stage_durations_sec.stage1 + delta,
        },
        updated_at: new Date().toISOString(),
      };
      commitDraft(next, 'debounced');
    },
    [commitDraft],
  );

  const setCurrentStage = useCallback(
    (stage: 1 | 2 | 3 | 4) => {
      const current = draftRef.current;
      if (!current) {
        return;
      }
      const next: ExamDraftState = {
        ...current,
        current_stage: stage,
        updated_at: new Date().toISOString(),
      };
      commitDraft(next, 'immediate');
    },
    [commitDraft],
  );

  const upsertAnswer = useCallback(
    (answer: AnswerDoc) => {
      const current = draftRef.current;
      if (!current) {
        return;
      }

      const now = new Date().toISOString();
      let enrichedAnswer: AnswerDoc = {
        ...answer,
        updated_at: now,
      };

      if (answer.rich_text_html !== undefined || answer.rich_text_json !== undefined) {
        const report = analyzeRichText(answer.rich_text_html ?? '', answer.rich_text_json);
        const pastedChars = Math.max(0, Math.round(answer.pasted_char_count ?? 0));
        const pastedRatio =
          report.plain_char_count === 0 && pastedChars === 0
            ? 0
            : Math.min(1, Number((pastedChars / Math.max(report.plain_char_count, 1)).toFixed(4)));

        enrichedAnswer = {
          ...enrichedAnswer,
          auto_format_report: report,
          pasted_char_count: pastedChars,
          pasted_char_ratio: pastedRatio,
        };
      }

      dirtyAnswerIdsRef.current.add(enrichedAnswer.question_id);

      const nextAnswers = {
        ...current.answers,
        [enrichedAnswer.question_id]: enrichedAnswer,
      };
      const next: ExamDraftState = {
        ...current,
        answers: nextAnswers,
        telemetry_summary: aggregateTelemetry(nextAnswers, current.stage_durations_sec),
        updated_at: now,
      };
      commitDraft(next, 'debounced');
    },
    [commitDraft],
  );

  const addStageDuration = useCallback(
    (stage: 1 | 2 | 3 | 4, deltaSec: number) => {
      const current = draftRef.current;
      if (!current) {
        return;
      }
      const delta = Number.isFinite(deltaSec) ? Math.max(0, Math.round(deltaSec)) : 0;
      if (delta === 0) {
        return;
      }
      const key = `stage${stage}` as const;
      const nextDurations = {
        ...current.stage_durations_sec,
        [key]: current.stage_durations_sec[key] + delta,
      };
      const next: ExamDraftState = {
        ...current,
        stage_durations_sec: nextDurations,
        telemetry_summary: aggregateTelemetry(current.answers, nextDurations),
        updated_at: new Date().toISOString(),
      };
      commitDraft(next, 'debounced');
    },
    [commitDraft],
  );

  const completeAndSubmitExam = useCallback(async (): Promise<SubmissionDoc> => {
    const current = draftRef.current;
    if (!current) {
      throw new Error('Gönderilecek aktif bir sınav taslağı bulunamadı.');
    }

    isSubmittingRef.current = true;
    clearScheduledSync();
    setSaveStatus(isFirebaseConfigured ? 'saving' : 'local-only');

    try {
      const now = new Date().toISOString();
      const archetypeResult = calculateArchetype(questions, current.answers);

      const richQuestionIdSet = new Set<string>(
        questions.filter((q) => q.stage === 3 || q.stage === 4).map((q) => q.id),
      );
      for (const ans of Object.values(current.answers)) {
        if (ans.stage === 3 || ans.stage === 4) {
          richQuestionIdSet.add(ans.question_id);
        }
      }

      const formatOverview = aggregateFormatOverview(
        current.answers,
        Array.from(richQuestionIdSet),
      );
      const telemetrySummary = aggregateTelemetry(current.answers, current.stage_durations_sec);

      const finalDraft: ExamDraftState = {
        ...current,
        archetype_result: archetypeResult,
        format_overview: formatOverview,
        telemetry_summary: telemetrySummary,
        status: 'pending',
        updated_at: now,
        submitted_at: now,
      };

      const finalSubmission = buildSubmissionFromDraft(finalDraft);
      await finalizeSubmission(finalSubmission, current.answers);

      if (current.invite_code) {
        try {
          await consumeInviteCode(current.invite_code, finalSubmission.id);
        } catch (inviteError) {
          console.warn('[session] Davet kodu kullanım sayacı güncellenemedi:', inviteError);
        }
      }

      // Aktif taslağı temizle; tamamlanan kayıt `cevirmen_submission_<id>` olarak korunur.
      dirtyAnswerIdsRef.current.clear();
      draftRef.current = null;
      writeStoredDraft(null);
      setDraft(null);
      setSaveStatus(isFirebaseConfigured ? 'saved' : 'local-only');

      return finalSubmission;
    } catch (error) {
      setSaveStatus('error');
      throw error;
    } finally {
      isSubmittingRef.current = false;
    }
  }, [clearScheduledSync, questions]);

  const value = useMemo<ExamSessionContextValue>(
    () => ({
      questions,
      questionsLoading,
      draft,
      hasExistingDraft: Boolean(draft && draft.status === 'draft'),
      saveStatus,
      isFirebaseLive,
      startNewExam,
      refreshQuestions,
      resetDraft,
      acceptGuide,
      updateProfile,
      setCurrentStage,
      upsertAnswer,
      addStageDuration,
      completeAndSubmitExam,
    }),
    [
      questions,
      questionsLoading,
      draft,
      saveStatus,
      isFirebaseLive,
      startNewExam,
      refreshQuestions,
      resetDraft,
      acceptGuide,
      updateProfile,
      setCurrentStage,
      upsertAnswer,
      addStageDuration,
      completeAndSubmitExam,
    ],
  );

  return <ExamSessionContext.Provider value={value}>{children}</ExamSessionContext.Provider>;
}

export function useExamSession(): ExamSessionContextValue {
  const ctx = useContext(ExamSessionContext);
  if (!ctx) {
    throw new Error('useExamSession yalnızca ExamSessionProvider içinde kullanılabilir.');
  }
  return ctx;
}
