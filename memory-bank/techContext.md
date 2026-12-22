# Tech Context — Teknolojiler, Kurulum ve Kısıtlar

## Teknoloji Yığını (Planlanan)
| Katman | Teknoloji | Seçim Gerekçesi |
|---|---|---|
| Build / Bundler | **Vite** | Hızlı HMR, temiz statik `dist/` çıktısı, GitHub Pages `base` desteği |
| UI Framework | **React 18/19 + TypeScript** | Güçlü tip güvenliği (Firestore şeması ve analiz motoru için kritik) |
| Routing | **React Router DOM (`HashRouter`)** | GitHub Pages'te sunucu rewrite olmadan yenilemede 404 engelleme |
| Stil / Tokenlar | **Tailwind CSS + CSS Custom Properties (`tokens.css`)** | 4 `.design.md` kaynağından üretilen morumsu koyu paletin tek merkezde yönetimi |
| Zengin Metin Editörü | **Tiptap** (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-text-style`, `@tiptap/extension-color`) | Hafif, temiz HTML+JSON çıktısı, toolbar kısıtlama ve `handlePaste` telemetri kancası |
| İkonlar | **lucide-react** | Tutarlı çizgi kalınlığında sade teknik ikonlar |
| Görsel Zoom / Pan | **react-zoom-pan-pinch** (veya hafif özel pointer zoom hook'u) | Çizgi roman panellerinde akıcı yakınlaştırma, kaydırma ve Lightbox desteği |
| Animasyon (Hafif) | **CSS Transitions** (+ opsiyonel `framer-motion` Özet Kartı için) | Performanslı, abartısız geçişler |
| Veritabanı & Auth | **Firebase Web SDK v10/v11** (`firebase/app`, `firebase/firestore`, `firebase/auth`, opsiyonel `firebase/storage`) | Gerçek zamanlı auto-save, güvenlik kuralları, sıfır backend bakımı |
| Word Export (Faz 2) | **docx** + **file-saver** | İstemci tarafında bold/italic/color koruyarak `.docx` üretimi |
| Hosting / CI | **GitHub Pages + GitHub Actions** | Ücretsiz statik dağıtım ve otomatik build pipeline |

## Ortam ve Geliştirme Kurulumu
- **Çalışma Alanı:** `d:\Kullanıcılar\Melih\Masaüstü\Projeler\Çevirmen Ölçücü`
- **İşletim Sistemi / Shell:** Windows / PowerShell 5.1
- **Mevcut Durum:** Klasör henüz boş (yalnızca `AGENTS.md` ve `memory-bank/` oluşturuldu). `package.json` ve Vite projesi **Faz 1 onayı alındıktan sonra** başlatılacaktır.

## Ortam Değişkenleri (`.env.local` & GitHub Actions Secrets)
İstemci tarafı Firebase ayarları koda sabitlenmeyecek, Vite `import.meta.env` üzerinden okunacaktır:
```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```
> **Not:** `.env.local` mutlaka `.gitignore` içinde olmalıdır. Firebase web API anahtarı istemcide herkese açıktır; **gerçek güvenlik Firebase Security Rules ve Auth ile sağlanır.**

## GitHub Pages Dağıtım Gereksinimleri
1. `vite.config.ts` içinde `base: './'` (veya depo adına göre `'/<repo-name>/'`) tanımlanmalıdır.
2. `HashRouter` kullanılarak alt rotaların doğrudan linkle açılması ve F5 yenileme desteklenir.
3. `.github/workflows/deploy.yml` dosyası `main` dalına push yapıldığında `npm ci && npm run build` çalıştırıp `dist/` klasörünü GitHub Pages'e yayınlar.
4. Firebase Console → Authentication → Settings → **Authorized domains** listesine `<kullanici>.github.io` (ve varsa özel alan adı) eklenmelidir.

## Teknik Kısıtlar ve Dikkat Edilmesi Gerekenler
- **Firebase Storage Plan Kısıtı:** Yeni Firebase projelerinde Storage bazı bölgelerde Blaze (kullandıkça öde) planı gerektirebilir. Ücretsiz kalmak gerekirse çizgi roman panelleri optimize WebP olarak `public/panels/` altında GitHub Pages'ten veya harici bir CDN/görsel servisi URL'si üzerinden servis edilebilir (`questions.image_url` her iki kaynağı da destekler).
- **Görsel Telif & Performans:** Panellerin hızlı açılması için WebP formatında, makul çözünürlükte (~1400–1800px genişlik, küçük tabelalar net okunacak kadar keskin) yüklenmesi gerekir.
- **Tiptap + `html` Güvenliği:** Admin panelinde adayların `rich_text_html` çıktısı render edilirken **DOMPurify** ile sanitize edilmeli veya Tiptap `readOnly` / JSON renderer kullanılmalıdır (XSS önlemi). Önerilen: `DOMPurify` + izin verilen tag/style whitelist (`p`, `br`, `strong`, `em`, `span[style=color]`).
- **Firestore Belge Boyutu Limiti:** Belge başına 1 MB limiti vardır. Bu nedenle her soru cevabı ayrı `answers` belgesi (veya `submissions/{id}/answers/{questionId}` alt koleksiyonu) olarak tutulur; tek dev belge içine gömülmez.
- **Ücretsiz Kota Bilinci (Spark Plan):** Auto-save Firestore yazma sayısını şişirmemek için her tuş vuruşunda değil, debounce (~2.5–3 sn) ve aşama geçişlerinde yapılmalıdır.
- **Erişilebilirlik & Kontrast:** Koyu mor temada gövde metinleri en az WCAG AA (~4.5:1) kontrast sağlamalıdır; küçük arka plan yazıları olan çizgi roman panelleri Lightbox ile klavyeden de kapatılabilmelidir (`Esc`).
- **Yerel Demo / Fallback Modu:** Firebase anahtarları henüz tanımlanmamışsa geliştirme sırasında uygulamanın test edilebilmesi için opsiyonel `Mock/Local` servis adaptörü katmanı düşünülebilir (üretimde Firebase aktif).
