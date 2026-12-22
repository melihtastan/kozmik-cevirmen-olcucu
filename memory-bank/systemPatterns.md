# System Patterns — Mimari ve Kritik Tasarım Kararları

## Yüksek Seviye Mimari
Uygulama, **tamamen statik SPA (Single Page Application)** olarak GitHub Pages üzerinde barındırılır ve doğrudan istemci SDK'sı ile **Firebase (Firestore + Auth)** ekosistemine bağlanır. Özel bir ara sunucu (backend server) yoktur.

```mermaid
flowchart LR
    subgraph GH["GitHub Pages (Static SPA)"]
        UI["React + TypeScript + Vite (HashRouter)"]
        RTE["Tiptap Rich Text Editor"]
        ZOOM["Comic Panel Zoom/Pan & Lightbox"]
        TEL["Telemetry & Timer Hook"]
        FMT["Shared Auto-Format Inspector"]
        DOCX["DOCX Exporter (Faz 2)"]
    end

    subgraph FB["Firebase Ecosystem"]
        AUTH["Firebase Auth\n(Anonim Aday / Email Admin)"]
        FS["Cloud Firestore"]
        ST["Görsel Barındırma\n(Firebase Storage veya Statik/CDN)"]
    end

    UI --> RTE
    UI --> ZOOM
    UI --> TEL
    UI --> FMT
    UI --> DOCX
    UI <-->|"SDK"| AUTH
    UI <-->|"Auto-save & CRUD"| FS
    ZOOM -->|"WebP/PNG"| ST
```

## Sayfa Haritası & Yönlendirme (`HashRouter`)
GitHub Pages sunucu taraflı URL rewrite desteklemediği için **`HashRouter`** kullanılır (`/#/route`). Sayfa yenilemelerinde 404 oluşmaz.

### Aday Portalı (Faz 1)
- `/#/` — Karşılama & Opsiyonel Davet Kodu Girişi + Sınav Özeti
- `/#/guide` — Kurallar ve Format Rehberi ("Bir Kez Söyle Kuralı", canlı küçük editör demosu / örnekler)
- `/#/exam/profile` — Bölüm 1: Profil & Ekip Uyumu Formu
- `/#/exam/archetype` — Bölüm 2: Çeviri Arketipi Testi (8–10 MCQ)
- `/#/exam/translation` — Bölüm 3: Kademeli Çeviri (Tier 1–4) Bölünmüş Ekran Editörü
- `/#/exam/continuity` — Bölüm 4: Zanaat, Devamlılık & Redaksiyon Ekranı
- `/#/summary/:submissionId` — Etkileşimli **Çevirmen Özet Kartı** (Wrapped tarzı sonuç özeti)

### Admin Paneli (Faz 2 — Korumalı Rotalar)
- `/#/admin/login` — Şifreli Yönetici Girişi (Firebase Auth)
- `/#/admin` — Başvurular Dashboard'u (filtreler: Seviye, Arketip, Durum, Şüphe Bayrağı)
- `/#/admin/submissions/:id` — Aday Detay, Otomatik Format Denetçisi, Telemetri Logu & 5 Kriterli Rubrik Puanlama + `.docx` İndir
- `/#/admin/compare` — Yan Yana Kıyaslama (2–3 aday seçimi)
- `/#/admin/cms` — Soru, Panel Görseli, Şık Ağırlıkları ve Beklenen Format Kuralları CMS'i

## Temel Mimari Desenler

### 1. İki Katmanlı Taslak Koruma (Dual-Layer Auto-Save)
- **Katman 1 (Anlık):** Form alanları ve editör içeriği `localStorage`'a (`cevirmen_draft_v1_<sessionId>`) anında yazılır. Sekme kazara kapanırsa veya internet kesilirse veri kaybolmaz.
- **Katman 2 (Bulut Senkronu):** Debounced (örn. 2.5 saniye hareketsizlikte veya soru/aşama geçişinde) `Firestore` üzerine `merge: true` ile yazılır. Senkron durumu üst barda sade bir göstergeyle (`Kaydediliyor…` / `Kaydedildi`) belirtilir.

### 2. "Bir Kez Söyle" Güvenlik Ayrımı (`questions` vs `question_rules`)
- Aday tarayıcısının ağ trafiğini inceleyip ipucu görmemesi için beklenen format kuralları (`expected_rules_json`: beklenen blok sayısı, kırmızı kelime beklentisi, arka plan tabelası vb.) **ayrı bir Firestore koleksiyonunda (`question_rules`)** tutulur.
- `questions` koleksiyonu adaylarca okunabilir; `question_rules` koleksiyonu **yalnızca admin rolüne** açıktır.
- Adayın sınav sonu özet kartındaki *Doküman Özeni Ön-Raporu*, kural karşılaştırması değil **yalnızca adayın kendi kullanım istatistiği** (bold/italic/color kullanıldı mı, toplam blok sayısı) üzerinden üretilir; böylece sınav cevap anahtarı sızmaz.

### 3. Paylaşılan Saf Analiz Modülleri (`src/lib/`)
Aynı mantığın Faz 1 ve Faz 2'de tek kaynaktan çalışması için UI'dan bağımsız saf fonksiyonlar:
- `archetypeCalculator.ts`: Bölüm 2 şık ağırlıklarını toplayıp baskın arketipi, yüzde dağılımını ve `Esnek / Hibrit` eşiğini (ör. en yüksek iki arketip arasındaki fark < %15 ise Hibrit) deterministik hesaplar.
- `formatAnalyzer.ts`: Tiptap HTML / JSON çıktısını ayrıştırıp `blockCount`, `boldCount`, `italicCount`, `colorsUsed[]`, `tagsUsed[]` (`[SFX]`, `[ARKA PLAN]`, `[ÇN:]`) ve `plainTextLength` çıkarır.
- `formatComparator.ts` (Faz 2): `formatAnalyzer` çıktısı ile `question_rules` beklentilerini karşılaştırıp teşhis rozetlerini (`warning` / `error` / `ok`) üretir.
- `telemetryAggregator.ts`: Soru bazlı süre, `paste_events_count`, `pasted_char_ratio`, `tab_blur_count` verilerini birleştirip hem aday için yumuşak şeffaflık rozeti hem admin için detaylı şüphe bayrağı (`suspicion_flag`) hesaplar.
- `docxExporter.ts` (Faz 2): Editörün HTML/JSON düğüm ağacını `docx` `TextRun` (bold, italics, color) yapılarına dönüştürerek tarayıcıda doğrudan `.docx` indirir.

### 4. Kısmi Kontrollü Zengin Metin Editörü (Tiptap)
- Düz `textarea` veya aşırı karmaşık WYSIWYG yerine **Tiptap** kullanılır.
- Etkin eklentiler yalnızca: `Document`, `Paragraph`, `Text`, `HardBreak`, `Bold`, `Italic`, `TextStyle`, `Color`, `History`. (Başlık, tablo, liste, font boyutu gibi typesetter script'ini bozacak araçlar kapalıdır.)
- **Hızlı Etiket Butonları:** İmleç konumuna tek tıkla `[SFX] `, `[ARKA PLAN] `, `[ÇN:] ` ekler.
- **Paste Yakalama:** `editorProps.handlePaste` üzerinden yapıştırılan düz metnin karakter sayısı kaydedilir; `paste_events_count` artırılır, **kullanıcının yapıştırması engellenmez** (sınav deneyimi kesilmez, telemetri sessizce kaydedilir).

### 5. Süreç Telemetrisi & Stresiz Kronometre
- Geri sayım yoktur. Her soru aktif olduğunda `Date.now()` farkıyla `duration_seconds` birikir (`visibilitychange` ile sekme dışındayken opsiyonel ayrım veya toplam aktif/blur kaydı).
- `document.addEventListener('visibilitychange')` ve `window.addEventListener('blur')` olayları `tab_blur_count` artırır (kısa ardışık tetiklenmeleri debounce eder).

### 6. Anonim Auth ile Firestore Güvenliği
- Adaydan kayıt/şifre istenmez. Sınav başlangıcında arka planda `signInAnonymously()` çağrılır (tercihe bağlı; Firebase projesinde Anonymous Auth etkinleştirilmeli).
- Firestore Security Rules, adayın yalnızca `owner_uid == request.auth.uid` olan kendi `submission` ve `answers` belgelerini oluşturup `status == 'draft'` iken güncelleyebilmesini sağlar. Gönderim (`submitted` / `pending`) sonrasında aday kaydı değiştiremez.
- Admin yetkisi `admins/{request.auth.uid}` belge varlığı kontrolüyle sağlanır.

### 7. Önerilen Klasör Yapısı (Faz 1 Başlangıcında Kurulacak)
```
src/
  app/
    App.tsx
    router.tsx
  components/
    ui/                 # Token tabanlı temel bileşenler (Button, Chip, Card, Modal, Badge)
    exam/               # ComicViewer (Zoom/Pan/Lightbox), RichScriptEditor, StageProgressBar, QuickTags
    summary/            # Wrapped tarzı Özet Kartı bileşenleri
    admin/              # (Faz 2) Dashboard tabloları, RubricForm, CompareGrid, FormatBadges
  features/
    welcome/
    guide/
    stage1-profile/
    stage2-archetype/
    stage3-translation/
    stage4-continuity/
    summary/
    admin/              # (Faz 2)
  hooks/
    useExamSession.ts   # Dual-layer auto-save + anon auth
    useQuestionTimer.ts # Sessiz kronometre + visibility/blur telemetrisi
  lib/
    firebase.ts
    archetypeCalculator.ts
    formatAnalyzer.ts
    telemetryAggregator.ts
    formatComparator.ts # (Faz 2)
    docxExporter.ts     # (Faz 2)
  data/
    seedQuestions.ts    # Geliştirme & ilk demo için örnek soru seti
  types/
    schema.ts           # Firestore & UI TypeScript tipleri
  styles/
    tokens.css          # Morumsu koyu tema CSS değişkenleri
    global.css
```

## Kritik Uygulama Yolları (Critical Paths)
1. **Aday → Sınav → Gönderim → Özet Kartı:** Tek seferde kesintisiz çalışmalı; tarayıcı yenilense dahi `localStorage` / Firestore'dan kaldığı yerden devam etmeli.
2. **Görsel İnceleme → Editör Senkronizasyonu:** Zoom/Pan ve Lightbox açıkken editör içeriği asla sıfırlanmamalı; masaüstünde bölünmüş ekran (split pane), küçük ekranlarda sekme/akordeon geçişi desteklenmeli.
3. **Türkçe Karakter & Büyüklük Uyumluluğu:** `html lang="tr"` ayarlanmalı; CSS `text-transform: uppercase` kullanılan başlık/nav öğelerinde Türkçe `i → İ`, `ı → I` dönüşümünün doğru çalıştığı doğrulanmalı.
