# Active Context — Mevcut Durum ve Sonraki Adımlar

## Mevcut Odak
- **Aşama:** **Faz 1 + Faz 2 TAMAMLANDI & DOĞRULANDI** ✅
- **Anti-Slop Tasarım Yenilemesi:** 4 referans `.design.md` (`letterboxd`, `discord`, `pinterest`, `linkedin`) dosyasına sadık morumsu koyu editoryal sistem kuruldu (`Source Serif 4` display/başlık + `Inter` uppercase tracked nav/chrome + `JetBrains Mono` `tabular-nums`, açık tuval `#13101B` + `1px` hairline ayırıcılar, keskin `2px–4px` Letterboxd kontrolleri, `24px` LinkedIn/Pinterest filtre chip'leri, Discord solid kontrastlı Wrapped Özet Kartı).
- **Zorunlu Davet Kodu Sistemi (`KCR-000-000`):** Adaylar yalnızca Admin Paneli (`/#/admin/invites`) üzerinden oluşturulmuş geçerli, aktif ve kullanım limiti dolmamış bir `KCR-000-000` davet koduyla (`?code=` link desteğiyle) sınava girebilir; etiket alanı boş bırakıldığında `Davet #001 · Tek Kullanımlık` biçiminde otomatik üretilir ve tek kullanımlık kodlar gönderim sonunda otomatik düşülür (`Doldu`).
- **Kozmik Marka & Sade Editör:** `public/logo.png` (KOZMIK mor logosu) tüm üst barlarda ve favicon'da aktiftir. `[SFX]`, `[ARKA PLAN]`, `[ÇN:]` hızlı etiketleri editör, rehber, özet kartı, CMS ve format denetçisinden kaldırılmıştır. Profil formunda WhatsApp gruba katılım isteğe bağlıdır; işaretlenirse iletişim numarası/kullanıcı adı zorunlu olur.
- **16 Soruluk Varsayılan Sınav Bankası (15 Gerçek Panel + 3 Demo SVG):** Kullanıcının yüklediği 15 gerçek çizgi roman paneli (`public/panels/panel-01..15`) + 3 tamamlayıcı demo SVG (`demo-mcq-scifi.svg`, `demo-mcq-noir.svg`, `demo-tier4-jargon.svg`) [defaultQuestions.ts](src/data/defaultQuestions.ts) (16 soru: B2 8 MCQ, B3 5 Tier 1–4, B4 3 Devamlılık/Redaksiyon) ve gizli admin kuralları [defaultQuestionRules.ts](src/data/defaultQuestionRules.ts) (dinamik import ile aday paketinden izole!) olarak entegre edildi. Admin CMS'te `"Varsayılan Soruları Yükle"` ile tek tıkla Firestore/yerel depoya aktarılabilir ve tüm sorular düzenlenebilir/silinebilir.
- **Tam Faz 2 Admin Paneli:** Şifreli/Yerel Giriş (`/#/admin/login`), Başvurular Dashboard'u (`/#/admin`), Aday Detay + İki Eksenli Kimlik Kartı + Yarı Otomatik Format Denetçisi + 5 Kriterli Rubrik + `.docx` İndir (`/#/admin/submissions/:id`), Yan Yana Kıyaslama (`/#/admin/compare`), Soru/Panel/Kural CMS'i (`/#/admin/cms`) ve Davet Kodu Yönetimi (`/#/admin/invites`).

## Doğrulama Özeti
- **Vitest (`npm test`):** `24/24` birim testi geçti (`archetypeCalculator`, `formatAnalyzer`, `telemetryAggregator`, `formatComparator`, davet kodu normalizasyon/doğrulama, `docxExporter` yardımcıları).
- **Build (`npm run build`):** `tsc -b && vite build` 0 hata + `React.lazy` rota bazlı code-splitting.
- **Canlı Tarayıcı E2E Denetimi (`http://localhost:5173/#/`):** Boş soru bankası → zorunlu davet kodu engeli → Admin girişi (`admin123`) → tek kullanımlık davet kodu oluşturma → CMS'ten Bölüm 2/3/4 soru & gizli format kuralı ekleme → `?code=` ile aday sınavı → Discord kontrastlı Özet Kartı → tek kullanımlık kodun `1 / 1 · Doldu` olması → Admin Detay'da eksik İtalik teşhis rozeti + 5 kriterli rubrik kaydı + gerçek `cizgiusta-ceviri.docx` (10 KB) indirme + Compare Mode sıfır konsol/ağ hatasıyla geçti.

## Canlı Firebase Ortamı (BAĞLANDI ✅)
- **Proje ID:** `kozmik-cevirmen-olcucu` (`Kozmik Cevirmen Olcucu`)
- **Web App ID:** `1:84136586241:web:7f0755a6f54b2e5e196400`
- **Cloud Firestore:** `(default)` veritabanı `eur3` bölgesinde oluşturuldu; `firestore.rules` ve `firestore.indexes.json` başarıyla yayınlandı.
- **Firebase Auth:** `Anonymous` ve `Email/Password` sağlayıcıları CLI ile etkinleştirildi.
- **Konfigürasyon Dosyaları:** `.firebaserc`, `firebase.json`, `firestore.indexes.json` ve `.gitignore` korumalı `.env.local` oluşturuldu.
- **Kalan Tek Manuel Adım (Admin Hesabı):** Firebase Console → Authentication → Users altında admin e-posta/şifre eklenip, o kullanıcının UID'si Firestore `admins/{UID}` belgesi olarak eklenmeli; ardından Admin Paneli → Soru CMS → `Varsayılan Soruları Yükle` ile 16 soru + gizli kurallar Firestore'a aktarılabilir.

## GitHub Pages Yayın Adımları
1. GitHub Repository Settings → Secrets (`VITE_FIREBASE_*` — 6 değer) ve GitHub Pages (Source: GitHub Actions) ayarını açıp `main` dalına push yapın.
2. Firebase Console → Authentication → Settings → Authorized domains listesine `<kullanici>.github.io` alan adını ekleyin.
