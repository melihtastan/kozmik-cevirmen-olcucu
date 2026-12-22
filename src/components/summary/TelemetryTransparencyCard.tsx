import type { TelemetrySummary } from '@/types/schema';

export interface TelemetryTransparencyCardProps {
  telemetry: TelemetrySummary;
}

const INTEGRITY_CONFIG: Record<
  TelemetrySummary['writing_integrity_label'],
  {
    label: string;
    colorClass: string;
    borderClass: string;
    description: string;
  }
> = {
  direct: {
    label: 'Doğrudan Yazım Doğrulandı',
    colorClass: 'text-[var(--semantic-success)]',
    borderClass: 'border-[var(--semantic-success)]',
    description:
      'Yanıtların büyük ölçüde editör içinde doğrudan yazıldığı kaydedildi. Değerlendirme ekibine şeffaf bir süreç özeti iletilecektir.',
  },
  minor_paste: {
    label: 'Kısmi Metin Yapıştırma Kaydedildi',
    colorClass: 'text-[var(--semantic-warning)]',
    borderClass: 'border-[var(--semantic-warning)]',
    description:
      'Oturum sırasında sınırlı miktarda metin yapıştırma işlemi kaydedildi. Bu bilgi tek başına olumsuz bir karar anlamı taşımaz; inceleme ekibi bağlamıyla birlikte değerlendirir.',
  },
  high_paste: {
    label: 'Harici Metin Yapıştırma Tespit Edildi',
    colorClass: 'text-[var(--semantic-warning)]',
    borderClass: 'border-[var(--semantic-warning)]',
    description:
      'Editöre dışarıdan önemli miktarda metin yapıştırıldığı kaydedildi. Sürecin şeffaflığı adına bu veri inceleme notuna nötr biçimde eklenmiştir.',
  },
};

export function TelemetryTransparencyCard({
  telemetry,
}: TelemetryTransparencyCardProps) {
  const integrity = INTEGRITY_CONFIG[telemetry.writing_integrity_label];
  const maxPastePct = Math.round(telemetry.max_pasted_char_ratio * 100);

  return (
    <section
      aria-labelledby="telemetry-transparency-title"
      className="flex flex-col h-full"
    >
      <div className="mb-5">
        <p className="nav-label-upper text-[var(--ink-muted)] mb-1.5">
          Güvenilir ve Şeffaf Kayıt
        </p>
        <h2
          id="telemetry-transparency-title"
          className="font-serif text-xl sm:text-2xl font-bold text-[var(--ink-heading)]"
        >
          Özgünlük &amp; Süreç Şeffaflığı
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
          Nelerin kaydedildiğini açıkça görebilmen için oturum telemetri özetin
          aşağıdadır.
        </p>
      </div>

      {/* Yazım Doğallığı */}
      <div className={`border-l-2 ${integrity.borderClass} pl-4 py-1 mb-6`}>
        <p className={`text-xs font-bold uppercase tracking-[0.06em] mb-1 ${integrity.colorClass}`}>
          {integrity.label}
        </p>
        <p className="text-sm leading-relaxed text-[var(--ink-body)]">
          {integrity.description}
        </p>
      </div>

      {/* Hairline Telemetri Satırları */}
      <dl className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)] mt-auto">
        <div className="flex items-baseline justify-between gap-4 py-3">
          <dt className="text-sm text-[var(--ink-body)]">Yapıştırma Olayı</dt>
          <dd className="font-mono text-base font-bold text-[var(--ink-heading)] tabular-nums">
            {telemetry.total_paste_events}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-4 py-3">
          <dt className="text-sm text-[var(--ink-body)]">En Yüksek Yapıştırma Oranı</dt>
          <dd className="font-mono text-base font-bold text-[var(--ink-heading)] tabular-nums">
            %{maxPastePct}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-4 py-3">
          <dt className="text-sm text-[var(--ink-body)]">Sekme / Pencere Geçişi</dt>
          <dd className="font-mono text-base font-bold text-[var(--ink-heading)] tabular-nums">
            {telemetry.total_tab_blurs}
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-xs leading-relaxed text-[var(--ink-muted)]">
        {telemetry.total_tab_blurs === 0
          ? 'Değerlendirme süresince sekme veya pencere değişikliği kaydedilmedi.'
          : 'Sözlük veya kaynak kontrolü gibi doğal kullanımlar olabileceği için sekme geçiş sayısı yalnızca şeffaf bilgi olarak sunulur.'}
      </p>
    </section>
  );
}
