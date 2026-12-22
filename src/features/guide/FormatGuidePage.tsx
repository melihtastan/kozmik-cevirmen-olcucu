import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { RichScriptEditor } from '@/components/exam';
import { AppShell, Button } from '@/components/ui';
import { useExamSession } from '@/hooks/useExamSession';
import type { SaveStatus } from '@/types/schema';

const SAMPLE_SWATCHES = [
  { name: 'Kırmızı', hex: '#EF4444' },
  { name: 'Mavi', hex: '#3B82F6' },
  { name: 'Yeşil', hex: '#22C55E' },
  { name: 'Turuncu', hex: '#F59E0B' },
  { name: 'Mor', hex: '#A855F7' },
] as const;

const SANDBOX_INITIAL_HTML =
  '<p>Dur! <strong>O kapıyı</strong> sakın <em>açma</em> — <strong><em>hemen uzaklaş!</em></strong></p><p><span style="color: #EF4444"><strong>DİKKAT:</strong></span> Sistem kilitlenmek üzere.</p>';

export function FormatGuidePage() {
  const navigate = useNavigate();
  const { draft, saveStatus, acceptGuide } = useExamSession();

  const [acknowledged, setAcknowledged] = useState<boolean>(
    Boolean(draft?.guide_acknowledged),
  );
  const [sandboxHtml, setSandboxHtml] = useState<string>(SANDBOX_INITIAL_HTML);
  const [sandboxKey, setSandboxKey] = useState<number>(0);

  // Davet kodu oturum koruması: geçerli taslak/kod yoksa ana sayfaya dön
  if (!draft || draft.status !== 'draft' || !draft.invite_code) {
    return <Navigate to="/" replace />;
  }

  const mappedSaveStatus: SaveStatus =
    saveStatus === 'local-only' ? 'offline' : saveStatus;

  const handleResetSandbox = () => {
    setSandboxHtml(SANDBOX_INITIAL_HTML);
    setSandboxKey((prev) => prev + 1);
  };

  const handleContinue = () => {
    if (!acknowledged) return;
    acceptGuide();
    navigate('/exam/profile');
  };

  return (
    <AppShell
      saveStatus={mappedSaveStatus}
      onBrandClick={() => navigate('/')}
    >
      <div className="flex flex-col">
        {/* Açık Tuval Editoryal Başlık */}
        <header className="pb-8 border-b border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="nav-label-upper text-[var(--ink-muted)]">
              Sınav Öncesi Zorunlu Rehber
            </p>
            <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
              Okuma süresi: ~2 dk · Kod: {draft.invite_code}
            </span>
          </div>

          <h1 className="font-serif text-3xl sm:text-[2.3rem] font-bold leading-[1.18] tracking-[-0.02em] text-[var(--ink-heading)]">
            Doküman Standartları &amp; Format Rehberi
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-[var(--ink-body)]">
            Çizgi roman çevirisinde yalnızca cümlenin doğru olması yetmez; script&apos;in
            balonlamacıya (typesetter) eksiksiz ve temiz biçimlendirmeyle teslim edilmesi
            gerekir.
          </p>

          {/* Bir Kez Söyle Kuralı — Sakin sol çizgili alıntı bandı */}
          <blockquote
            role="note"
            className="mt-7 border-l-2 border-[var(--brand-tag)] pl-5 py-1"
          >
            <p className="nav-label-upper text-[var(--brand-tag)] mb-1">
              Bir Kez Söyle Kuralı
            </p>
            <p className="max-w-2xl text-sm leading-relaxed text-[var(--ink-strong)]">
              Sınav boyunca hiçbir soruda biçimlendirme, renk, tabela veya ses efekti
              ipucu <strong>verilmeyecektir</strong>. Panellerde gördüğünüz tüm vurguları
              ve detayları aşağıdaki standartlara göre aktarmanız beklenir.
            </p>
          </blockquote>
        </header>

        {/* 6 Standart — 2 Sütunlu Hairline Editoryal Liste */}
        <section aria-labelledby="standards-heading" className="py-10 border-b border-[var(--border-subtle)]">
          <h2 id="standards-heading" className="sr-only">
            Altı Temel Doküman Standardı
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-0">
            {/* 01 */}
            <article className="flex flex-col gap-3 border-b border-[var(--border-subtle)] py-6">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                  01
                </span>
                <h3 className="font-serif text-lg font-bold text-[var(--ink-heading)]">
                  Biçimlendirme Sadakati
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-[var(--ink-body)]">
                Orijinal balondaki vurguları editörde birebir uygulayın: Normal,{' '}
                <strong className="font-bold text-[var(--ink-heading)]">
                  Kalın (Ctrl+B)
                </strong>
                , <em className="italic text-[var(--ink-strong)]">İtalik (Ctrl+I)</em> ve{' '}
                <strong className="font-bold italic text-[var(--ink-heading)]">
                  Kalın-İtalik
                </strong>{' '}
                biçimlerini typesetter&apos;ın anlayacağı şekilde aktarın.
              </p>
              <p className="border-l border-[var(--border-strong)] pl-3 text-sm leading-relaxed text-[var(--ink-heading)]">
                Dur! <strong className="font-extrabold">O kapıyı</strong> sakın{' '}
                <em className="italic">açma</em> —{' '}
                <strong className="font-extrabold italic">hemen uzaklaş!</strong>
              </p>
            </article>

            {/* 02 */}
            <article className="flex flex-col gap-3 border-b border-[var(--border-subtle)] py-6">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                  02
                </span>
                <h3 className="font-serif text-lg font-bold text-[var(--ink-heading)]">
                  Renk Kodlaması
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-[var(--ink-body)]">
                Panelde özel renkle yazılmış kelimeler, sistem mesajları veya renkli anlatıcı
                kutuları olduğunda <strong>Metin Rengi Seçici</strong> ile aynı rengi
                uygulayın.
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--ink-strong)]">
                {SAMPLE_SWATCHES.map((swatch) => (
                  <span key={swatch.hex} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: swatch.hex }}
                      aria-hidden="true"
                    />
                    {swatch.name}
                  </span>
                ))}
              </div>
              <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                Varsayılan metin koyu temada açık görünür; dışa aktarımda otomatik olarak
                siyah (<code className="font-mono">#000000</code>) çıkar.
              </p>
            </article>

            {/* 03 */}
            <article className="flex flex-col gap-3 border-b border-[var(--border-subtle)] py-6">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                  03
                </span>
                <h3 className="font-serif text-lg font-bold text-[var(--ink-heading)]">
                  Arka Plan &amp; Çevre Yazıları
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-[var(--ink-body)]">
                Tabelalar, telefon ekranları, duvar yazıları, monitörler ve gazete manşetleri
                hikâyenin parçasıdır. Bu metinleri panelin doğal akışı içinde fark edip
                eksiksiz çevirmeye özen gösterin.
              </p>
              <p className="border-l border-[var(--border-strong)] pl-3 text-sm leading-relaxed text-[var(--ink-heading)]">
                DİKKAT: 3. SEKTÖR KAPALIDIR
              </p>
            </article>

            {/* 04 */}
            <article className="flex flex-col gap-3 border-b border-[var(--border-subtle)] py-6">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                  04
                </span>
                <h3 className="font-serif text-lg font-bold text-[var(--ink-heading)]">
                  Ses Efektleri (SFX)
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-[var(--ink-body)]">
                Ses efektleri panelin temposunu ve atmosferini taşır. Çarpmalar, adımlar ve
                fısıltı gibi görsel sesleri özel bir etiket eklemeden, Türkçe çizgi roman
                akışına doğal biçimde uyarlayarak aktarın.
              </p>
              <p className="border-l border-[var(--border-strong)] pl-3 text-sm font-bold leading-relaxed text-[var(--ink-heading)]">
                ÇAT! — KÜT!
              </p>
            </article>

            {/* 05 */}
            <article className="flex flex-col gap-3 border-b border-[var(--border-subtle)] md:border-b-0 py-6">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                  05
                </span>
                <h3 className="font-serif text-lg font-bold text-[var(--ink-heading)]">
                  Atlama Yapmama &amp; Okuma Sırası
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-[var(--ink-body)]">
                Köşedeki küçük fısıltı balonlarını ve panel dışına taşan ünlemleri atlamayın.
                Metinleri sol-üstten sağ-alta doğru, her balon ayrı satır olacak biçimde
                düzenleyin.
              </p>
              <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                Görsele tıklayarak tam ekran Lightbox ve Zoom / Pan ile küçük yazıları
                yakından inceleyebilirsiniz.
              </p>
            </article>

            {/* 06 */}
            <article className="flex flex-col gap-3 py-6">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                  06
                </span>
                <h3 className="font-serif text-lg font-bold text-[var(--ink-heading)]">
                  Süreç Şeffaflığı Notu
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-[var(--ink-body)]">
                Geri sayım yoktur ve süreniz dolduğunda sınav kapanmaz; arka planda sessiz bir
                kronometre çalışır. Yazım ritminiz, yapıştırma ve sekme odak verileriniz
                sınav sonu özet kartınızda size açıkça gösterilir.
              </p>
              <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                Amaç baskı kurmak değil, adil ve şeffaf bir değerlendirme yürütmektir.
              </p>
            </article>
          </div>
        </section>

        {/* Mini İnteraktif Deneme Alanı */}
        <section aria-labelledby="sandbox-heading" className="py-10 border-b border-[var(--border-subtle)] flex flex-col gap-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="nav-label-upper text-[var(--ink-muted)] mb-1">
                Pratik Alanı · Kaydedilmez
              </p>
              <h2
                id="sandbox-heading"
                className="font-serif text-xl font-bold text-[var(--ink-heading)]"
              >
                Mini Editör Denemesi
              </h2>
              <p className="mt-1 text-sm text-[var(--ink-body)]">
                Kalın, italik ve metin rengi araçlarını sınav öncesinde deneyin. Buradaki
                metin kayda alınmaz.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={handleResetSandbox}
              className="self-start sm:self-end"
            >
              Örneği Sıfırla
            </Button>
          </div>

          <RichScriptEditor
            editorKey={`guide-sandbox-${sandboxKey}`}
            valueHtml={sandboxHtml}
            onChange={({ html }) => setSandboxHtml(html)}
            placeholder="Burada Kalın, İtalik ve metin rengi araçlarını deneyebilirsiniz…"
            minHeightClassName="min-h-[150px]"
          />
        </section>

        {/* Onay & Geçiş */}
        <section aria-labelledby="guide-ack-heading" className="pt-8 pb-4 flex flex-col gap-6">
          <h2 id="guide-ack-heading" className="sr-only">
            Kuralları Onayla ve Başla
          </h2>

          <label className="flex cursor-pointer items-start gap-3 py-1">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#7c5cff]"
            />
            <span className="text-sm font-medium leading-relaxed text-[var(--ink-heading)]">
              Doküman standartlarını ve sınav kurallarını okudum, hazırım.
            </span>
          </label>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Button
              variant="ghost"
              size="md"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
              onClick={() => navigate('/')}
            >
              Ana Sayfaya Dön
            </Button>

            <Button
              variant="primary"
              size="lg"
              disabled={!acknowledged}
              rightIcon={<ArrowRight className="h-4 w-4" />}
              onClick={handleContinue}
              className="rounded-[4px]"
            >
              Bölüm 1: Profil Formuna Geç
            </Button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
