import type { QuestionDoc } from '@/types/schema';

const DEFAULT_UPDATED_AT = '2026-12-22T00:00:00.000Z';

/**
 * Varsayılan 16 soruluk sınav bankası (Bölüm 2: 8 MCQ, Bölüm 3: 5 Çeviri, Bölüm 4: 3 Zanaat).
 *
 * KURAL: Adaylara gösterilen `title` ve `prompt_note` alanlarında format, renk,
 * arka plan yazısı veya tuzak ipucu KESİNLİKLE yer almaz (Bir Kez Söyle Kuralı).
 * Tüm yerel görsel yolları GitHub Pages (`base: './'`) uyumu için `./panels/...` kullanır.
 */
export const DEFAULT_QUESTIONS: QuestionDoc[] = [
  /* ==========================================================================
   * BÖLÜM 2 — Çeviri Arketipi (8 archetype_mcq)
   * ========================================================================== */
  {
    id: 'q-mcq-01',
    order: 1,
    stage: 2,
    type: 'archetype_mcq',
    title: 'Sahne 1 — Yüzleşme ve Esprili Karşılık',
    prompt_note: 'Görseldeki son konuşma balonunu Türkçe okur için nasıl çevirmeyi tercih ederdiniz?',
    image_urls: ['./panels/panel-02-vulture-hairclub.jpg'],
    options: [
      {
        id: 'a',
        text: 'Sen sadece Saç Kulübü’nün başkanı değilsin… aynı zamanda müşterisi misin?',
        weights: { archivist: 0, balanced: 100, localizer: 0 },
      },
      {
        id: 'b',
        text: 'Sen yalnızca Hair Club başkanı değil… aynı zamanda bir müşteri misin?',
        weights: { archivist: 100, balanced: 0, localizer: 0 },
      },
      {
        id: 'c',
        text: 'Sen o saç ekim merkezinin patronu değil… galiba bizzat müdavimiymişsin?',
        weights: { archivist: 0, balanced: 0, localizer: 100 },
      },
    ],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-mcq-02',
    order: 2,
    stage: 2,
    type: 'archetype_mcq',
    title: 'Sahne 2 — Ayrılış Bahanesi',
    prompt_note: 'Karakterin yaptığı gönderme için size en doğru gelen Türkçe karşılığı seçin.',
    image_urls: ['./panels/panel-05-spidey2099-signal.jpg'],
    options: [
      {
        id: 'a',
        text: 'Emniyet müdürü beni çağırıyor. Bulutlara koca bir örümcek logosu yansıtıyormuş.',
        weights: { archivist: 0, balanced: 0, localizer: 100 },
      },
      {
        id: 'b',
        text: 'Komiserin bana ihtiyacı var. Buluta Örümcek-Sinyali’ni yansıtıyor.',
        weights: { archivist: 0, balanced: 100, localizer: 0 },
      },
      {
        id: 'c',
        text: 'Komiser beni bekliyor. Bir bulutun üzerine Spider-Signal’ı tutuyor.',
        weights: { archivist: 100, balanced: 0, localizer: 0 },
      },
    ],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-mcq-03',
    order: 3,
    stage: 2,
    type: 'archetype_mcq',
    title: 'Sahne 3 — Sert Karşılık ve Argo Tonu',
    prompt_note: 'İkinci paneldeki son cümle için yayın diline en uygun olduğunu düşündüğünüz seçeneği işaretleyin.',
    image_urls: ['./panels/panel-08-byron-swear.jpg'],
    options: [
      {
        id: 'a',
        text: 'Siktir git, Byron.',
        weights: { archivist: 100, balanced: 0, localizer: 0 },
      },
      {
        id: 'b',
        text: 'Bela mısın nesin be, Byron.',
        weights: { archivist: 0, balanced: 0, localizer: 100 },
      },
      {
        id: 'c',
        text: 'Canın cehenneme, Byron.',
        weights: { archivist: 0, balanced: 100, localizer: 0 },
      },
    ],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-mcq-04',
    order: 4,
    stage: 2,
    type: 'archetype_mcq',
    title: 'Sahne 4 — Ekip İçi Gündelik Sohbet',
    prompt_note: 'Diyaloğun Türkçe ritmi açısından hangi yaklaşım sizin tarzınıza daha yakın?',
    image_urls: ['./panels/panel-09-moonknight-dated.jpg'],
    options: [
      {
        id: 'a',
        text: '— Buradakilerden Moon Knight’la çıkan oldu mu? — Yok. — Sayılır. — Hayır.',
        weights: { archivist: 0, balanced: 100, localizer: 0 },
      },
      {
        id: 'b',
        text: '— Burada Moon Knight’la takılan var mı? — Geç. — Bi’ ara ucundan. — Yok öyle şey.',
        weights: { archivist: 0, balanced: 0, localizer: 100 },
      },
      {
        id: 'c',
        text: '— Aranızda Moon Knight ile çıkmış olan var mı? — Hayır. — Biraz. — Hayır.',
        weights: { archivist: 100, balanced: 0, localizer: 0 },
      },
    ],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-mcq-05',
    order: 5,
    stage: 2,
    type: 'archetype_mcq',
    title: 'Sahne 5 — Çatışma Sırasında Deyimsel Espri',
    prompt_note: 'Karakterin repliğini Türkçeye aktarırken hangi seçeneği tercih ederdiniz?',
    image_urls: ['./panels/panel-15-deadpool-dinner.jpg'],
    options: [
      {
        id: 'a',
        text: 'En azından önce bana bir akşam yemeği ısmarlasaydın…',
        weights: { archivist: 100, balanced: 0, localizer: 0 },
      },
      {
        id: 'b',
        text: 'Önce en azından bir yemeğe çıkarsaydın bari…',
        weights: { archivist: 0, balanced: 100, localizer: 0 },
      },
      {
        id: 'c',
        text: 'İnsan bi’ kahve ısmarlar da öyle dalar ya…',
        weights: { archivist: 0, balanced: 0, localizer: 100 },
      },
    ],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-mcq-06',
    order: 6,
    stage: 2,
    type: 'archetype_mcq',
    title: 'Sahne 6 — İkili Sohbet ve Hareket Paneli',
    prompt_note: 'Son paneldeki ses unsurunu da göz önünde bulundurarak size en uygun yaklaşımı seçin.',
    image_urls: ['./panels/panel-14-gwen-spidey-weird.jpg'],
    options: [
      {
        id: 'a',
        text: '“Aşırı tuhaf.” / Ses efekti: FŞŞŞT — FŞŞŞT (Türkçe karşılığa uyarlanmış).',
        weights: { archivist: 0, balanced: 0, localizer: 100 },
      },
      {
        id: 'b',
        text: '“Süper tuhaf.” / Ses efekti: THWWP — THWWP (özgün hâliyle korunmuş).',
        weights: { archivist: 100, balanced: 0, localizer: 0 },
      },
      {
        id: 'c',
        text: '“Acayip tuhaf.” / Ses efekti: THWWP (fışkırtma/savrulma karşılığı notla birlikte).',
        weights: { archivist: 0, balanced: 100, localizer: 0 },
      },
    ],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-mcq-07',
    order: 7,
    stage: 2,
    type: 'archetype_mcq',
    title: 'Sahne 7 — Bilimkurgu Terminolojisi',
    prompt_note: 'Teknik ve kurgusal terimlerin aktarımı için kendi yönteminize en yakın şıkkı seçin.',
    image_urls: ['./panels/demo-mcq-scifi.svg'],
    options: [
      {
        id: 'a',
        text: 'Zaman hattı kanalı çöküyor! Sıfır-Çapa’yı mühürle! — Olumsuz; bu tüm sektörde entropi zincirini tetikler.',
        weights: { archivist: 0, balanced: 100, localizer: 0 },
      },
      {
        id: 'b',
        text: 'Kronal kondüit çöküyor! Null-Anchor’ı mühürle! — Olumsuz; bu tüm sektörde bir entropi kaskadı başlatır.',
        weights: { archivist: 100, balanced: 0, localizer: 0 },
      },
      {
        id: 'c',
        text: 'Zaman tüneli dağılıyor! Emniyet kilidini kapat! — Olmaz, bütün bölge zincirleme çöküşe sürüklenir.',
        weights: { archivist: 0, balanced: 0, localizer: 100 },
      },
    ],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-mcq-08',
    order: 8,
    stage: 2,
    type: 'archetype_mcq',
    title: 'Sahne 8 — Kara Film İç Monoloğu',
    prompt_note: 'Anlatıcının ses tonunu Türkçe edebî ritimde nasıl kurmayı tercih ederdiniz?',
    image_urls: ['./panels/demo-mcq-noir.svg'],
    options: [
      {
        id: 'a',
        text: 'Bu şehirde yağmur hiçbir şeyi temiz yıkamadı. Sadece yalanların daha parlak görünmesini sağladı.',
        weights: { archivist: 100, balanced: 0, localizer: 0 },
      },
      {
        id: 'b',
        text: 'Bu şehrin yağmuru hiçbir kiri arıtmadı. Yalnızca yalanları daha da parlattı.',
        weights: { archivist: 0, balanced: 100, localizer: 0 },
      },
      {
        id: 'c',
        text: 'Yağmur mu? Bu boktan şehirde tek bir lekeyi bile silmedi. Yalanların cilasını parlatmaya yaradı, o kadar.',
        weights: { archivist: 0, balanced: 0, localizer: 100 },
      },
    ],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },

  /* ==========================================================================
   * BÖLÜM 3 — Kademeli Çeviri Tier 1–4 (5 rich_translation)
   * ========================================================================== */
  {
    id: 'q-t1-groot',
    order: 1,
    stage: 3,
    tier: 1,
    type: 'rich_translation',
    title: 'Bölüm 3 · Tier 1 — Ev İçi Sohbet',
    prompt_note: 'Sayfadaki tüm okunabilir metinleri okuma sırasına göre Türkçeye çevirin.',
    image_urls: ['./panels/panel-11-groot-rocket-wookiee.jpg'],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-t2-throne',
    order: 2,
    stage: 3,
    tier: 2,
    type: 'rich_translation',
    title: 'Bölüm 3 · Tier 2 — Parodi ve Atışma',
    prompt_note: 'Sahnedeki tüm konuşmaları karakterlerin ses tonunu koruyarak Türkçeye aktarın.',
    image_urls: ['./panels/panel-01-deadpool-throne.jpg'],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-t3-batman',
    order: 3,
    stage: 3,
    tier: 3,
    type: 'rich_translation',
    title: 'Bölüm 3 · Tier 3 — Ziyafet Baskını',
    prompt_note: 'Görseldeki tiradı panel akışına uygun biçimde Türkçeye çevirin.',
    image_urls: ['./panels/panel-12-batman-yearone.jpg'],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-t3-ironman',
    order: 4,
    stage: 3,
    tier: 3,
    type: 'rich_translation',
    title: 'Bölüm 3 · Tier 3 — İki Zamanlı Sayfa',
    prompt_note: 'Sayfanın bütünlüğünü gözeterek görseldeki metinleri Türkçeye çevirin.',
    image_urls: ['./panels/panel-10-ironman-mothersday.jpg'],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-t4-jargon',
    order: 5,
    stage: 3,
    tier: 4,
    type: 'rich_translation',
    title: 'Bölüm 3 · Tier 4 — Zamansal Mahkeme',
    prompt_note: 'Sayfadaki tüm metinleri kavram bütünlüğünü koruyarak Türkçeye çevirin.',
    image_urls: ['./panels/demo-tier4-jargon.svg'],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },

  /* ==========================================================================
   * BÖLÜM 4 — Zanaat, Devamlılık & Redaksiyon (3 soru)
   * ========================================================================== */
  {
    id: 'q-s4-gwenpool',
    order: 1,
    stage: 4,
    type: 'continuity',
    title: 'Bölüm 4 · Ardışık Sahne I',
    prompt_note: 'Verilen ardışık iki görseli tek bir sahne bütünlüğü içinde Türkçeye çevirin.',
    image_urls: [
      './panels/panel-04-deadpool-gwenpool-1.jpg',
      './panels/panel-03-deadpool-gwenpool-2.jpg',
    ],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-s4-avengers',
    order: 2,
    stage: 4,
    type: 'continuity',
    title: 'Bölüm 4 · Ardışık Sahne II',
    prompt_note: 'İki görseldeki diyalogları karakter devamlılığını gözeterek Türkçeye çevirin.',
    image_urls: [
      './panels/panel-06-avengers-wolverine-1.jpg',
      './panels/panel-07-avengers-wolverine-2.png',
    ],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
  {
    id: 'q-s4-redaction',
    order: 3,
    stage: 4,
    type: 'redaction',
    title: 'Bölüm 4 · Redaksiyon Çalışması',
    prompt_note: 'Aşağıdaki ham taslak çeviriyi görseli referans alarak baskıya hazır hâle getirin.',
    source_text_to_redact:
      '"...Farklı."\nHey!\nAh!\nGuatrım!\nCidden, Çarşambalar... haklı değil miyim?',
    image_urls: ['./panels/panel-13-deadpool-smack-sfx.jpg'],
    active: true,
    updated_at: DEFAULT_UPDATED_AT,
  },
];
