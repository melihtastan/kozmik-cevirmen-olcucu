import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import {
  Badge,
  Button,
  Chip,
  FormField,
  SelectField,
  TextArea,
  TextInput,
} from '@/components/ui';
import {
  deleteQuestionWithRules,
  listAllQuestionRules,
  listAllQuestionsAdmin,
  restoreDefaultQuestionBank,
  saveQuestionWithRules,
  uploadPanelImage,
} from '@/lib/adminRepository';
import { normalizeColorToHex } from '@/lib/formatAnalyzer';
import type {
  ArchetypeKey,
  ArchetypeOption,
  ExpectedRulesDoc,
  QuestionDoc,
  QuestionStage,
  QuestionTier,
  QuestionType,
} from '@/types/schema';

const STAGE_TABS: Array<{
  stage: QuestionStage;
  title: string;
  shortTitle: string;
  description: string;
}> = [
  {
    stage: 2,
    title: 'Bölüm 2: Çeviri Arketipi',
    shortTitle: 'Bölüm 2 · Arketip',
    description: 'Adayın çeviri üslubunu ölçen 3 şıklı (a/b/c) senaryo soruları.',
  },
  {
    stage: 3,
    title: 'Bölüm 3: Kademeli Çeviri (Tier 1–4)',
    shortTitle: 'Bölüm 3 · Çeviri',
    description: 'Panel görseli üzerinden zengin metin çeviri ve biçimlendirme görevleri.',
  },
  {
    stage: 4,
    title: 'Bölüm 4: Zanaat & Devamlılık',
    shortTitle: 'Bölüm 4 · Zanaat',
    description: 'Ardışık panel devamlılığı ve kusurlu makine çevirisi redaksiyon görevleri.',
  },
];

const QUICK_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#EF4444', label: 'Kırmızı' },
  { hex: '#3B82F6', label: 'Mavi' },
  { hex: '#22C55E', label: 'Yeşil' },
  { hex: '#F59E0B', label: 'Amber' },
  { hex: '#A855F7', label: 'Mor' },
];

const QUESTION_TYPE_OPTIONS: Array<{ value: QuestionType; label: string }> = [
  { value: 'archetype_mcq', label: 'Arketip Çoktan Seçmeli (MCQ)' },
  { value: 'rich_translation', label: 'Zengin Metin Çeviri' },
  { value: 'continuity', label: 'Devamlılık (Ardışık Panel)' },
  { value: 'redaction', label: 'Redaksiyon (Hata Ayıklama)' },
];

function createDefaultOptions(): ArchetypeOption[] {
  return [
    { id: 'a', text: '', weights: { archivist: 100, balanced: 0, localizer: 0 } },
    { id: 'b', text: '', weights: { archivist: 0, balanced: 100, localizer: 0 } },
    { id: 'c', text: '', weights: { archivist: 0, balanced: 0, localizer: 100 } },
  ];
}

function createDefaultRules(questionId: string): ExpectedRulesDoc {
  return {
    question_id: questionId,
    expected_block_count: 1,
    block_tolerance: 0,
    requires_bold: false,
    requires_italic: false,
    requires_bold_italic: false,
    expected_colors: [],
    expected_tags: [],
    has_background_text: false,
    has_omission_trap: false,
    has_visual_context_trap: false,
    internal_checklist_note: '',
  };
}

function generateQuestionId(stage: QuestionStage): string {
  const random = Math.random().toString(36).slice(2, 6);
  return `q_s${stage}_${Date.now().toString(36)}_${random}`;
}

function createBlankQuestion(stage: QuestionStage, nextOrder: number): QuestionDoc {
  const id = generateQuestionId(stage);
  const type: QuestionType =
    stage === 2
      ? 'archetype_mcq'
      : stage === 3
        ? 'rich_translation'
        : 'continuity';

  return {
    id,
    order: nextOrder,
    stage,
    tier: stage === 3 ? 1 : undefined,
    type,
    title: '',
    prompt_note: '',
    source_text_to_redact: '',
    image_urls: [],
    options: stage === 2 ? createDefaultOptions() : undefined,
    active: true,
    updated_at: new Date().toISOString(),
  };
}

function questionTypeLabel(type: QuestionType): string {
  switch (type) {
    case 'archetype_mcq':
      return 'MCQ';
    case 'rich_translation':
      return 'Çeviri';
    case 'continuity':
      return 'Devamlılık';
    case 'redaction':
      return 'Redaksiyon';
  }
}

function normalizeOptions(options?: ArchetypeOption[]): ArchetypeOption[] {
  const ids = ['a', 'b', 'c'];
  const defaults = createDefaultOptions();
  return ids.map((id, idx) => {
    const existing = options?.find((o) => o.id === id) ?? options?.[idx];
    if (!existing) {
      return defaults[idx];
    }
    return {
      id,
      text: existing.text ?? '',
      weights: {
        archivist: existing.weights?.archivist ?? 0,
        balanced: existing.weights?.balanced ?? 0,
        localizer: existing.weights?.localizer ?? 0,
      },
    };
  });
}

export function AdminCmsPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuestionDoc[]>([]);
  const [rulesMap, setRulesMap] = useState<Record<string, ExpectedRulesDoc>>({});

  const [activeStage, setActiveStage] = useState<QuestionStage>(3);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  // Form state
  const [draftQuestion, setDraftQuestion] = useState<QuestionDoc | null>(null);
  const [draftRules, setDraftRules] = useState<ExpectedRulesDoc>(() =>
    createDefaultRules(''),
  );
  const [urlInput, setUrlInput] = useState('');
  const [customHexInput, setCustomHexInput] = useState('');
  const [uploadingImages, setUploadingImages] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [colorError, setColorError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [restoringDefaults, setRestoringDefaults] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [allQs, allRules] = await Promise.all([
        listAllQuestionsAdmin(),
        listAllQuestionRules(),
      ]);
      setQuestions(allQs);
      setRulesMap(allRules);
      return { allQs, allRules };
    } catch (error) {
      console.error('[AdminCmsPage] Veri yükleme hatası:', error);
      setLoadError('Sorular ve format kuralları yüklenemedi.');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const stageCounts = useMemo(() => {
    const counts: Record<QuestionStage, number> = { 2: 0, 3: 0, 4: 0 };
    for (const q of questions) {
      if (q.stage === 2 || q.stage === 3 || q.stage === 4) {
        counts[q.stage] += 1;
      }
    }
    return counts;
  }, [questions]);

  const stageQuestions = useMemo(
    () =>
      questions
        .filter((q) => q.stage === activeStage)
        .sort((a, b) => a.order - b.order),
    [questions, activeStage],
  );

  const nextOrderForStage = useCallback(
    (stage: QuestionStage) => {
      const list = questions.filter((q) => q.stage === stage);
      if (list.length === 0) return 1;
      return Math.max(...list.map((q) => q.order)) + 1;
    },
    [questions],
  );

  const openNewQuestionForm = useCallback(
    (stage: QuestionStage = activeStage) => {
      const blank = createBlankQuestion(stage, nextOrderForStage(stage));
      setActiveStage(stage);
      setDraftQuestion(blank);
      setDraftRules(createDefaultRules(blank.id));
      setEditingId(null);
      setIsCreatingNew(true);
      setUrlInput('');
      setCustomHexInput('');
      setImageError(null);
      setColorError(null);
      setFeedback(null);
      setConfirmDeleteId(null);
    },
    [activeStage, nextOrderForStage],
  );

  const openEditQuestionForm = useCallback(
    (q: QuestionDoc) => {
      const existingRules = rulesMap[q.id];
      setActiveStage(q.stage);
      setDraftQuestion({
        ...q,
        prompt_note: q.prompt_note ?? '',
        source_text_to_redact: q.source_text_to_redact ?? '',
        image_urls: [...(q.image_urls ?? [])],
        options: q.type === 'archetype_mcq' ? normalizeOptions(q.options) : q.options,
      });
      setDraftRules(
        existingRules
          ? {
              ...existingRules,
              block_tolerance: existingRules.block_tolerance ?? 0,
              expected_colors: [...(existingRules.expected_colors ?? [])],
              expected_tags: [],
              internal_checklist_note: existingRules.internal_checklist_note ?? '',
            }
          : createDefaultRules(q.id),
      );
      setEditingId(q.id);
      setIsCreatingNew(false);
      setUrlInput('');
      setCustomHexInput('');
      setImageError(null);
      setColorError(null);
      setFeedback(null);
      setConfirmDeleteId(null);
    },
    [rulesMap],
  );

  const closeEditor = () => {
    setDraftQuestion(null);
    setEditingId(null);
    setIsCreatingNew(false);
    setImageError(null);
    setColorError(null);
  };

  const handleStageTabClick = (stage: QuestionStage) => {
    setActiveStage(stage);
    setConfirmDeleteId(null);
    setFeedback(null);
    if (draftQuestion && draftQuestion.stage !== stage) {
      closeEditor();
    }
  };

  const handleStageFieldChange = (newStage: QuestionStage) => {
    if (!draftQuestion) return;
    setDraftQuestion((prev) => {
      if (!prev) return prev;
      let nextType: QuestionType = prev.type;
      let nextTier: QuestionTier | undefined = prev.tier;
      let nextOptions = prev.options;

      if (newStage === 2) {
        nextType = 'archetype_mcq';
        nextTier = undefined;
        nextOptions = normalizeOptions(prev.options);
      } else if (newStage === 3) {
        nextType = 'rich_translation';
        nextTier = prev.tier ?? 1;
        nextOptions = undefined;
      } else {
        if (prev.type === 'archetype_mcq' || prev.type === 'rich_translation') {
          nextType = 'continuity';
        }
        nextTier = undefined;
        nextOptions = undefined;
      }

      return {
        ...prev,
        stage: newStage,
        type: nextType,
        tier: nextTier,
        options: nextOptions,
      };
    });
    setFeedback(null);
  };

  const handleTypeFieldChange = (newType: QuestionType) => {
    if (!draftQuestion) return;
    setDraftQuestion((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        type: newType,
        options:
          newType === 'archetype_mcq' ? normalizeOptions(prev.options) : prev.options,
      };
    });
    setFeedback(null);
  };

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0 || !draftQuestion) return;

    setUploadingImages(true);
    setImageError(null);
    const uploaded: string[] = [];
    const errors: string[] = [];

    for (const file of Array.from(files)) {
      try {
        const url = await uploadPanelImage(file);
        uploaded.push(url);
      } catch (err) {
        const msg = err instanceof Error ? err.message : `${file.name} yüklenemedi.`;
        errors.push(msg);
      }
    }

    if (uploaded.length > 0) {
      setDraftQuestion((prev) =>
        prev ? { ...prev, image_urls: [...prev.image_urls, ...uploaded] } : prev,
      );
      setFeedback(null);
    }

    if (errors.length > 0) {
      setImageError(errors.join(' '));
    }

    setUploadingImages(false);
    event.target.value = '';
  };

  const handleAddExternalUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (
      !trimmed.startsWith('https://') &&
      !trimmed.startsWith('http://') &&
      !trimmed.startsWith('./') &&
      !trimmed.startsWith('/') &&
      !trimmed.startsWith('data:image/')
    ) {
      setImageError('Geçerli bir görsel bağlantısı girin (https://..., ./..., veya /...).');
      return;
    }
    setImageError(null);
    setDraftQuestion((prev) =>
      prev ? { ...prev, image_urls: [...prev.image_urls, trimmed] } : prev,
    );
    setUrlInput('');
    setFeedback(null);
  };

  const handleMoveImage = (index: number, direction: -1 | 1) => {
    setDraftQuestion((prev) => {
      if (!prev) return prev;
      const target = index + direction;
      if (target < 0 || target >= prev.image_urls.length) return prev;
      const next = [...prev.image_urls];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return { ...prev, image_urls: next };
    });
  };

  const handleRemoveImage = (index: number) => {
    setDraftQuestion((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        image_urls: prev.image_urls.filter((_, idx) => idx !== index),
      };
    });
  };

  const handleOptionTextChange = (optId: string, text: string) => {
    setDraftQuestion((prev) => {
      if (!prev) return prev;
      const opts = normalizeOptions(prev.options).map((opt) =>
        opt.id === optId ? { ...opt, text } : opt,
      );
      return { ...prev, options: opts };
    });
  };

  const handleOptionWeightChange = (
    optId: string,
    key: ArchetypeKey,
    value: number,
  ) => {
    const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)));
    setDraftQuestion((prev) => {
      if (!prev) return prev;
      const opts = normalizeOptions(prev.options).map((opt) =>
        opt.id === optId
          ? { ...opt, weights: { ...opt.weights, [key]: clamped } }
          : opt,
      );
      return { ...prev, options: opts };
    });
  };

  const handleApplyOptionPreset = (optId: string, primary: ArchetypeKey) => {
    setDraftQuestion((prev) => {
      if (!prev) return prev;
      const opts = normalizeOptions(prev.options).map((opt) =>
        opt.id === optId
          ? {
              ...opt,
              weights: {
                archivist: primary === 'archivist' ? 100 : 0,
                balanced: primary === 'balanced' ? 100 : 0,
                localizer: primary === 'localizer' ? 100 : 0,
              },
            }
          : opt,
      );
      return { ...prev, options: opts };
    });
  };

  const handleToggleRuleColor = (hex: string) => {
    const upper = hex.toUpperCase();
    setDraftRules((prev) => ({
      ...prev,
      expected_colors: prev.expected_colors.includes(upper)
        ? prev.expected_colors.filter((c) => c !== upper)
        : [...prev.expected_colors, upper],
    }));
    setColorError(null);
  };

  const handleAddCustomColor = () => {
    const normalized = normalizeColorToHex(customHexInput);
    if (!normalized) {
      setColorError('Geçerli bir hex kodu girin (örn. #EF4444 veya #FF7F50).');
      return;
    }
    setColorError(null);
    setDraftRules((prev) => ({
      ...prev,
      expected_colors: prev.expected_colors.includes(normalized)
        ? prev.expected_colors
        : [...prev.expected_colors, normalized],
    }));
    setCustomHexInput('');
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!draftQuestion) return;

    const cleanTitle = draftQuestion.title.trim();
    if (!cleanTitle) {
      setFeedback({ type: 'error', text: 'Soru başlığı zorunludur.' });
      return;
    }

    if (draftQuestion.stage === 2 && draftQuestion.type === 'archetype_mcq') {
      const normalized = normalizeOptions(draftQuestion.options);
      if (normalized.some((o) => !o.text.trim())) {
        setFeedback({
          type: 'error',
          text: 'Bölüm 2 arketip sorusunda 3 şıkkın (a, b, c) tamamı doldurulmalıdır.',
        });
        return;
      }
    }

    setSaving(true);
    setFeedback(null);

    const questionPayload: QuestionDoc = {
      ...draftQuestion,
      title: cleanTitle,
      prompt_note: draftQuestion.prompt_note?.trim() || undefined,
      source_text_to_redact:
        draftQuestion.type === 'redaction'
          ? draftQuestion.source_text_to_redact?.trim() || undefined
          : undefined,
      tier: draftQuestion.stage === 3 ? (draftQuestion.tier ?? 1) : undefined,
      options:
        draftQuestion.type === 'archetype_mcq'
          ? normalizeOptions(draftQuestion.options).map((o) => ({
              ...o,
              text: o.text.trim(),
            }))
          : undefined,
      order: Math.max(1, Math.round(Number(draftQuestion.order) || 1)),
      updated_at: new Date().toISOString(),
    };

    const rulesPayload: ExpectedRulesDoc | null =
      questionPayload.stage === 2
        ? null
        : {
            ...draftRules,
            question_id: questionPayload.id,
            expected_block_count: Math.max(
              0,
              Math.round(Number(draftRules.expected_block_count) || 0),
            ),
            block_tolerance: Math.max(
              0,
              Math.round(Number(draftRules.block_tolerance) || 0),
            ),
            expected_tags: [],
            internal_checklist_note:
              draftRules.internal_checklist_note?.trim() || undefined,
          };

    try {
      await saveQuestionWithRules(questionPayload, rulesPayload);
      const refreshed = await fetchData();
      setActiveStage(questionPayload.stage);
      setEditingId(questionPayload.id);
      setIsCreatingNew(false);
      if (refreshed) {
        const savedQ = refreshed.allQs.find((q) => q.id === questionPayload.id);
        if (savedQ) {
          setDraftQuestion({
            ...savedQ,
            prompt_note: savedQ.prompt_note ?? '',
            source_text_to_redact: savedQ.source_text_to_redact ?? '',
            image_urls: [...(savedQ.image_urls ?? [])],
            options:
              savedQ.type === 'archetype_mcq'
                ? normalizeOptions(savedQ.options)
                : savedQ.options,
          });
        }
      }
      setFeedback({
        type: 'success',
        text: rulesPayload
          ? 'Soru ve gizli format kuralları başarıyla kaydedildi.'
          : 'Arketip sorusu başarıyla kaydedildi.',
      });
    } catch (error) {
      console.error('[AdminCmsPage] Kayıt hatası:', error);
      setFeedback({
        type: 'error',
        text: 'Soru kaydedilirken bir hata oluştu. Görsel boyutu veya bağlantıyı kontrol edin.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= stageQuestions.length) return;

    const current = stageQuestions[index];
    const neighbor = stageQuestions[targetIdx];
    const newCurrentOrder =
      neighbor.order === current.order
        ? current.order + direction
        : neighbor.order;
    const newNeighborOrder = current.order;

    setReorderingId(current.id);
    setFeedback(null);

    try {
      await Promise.all([
        saveQuestionWithRules(
          { ...current, order: newCurrentOrder },
          rulesMap[current.id],
        ),
        saveQuestionWithRules(
          { ...neighbor, order: newNeighborOrder },
          rulesMap[neighbor.id],
        ),
      ]);
      await fetchData();
    } catch (error) {
      console.error('[AdminCmsPage] Sıralama hatası:', error);
      setFeedback({ type: 'error', text: 'Soru sırası güncellenemedi.' });
    } finally {
      setReorderingId(null);
    }
  };

  const handleToggleActiveQuick = async (q: QuestionDoc) => {
    setReorderingId(q.id);
    setFeedback(null);
    try {
      await saveQuestionWithRules(
        { ...q, active: !q.active },
        rulesMap[q.id],
      );
      await fetchData();
      if (draftQuestion?.id === q.id) {
        setDraftQuestion((prev) => (prev ? { ...prev, active: !q.active } : prev));
      }
    } catch (error) {
      console.error('[AdminCmsPage] Aktiflik güncelleme hatası:', error);
      setFeedback({ type: 'error', text: 'Soru durumu güncellenemedi.' });
    } finally {
      setReorderingId(null);
    }
  };

  const handleDeleteConfirm = async (questionId: string) => {
    setDeletingId(questionId);
    setFeedback(null);
    try {
      await deleteQuestionWithRules(questionId);
      await fetchData();
      setConfirmDeleteId(null);
      if (editingId === questionId || draftQuestion?.id === questionId) {
        closeEditor();
      }
      setFeedback({ type: 'success', text: 'Soru ve kuralları silindi.' });
    } catch (error) {
      console.error('[AdminCmsPage] Silme hatası:', error);
      setFeedback({ type: 'error', text: 'Soru silinirken bir hata oluştu.' });
    } finally {
      setDeletingId(null);
    }
  };

  const handleRestoreDefaults = async () => {
    setRestoringDefaults(true);
    setFeedback(null);
    try {
      const count = await restoreDefaultQuestionBank();
      await fetchData();
      setConfirmRestore(false);
      closeEditor();
      setFeedback({
        type: 'success',
        text: `${count} varsayılan soru ve gizli format kuralları başarıyla yüklendi.`,
      });
    } catch (error) {
      console.error('[AdminCmsPage] Varsayılan soru yükleme hatası:', error);
      setFeedback({
        type: 'error',
        text: 'Varsayılan soru bankası yüklenirken bir hata oluştu.',
      });
    } finally {
      setRestoringDefaults(false);
    }
  };

  const currentTabInfo = STAGE_TABS.find((t) => t.stage === activeStage)!;

  return (
    <AdminLayout
      activeNav="cms"
      title="Soru Yönetimi (CMS)"
      subtitle="Adaylara gösterilen sınav sorularını, panel görsellerini ve yalnızca yöneticiye açık beklenen format kurallarını kod yazmadan yönetin."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {confirmRestore ? (
            <div className="flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-well)] px-2.5 py-1">
              <span className="text-xs text-[var(--ink-body)]">
                16 varsayılan soru yüklensin mi?
              </span>
              <Button
                variant="secondary"
                size="sm"
                loading={restoringDefaults}
                onClick={() => void handleRestoreDefaults()}
                className="h-7 px-2.5 text-xs"
              >
                Evet, Yükle
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={restoringDefaults}
                onClick={() => setConfirmRestore(false)}
                className="h-7 px-2 text-xs"
              >
                Vazgeç
              </Button>
            </div>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => setConfirmRestore(true)}
            >
              Varsayılan Soruları Yükle
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => openNewQuestionForm(activeStage)}
          >
            Yeni Soru Ekle
          </Button>
        </div>
      }
    >
      {/* Aşama Sekmeleri */}
      <div
        role="tablist"
        aria-label="Sınav aşaması sekmeleri"
        className="mb-6 flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-4"
      >
        {STAGE_TABS.map((tab) => {
          const isActive = tab.stage === activeStage;
          return (
            <button
              key={tab.stage}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleStageTabClick(tab.stage)}
              className={[
                'inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-pill)] border px-4 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'border-[var(--brand-tag)] bg-[var(--bg-panel-tint)] text-[var(--ink-heading)]'
                  : 'border-[var(--border-strong)] bg-transparent text-[var(--ink-body)] hover:border-[var(--ink-muted)] hover:text-[var(--ink-heading)]',
              ].join(' ')}
            >
              <span>{tab.shortTitle}</span>
              <span className="rounded-full bg-[var(--bg-well)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-muted)] tabular-nums">
                {stageCounts[tab.stage]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Küresel Geri Bildirim */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={[
            'mb-5 flex items-center justify-between gap-3 rounded-[var(--radius-control)] border px-4 py-2.5 text-sm',
            feedback.type === 'success'
              ? 'border-[var(--semantic-success)]/35 bg-[var(--semantic-success-bg)] text-[var(--semantic-success)]'
              : 'border-[var(--semantic-error)]/35 bg-[var(--semantic-error-bg)] text-[var(--semantic-error)]',
          ].join(' ')}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <Check className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Bildirimi kapat"
            className="cursor-pointer p-1 hover:opacity-75"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-[var(--ink-muted)]">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--brand-tag)]" />
          <span className="text-sm">Sorular ve kurallar yükleniyor...</span>
        </div>
      ) : loadError ? (
        <div className="border-y border-[var(--semantic-error)]/35 py-10 text-center">
          <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-[var(--semantic-error)]" />
          <p className="m-0 mb-4 text-sm text-[var(--ink-body)]">{loadError}</p>
          <Button variant="secondary" size="sm" onClick={() => void fetchData()}>
            Tekrar Dene
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-[400px_minmax(0,1fr)]">
          {/* ================================================================
           * SOL: Aşama Soru Listesi
           * ================================================================ */}
          <section aria-label={currentTabInfo.title} className="flex flex-col gap-3">
            <div className="flex flex-col gap-0.5">
              <h2 className="m-0 text-lg text-[var(--ink-heading)]">
                {currentTabInfo.title}
              </h2>
              <p className="m-0 text-xs text-[var(--ink-muted)]">
                {currentTabInfo.description}
              </p>
            </div>

            {stageQuestions.length === 0 ? (
              <div className="rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/50 px-5 py-10 text-center">
                <FileText className="mx-auto mb-3 h-7 w-7 text-[var(--ink-subtle)]" />
                <p className="m-0 text-sm font-medium text-[var(--ink-heading)]">
                  Bu aşamada henüz soru yok
                </p>
                <p className="m-0 mt-1 mb-5 text-xs text-[var(--ink-muted)]">
                  Adaylara gösterilmek üzere ilk soruyu ve (varsa) format kurallarını oluşturabilirsiniz.
                </p>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => openNewQuestionForm(activeStage)}
                >
                  İlk Soruyu Oluştur
                </Button>
              </div>
            ) : (
              <ul className="m-0 flex list-none flex-col divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] p-0">
                {stageQuestions.map((q, idx) => {
                  const isSelected = editingId === q.id && !isCreatingNew;
                  const rule = rulesMap[q.id];
                  const thumb = q.image_urls?.[0];
                  const isConfirming = confirmDeleteId === q.id;
                  const isBusy = reorderingId === q.id || deletingId === q.id;

                  return (
                    <li
                      key={q.id}
                      className={[
                        'flex flex-col gap-2.5 py-3.5 transition-colors',
                        isSelected
                          ? 'bg-[var(--bg-panel-tint)]/45 px-3 -mx-3 rounded-[var(--radius-control)]'
                          : '',
                      ].join(' ')}
                    >
                      <div className="flex items-start gap-3">
                        {/* Küçük panel önizlemesi */}
                        <div className="flex h-14 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-poster)] border border-[var(--border-subtle)] bg-[var(--bg-well)]">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt=""
                              aria-hidden="true"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <FileText className="h-4 w-4 text-[var(--ink-subtle)]" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-[var(--ink-muted)] tabular-nums">
                              #{q.order}
                            </span>
                            <Badge tone="neutral" size="sm">
                              {questionTypeLabel(q.type)}
                            </Badge>
                            {q.tier && (
                              <Badge tone="brand" size="sm">
                                T{q.tier}
                              </Badge>
                            )}
                            <Badge
                              tone={q.active ? 'success' : 'warning'}
                              size="sm"
                              dot
                            >
                              {q.active ? 'Aktif' : 'Pasif'}
                            </Badge>
                          </div>

                          <p className="m-0 truncate text-sm font-semibold text-[var(--ink-heading)]">
                            {q.title || '(Başlıksız soru)'}
                          </p>

                          <p className="m-0 mt-0.5 font-mono text-[11px] text-[var(--ink-subtle)] tabular-nums">
                            {q.image_urls.length > 0
                              ? `${q.image_urls.length} panel`
                              : 'Görsel yok'}
                            {q.stage !== 2 && rule
                              ? ` · ${rule.expected_block_count} blok${
                                  rule.requires_bold ? ' · K' : ''
                                }${rule.requires_italic ? ' · İ' : ''}${
                                  rule.expected_colors.length > 0
                                    ? ` · ${rule.expected_colors.length} renk`
                                    : ''
                                }`
                              : q.stage !== 2
                                ? ' · Kural yok'
                                : q.options
                                  ? ` · ${q.options.length} şık`
                                  : ''}
                          </p>
                        </div>
                      </div>

                      {/* Satır aksiyonları */}
                      {isConfirming ? (
                        <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--semantic-error)]/35 bg-[var(--semantic-error-bg)] px-3 py-1.5 text-xs">
                          <span className="font-medium text-[var(--semantic-error)]">
                            Soru ve kuralları silinsin mi?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="danger"
                              size="sm"
                              loading={deletingId === q.id}
                              onClick={() => void handleDeleteConfirm(q.id)}
                              className="h-7 px-2.5 text-xs"
                            >
                              Evet, Sil
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-7 px-2 text-xs"
                            >
                              Vazgeç
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0 || isBusy}
                              onClick={() => void handleReorder(idx, -1)}
                              aria-label="Yukarı taşı"
                              title="Yukarı taşı"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-heading)] disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === stageQuestions.length - 1 || isBusy}
                              onClick={() => void handleReorder(idx, 1)}
                              aria-label="Aşağı taşı"
                              title="Aşağı taşı"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-heading)] disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleActiveQuick(q)}
                              title={q.active ? 'Pasife al' : 'Aktifleştir'}
                              aria-label={q.active ? 'Pasife al' : 'Aktifleştir'}
                              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-well)] px-2 text-[11px] font-medium text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-heading)]"
                            >
                              {q.active ? (
                                <Eye className="h-3 w-3" />
                              ) : (
                                <EyeOff className="h-3 w-3" />
                              )}
                              <span>{q.active ? 'Gizle' : 'Göster'}</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <Button
                              variant={isSelected ? 'primary' : 'secondary'}
                              size="sm"
                              leftIcon={<Pencil className="h-3 w-3" />}
                              onClick={() => openEditQuestionForm(q)}
                              className="h-7 px-2.5 text-xs"
                            >
                              Düzenle
                            </Button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(q.id)}
                              aria-label="Soruyu sil"
                              title="Sil"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-transparent text-[var(--ink-muted)] hover:border-[var(--semantic-error)]/35 hover:bg-[var(--semantic-error-bg)] hover:text-[var(--semantic-error)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* ================================================================
           * SAĞ: Soru & Beklenen Format Kuralı Düzenleme Formu
           * ================================================================ */}
          <section aria-label="Soru ve kural editörü" className="min-w-0">
            {!draftQuestion ? (
              <div className="flex min-h-[340px] flex-col items-center justify-center rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 px-6 py-12 text-center">
                <Pencil className="mb-3 h-7 w-7 text-[var(--ink-subtle)]" />
                <h3 className="m-0 mb-1.5 text-base font-semibold text-[var(--ink-heading)]">
                  Düzenlenecek soru seçilmedi
                </h3>
                <p className="m-0 mb-5 max-w-md text-xs leading-relaxed text-[var(--ink-muted)]">
                  Soldaki listeden mevcut bir soruyu düzenleyebilir veya bu aşamaya yeni
                  bir soru ve admin-only format kuralı ekleyebilirsiniz.
                </p>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => openNewQuestionForm(activeStage)}
                >
                  {currentTabInfo.shortTitle} İçin Yeni Soru Oluştur
                </Button>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSave(e)}
                className="flex flex-col gap-6 rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:p-6"
              >
                {/* Form Başlığı */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                  <div>
                    <div className="mb-1 flex items-center gap-2">
                      <Badge tone={isCreatingNew ? 'brand' : 'info'} size="sm">
                        {isCreatingNew ? 'Yeni Soru' : 'Düzenleniyor'}
                      </Badge>
                      <span className="font-mono text-[11px] text-[var(--ink-subtle)]">
                        ID: {draftQuestion.id}
                      </span>
                    </div>
                    <h2 className="m-0 text-xl text-[var(--ink-heading)]">
                      {isCreatingNew
                        ? 'Yeni Soru Oluştur'
                        : draftQuestion.title || 'Soruyu Düzenle'}
                    </h2>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<X className="h-4 w-4" />}
                    onClick={closeEditor}
                  >
                    Kapat
                  </Button>
                </div>

                {/* Temel Ayarlar */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <FormField label="Aşama">
                    {({ inputId }) => (
                      <SelectField
                        id={inputId}
                        value={String(draftQuestion.stage)}
                        onChange={(e) =>
                          handleStageFieldChange(Number(e.target.value) as QuestionStage)
                        }
                        options={[
                          { value: '2', label: 'Bölüm 2 (Arketip)' },
                          { value: '3', label: 'Bölüm 3 (Çeviri)' },
                          { value: '4', label: 'Bölüm 4 (Zanaat)' },
                        ]}
                        className="h-10 text-sm"
                      />
                    )}
                  </FormField>

                  <FormField label="Soru Tipi">
                    {({ inputId }) => (
                      <SelectField
                        id={inputId}
                        value={draftQuestion.type}
                        onChange={(e) =>
                          handleTypeFieldChange(e.target.value as QuestionType)
                        }
                        options={QUESTION_TYPE_OPTIONS.filter((opt) =>
                          draftQuestion.stage === 2
                            ? opt.value === 'archetype_mcq'
                            : opt.value !== 'archetype_mcq',
                        )}
                        className="h-10 text-sm"
                      />
                    )}
                  </FormField>

                  {draftQuestion.stage === 3 && (
                    <FormField label="Zorluk Kademesi">
                      {({ inputId }) => (
                        <SelectField
                          id={inputId}
                          value={String(draftQuestion.tier ?? 1)}
                          onChange={(e) =>
                            setDraftQuestion((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    tier: Number(e.target.value) as QuestionTier,
                                  }
                                : prev,
                            )
                          }
                          options={[
                            { value: '1', label: 'Tier 1 (Temel)' },
                            { value: '2', label: 'Tier 2 (Orta)' },
                            { value: '3', label: 'Tier 3 (İleri)' },
                            { value: '4', label: 'Tier 4 (Uzman)' },
                          ]}
                          className="h-10 text-sm"
                        />
                      )}
                    </FormField>
                  )}

                  <FormField label="Sıra No">
                    {({ inputId }) => (
                      <TextInput
                        id={inputId}
                        type="number"
                        min={1}
                        max={999}
                        value={draftQuestion.order}
                        onChange={(e) =>
                          setDraftQuestion((prev) =>
                            prev
                              ? { ...prev, order: Number(e.target.value) || 1 }
                              : prev,
                          )
                        }
                        className="h-10 font-mono text-sm tabular-nums"
                      />
                    )}
                  </FormField>
                </div>

                {/* Aktiflik Toggle */}
                <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm text-[var(--ink-high-contrast)] select-none">
                  <input
                    type="checkbox"
                    checked={draftQuestion.active}
                    onChange={(e) =>
                      setDraftQuestion((prev) =>
                        prev ? { ...prev, active: e.target.checked } : prev,
                      )
                    }
                    className="h-4 w-4 cursor-pointer accent-[var(--brand-primary)]"
                  />
                  <span className="font-medium">
                    Aktif (Adaylara göster)
                  </span>
                  <span className="text-xs text-[var(--ink-subtle)]">
                    — kapalıysa taslak olarak saklanır.
                  </span>
                </label>

                {/* Başlık ve Yönerge */}
                <div className="flex flex-col gap-4 border-t border-[var(--border-subtle)] pt-5">
                  <FormField
                    label="Nötr Soru Başlığı"
                    required
                    hint="Bir Kez Söyle Kuralı gereği başlıkta format veya tuzak ipucu vermeyin."
                  >
                    {({ inputId, hintId }) => (
                      <TextInput
                        id={inputId}
                        aria-describedby={hintId}
                        value={draftQuestion.title}
                        onChange={(e) =>
                          setDraftQuestion((prev) =>
                            prev ? { ...prev, title: e.target.value } : prev,
                          )
                        }
                        placeholder="Örn: Sahne 2 — Sokak Diyaloğu"
                        className="h-11 text-sm"
                      />
                    )}
                  </FormField>

                  <FormField
                    label="Nötr Yönerge (Opsiyonel)"
                    hint="Yalnızca gerekli bağlamı yazın; 'italik yapın' veya 'arka planı unutmayın' gibi ipuçları eklemeyin."
                  >
                    {({ inputId, hintId }) => (
                      <TextArea
                        id={inputId}
                        aria-describedby={hintId}
                        rows={2}
                        value={draftQuestion.prompt_note ?? ''}
                        onChange={(e) =>
                          setDraftQuestion((prev) =>
                            prev ? { ...prev, prompt_note: e.target.value } : prev,
                          )
                        }
                        placeholder="Örn: Görseldeki metinleri okuma sırasına göre Türkçeye çevirin."
                        className="text-sm"
                      />
                    )}
                  </FormField>

                  {draftQuestion.type === 'redaction' && (
                    <FormField
                      label="Kusurlu Kaynak Metin (Redaksiyon İçin)"
                      hint="Adayın düzeltip yeniden yazacağı kasıtlı makine çevirisi veya hatalı Türkçe metin."
                    >
                      {({ inputId, hintId }) => (
                        <TextArea
                          id={inputId}
                          aria-describedby={hintId}
                          rows={3}
                          value={draftQuestion.source_text_to_redact ?? ''}
                          onChange={(e) =>
                            setDraftQuestion((prev) =>
                              prev
                                ? { ...prev, source_text_to_redact: e.target.value }
                                : prev,
                            )
                          }
                          placeholder="Hatalı / çeviri kokan taslak cümleyi buraya yapıştırın..."
                          className="text-sm"
                        />
                      )}
                    </FormField>
                  )}
                </div>

                {/* Panel Görselleri Yöneticisi */}
                <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="m-0 text-sm font-semibold text-[var(--ink-heading)]">
                        Panel Görselleri ({draftQuestion.image_urls.length})
                      </h3>
                      <p className="m-0 mt-0.5 text-xs text-[var(--ink-muted)]">
                        Bilgisayardan yüklenen görseller otomatik olarak optimize edilir (~1600px WebP/JPEG).
                      </p>
                    </div>
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => void handleFileUpload(e)}
                        className="sr-only"
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={uploadingImages}
                        leftIcon={<Upload className="h-3.5 w-3.5" />}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Görsel Yükle
                      </Button>
                    </div>
                  </div>

                  {/* Harici URL ekleme */}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative flex-1">
                      <Link2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-subtle)]" />
                      <TextInput
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddExternalUrl();
                          }
                        }}
                        placeholder="Veya harici görsel URL'si ekle (https://... / ./panels/...)"
                        className="h-10 pl-9 text-xs"
                      />
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
                      onClick={handleAddExternalUrl}
                      className="h-10 shrink-0"
                    >
                      URL Ekle
                    </Button>
                  </div>

                  {imageError && (
                    <p
                      role="alert"
                      className="m-0 text-xs font-medium text-[var(--semantic-error)]"
                    >
                      {imageError}
                    </p>
                  )}

                  {/* Eklenen görsellerin önizleme şeridi */}
                  {draftQuestion.image_urls.length > 0 ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                      {draftQuestion.image_urls.map((url, idx) => (
                        <div
                          key={`${url.slice(0, 32)}-${idx}`}
                          className="flex flex-col overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-well)]"
                        >
                          <div className="relative flex h-28 items-center justify-center p-1.5">
                            <img
                              src={url}
                              alt={`Panel ${idx + 1}`}
                              className="max-h-full max-w-full rounded-[2px] object-contain"
                            />
                            <span className="absolute top-1.5 left-1.5 rounded-[var(--radius-poster)] bg-[var(--bg-canvas)]/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-heading)]">
                              P{idx + 1}
                            </span>
                          </div>
                          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1">
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveImage(idx, -1)}
                                aria-label="Görseli sola taşı"
                                className="cursor-pointer rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-elevated)] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                              >
                                <ArrowLeft className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === draftQuestion.image_urls.length - 1}
                                onClick={() => handleMoveImage(idx, 1)}
                                aria-label="Görseli sağa taşı"
                                className="cursor-pointer rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-elevated)] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                              >
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(idx)}
                              aria-label={`Panel ${idx + 1} görselini sil`}
                              className="cursor-pointer rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--semantic-error-bg)] hover:text-[var(--semantic-error)]"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-[var(--radius-control)] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-well)]/60 px-4 py-4 text-center text-xs text-[var(--ink-subtle)]">
                      Henüz panel görseli eklenmedi.
                    </div>
                  )}
                </div>

                {/* Bölüm 2: Arketip Şık Editörü */}
                {draftQuestion.type === 'archetype_mcq' && (
                  <div className="flex flex-col gap-4 border-t border-[var(--border-subtle)] pt-5">
                    <div>
                      <h3 className="m-0 text-sm font-semibold text-[var(--ink-heading)]">
                        Arketip Şıkları (a / b / c)
                      </h3>
                      <p className="m-0 mt-0.5 text-xs text-[var(--ink-muted)]">
                        Her şık için çeviri metnini ve arketip ağırlığını belirleyin.
                      </p>
                    </div>

                    <div className="flex flex-col gap-3">
                      {normalizeOptions(draftQuestion.options).map((opt) => (
                        <div
                          key={opt.id}
                          className="flex flex-col gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-well)] p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold uppercase text-[var(--brand-tag)]">
                              Şık {opt.id.toUpperCase()}
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {(
                                [
                                  { key: 'archivist', label: '%100 Arşivci' },
                                  { key: 'balanced', label: '%100 Dengeli' },
                                  { key: 'localizer', label: '%100 Lokalizatör' },
                                ] as const
                              ).map((preset) => (
                                <button
                                  key={preset.key}
                                  type="button"
                                  onClick={() => handleApplyOptionPreset(opt.id, preset.key)}
                                  className="cursor-pointer rounded-[var(--radius-poster)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-muted)] hover:border-[var(--brand-tag)] hover:text-[var(--ink-heading)]"
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <TextInput
                            value={opt.text}
                            onChange={(e) => handleOptionTextChange(opt.id, e.target.value)}
                            placeholder={`Şık ${opt.id.toUpperCase()} çeviri seçeneğini yazın...`}
                            className="h-10 text-sm"
                          />

                          <div className="grid grid-cols-3 gap-2">
                            {(
                              [
                                { key: 'archivist', label: 'Arşivci' },
                                { key: 'balanced', label: 'Dengeli' },
                                { key: 'localizer', label: 'Lokalizatör' },
                              ] as const
                            ).map((field) => (
                              <label
                                key={field.key}
                                className="flex flex-col gap-1 text-[11px] text-[var(--ink-muted)]"
                              >
                                <span>{field.label}</span>
                                <TextInput
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={opt.weights?.[field.key] ?? 0}
                                  onChange={(e) =>
                                    handleOptionWeightChange(
                                      opt.id,
                                      field.key,
                                      Number(e.target.value),
                                    )
                                  }
                                  className="h-8 font-mono text-xs tabular-nums"
                                />
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Bölüm 3 & 4: Admin-Only Beklenen Format Kuralları */}
                {draftQuestion.stage !== 2 && (
                  <div className="flex flex-col gap-4 border-t border-[var(--border-subtle)] pt-5">
                    <div className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-well)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink-body)]">
                      <Lock
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-tag)]"
                        aria-hidden="true"
                      />
                      <div>
                        <strong className="font-semibold text-[var(--ink-heading)]">
                          Yalnızca Yöneticiye Açık Format Kuralları:
                        </strong>{' '}
                        Bu kurallar ayrı <code className="font-mono text-[var(--ink-strong)]">question_rules</code>{' '}
                        koleksiyonunda saklanır; adaylar göremez. Yarı Otomatik Format Denetçisi
                        bu değerlere göre teşhis rozetleri üretir.
                      </div>
                    </div>

                    {/* Blok Sayısı & Tolerans */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <FormField
                        label="Beklenen Metin Bloğu Sayısı"
                        hint="0 girilirse blok sayısı denetimi yapılmaz."
                      >
                        {({ inputId, hintId }) => (
                          <TextInput
                            id={inputId}
                            aria-describedby={hintId}
                            type="number"
                            min={0}
                            max={100}
                            value={draftRules.expected_block_count}
                            onChange={(e) =>
                              setDraftRules((prev) => ({
                                ...prev,
                                expected_block_count: Math.max(
                                  0,
                                  Number(e.target.value) || 0,
                                ),
                              }))
                            }
                            className="h-10 font-mono text-sm tabular-nums"
                          />
                        )}
                      </FormField>

                      <FormField
                        label="Blok Toleransı (±)"
                        hint="Örn: 6 blok beklerken ±1 seçerseniz 5–7 blok kabul edilir."
                      >
                        {({ inputId, hintId }) => (
                          <TextInput
                            id={inputId}
                            aria-describedby={hintId}
                            type="number"
                            min={0}
                            max={10}
                            value={draftRules.block_tolerance ?? 0}
                            onChange={(e) =>
                              setDraftRules((prev) => ({
                                ...prev,
                                block_tolerance: Math.max(
                                  0,
                                  Number(e.target.value) || 0,
                                ),
                              }))
                            }
                            className="h-10 font-mono text-sm tabular-nums"
                          />
                        )}
                      </FormField>
                    </div>

                    {/* Biçim & Tuzak Chip'leri */}
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-semibold text-[var(--ink-high-contrast)]">
                        Beklenen Vurgular &amp; Tuzaklar
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <Chip
                          selected={draftRules.requires_bold}
                          onToggle={(next) =>
                            setDraftRules((prev) => ({ ...prev, requires_bold: next }))
                          }
                          className="!px-3 !py-1.5 !text-xs"
                        >
                          Kalın (Bold) Gerekli
                        </Chip>
                        <Chip
                          selected={draftRules.requires_italic}
                          onToggle={(next) =>
                            setDraftRules((prev) => ({ ...prev, requires_italic: next }))
                          }
                          className="!px-3 !py-1.5 !text-xs"
                        >
                          İtalik Gerekli
                        </Chip>
                        <Chip
                          selected={draftRules.requires_bold_italic}
                          onToggle={(next) =>
                            setDraftRules((prev) => ({
                              ...prev,
                              requires_bold_italic: next,
                            }))
                          }
                          className="!px-3 !py-1.5 !text-xs"
                        >
                          Kalın-İtalik Gerekli
                        </Chip>
                        <Chip
                          selected={draftRules.has_background_text}
                          onToggle={(next) =>
                            setDraftRules((prev) => ({
                              ...prev,
                              has_background_text: next,
                            }))
                          }
                          className="!px-3 !py-1.5 !text-xs"
                        >
                          Arka Plan/Tabela Metni Var
                        </Chip>
                        <Chip
                          selected={draftRules.has_omission_trap}
                          onToggle={(next) =>
                            setDraftRules((prev) => ({
                              ...prev,
                              has_omission_trap: next,
                            }))
                          }
                          className="!px-3 !py-1.5 !text-xs"
                        >
                          Atlama (Omission) Tuzağı Var
                        </Chip>
                        <Chip
                          selected={draftRules.has_visual_context_trap}
                          onToggle={(next) =>
                            setDraftRules((prev) => ({
                              ...prev,
                              has_visual_context_trap: next,
                            }))
                          }
                          className="!px-3 !py-1.5 !text-xs"
                        >
                          Görsel Bağlam Tuzağı Var
                        </Chip>
                      </div>
                    </div>

                    {/* Beklenen Renkler */}
                    <div className="flex flex-col gap-2.5">
                      <span className="text-xs font-semibold text-[var(--ink-high-contrast)]">
                        Beklenen Renkler
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {QUICK_COLORS.map((swatch) => {
                          const selected = draftRules.expected_colors.includes(
                            swatch.hex.toUpperCase(),
                          );
                          return (
                            <button
                              key={swatch.hex}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => handleToggleRuleColor(swatch.hex)}
                              className={[
                                'inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-pill)] border px-3 py-1.5 text-xs font-medium transition-colors',
                                selected
                                  ? 'border-[var(--brand-tag)] bg-[var(--bg-panel-tint)] text-[var(--ink-heading)]'
                                  : 'border-[var(--border-strong)] bg-transparent text-[var(--ink-body)] hover:border-[var(--ink-muted)] hover:text-[var(--ink-heading)]',
                              ].join(' ')}
                            >
                              <span
                                className="h-3 w-3 rounded-full border border-white/30"
                                style={{ backgroundColor: swatch.hex }}
                              />
                              <span>{swatch.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Özel Hex Ekle */}
                      <div className="flex flex-wrap items-center gap-2">
                        <TextInput
                          value={customHexInput}
                          onChange={(e) => setCustomHexInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddCustomColor();
                            }
                          }}
                          placeholder="Özel hex (örn. #EC4899)"
                          className="h-9 w-48 font-mono text-xs"
                        />
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={handleAddCustomColor}
                          className="h-9"
                        >
                          Renk Ekle
                        </Button>
                      </div>

                      {colorError && (
                        <p className="m-0 text-xs text-[var(--semantic-error)]">
                          {colorError}
                        </p>
                      )}

                      {/* Seçili özel renkler */}
                      {draftRules.expected_colors.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {draftRules.expected_colors.map((hex) => (
                            <span
                              key={hex}
                              className="inline-flex items-center gap-1.5 rounded-[var(--radius-poster)] border border-[var(--border-strong)] bg-[var(--bg-well)] px-2 py-1 font-mono text-[11px] text-[var(--ink-heading)]"
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-full border border-white/25"
                                style={{ backgroundColor: hex }}
                              />
                              <span>{hex}</span>
                              <button
                                type="button"
                                onClick={() => handleToggleRuleColor(hex)}
                                aria-label={`${hex} rengini kaldır`}
                                className="cursor-pointer text-[var(--ink-muted)] hover:text-white"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Admin Kontrol Notu */}
                    <FormField
                      label="Admin Kontrol Notu (Yalnızca Yönetici)"
                      hint="İnceleme sırasında editörün dikkat etmesi gereken tuzakları veya beklenen çeviri nüansını not edin."
                    >
                      {({ inputId, hintId }) => (
                        <TextArea
                          id={inputId}
                          aria-describedby={hintId}
                          rows={2}
                          value={draftRules.internal_checklist_note ?? ''}
                          onChange={(e) =>
                            setDraftRules((prev) => ({
                              ...prev,
                              internal_checklist_note: e.target.value,
                            }))
                          }
                          placeholder="Örn: Sağ üstteki tabela metni küçük yazılmış, adayın yakalaması beklenir."
                          className="text-sm"
                        />
                      )}
                    </FormField>
                  </div>
                )}

                {/* Form Kaydet / İptal Aksiyonları */}
                <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] pt-5">
                  <Button variant="ghost" size="md" onClick={closeEditor}>
                    Vazgeç
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={saving}
                    leftIcon={<Save className="h-4 w-4" />}
                  >
                    Soruyu ve Kuralları Kaydet
                  </Button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </AdminLayout>
  );
}

export default AdminCmsPage;
