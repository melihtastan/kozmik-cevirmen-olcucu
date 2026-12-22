# Project Brief — Çizgi Roman Çevirmen Değerlendirme Platformu

## Proje Kimliği
- **Ad:** Çizgi Roman Çevirmen Değerlendirme Platformu (`Çevirmen Ölçücü`)
- **Amaç:** Çizgi roman çevirmen adaylarını standartlaştırılmış, adil, objektif ve şeffaf bir sınav akışıyla değerlendiren; aynı zamanda typesetter (balonlamacı) için teslim edilen doküman özenini ölçen web tabanlı aday sınav portalı ve admin değerlendirme paneli.
- **Hedef Kullanıcılar:**
  1. Çevirmen adayları (Aday Sınav Portalı — girişsiz / opsiyonel davet kodu)
  2. Grup inceleme ekibi ve yöneticiler (Admin Değerlendirme Paneli — şifreli giriş)
- **Dil:** Türkçe arayüz (EN → TR çizgi roman çeviri değerlendirmesi)
- **Durum:** Memory Bank oluşturuldu — **Faz 1 (Çekirdek MVP)** onayı bekleniyor.

## Temel Hedefler ve Kapsam (Source of Truth)
1. **Standartlaştırma:** Tüm adayları birebir aynı metin uzunluğuna, aynı zorluk eğrisine (Tier 1–4) ve aynı doküman kurallarına tabi tutmak.
2. **İki Eksenli Değerlendirme:**
   - **Eksen 1 — Dil & Üslup Yetkinliği:** Seviye 1–4 (Tier 1–4) ve Çeviri Arketipi spektrumu (`Arşivci`, `Dengeli Anlatıcı`, `Lokalizatör`, `Esnek / Hibrit`).
   - **Eksen 2 — Doküman & Zanaat Özeni:** Biçimlendirme sadakati (bold/italic), renk kodlaması, arka plan/çevre metinlerini kapsama, atlama (omission) disiplini, okuma sırası ve düzen.
3. **Şeffaf Aday Sonuç Deneyimi:** Sınav bitişinde aday bilinmezlik içinde bırakılmaz; Spotify Wrapped / Discord Challenges estetiğinde etkileşimli bir **Çevirmen Özet Kartı** görür.
4. **Süreç Telemetrisi & Özgünlük Şeffaflığı:** Geri sayımlı stresli sayaç yerine sessiz kronometre (`duration_seconds`), kopyala-yapıştır kaydı (`paste_events_count`, `pasted_char_ratio`) ve sekme odak değişimi (`tab_blur_count`). Suçlayıcı olmayan, şeffaf özet dil.
5. **Objektif Admin Araçları (Faz 2):** Yarı otomatik format denetçisi rozetleri, 5 kriter × 1–5 standart puanlama rubriği, yan yana 2–3 aday kıyaslama (Compare Mode), `.docx` dışa aktarım ve kodsuz Soru/Panel CMS'i.

## 4 Aşamalı Sınav Yapısı
| Aşama | Modül | Değerlendirme | Tahmini Süre |
|---|---|---|---|
| 1 | Profil & Ekip Uyumu | Otomatik kayıt | 3–5 dk |
| 2 | Çeviri Arketipi Testi (8–10 MCQ) | %100 Otomatik skor | 5–7 dk |
| 3 | Kademeli Çeviri (Tier 1–4) & Script Editörü | Yarı Otomatik Ön-Denetim + Manuel Rubrik | 15–20 dk |
| 4 | Zanaat & Devamlılık | Yarı Otomatik Ön-Denetim + Manuel Rubrik | 10–15 dk |

## Teknik Kısıtlar ve Kullanıcı Tercihleri
- **Veritabanı / Backend:** Firebase ekosistemi (Cloud Firestore ana veritabanı; Firebase Auth; görseller için Firebase Storage veya statik/harici URL opsiyonu).
- **Yayınlama / Hosting:** GitHub Pages üzerinden statik SPA dağıtımı (`Vite` + `React` + `TypeScript` + `HashRouter`).
- **Tasarım Dili:** Letterboxd, Discord, Pinterest ve LinkedIn `.design.md` sistemlerinin seçici sentezi; **varsayılan koyu tema ve morumsu (purple-leaning) renk paleti**.

## Fazlandırma
- **Faz 1 (Çekirdek MVP):** Karşılama & Kurallar/Format Rehberi, 4 aşamalı aday sınav akışı, otomatik taslak kaydı (auto-save), bölünmüş ekran + zoom/pan görsel + Zengin Metin Editörü (Bold/İtalik/Renk/Hızlı Etiket), otomatik Arketip hesaplayıcı, temel telemetri kaydı ve sınav sonu etkileşimli **Çevirmen Özet Kartı**.
- **Faz 2 (Admin & Otomasyon):** Şifreli Admin Paneli, Başvurular Dashboard'u & filtreleme, Yarı Otomatik Format Denetçisi rozetleri, 5 kriterli puanlama rubriği, İki Eksenli Çevirmen Kimlik Kartı, Soru/Panel CMS'i, Yan Yana Kıyaslama Ekranı ve biçimlendirmeli `.docx` dışa aktarım.

## Kapsam Dışı (İlk Sürümde Yok)
- Otomatik yapay zekâ tabanlı çeviri notlandırma (manuel rubrik korunacak).
- Kesin otomatik kabul/red kararı verme (Özet Kartı yalnızca süreç şeffaflığı ve otomatik tespit özetidir).
- Çok dilli arayüz (ilk aşamada yalnızca Türkçe UI, EN → TR içerik).
- Sunucu taraflı (Node/Express vb.) özel backend servisi (tamamen statik SPA + Firebase).
