import type {
  AnswerDoc,
  ArchetypeKey,
  ArchetypePrimary,
  ArchetypeResult,
  QuestionDoc,
} from '@/types/schema';

const HYBRID_THRESHOLD_POINTS = 15;

interface ArchetypeCopy {
  title_tr: string;
  summary_tr: string;
  ideal_genres_tr: string;
}

const ARCHETYPE_COPY: Record<ArchetypePrimary, ArchetypeCopy> = {
  archivist: {
    title_tr: 'Arşivci (Sadık)',
    summary_tr:
      'Kaynak metnin yapısına, evren terminolojisine ve karakterlerin ince nüanslarına yüksek sadakat gösteriyorsun. Okura orijinal eserin dokusunu bozmadan aktarmak senin en belirgin gücün.',
    ideal_genres_tr: 'Lore ağırlıklı büyük event serileri, bilimkurgu, felsefi ve tarihi çizgi romanlar.',
  },
  balanced: {
    title_tr: 'Dengeli Anlatıcı',
    summary_tr:
      'Orijinal anlamı korurken Türkçenin doğal ritmini ve okunabilirliğini ön planda tutuyorsun. Ne kaynak metinden uzaklaşıyor ne de kulağa çeviri kokan cümleler kuruyorsun.',
    ideal_genres_tr: 'Ana akım süper kahraman serileri, macera, dram ve ekip hikâyeleri.',
  },
  localizer: {
    title_tr: 'Lokalizatör',
    summary_tr:
      'Deyimleri, sokak ağzını ve kültürel esprileri Türk okuruna aynı enerjiyle taşımakta ustasın. Yaratıcı uyarlama ve canlı diyalog temposu senin doğal alanın.',
    ideal_genres_tr:
      'Deadpool ve Spider-Man tarzı esprili seriler, komedi, gençlik ve sokak seviyesi hikâyeler.',
  },
  hybrid: {
    title_tr: 'Esnek / Hibrit',
    summary_tr:
      'Tek bir kalıba bağlı kalmadan panele, karaktere ve serinin tonuna göre üslubunu esnetebiliyorsun. Ağır bir monologda sadık, esprili bir balonda ise çevik kalabilen dengeli bir çizgin var.',
    ideal_genres_tr: 'Çok karakterli ekip serileri, antolojiler ve ton geçişleri yüksek yapımlar.',
  },
};

const ARCHETYPE_KEYS: ArchetypeKey[] = ['archivist', 'balanced', 'localizer'];

/**
 * Ham ağırlık toplamlarını, toplamı tam 100 olacak şekilde tamsayı yüzdelere yuvarlar.
 * (En büyük kalan yöntemi / Largest Remainder Method)
 */
function roundWeightsToHundred(totals: Record<ArchetypeKey, number>): {
  archivist: number;
  balanced: number;
  localizer: number;
} {
  const sum = totals.archivist + totals.balanced + totals.localizer;
  if (sum <= 0) {
    return { archivist: 33, balanced: 34, localizer: 33 };
  }

  const rawEntries = ARCHETYPE_KEYS.map((key, index) => {
    const exact = (totals[key] / sum) * 100;
    const floored = Math.floor(exact);
    return {
      key,
      index,
      floored,
      remainder: exact - floored,
    };
  });

  let remaining = 100 - rawEntries.reduce((acc, item) => acc + item.floored, 0);
  const byRemainder = [...rawEntries].sort((a, b) => {
    if (Math.abs(b.remainder - a.remainder) > 1e-9) {
      return b.remainder - a.remainder;
    }
    if (totals[b.key] !== totals[a.key]) {
      return totals[b.key] - totals[a.key];
    }
    return a.index - b.index;
  });

  for (let i = 0; i < byRemainder.length && remaining > 0; i += 1) {
    byRemainder[i].floored += 1;
    remaining -= 1;
  }

  const result = { archivist: 0, balanced: 0, localizer: 0 };
  for (const item of rawEntries) {
    result[item.key] = item.floored;
  }
  return result;
}

/**
 * Bölüm 2 (arketip çoktan seçmeli) cevaplarına göre adayın çeviri arketipini deterministik hesaplar.
 * En yüksek iki yüzde arasındaki fark < 15 ise sonuç 'hybrid' (Esnek / Hibrit) olur.
 */
export function calculateArchetype(
  questions: QuestionDoc[],
  answers: Record<string, AnswerDoc>,
): ArchetypeResult {
  const totals: Record<ArchetypeKey, number> = {
    archivist: 0,
    balanced: 0,
    localizer: 0,
  };

  for (const question of questions) {
    if (question.stage !== 2 || question.type !== 'archetype_mcq') {
      continue;
    }
    const answer = answers[question.id];
    const selectedId = answer?.selected_option;
    if (!selectedId || !question.options) {
      continue;
    }
    const chosen = question.options.find((opt) => opt.id === selectedId);
    if (!chosen?.weights) {
      continue;
    }

    for (const key of ARCHETYPE_KEYS) {
      const weight = chosen.weights[key];
      if (typeof weight === 'number' && Number.isFinite(weight) && weight > 0) {
        totals[key] += weight;
      }
    }
  }

  const percentages = roundWeightsToHundred(totals);
  const ranked = ARCHETYPE_KEYS.map((key) => ({
    key,
    pct: percentages[key],
  })).sort((a, b) => b.pct - a.pct);

  const primary: ArchetypePrimary =
    ranked[0].pct - ranked[1].pct < HYBRID_THRESHOLD_POINTS ? 'hybrid' : ranked[0].key;

  const copy = ARCHETYPE_COPY[primary];
  return {
    primary,
    title_tr: copy.title_tr,
    percentages,
    summary_tr: copy.summary_tr,
    ideal_genres_tr: copy.ideal_genres_tr,
  };
}
