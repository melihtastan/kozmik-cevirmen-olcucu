import type { ArchetypePrimary, ArchetypeResult } from '@/types/schema';

export interface ArchetypeHeroCardProps {
  archetype: ArchetypeResult;
  candidateName: string;
  nickname?: string;
  inviteCode?: string | null;
}

interface ArtifactPalette {
  bg: string;
  text: string;
  muted: string;
  accent: string;
  topStrip?: string;
  divider: string;
  trackBg: string;
  segArchivist: string;
  segBalanced: string;
  segLocalizer: string;
  tagline: string;
}

/**
 * Discord Artifact Kontrastı:
 * Her arketip cesur, yüksek kontrastlı solid bir renk bloğu kullanır.
 */
const ARTIFACT_PALETTES: Record<ArchetypePrimary, ArtifactPalette> = {
  localizer: {
    bg: '#FFCDEE',
    text: '#120D1B',
    muted: '#5C2246',
    accent: '#DC4195',
    divider: 'rgba(18, 13, 27, 0.16)',
    trackBg: 'rgba(18, 13, 27, 0.12)',
    segArchivist: '#1E3A8A',
    segBalanced: '#4C1D95',
    segLocalizer: '#DC4195',
    tagline: 'Yaratıcı uyarlama & canlı diyalog enerjisi',
  },
  hybrid: {
    bg: '#57F287',
    text: '#0B1F12',
    muted: '#14532D',
    accent: '#15803D',
    divider: 'rgba(11, 31, 18, 0.18)',
    trackBg: 'rgba(11, 31, 18, 0.14)',
    segArchivist: '#1E3A8A',
    segBalanced: '#312E81',
    segLocalizer: '#15803D',
    tagline: 'Çok yönlü üslup esnekliği & karakter uyumu',
  },
  balanced: {
    bg: '#24173F',
    text: '#FFFFFF',
    muted: '#C4B5FD',
    accent: '#6D4AFF',
    topStrip: '#6D4AFF',
    divider: 'rgba(255, 255, 255, 0.16)',
    trackBg: 'rgba(255, 255, 255, 0.14)',
    segArchivist: '#60A5FA',
    segBalanced: '#8B5CF6',
    segLocalizer: '#F472B6',
    tagline: 'Doğal Türkçe akışı & dengeli aktarım',
  },
  archivist: {
    bg: '#172554',
    text: '#FFFFFF',
    muted: '#BFDBFE',
    accent: '#3B82F6',
    topStrip: '#3B82F6',
    divider: 'rgba(255, 255, 255, 0.16)',
    trackBg: 'rgba(255, 255, 255, 0.14)',
    segArchivist: '#60A5FA',
    segBalanced: '#A78BFA',
    segLocalizer: '#F472B6',
    tagline: 'Kaynak metin sadakati & evren tutarlılığı',
  },
};

export function ArchetypeHeroCard({
  archetype,
  candidateName,
  nickname,
  inviteCode,
}: ArchetypeHeroCardProps) {
  const palette = ARTIFACT_PALETTES[archetype.primary];
  const { archivist, balanced, localizer } = archetype.percentages;
  const totalPct = Math.max(1, archivist + balanced + localizer);

  const segments = [
    {
      key: 'archivist',
      label: 'Arşivci',
      pct: archivist,
      width: (archivist / totalPct) * 100,
      color: palette.segArchivist,
    },
    {
      key: 'balanced',
      label: 'Dengeli',
      pct: balanced,
      width: (balanced / totalPct) * 100,
      color: palette.segBalanced,
    },
    {
      key: 'localizer',
      label: 'Lokalizatör',
      pct: localizer,
      width: (localizer / totalPct) * 100,
      color: palette.segLocalizer,
    },
  ];

  const displayName = candidateName.trim() || 'Aday Çevirmen';
  const cleanNick = nickname?.trim();

  return (
    <section
      lang="tr"
      aria-labelledby="archetype-hero-title"
      className="relative overflow-hidden rounded-[20px] p-7 sm:p-10 lg:p-12"
      style={{
        backgroundColor: palette.bg,
        color: palette.text,
      }}
    >
      {/* Üst vurgu şeridi (koyu solid kartlarda) */}
      {palette.topStrip && (
        <div
          className="absolute inset-x-0 top-0 h-1.5"
          style={{ backgroundColor: palette.topStrip }}
          aria-hidden="true"
        />
      )}

      {/* Üst Meta Satırı */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 pb-6 mb-8"
        style={{ borderBottom: `1px solid ${palette.divider}` }}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span
            className="text-[11px] font-bold uppercase tracking-[0.1em]"
            style={{ color: palette.accent }}
          >
            Çeviri Arketipin
          </span>
          {inviteCode && (
            <>
              <span style={{ color: palette.divider }} aria-hidden="true">
                ·
              </span>
              <span
                className="font-mono text-xs font-semibold tabular-nums"
                style={{ color: palette.muted }}
              >
                {inviteCode}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 text-sm">
          {cleanNick && (
            <span
              className="font-mono text-xs font-semibold"
              style={{ color: palette.muted }}
            >
              @{cleanNick}
            </span>
          )}
          <span className="font-bold">{displayName}</span>
        </div>
      </div>

      {/* Cesur Display Başlık */}
      <div className="mb-10">
        <p
          className="text-[11px] font-bold uppercase tracking-[0.1em] mb-2.5"
          style={{ color: palette.muted }}
        >
          {palette.tagline}
        </p>
        <h1
          id="archetype-hero-title"
          className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold uppercase tracking-[-0.03em] leading-[1.03]"
          style={{ color: palette.text }}
        >
          {archetype.title_tr}
        </h1>
      </div>

      {/* 3 Parçalı Yüzde Dağılım Çubuğu */}
      <div
        className="pb-8 mb-8"
        style={{ borderBottom: `1px solid ${palette.divider}` }}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <span
            className="text-[11px] font-bold uppercase tracking-[0.1em]"
            style={{ color: palette.muted }}
          >
            Üslup Spektrumu Dağılımı
          </span>
          <span
            className="font-mono text-xs tabular-nums"
            style={{ color: palette.muted }}
          >
            %100 toplam
          </span>
        </div>

        <div
          className="flex h-3.5 w-full overflow-hidden rounded-[3px] gap-0.5"
          style={{ backgroundColor: palette.trackBg }}
          role="img"
          aria-label={`Arşivci yüzde ${archivist}, Dengeli yüzde ${balanced}, Lokalizatör yüzde ${localizer}`}
        >
          {segments.map((seg) =>
            seg.pct > 0 ? (
              <div
                key={seg.key}
                className="h-full transition-[width] duration-500 ease-out"
                style={{
                  width: `${seg.width}%`,
                  backgroundColor: seg.color,
                }}
              />
            ) : null,
          )}
        </div>

        <div className="mt-5 grid grid-cols-3 gap-4 sm:gap-8">
          {segments.map((seg) => (
            <div key={seg.key} className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                  aria-hidden="true"
                />
                <span
                  className="text-xs font-bold uppercase tracking-[0.06em] truncate"
                  style={{ color: palette.muted }}
                >
                  {seg.label}
                </span>
              </div>
              <span
                className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums leading-tight"
                style={{ color: palette.text }}
              >
                %{seg.pct}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Güçlü Yönler & İdeal Seri Eşleşmesi */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-10">
        <div>
          <h2
            className="text-[11px] font-bold uppercase tracking-[0.1em] mb-2"
            style={{ color: palette.muted }}
          >
            Güçlü Yönler Özeti
          </h2>
          <p className="text-sm sm:text-[0.95rem] leading-relaxed font-medium">
            {archetype.summary_tr}
          </p>
        </div>

        <div>
          <h2
            className="text-[11px] font-bold uppercase tracking-[0.1em] mb-2"
            style={{ color: palette.muted }}
          >
            İdeal Seri Eşleşmesi
          </h2>
          <p className="text-sm sm:text-[0.95rem] leading-relaxed font-medium">
            {archetype.ideal_genres_tr}
          </p>
        </div>
      </div>
    </section>
  );
}
