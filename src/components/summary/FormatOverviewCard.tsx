import type { FormatOverview } from '@/types/schema';

export interface FormatOverviewCardProps {
  formatOverview: FormatOverview;
}

export function FormatOverviewCard({ formatOverview }: FormatOverviewCardProps) {
  const {
    used_bold,
    used_italic,
    used_color,
    total_blocks_created,
    panels_without_formatting,
  } = formatOverview;

  const showGentleNote =
    panels_without_formatting > 0 || (!used_bold && !used_italic && !used_color);

  const indicators = [
    { key: 'bold', label: 'Kalın (Bold)', active: used_bold },
    { key: 'italic', label: 'İtalik', active: used_italic },
    { key: 'color', label: 'Renk Kodlaması', active: used_color },
  ];

  return (
    <section
      aria-labelledby="format-overview-title"
      className="flex flex-col h-full"
    >
      <div className="mb-5">
        <p className="nav-label-upper text-[var(--ink-muted)] mb-1.5">
          Bölüm 3 &amp; 4 Kullanım Özeti
        </p>
        <h2
          id="format-overview-title"
          className="font-serif text-xl sm:text-2xl font-bold text-[var(--ink-heading)]"
        >
          Doküman Özeni Ön-Raporu
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
          Herhangi bir cevap anahtarına dayanmaz; yalnızca editör içi kullanım verilerini
          yansıtır.
        </p>
      </div>

      {/* Hairline Editoryal Satırlar */}
      <dl className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
        <div className="flex items-baseline justify-between gap-4 py-3.5">
          <dt className="text-sm text-[var(--ink-strong)]">Toplam Metin Bloğu</dt>
          <dd className="font-mono text-xl font-bold text-[var(--ink-heading)] tabular-nums">
            {total_blocks_created}
          </dd>
        </div>

        {indicators.map((item) => (
          <div
            key={item.key}
            className="flex items-baseline justify-between gap-4 py-3"
          >
            <dt className="text-sm text-[var(--ink-body)]">{item.label}</dt>
            <dd
              className={[
                'text-xs font-bold uppercase tracking-[0.06em]',
                item.active
                  ? 'text-[var(--semantic-success)]'
                  : 'text-[var(--ink-muted)]',
              ].join(' ')}
            >
              {item.active ? 'Kullanıldı' : 'Kullanılmadı'}
            </dd>
          </div>
        ))}
      </dl>

      {/* Nazik Uyarı Notu */}
      {showGentleNote && (
        <p
          role="note"
          className="mt-5 border-l-2 border-[var(--semantic-warning)] pl-4 py-0.5 text-xs leading-relaxed text-[var(--ink-strong)]"
        >
          Biçimlendirme araçları bazı panellerde kullanılmadı; inceleme ekibi doküman
          özenini bu kayıt üzerinden değerlendirecektir.
          {panels_without_formatting > 0 && (
            <span className="block mt-1 font-mono text-[var(--ink-muted)] tabular-nums">
              Biçimlendirme tespit edilmeyen panel: {panels_without_formatting}
            </span>
          )}
        </p>
      )}
    </section>
  );
}
