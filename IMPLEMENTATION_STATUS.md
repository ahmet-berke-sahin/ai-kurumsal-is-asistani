# Uygulama Durumu

Son güncelleme: 16 Aralık 2026 (Aşama 4) · Geçici ürün adı: **Project AI Assistant**

| Aşama | Kapsam | Durum |
| --- | --- | --- |
| 1 | Temel altyapı | ✅ Tamamlandı |
| 2 | Profesyonel arayüz (sidebar, dashboard, ayarlar) | ✅ Tamamlandı |
| 3 | İş yönetimi (iş kayıtları, görevler, projeler, toplantılar, notlar) | ✅ Tamamlandı |
| 4 | Yapay zekâ (OpenAI + Gemini, analiz, asistan, raporlama) | ✅ Tamamlandı (sağlayıcılar canlı test edilmedi) |
| 5 | Şirket yönetimi (admin paneli) | ⏳ Sıradaki |
| 6 | AI maliyet yönetimi | ⬜ |
| 7 | Son dokunuşlar (PDF, bildirimler, testler, production) | ⬜ |

---

## Aşama 4 — Yapay zekâ ✅

> **Önemli:** `.env` dosyasında `OPENAI_API_KEY` ve `GEMINI_API_KEY` boş. OpenAI ve Gemini adaptörleri yazıldı ama **canlı olarak test edilmedi**. Gerçek bir anahtar eklendiğinde ilk denemede istek biçimi ve model adları doğrulanmalı.

### Tamamlananlar

**AI altyapısı** (`services/ai/`, ayrıntı: ARCHITECTURE.md §9)
- Ortak `AIProvider` arayüzü; OpenAI ve Gemini için ayrı adaptörler (SDK yok, `fetch`); `AI_PROVIDER` ile seçim
- Geliştirme/test için açıkça "Demo yanıt" etiketli demo sağlayıcı (`AI_PROVIDER=mock`, production'da kapalı)
- `runAI()`: yetki → şirket AI ayarı → kullanıcı günlük istek/token limiti → aylık bütçe → önbellek → yeniden deneme → Zod doğrulama → kullanım kaydı
- 429/503/zaman aşımında exponential backoff + jitter (en fazla 3 deneme, Retry-After'a uyum); kota/ödeme/anahtar hatalarında tekrar yok
- Gerçek token metrikleri + tablodaki fiyatlardan tahmini maliyet (`AIModelPrice`, kodda sabit fiyat yok; seed örnek fiyat ekler)
- AI çalışmadığında uygulamanın geri kalanı etkilenmez; kullanıcıya anlaşılır Türkçe mesaj

**İş kaydı analizi (WORK ANALYZER)**
- Yeni iş kaydında "AI ile analiz et": başlık, özet, proje, kategori, öncelik, tamamlanan/bekleyen işler, görev önerileri, tarihler, toplantı bilgileri
- Öneriler önce gösterilir; "Forma uygula" ile forma kopyalanır, kullanıcı düzenler. Görevler tek tek işaretlenir ve yalnızca kayıt kaydedilirken oluşturulur
- Proje kimliği modelden alınmaz, kullanıcının görebildiği projelerle sunucuda eşleştirilir. Aynı metin tekrar analiz edilmez (önbellek)

**AI asistanı (WORK ASSISTANT)** — `/asistan`
- Sohbet arayüzü, örnek sorular, geçmiş sohbetler (aç/sil), yeni sohbet
- Bağlam, kullanıcının erişebildiği kayıtlardan seçilir; Türkçe tarih ifadeleri ve proje adları anlaşılır
- Cevaplarda numaralı kaynaklar (iş kaydı, görev, toplantı, not, proje) ve bağlantılar; uydurma referanslar atılır
- Güvenli markdown gösterimi (HTML enjekte edilmez). Sohbetler yalnızca sahibine görünür

**Raporlar (REPORT GENERATOR)** — `/raporlar`
- Günlük, haftalık, aylık, tamamlanan işler, bekleyen görevler ve proje raporları; tarih aralığı seçimi (en fazla 92 gün)
- Gerçek veriler: özet kartları, günlük dağılım grafiği, proje/üye dağılımı, görev, iş kaydı ve toplantı listeleri
- AI yorumu isteğe bağlıdır; ayrı, "AI tarafından yazıldı" etiketli bölümde gösterilir ve ayrı saklanır

**Diğer**
- Toplantı detayında "AI ile özetle": özet kaydedilir; karar ve görev önerileri yalnızca işaretlenirse eklenir (kararlar yalnızca düzenleyen için)
- Dashboard'da günlük değerlendirme: istenince üretilir, gün boyunca önbellekten gösterilir (sayfa açılışında AI çağrılmaz)
- Menüde AI Asistanı ve Raporlar etkinleştirildi

**Testlerin yakaladığı hata:** Zod 4'te `z.unknown().transform()` alanları eksik anahtarı reddediyordu; gerçek bir model alan atladığında tüm analiz geçersiz sayılacaktı. Alanlar `.optional()` ile başlayacak şekilde düzeltildi.

### Doğrulama

| Kontrol | Sonuç |
| --- | --- |
| `npm run typecheck` | ✅ Hatasız |
| `npm run lint` | ✅ Hatasız |
| `npm run build` | ✅ Başarılı |
| `npm test` | ✅ 117/117 test geçti (13 dosya) |
| Tarayıcıda (demo sağlayıcıyla, çalışan rolü) | ✅ Asistan sohbeti ve kaynaklar, iş kaydı analizi → forma uygulama → onaylı görevle kayıt, rapor oluşturma ve AI yorumu, toplantı özeti, günlük değerlendirme; anahtar yokken "yapılandırılmadı" uyarısı ve kapalı giriş |
| Gerçek OpenAI / Gemini | ⚠️ Test edilmedi (API anahtarı yok) |

Yeni test dosyaları:
- `tests/integration/ai.test.ts` (19 senaryo): yapılandırılmamış sağlayıcı, AI kapalı, günlük limit, aylık bütçe, maliyet hesabı, yeniden deneme, kota hatası, geçersiz JSON, önbellek, proje eşleştirme, çıktı kırpma, onaylı görev oluşturma, asistan bağlam izolasyonu (başkasının iş kaydı/özel notu/toplantısı girmez), uydurma kaynak filtresi, rapor gizliliği
- `tests/unit/ai.test.ts` (12 senaryo): Türkçe tarih aralıkları, retry/jitter/Retry-After, HTTP hata sınıflandırması, çıktı şemaları, rapor isteği doğrulaması

### Bilinen sınırlamalar

- Sağlayıcılar canlı test edilmedi; demo sağlayıcı gerçek dil anlama yapmaz (basit kurallar).
- Asistan bağlam seçimi anahtar kelime ve kurallara dayanır (vektör arama yok); çok genel sorularda ilgili kayıt kaçabilir.
- Cevaplar akış (streaming) olmadan tek seferde gelir.
- Bütçe uyarı bildirimi ve kullanım/maliyet ekranları Aşama 6'da; çalışan ve şirket raporları Aşama 5'te; PDF dışa aktarma Aşama 7'de.

---

## Aşama 3 — İş yönetimi ✅

### Tamamlananlar

**Görevler (`/gorevler`)**
- Liste ve Kanban görünümü; filtreler URL'de tutulur (kapsam, durum, öncelik, proje, sorumlu, arama), bağlantı paylaşılabilir
- Kanban'da sürükle-bırak (fare, dokunmatik, klavye) + her kartta erişilebilir "Taşı" menüsü; sıra ve durum kalıcıdır
- Görev detay paneli: düzenleme (yalnızca değişen alanlar gönderilir), toplantı/iş kaydı bağlantıları, değişiklik geçmişi, silme
- Atama kuralları: çalışan yalnızca kendine, yönetici/admin şirketteki aktif üyelere atar; atanan kişiye bildirim gider
- Gecikmiş görevler kırmızıyla işaretlenir; `?gorev=<id>` bağlantısı görevi doğrudan açar

**Projeler (`/projeler`, `/projeler/[id]`)**
- Durum filtreli proje kartları (ilerleme, üye avatarları), oluşturma/düzenleme/silme (soft delete)
- Detay: ilerleme ve görev istatistikleri, sekmeler (görevler · toplantılar · iş kayıtlarım · üyeler), üye ekleme/çıkarma (sahip çıkarılamaz)

**İş kayıtları (`/is-kayitlari`)**
- Kullanıcının kendi metni olduğu gibi saklanır; tamamlanan / bekleyen işler satır satır girilir (Enter yeni satır açar)
- Proje, tarih aralığı ve metin araması; kayıtlar güne göre gruplanır
- Bekleyen bir madde tek tıkla göreve dönüştürülür (görev iş kaydına bağlanır, kayıtta "N görev oluşturuldu" görünür)
- İş kayıtları yalnızca sahibine görünür (admin dahil). AI analizi Aşama 4'te bağlanacak.

**Toplantılar (`/toplantilar`, `/toplantilar/[id]`)**
- Yaklaşan / geçmiş sekmeleri; devam eden toplantı "yaklaşan"da kalır. Saatler İstanbul saatine göre girilir.
- Katılımcı seçici (düzenleyen her zaman katılımcıdır), proje bağlantısı, gündem
- Detay: kararlar (yalnızca düzenleyen değiştirir), not akışı (katılımcılar ekler, herkes kendi notunu siler), toplantıdan görev oluşturma

**Notlar (`/notlar`)**
- Tümü / Notlarım / Şirket notları sekmeleri, arama, kart görünümü, tam metin önizleme
- Varsayılan görünürlük **Özel**: özel notlar yöneticiler ve admin dahil kimseye açılmaz
- Yalnızca yazar düzenler, siler ve sabitler

**Ortak**
- Tüm değişiklikler `ActivityLog`'a alan bazlı fark (`{alan: [eski, yeni]}`) olarak yazılır
- Dashboard satırları ilgili görev / proje / toplantı sayfasına bağlandı
- Erişim kuralları tek dosyada: `services/access.ts` (bkz. ARCHITECTURE.md §8.4)

**Bulunan ve düzeltilen güvenlik hatası:** Toplantı listesinde tarih filtresinin `OR` koşulu, nesne yayma (`...`) nedeniyle görünürlük koşulunun `OR`'unu eziyordu; çalışanlar katılmadıkları toplantıları görebiliyordu. Tüm görünürlük sorguları `AND: [...]` ile birleştirilecek şekilde değiştirildi ve regresyon testi eklendi.

### Doğrulama

| Kontrol | Sonuç |
| --- | --- |
| `npm run typecheck` | ✅ Hatasız |
| `npm run lint` | ✅ Hatasız |
| `npm run build` | ✅ Başarılı (tüm sayfalar Partial Prerender) |
| `npm test` | ✅ 86/86 test geçti (11 dosya) |
| Tarayıcıda manuel kontrol (çalışan rolü) | ✅ Proje listesi, görev listesi ve filtreler, Kanban sürükle-bırak (yenileme sonrası kalıcı), görev paneli ve geçmiş, iş kaydı oluşturma, bekleyen maddeyi göreve dönüştürme, toplantı listesi ve detayı, toplantı notu ekleme, notlar sayfası, mobil görünüm (375 px, yatay taşma yok) |

Yönetici ve admin rollerinin kuralları entegrasyon testleriyle doğrulandı; bu aşamada tarayıcıda yalnızca çalışan rolüyle gezildi.

Yeni test dosyaları:
- `tests/integration/work.test.ts` (17 senaryo): proje görünürlüğü, atama yetkisi, şirketler arası atama engeli, ekip liderinin ekip görevlerini görmesi, iş kaydı gizliliği, toplantı görünürlüğü (OR regresyonu), karar/not yetkileri, özel notların admin'e kapalı olması
- `tests/unit/dates.test.ts`: form tarih dönüşümleri (`zonedToUtc`, gün sonu, form değerleri)

### Bilinen sınırlamalar

- Teslim tarihi yaklaşan görev ve toplantı hatırlatma bildirimleri zamanlanmış iş gerektirir (Aşama 7).
- Görev listesi tek seferde en fazla 500 görev getirir; sayfalama Aşama 7'de.
- Kanban'da aynı anda iki kişi aynı sütunu sıralarsa son yazan kazanır (gerçek zamanlı senkronizasyon yok).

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
- Görev atama bildirimi Aşama 3'te eklendi; teslim tarihi ve toplantı hatırlatmaları Aşama 7'de.
- Dashboard satırlarının detay sayfalarına bağlanması Aşama 3'te tamamlandı.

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

## Sıradaki: Aşama 5 — Şirket yönetimi

- Admin paneli: şirket ayarları, ekip yönetimi (ekip oluşturma, lider atama)
- Çalışan yönetimi ve rol/yetki ekranları (mevcut çalışanlar sayfasının genişletilmesi)
- Çalışan ve şirket geneli raporlar (yetkiye göre, özel veriler hariç)

## Dış bağlantılar / API anahtarları

| Gereksinim | Ne zaman | Durum |
| --- | --- | --- |
| `OPENAI_API_KEY` | Aşama 4 (kod hazır) | Bekleniyor — canlı test için gerekli |
| `GEMINI_API_KEY` | Aşama 4 (kod hazır) | Bekleniyor — canlı test için gerekli |
| Production PostgreSQL (`DATABASE_URL`) | Yayına alma | Gerekmiyor (yerel sunucu kullanılıyor) |

Yapay zekâ entegrasyonu yazıldı ancak gerçek API anahtarı olmadığı için canlı olarak test edilmedi.
