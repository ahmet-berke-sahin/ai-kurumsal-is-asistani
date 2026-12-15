# Uygulama Durumu

Son güncelleme: 15 Aralık 2026 · Geçici ürün adı: **Project AI Assistant**

| Aşama | Kapsam | Durum |
| --- | --- | --- |
| 1 | Temel altyapı | ✅ Tamamlandı |
| 2 | Profesyonel arayüz (sidebar, dashboard, ayarlar) | ✅ Tamamlandı |
| 3 | İş yönetimi (iş kayıtları, görevler, projeler, toplantılar, notlar) | ⏳ Sıradaki |
| 4 | Yapay zekâ (OpenAI + Gemini, analiz, asistan, raporlama) | ⬜ |
| 5 | Şirket yönetimi (admin paneli) | ⬜ |
| 6 | AI maliyet yönetimi | ⬜ |
| 7 | Son dokunuşlar (PDF, bildirimler, testler, production) | ⬜ |

---

## Aşama 2 — Profesyonel arayüz ✅

### Tamamlananlar

**Uygulama kabuğu**
- Sol menü: şirket değiştirici, gruplu navigasyon (Çalışma alanı, Yapay zekâ, Yönetim, Hesap), kullanıcı menüsü
- Menü role göre filtrelenir; henüz geliştirilmemiş modüller devre dışı ve "Yakında · Aşama N" ipucuyla gösterilir
- Masaüstünde ikon moduna daraltma, mobil/tablette soldan açılan çekmece (bağlantıya tıklayınca kapanır)
- Üst bar: menü düğmesi, sayfa başlığı, okunmamış sayılı bildirim zili (son bildirimler, tümünü okundu yap)
- Ortak bileşenler: `PageHeader`, `EmptyState`, durum/öncelik etiketleri (`lib/labels.ts`)

**Dashboard (`/genel-bakis`) — tamamen gerçek verilerle**
- Bugün tamamlanan, devam eden, bekleyen, geciken görev ve aktif proje kartları
- Son 7 günün tamamlanan görev ve iş kaydı grafiği (Recharts)
- Yaklaşan toplantılar (7 gün), devam eden ve geciken görevler, proje ilerlemesi, son iş kayıtları
- İstanbul saatine göre gün sınırları ve saate göre selamlama
- Verisi olmayan kullanıcılar için başlangıç rehberi (adımlar gerçek duruma göre işaretlenir)

**Bildirimler (`/bildirimler`)**
- Tümü / Okunmamış sekmeleri, imleçli sayfalama ("Daha fazla göster"), okundu/okunmadı geçişi, tümünü okundu yap
- Bildirim tercihlerine uyan merkezi `notify()` servisi (davet bildirimleri de buna taşındı)

**Ayarlar (`/ayarlar`)**
- Profil: ad soyad, unvan, profil fotoğrafı yükleme/kaldırma (tarayıcıda kırpma + sunucuda doğrulama)
- Güvenlik: parola değiştirme (diğer oturumları kapatma seçeneği), açık oturumların listesi ve kapatılması
- Bildirim tercihleri: tür bazında aç/kapat (AI bütçe uyarısı yalnızca yetkili rollerde)

**Demo verileri:** 4 proje, 23 görev, 15 iş kaydı (spesifikasyondaki örnek metin dahil), 6 toplantı, notlar ve bildirimler. Tarihler seed gününe göre hesaplanır.

**Düzeltmeler:** mobilde yatay taşma (grid öğelerinin daralması), Suspense içindeki sidebar'ın mobil hydration uyuşmazlığı, shadcn bileşenlerinde React 19 lint kurallarına uyum.

### Doğrulama

| Kontrol | Sonuç |
| --- | --- |
| `npm run typecheck` | ✅ Hatasız |
| `npm run lint` | ✅ Hatasız |
| `npm run build` | ✅ Başarılı (tüm sayfalar Partial Prerender) |
| `npm test` | ✅ 65/65 test geçti (10 dosya) |
| Tarayıcıda manuel kontrol | ✅ Admin ve çalışan dashboard'u (değerler seed ile birebir), bildirim zili ve sayfası, profil güncelleme, fotoğraf yükleme, mobil menü (375 px), ayarlar sekmeleri |
| API kontrolleri (tarayıcıdan) | ✅ Yanlış parola → 422, parola değişimi sonrası oturum ve aktif şirket korunuyor, mevcut oturumu silme → 409, yabancı oturum → 404, bilinmeyen tercih alanı → 422 |

Yeni test dosyaları:
- `tests/integration/notifications.test.ts`: şirket bazlı görünürlük, başkasının bildirimi, tercihler, sayfalama
- `tests/integration/user.test.ts`: profil, oturum listesi (token sızmaz), oturum kapatma izolasyonu
- `tests/integration/dashboard.test.ts`: kullanıcı/şirket kapsamı, İstanbul gün sınırı, proje ilerlemesi, toplantı/iş kaydı kapsamı
- `tests/unit/dates.test.ts`, `tests/unit/account-validation.test.ts`

### Bilinen sınırlamalar

- E-posta değiştirme, doğrulama e-postası altyapısı gelene kadar kapalı.
- Bildirimler sayfa yenilendiğinde/gezinildiğinde güncellenir; anlık (WebSocket) bildirim yok.
- Görev atama, teslim tarihi ve toplantı hatırlatma bildirimlerini üreten tetikleyiciler Aşama 3/7'de eklenecek (şu an seed ve davetler bildirim üretir).
- Dashboard'daki görev ve toplantı satırları henüz detay sayfasına bağlanmıyor (Aşama 3'te).

---

## Aşama 1 — Temel altyapı ✅

### Tamamlananlar

**Proje kurulumu**
- Next.js 16.5 (App Router, Turbopack, Cache Components + Partial Prefetching), React 19, TypeScript (strict)
- Tailwind CSS 4, shadcn/ui (radix tabanlı), Lucide ikonları
- Koyu lacivert / antrasit tema, Türkçe karakter destekli yazı tipi (Geist latin-ext)
- Merkezi marka yapılandırması: `config/app.config.ts` (ad, monogram, renkler; kalıcı logo/favicon yok)

**Veritabanı**
- PostgreSQL 17 + Prisma 7 (`@prisma/adapter-pg`)
- 28 tabloluk eksiksiz şema (tüm aşamaların tabloları), indeksler, unique kısıtlar, soft delete
- İlk migration: `prisma/migrations/20261215191752_init`
- Sistemde kurulum gerektirmeyen yerel PostgreSQL betiği (`npm run db:start`)
- Demo seed: Nova Teknoloji + 4 çalışan (ADMIN, MANAGER, 2× EMPLOYEE) + "Ürün Ekibi"

**Kimlik doğrulama (Better Auth)**
- E-posta/parola ile kayıt ve giriş, scrypt parola hash'i
- Veritabanı oturumları (7 gün, günlük yenileme), çıkış
- Kimlik doğrulama rate limiting'i veritabanında (giriş 5/dk, kayıt 3/dk)
- `proxy.ts` ile korumalı rota yönlendirmesi, açık yönlendirme (open redirect) koruması

**Kullanıcı ve şirket sistemi**
- Şirket oluşturma (oluşturan ADMIN olur, varsayılan AI bütçesi açılır)
- Birden çok şirkete üyelik ve şirketler arası geçiş
- Aktif şirket bağlamı: oturumda saklanır, her istekte üyelikle yeniden doğrulanır
- Davet sistemi: hash'lenmiş tek kullanımlık token, 7 gün geçerlilik, e-posta eşleşmesi zorunlu
- Kullanıcıya gelen davetlerin başlangıç ekranında listelenmesi ve tek tıkla katılım
- Rol değiştirme ve üye devre dışı bırakma (son aktif admin korumalı)

**Güvenlik**
- Rol tabanlı yetki matrisi (ADMIN / MANAGER / EMPLOYEE), backend'de zorunlu
- Tüm tenant sorgularında `companyId` sunucudan gelir, istemciden alınmaz
- Zod ile tüm API girdilerinin doğrulanması
- Uygulama API'lerinde kullanıcı/IP bazlı rate limiting
- Yönetim işlemlerinin `AuditLog` tablosuna yazılması
- Güvenlik başlıkları (X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, production'da HSTS)
- Hata yanıtlarında iç ayrıntı sızdırılmaz, loglara hassas veri yazılmaz

**Arayüz (Aşama 1 kapsamında, işlevsel)**
- Giriş ve kayıt ekranları (marka paneli + form, doğrulama, Türkçe hata mesajları)
- Başlangıç ekranı: şirket oluştur / bekleyen davetler / davet bağlantısı yapıştır
- Davet sayfası (`/davet/[token]`): önizleme, kayıt/giriş yönlendirmesi, kabul
- Üst bar: şirket değiştirici, kullanıcı menüsü (Aşama 2'de sol menüye taşındı)
- Genel bakış (gerçek şirket/rol/çalışan verisi)
- Çalışanlar sayfası: üye listesi, davet oluşturma (bağlantı kopyalama), rol/durum yönetimi, davet iptali
- Yükleniyor iskeletleri, hata ekranı, 404 sayfası, toast bildirimleri

**REST API:** Uç nokta listesi için [ARCHITECTURE.md §5](ARCHITECTURE.md#5-api-tasarımı) bölümüne bakın.

### Doğrulama

| Kontrol | Sonuç |
| --- | --- |
| `npm run typecheck` | ✅ Hatasız |
| `npm run lint` | ✅ Hatasız |
| `npm run build` | ✅ Başarılı (sayfalar Partial Prerender) |
| `npm test` | ✅ 43/43 test geçti |
| Uçtan uca HTTP testi (çalışan sunucuya karşı) | ✅ 35 kontrol; ikisinde dönen değer doğru, yalnızca Windows konsolu Türkçe karakterleri bozduğu için metin karşılaştırması takıldı |
| Tarayıcıda manuel kontrol | ✅ Demo admin girişi, genel bakış, çalışanlar listesi, davet oluşturma |

Test dosyaları:
- `tests/unit/permissions.test.ts`: rol matrisi ve hiyerarşi
- `tests/unit/validation.test.ts`: form doğrulamaları, open redirect, slug, rate limiter
- `tests/integration/auth.test.ts`: kayıt, giriş, parola hash'i, tekrar kayıt, yanlış parola
- `tests/integration/company.test.ts`: şirket oluşturma, rol kontrolü, son admin koruması, davetler
- `tests/integration/tenant-isolation.test.ts`: şirketler arası veri izolasyonu (8 senaryo)

### Bilinen sınırlamalar

- E-posta gönderimi yok: davet bağlantıları yöneticiye gösterilir, e-posta doğrulaması kapalı.
- Uygulama API rate limiter'ı bellek içinde; çoklu sunucu kurulumunda Redis'e taşınmalı.
- Yerel PostgreSQL `C` yerel ayarıyla çalışır: veritabanı düzeyinde Türkçe alfabetik sıralama yok.

---

## Sıradaki: Aşama 3 — İş yönetimi

- Akıllı iş kayıtları: oluşturma, düzenleme, listeleme, filtreleme (AI analizi Aşama 4'te bağlanacak)
- Görevler: liste ve Kanban görünümü, sürükle-bırak durum değişikliği, atama, öncelik, teslim tarihi
- Projeler: oluşturma, üyeler, ilerleme, proje detayında görevler / toplantılar / iş kayıtları
- Toplantılar: katılımcılar, notlar, kararlar, toplantıdan görev oluşturma
- Notlar: özel / şirket görünürlüğü (özel notlar yöneticiye açılmaz), sabitleme
- Görev atama bildirimleri ve etkinlik geçmişi (`ActivityLog`)

## Dış bağlantılar / API anahtarları

| Gereksinim | Ne zaman | Durum |
| --- | --- | --- |
| `OPENAI_API_KEY` | Aşama 4 | Bekleniyor |
| `GEMINI_API_KEY` | Aşama 4 | Bekleniyor |
| Production PostgreSQL (`DATABASE_URL`) | Yayına alma | Gerekmiyor (yerel sunucu kullanılıyor) |

Yapay zekâ entegrasyonu henüz yazılmadı ve canlı olarak test edilmedi.
