# Design System — Çizgi Roman Çevirmen Değerlendirme Platformu

Bu tasarım sistemi, kullanıcı tarafından sağlanan 4 referans tasarım rehberinin (`letterboxd.design.md`, `discord.design.md`, `pinterest.design.md`, `linkedin.design.md`) seçici biçimde harmanlanması ve **varsayılan koyu tema + morumsu (purple-leaning)** kimliğe uyarlanmasıyla oluşturulmuştur.

## 1. Dört Tasarım Rehberinin Sentezi (Ne, Nereden Alındı?)

| Kaynak Rehber | Alınan Özellikler | Projede Kullanım Alanı | Bilinçli Olarak Alınmayanlar |
|---|---|---|---|
| **Letterboxd** | 3 katmanlı derin koyu tuval + çökük görsel yuvası, **4 basamaklı aksan merdiveni** (rest/hover/active/tag), ayrı link rengi merdiveni, uppercase tracked nav sesi, canvas-tinted gölge, 2–4px çerçeveli görsel kart + 3px focus ring | Ana koyu atmosfer, çizgi roman panel yuvası (görsel chroma taşır, chrome geri çekilir), üst navigasyon, odak halkaları | Yeşil marka paleti (mora dönüştürüldü) |
| **Discord** | **Midnight violet / indigo derinlik** (`#24173f` mirası), koyu tuval üzerinde sessiz chrome + **canlı vurgu kartları** (kart-only disiplini), enerjik display başlık hiyerarşisi | Morumsu marka kimliği, **Çevirmen Özet Kartı** (Wrapped / Challenges tarzı), arketip ve rozet kartları | 120px aşırı pazarlama kart köşeleri, 65px dev hero butonları (sınav ekranına fazla) |
| **Pinterest** | **"Görselin kendisi karttır"** (iç boşluksuz, doğal en-boy oranı), sıkı `8px` masonry/strip boşluğu, scrim'li **modal / Lightbox** ve görsel üstü minimal pill kontroller, yuvarlak filtre chip'leri | Çizgi roman panel görüntüleyici, Lightbox tam ekran Zoom/Pan modu, Ardışık panel görünümü (Bölüm 4), Admin CMS panel galerisi | Açık krem zemin ve kırmızı CTA |
| **LinkedIn** | Net **form & taksonomi chip** düzeni (`48px` konforlu alan yüksekliği, net `1px` çerçeveler), **iki ağırlıklı okunabilirlik disiplini** (`400` normal / `600` vurgu) ile yoğun veri ekranlarının sakinliği | Bölüm 1 Profil Formu (evren/tür çoklu seçimi), Admin Dashboard, Compare Mode tablosu ve 5 kriterli Rubrik puanlama | Stark beyaz "ofis belgesi" zemini ve kurumsal mavi |

## 2. Renk Paleti (Morumsu Koyu Tema — Default Dark)

Tüm nötr tonlar saf ölü gri değil, **~265° mor/menekşe alt tonlu** soğuk koyu nötrlerdir (Letterboxd'ın tek-hue nötr merdiveni prensibi).

### Yüzeyler (Surface Ladder)
| Token | Hex | Kullanım |
|---|---|---|
| `--bg-well` | `#0B0910` | Çökük çizgi roman panel yuvaları, Lightbox arka planı |
| `--bg-canvas` | `#110E18` | Ana sayfa zemini |
| `--bg-surface` | `#191424` | Kartlar, form bölümleri, sağ script editörü yüzeyi |
| `--bg-elevated` | `#221C33` | Toolbar, modal, açılır menü, aktif tablo satırı |
| `--bg-panel-tint` | `#2B2242` | Vurgulu gece-moru bantlar, Özet Kartı hero alanı |
| `--bg-midnight` | `#24173F` | Discord mirası derin mor gradyan çapası (yalnızca hero/özet kartı) |
| `--border-subtle` | `#2E2640` | 1px bölüm çizgileri ve kart kenarlıkları |
| `--border-strong` | `#43375E` | Input, chip ve etkileşimli çerçeve kenarlıkları |

### Ana Marka — Mor / Ametist 4 Basamaklı Merdiven
| Token | Hex | Rol |
|---|---|---|
| `--brand-tag` | `#A78BFA` | Yalnızca aktif çerçeve, odak/rating noktası, ikon vurgusu (**buton dolgusu olarak kullanılmaz**) |
| `--brand-primary` | `#7C5CFF` | Birincil CTA butonları (`#FFFFFF` metinle yüksek kontrast) |
| `--brand-hover` | `#8F73FF` | Birincil CTA hover durumu |
| `--brand-active` | `#6342E8` | Birincil CTA basılı (pressed) durumu |
| `--brand-glow` | `rgba(124, 92, 255, 0.28)` | Focus halkası ve hafif vurgu parıltısı |

### Bağlantı (Link) Merdiveni — Mor CTA ile Çakışmaz
| Token | Hex | Rol |
|---|---|---|
| `--link-rest` | `#A8C7FA` | Gövde içi bağlantılar |
| `--link-hover` | `#58B8FF` | Hover durumu |
| `--link-active` | `#3898EC` | Active / klavye focus çizgisi (`2px solid`) |

### Metin (Ink Ladder — Mor Alt Tonlu)
| Token | Hex | Rol |
|---|---|---|
| `--ink-heading` | `#F5F2FA` | Başlıklar, CTA metinleri (saf `#fff` parlamasını yumuşatır) |
| `--ink-strong` | `#DDD6EB` | Yükseltilmiş yüzeylerde güçlü gövde metni |
| `--ink-body` | `#B8AFC9` | Standart okuma metni |
| `--ink-muted` | `#8C81A3` | Meta veriler, zaman bilgisi, yardımcı notlar |
| `--ink-subtle` | `#685E7D` | Pasif etiketler, yer tutucular |

### Arketip & Özet Kartı Vurguları (Sadece Kart / Rozet İçi — Chrome CTA'da Yasak)
| Arketip | Ana Vurgu | Koyu Kart Zemin |
|---|---|---|
| **Arşivci (Sadık)** | `#60A5FA` | `#172554` |
| **Dengeli Anlatıcı** | `#A78BFA` | `#2E1A5E` |
| **Lokalizatör** | `#F472B6` | `#501336` |
| **Esnek / Hibrit** | `#34D399` | `#0E3B2E` |

### Anlamsal (Semantic) Renkler
| Durum | Ana | Yumuşak Arka Plan |
|---|---|---|
| Başarı / Doğrudan Yazım | `#57F287` (metin) / `#2E8B57` (solid) | `rgba(67, 181, 129, 0.14)` |
| Uyarı / Nazik Not / Paste Bayrağı | `#F5B942` | `rgba(245, 185, 66, 0.14)` |
| Hata / Atlama Riski / Red | `#F05264` | `rgba(240, 82, 100, 0.14)` |
| Bilgi / Devamlılık | `#58B8FF` | `rgba(88, 184, 255, 0.14)` |

## 3. Tipografi
Türkçe karakter (`ğ, ü, ş, ı, İ, ö, ç`) desteği tam olan, açık kaynaklı 3 rollü merdiven (Letterboxd'ın işlevsel ayrımı + LinkedIn/Pinterest'in temiz okunabilirliği):
- **Display / Başlık:** `Plus Jakarta Sans` veya `Space Grotesk` (alternatif: `Inter`) — `600–800`, sıkı tracking (`-0.02em` ~ `-0.03em`).
  - *Özet Kartı hero başlıkları* Discord enerjisinde güçlü uppercase veya büyük vurgu olabilir (Türkçe `lang="tr"` zorunlu!).
- **Chrome / UI / Form / Admin:** `Inter`, `-apple-system`, `Segoe UI`, sans-serif — `400` (gövde) / `600` (etiket, link, CTA) / `700` (nav uppercase).
  - **Uppercase Nav Sesi:** `11–12px`, weight `700`, `0.08em` tracking (`0.8–1px`).
- **Edebi Metin / Çeviri Editörü:** İsteğe bağlı `Source Serif 4` / `Georgia` veya yüksek okunabilirlikli `Inter` (`15–16px`, line-height `1.6`). *Karar notu:* Çizgi roman script editöründe varsayılan temiz sans (`Inter`), uzun anlatıcı/değerlendirme alıntılarında hafif edebi ayrım uygulanabilir.
- **Monospace (Telemetri, Süre, Sayaç, Etiketler):** `JetBrains Mono` / `Consolas` (`tabular-nums` zorunlu ki kronometre ve oranlar zıplamasın).

## 4. Köşe Yarıçapları (Scoped Radii)
Her bileşen ailesi işlevine göre tutarlı bir yarıçap kullanır:
- `2–4px`: Çizgi roman panel çerçevesi ve teknik meta rozetleri (Letterboxd poster disiplini)
- `6–8px`: İkincil butonlar, form alanları (`input`), toolbar butonları
- `10–12px`: Birincil CTA butonları, bilgi panelleri, editör ve kart blokları
- `16px`: Ana modüller, diyaloglar, Özet Kartı alt kartları
- `24px`: Lightbox modal ve büyük Wrapped Özet Kartı çerçevesi
- `9999px` (pill): Taksonomi/filtre chip'leri (LinkedIn/Pinterest), durum rozetleri, görsel üstü yüzen zoom kontrolleri

## 5. Aralık ve Yerleşim (Spacing & Layout)
- **Temel birim:** `4px` (`4, 8, 12, 16, 20, 24, 32, 48, 64`).
- **Üst bar yüksekliği:** `64px` (sabit, ince alt hairline `#2E2640`).
- **Bölünmüş Ekran (Bölüm 3 & 4):** Masaüstünde `grid-template-columns: minmax(0, 1.15fr) minmax(380px, 0.85fr)` veya ayarlanabilir bölme; mobilde (`< 960px`) üstte Panel/Editör sekme geçişi.
- **Panel Izgarası (Bölüm 4 & CMS):** `8px` sıkı gutter (Pinterest disiplini), doğal en-boy oranı korunur (`object-contain`, **asla kırpılmaz**).
- **Derinlik:** Ağır drop-shadow yok. Derinlik **tonal katmanlama** (`#0B0910` → `#110E18` → `#191424` → `#221C33`) ve `1px solid #2E2640` hairline ile verilir. Sadece Lightbox/modal ve panel hover overlay'inde `rgba(11, 9, 16, 0.65)` scrim + yumuşak gölge kullanılır.

## 6. Yap & Yapma (Design Guardrails)
**Yap:**
- Çizgi roman panellerinin etrafında her zaman en derin `--bg-well` (`#0B0910`) zeminini kullan ki panel renkleri ve beyaz balon kenarları net ayrılsın.
- `--brand-primary` (`#7C5CFF`) rengini birincil aksiyonlarla sınırlı tut; ekranı mor bloklara boğma.
- Hızlı etiket butonları ve telemetri sayılarını `tabular-nums` + hafif monospace ile hizala.
- **Editör içi metin rengi seçici** çizgi roman vurgularına (beyaz/açık gri yerine script çıktısı için anlamlı renkler: varsayılan/metin, kırmızı `#EF4444`, mavi `#3B82F6`, yeşil `#22C55E`, turuncu/sarı `#F59E0B`, mor `#A855F7` + özel renk) sahip olmalıdır. **Kritik UX notu:** Koyu tema editöründe siyah `#000000` metin görünmez olur! "Varsayılan (Siyah/Normal)" metin editör ekranında okunabilir açık renkte (`#F5F2FA`) gösterilmeli, `.docx` dışa aktarımında ise siyah (`#000000`) olarak yazılmalıdır!

**Yapma:**
- `--brand-tag` (`#A78BFA`) rengini büyük buton dolgusu olarak kullanma (açık lavanta üstünde beyaz metin düşük kontrast verir).
- Arketip/Wrapped vurgularını (fuşya, sarı, yeşil) ana navigasyon veya CTA butonlarına taşıma.
- Çizgi roman panellerini sabit oranlı kartlara kırpma (`object-cover` yasak; paneldeki köşe fısıltı balonu veya tabela kesilir!).
- Soru ekranlarında adaya ipucu veren uyarı rozeti veya parlak format hatırlatması gösterme ("Bir Kez Söyle Kuralı").
