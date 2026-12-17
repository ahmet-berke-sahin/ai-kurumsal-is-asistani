# Uygulama Durumu

Son güncelleme: 18 Aralık 2026 (Aşama 8 — herkese açık demo) · Geçici ürün adı: **Project AI Assistant**

| Aşama | Kapsam | Durum |
| --- | --- | --- |
| 1 | Temel altyapı | ✅ Tamamlandı |
| 2 | Profesyonel arayüz (sidebar, dashboard, ayarlar) | ✅ Tamamlandı |
| 3 | İş yönetimi (iş kayıtları, görevler, projeler, toplantılar, notlar) | ✅ Tamamlandı |
| 4 | Yapay zekâ (OpenAI + Gemini, analiz, asistan, raporlama) | ✅ Tamamlandı (Gemini canlı test edildi; OpenAI edilmedi) |
| 5 | Şirket yönetimi (admin paneli, ekipler, roller, şirket raporları) | ✅ Tamamlandı |
| 6 | AI maliyet yönetimi (kullanım, bütçe, fiyatlar, uyarılar) | ✅ Tamamlandı |
| 7 | Son dokunuşlar (PDF, hatırlatmalar, filtreler, güvenlik, production) | ✅ Tamamlandı |
| 8 | Herkese açık demo (demo girişi, korumalar, gece sıfırlaması, Vercel yapılandırması) | ✅ Tamamlandı, yayında: https://ai-kurumsal-is-asistani.vercel.app |

---

## Aşama 8 — Herkese açık demo ✅

Amaç: CV'yi inceleyen kişinin kayıt olmadan uygulamayı gezip deneyebilmesi; paylaşılan demo hesaplarının kalıcı zarar görmemesi.

### Tamamlananlar

**Demo girişi**
- Giriş sayfasında "Demoyu hemen deneyin" kartı: Yönetici (Admin), Ekip Yöneticisi, Çalışan; her rolün neyi gösterdiği yazar
- `POST /api/demo/sign-in`: sunucu tarafında giriş, parola tarayıcıya gitmez; IP başına dakikada 10 istek; geçersiz rol 422; demo modu kapalıyken 404
- Demo modunda "Kayıt olun" bağlantısı gizli, `/kayit` "Demo ortamında kayıt kapalı" sayfası gösterir, Better Auth'ta `disableSignUp`
- Uygulama kabuğunda demo şeridi: verilerin her gece sıfırlandığı ve gerçek kişisel bilgi girilmemesi gerektiği

**Korumalar** (`DEMO_MODE=true` ve `isDemo` kayıtlar)
- Hesap: ad/unvan, profil fotoğrafı, parola, oturum kapatma, yeni şirket oluşturma
- Şirket: ad/ayarlar, logo, üye rolü/durumu/unvanı, davet, AI bütçesi ve model fiyatları
- Arayüzde ilgili formlar kilitli (`DemoLock`) ve nedeni yazılı; çalışan işlem menüleri ve fiyat düğmeleri gizli
- Uygulamanın kullanmadığı Better Auth uçları (`/update-user`, `/change-password`, `/revoke-*`, `/delete-user`, parola sıfırlama…) her zaman HTTP'ye kapalı (404): servis kontrollerini ve denetim kaydını atlatamazlar

**Gece sıfırlaması**
- `GET/POST /api/cron/demo-reset` (`CRON_SECRET`, demo modu dışında 503): demo şirketi tek transaction'da baştan kurulur (~1 sn)
- Kullanıcılar korunur, profilleri varsayılana döner; açık oturumlar geçerli kalır; gerçek şirketler etkilenmez
- Seed tarihlerinin modül yüklendiği güne sabitlenmesi hatası düzeltildi (artık her çalıştırmada `now`)
- Demo şirketine sıkı AI limitleri: hesap başına günde 25 istek, 60.000 token

**Yayına alma**
- `vercel.json`: derlemede `prisma migrate deploy`, `fra1` bölgesi, zamanlanmış görevler (sıfırlama 03:00 TSİ, hatırlatmalar 07:00 TSİ)
- `prisma.config.ts`: migration'lar için `DIRECT_URL` (Neon)
- `.env.example`: `DEMO_MODE`, `DIRECT_URL`; [DEPLOYMENT.md](DEPLOYMENT.md): GitHub, Neon, Vercel adım adım rehber
- Mobilde taşan iki düzen düzeltildi (kilitli form kapsayıcısı, oturum listesindeki uzun IPv6 adresi)
- Yerel veritabanı betiği düzgün kapanmamış sunucunun kurtarmasını bekler (20 sn → 3 dk)

### Doğrulama
- `tsc`, ESLint: temiz · Testler: **204/204** (21 dosya; `demo.test.ts`: 12 test, `auth-secret.test.ts`: 2 test)
- `DEMO_MODE=true` ile production derlemesi ve `next start`:
  - sıfırlama ucu: yanlış anahtar 401, doğru anahtar 200 (4 proje, 23 görev, 15 iş kaydı, 6 toplantı)
  - HTTP kayıt 400, `/api/auth/update-user` ve `/api/auth/change-password` 404
  - tarayıcıda üç rolle tek tıkla giriş; parola/profil 403, davet `DEMO_RESTRICTED`; görev oluşturma serbest (201)
  - kilitli sayfalar (profil, güvenlik, şirket ayarları, çalışanlar, yapay zekâ, başlangıç) 375 px genişlikte taşmasız

### Son tarama (yayın öncesi kontrol)
- `npm audit` 3 yüksek uyarı → **0**: `effect` paketi `overrides` ile düzeltilmiş 3.22.6 sürümüne yükseltildi (Prisma 7 korunarak); şema doğrulama, migration durumu, istemci üretimi, testler ve derleme yeniden doğrulandı
- Demo sıfırlaması her gece eski denetim kayıtlarını sahipsiz (`companyId = null`) bırakıyordu (ilişki `onDelete: SetNull`) → sıfırlama önce demo şirketinin kayıtlarını ve eskiden kalan sahipsiz demo kayıtlarını siler
- Denetim kaydı ekranı demoda hep boştu → seed, uygulamanın gerçek biçimiyle 15 kayıtlık geçmiş tarihli yönetim geçmişi yazar (kuruluş, davetler, ekip, unvan, AI limitleri, şirket bilgisi)
- Örnek toplantı, teslim ve iş kayıtları hafta sonuna düşebiliyordu → gün farkları iş günü olarak sayılır (bugün hariç)
- Toplantı detayında "Cumartesi ,10:00" yazım hatası (flex boşluğu) düzeltildi
- Production'da eksik/kısa/örnek değerli `BETTER_AUTH_SECRET` ile uygulama artık açılmaz (`lib/auth/secret.ts`)
- README: özellik listesi, teknoloji tablosu, proje yapısı ve güvenlik notları güncellendi
- Üç rolle tüm sayfalar masaüstü ve 375 px'te gezildi: hata ekranı ve yatay taşma yok; yetkisiz sayfalar yönlendiriyor, başkasının raporu 404

### Canlı yayın (18 Aralık 2026)
- Adres: https://ai-kurumsal-is-asistani.vercel.app · Vercel Hobby (fra1) + Neon ücretsiz plan (Frankfurt, Postgres 17)
- Derlemede `prisma migrate deploy` Neon'a tüm migration'ları uyguladı; ilk sıfırlama elle tetiklendi (4 proje, 23 görev, 15 iş kaydı, 6 toplantı)
- Üç rolle giriş çalışıyor; yöneticide 20 sayfanın hepsi açılıyor, diğer roller yetkisiz şirket sayfalarından yönlendiriliyor ve yanıtlarda yönetici verisi yok
- Demo kilitleri canlıda: davet `DEMO_RESTRICTED`, kayıt `EMAIL_PASSWORD_SIGN_UP_DISABLED`, parola değiştirme 404; CSP iframe'i engelliyor
- Gemini canlı yanıt verdi; o gün sağlayıcı yavaştı (yerelden de 48 sn ve zaman aşımları), uygulama yeniden deneyerek 50–85 sn'de sonuç gösterdi
- Gizli değerler (veritabanı adresleri, anahtarlar) Vercel'e kullanıcı tarafından girildi; depoda yer almaz

### Bilinen sınırlamalar
- Zamanlanmış görevlerin (gece sıfırlaması, hatırlatmalar) Vercel'deki ilk otomatik çalışması henüz gözlenmedi
- Gemini yavaşladığında AI yanıtı bir dakikayı geçebilir (45 sn zaman aşımı × en fazla 3 deneme)
- Hız sınırları süreç belleğinde: Vercel'de örnek başına uygulanır (AI günlük limitleri veritabanında, kesin)
- Ücretsiz Gemini kotası tüm ziyaretçilerce paylaşılır; dolarsa AI özellikleri ertesi güne kadar hata verir

---

## Aşama 7 — Son dokunuşlar ✅

### Tamamlananlar

**PDF dışa aktarma** — rapor sayfasında "PDF indir" (`GET /api/reports/[id]/pdf`)
- Sunucuda gerçek PDF (pdfkit). Standart PDF yazı tiplerinde ş/ğ/ı/İ olmadığı için Geist yazı tipi gömülür (`assets/fonts`, SIL OFL 1.1; production çıktısına `outputFileTracingIncludes` ile dahil)
- Web sayfasıyla aynı içerik ve görünürlük kuralı: yalnızca raporun sahibi indirir; şirket raporlarında iş kaydı içeriği yerine yalnızca adet
- AI yorumu ayrı ve "AI tarafından yazıldı" etiketli bölümde; gerçek veriler (göstergeler, proje ilerlemesi, günlük/proje/kişi tabloları, görev, iş kaydı ve toplantı listeleri) ayrı bölümde. Tablolar sayfa geçişinde başlığı tekrarlar; altbilgide şirket, tarih ve "Sayfa x / y"
- Dosya adı: Türkçe başlık (`filename*`) + ASCII yedek (`haftalik-calisma-raporu-2026-12-11.pdf`); `Cache-Control: private, no-store`; kişi başı dakikada 30 istek

**Zamanlanmış hatırlatmalar** (`services/reminder.service.ts`)
- Teslimi bugün/yarın olan görev ("Teslim tarihi yaklaşıyor"), teslimi geçmiş görev (son 30 gün, "Geciken görev"), 24 saat içinde başlayacak toplantı (düzenleyen + katılımcılar)
- Tekrar yok: her bildirim benzersiz bir anahtar taşır (`Notification.dedupeKey`, kullanıcı başına benzersiz indeks). Teslim tarihi değişirse yeni hatırlatma gider
- Yalnızca aktif üyelere, açık ve atanmış görevler için; silinmiş görev/proje atlanır; bildirim tercihlerine uyar
- İki tetikleyici: (1) `GET|POST /api/cron/reminders` — `Authorization: Bearer CRON_SECRET`, tüm şirketler; gizli değer yoksa uç kapalı (503), yanlışsa 401; (2) kullanıcı uygulamayı açtığında yalnızca kendi hatırlatmaları (kişi başı en fazla 10 dakikada bir; zamanlayıcı olmayan ortamda da çalışır)
- Demo seed'deki sabit hatırlatma bildirimleri kaldırıldı; artık gerçek görev/toplantı verisinden üretiliyor

**Gelişmiş filtreler ve sayfalama**
- Görevler: teslim tarihi filtresi (gecikenler, bugün, 7 gün içinde, tarihsiz), sıralama (teslim tarihi, öncelik, son güncellenen, en yeni), "Filtreleri temizle". Liste görünümü sunucuda sıralanır ve 25'erli sayfalanır (önceki 500 görev sınırı kalktı). Kanban tek seferde en fazla 500 görev gösterir; sınıra ulaşılırsa uyarı çıkar
- İş kayıtları: kategori filtresi, 20'şerli sayfalama (önceki 200 kayıt sınırı kalktı)
- Sayfa numarası URL'de (`?sayfa=`): geri tuşu ve paylaşılan bağlantı çalışır; filtre değişince ilk sayfaya dönülür; aralık dışı sayfa son sayfaya çekilir
- `GET /api/tasks` ve `GET /api/work-logs` artık sayfalı yanıt döner: `{ items, total, page, pageCount, pageSize }`

**Güvenlik ve dayanıklılık**
- İçerik güvenliği politikası (CSP): dış kaynaklı betik/stil/çerçeve, `<base>` ve form hedefi değiştirme ve eklenti nesneleri engellenir. Nonce kullanılmadı (Cache Components'in statik kabuğunu korumak için; Next.js rehberindeki "nonce'suz" yaklaşım)
- `app/error.tsx` (giriş/kayıt/davet sayfaları) ve `app/global-error.tsx` (kök düzen) eklendi; hata ekranı sayfa verisini yeniden çekerek tekrar dener ve yalnızca hata kodunu gösterir
- Yeni indeksler: `tasks(dueDate)`, `meetings(startsAt)` — zamanlayıcının şirketler arası taraması için

**Bulunan ve düzeltilen hatalar**
- PDF başlığında "TEKNOLOJI" (İngilizce büyük harf) → Türkçe büyük harf dönüşümü
- Toplantı hatırlatmasında "14:00'da" ek hatası → eksiz "Başlangıç: yarın, saat 14:00"
- PDF ASCII dosya adı 40 karakterde kesilip "2026"yı "202" yapıyordu → kelime sınırında kısaltma, dönem yerine başlangıç tarihi
- Rapor sayfasında "Gerçek veriler" başlığı dar ekranda iki satıra bölünüyordu → düzeltildi

### Doğrulama

| Kontrol | Sonuç |
| --- | --- |
| `npm run typecheck` | ✅ Hatasız |
| `npm run lint` | ✅ Hatasız |
| `npm test` | ✅ 190/190 test geçti (19 dosya) |
| `npm run build` + `npm run start` (production) | ✅ Başarılı; güvenlik başlıkları (CSP, HSTS, X-Frame-Options) yanıtlarda; zamanlayıcı ucu CRON_SECRET olmadan 503 |
| Production PDF | ✅ 4 sayfa, 2 gömülü yazı tipi (production çıktısında yazı tipleri bulundu), doğru başlıklar; "PDF indir" düğmesi Türkçe adlı dosyayı indiriyor |
| Tarayıcı — Çalışan (burak) | ✅ Uygulamayı açınca "Geciken görev" hatırlatması zile düştü; teslim/sıralama filtreleri; 30 deneme göreviyle 2 sayfa ("26–37 / 37 görev"); iş kaydı kategori filtresi; PDF indirme |
| Tarayıcı — Ekip Yöneticisi (mert) | ✅ Kendi geciken görev hatırlatması; "Sorumlu" filtresi; gecikenler filtresi liste ve kanbanda; başkasının raporunun PDF'i 404 |
| Tarayıcı — Admin (selin) | ✅ Kendi hatırlatması; şirket, AI kullanım, ayarlar ve asistan sayfalarında CSP ihlali yok |
| Mobil (375 px) | ✅ Görevler (filtreler + sayfalama), iş kayıtları ve rapor sayfası; yatay taşma yok |

Tarayıcı denemesindeki geçici görevler ve raporlar demo seed yeniden çalıştırılarak temizlendi.

Yeni testler: `tests/integration/report-pdf.test.ts` (PDF geçerliliği, gömülü yazı tipi, yalnızca sahip, çok sayfa, markdown dönüşümü, dosya adı), `tests/integration/reminders.test.ts` (yaklaşan/geciken/toplantı, tekrar yok, tarih değişince yeni hatırlatma, devre dışı üye, tercih, silinmiş proje, kullanıcı kapsamı ve 10 dakika sınırı, şirket izolasyonu, zamanlayıcı kimlik kontrolü), `tests/integration/list-filters.test.ts` (teslim filtreleri, sıralamalar, birleşik filtreler ve görünürlük, sayfalama, sorgu şemaları, iş kaydı kategori ve sayfalaması).

### Bilinen sınırlamalar

- Hatırlatmalar yalnızca uygulama içi (e-posta/push yok). Production'da `CRON_SECRET` tanımlanıp bir zamanlayıcı ayarlanmazsa hatırlatmalar yalnızca kullanıcı uygulamayı açtığında üretilir.
- 10 dakikalık kişisel hatırlatma sınırı ve API hız sınırı bellek içinde; çoklu sunucuda Redis'e taşınmalı.
- CSP `'unsafe-inline'` betiklere izin verir (nonce'suz yaklaşımın bedeli). Daha sıkı politika için nonce (sayfalar dinamikleşir) veya deneysel SRI gerekir.
- `npm audit`: temiz (0 zafiyet). Ayrıntı Aşama 8 → Son tarama.
- Grafikler (Recharts) yalnızca kullanıldıkları dört sayfanın paketine girer; ilk boyamada boşluk olmaması için sunucuda çizilmeye devam eder (tembel yükleme yapılmadı).

---

## Aşama 6 — AI maliyet yönetimi ✅

### Tamamlananlar

**Şirket → Yapay zekâ** — `/sirket/yapay-zeka` (yalnızca admin; `ai:usage-read`)
- Ay seçimi (son 6 ay, URL'de `?ay=YYYY-MM`)
- Göstergeler: sağlayıcı isteği, tahmini maliyet, token (girdi/çıktı), önbellekten dönen, hata (oran + yeniden denenen), engellenen
- Bütçe çubuğu (eşikte sarı, dolunca kırmızı), ortalama yanıt süresi, günlük istek + maliyet grafiği
- Özelliğe, modele ve çalışana göre tablolar (yalnızca sayılar; soru/cevap içeriği hiç kaydedilmez)
- Hatalar ve engellemeler: Türkçe hata türleri ve açıklamaları (kota, anahtar, yoğunluk, zaman aşımı, limit…), son 10 kayıt, deneme sayısı
- Uyarılar: "AI kapalı", "Aylık bütçe doldu", "Fiyatı tanımlı olmayan kullanım var" (bu istekler bütçeye sayılmadığı açıkça yazar)
- **Model fiyatları:** kullanılan modeller, geçerli fiyat ve kaynağı (şirket fiyatı / sistem varsayılanı), şirket fiyat geçmişi. Admin fiyat ekler/günceller
- **Bütçe ve limitler formu:** AI açık/kapalı, aylık bütçe (USD), uyarı eşiği (%), kişi başı günlük istek ve token limiti
- Şirket genel bakışındaki AI kartından bağlantı; şirket alt menüsünde "Yapay zekâ"

**Ayarlar → Yapay zekâ kullanımım** — `/ayarlar/yapay-zeka` (herkes)
- Bugünkü istek/token kullanımı ve limitleri (ilerleme çubuklarıyla), bu ayki kullanım özelliklere göre

**Maliyet hesabı**
- Şirkete özel model fiyatı (`AIModelPrice.companyId`). Bir isteğin tarihi için önce o tarihte geçerli şirket fiyatı, yoksa sistem varsayılanı kullanılır
- Fiyat girilince geçerlilik tarihinden (bir sonraki şirket fiyatına kadar) itibaren kayıtların tahmini maliyeti **yeniden hesaplanır**; önbellek, engellenen kayıtlar ve başka şirketler etkilenmez. Gelecek tarih reddedilir
- Demo sağlayıcının maliyeti 0 olarak kaydedilir (fiyatsız sayılmaz)
- Fiyat uydurulmadı: `gemini-3.5-flash` için sistem varsayılanı yok; yönetici sağlayıcının fiyat sayfasındaki değeri girer

**Bütçe uyarıları** (uygulama içi bildirim, aktif adminlere; "AI bütçesi" bildirim tercihine uyar)
- Eşik aşılınca "Yapay zekâ bütçesi: %X kullanıldı", bütçe dolunca "Yapay zekâ aylık bütçesi doldu"; her biri ayda bir kez (veritabanında koşullu güncellemeyle, aynı anda iki istek gelse de tek bildirim)
- Doğrudan bütçe aşılırsa yalnızca "doldu" uyarısı gider. Bütçe veya eşik değişirse bu ayın uyarıları yeni değerlere göre tekrar değerlendirilir
- Kontrol, maliyetli her istekten sonra, bütçe engelinde, fiyat girildiğinde ve bütçe değiştiğinde yapılır

**Hata/yeniden deneme kaydı:** `AIUsageLog.attempts` — geçici hatalarda (429, 5xx, zaman aşımı) en fazla 3 deneme; kota/anahtar/geçersiz istek hataları tekrar denenmez.

**Denetim kaydı:** yeni "Yapay zekâ" kategorisi — bütçe/limit değişiklikleri (önceki → sonraki) ve fiyat tanımlama (kaç kaydın yeniden hesaplandığıyla).

**API:** `GET /api/ai/usage?ay=`, `GET /api/ai/usage/me`, `PATCH /api/ai/budget`, `GET/POST /api/ai/prices` (ayrıntı: ARCHITECTURE.md).

**Bulunan ve düzeltilen hatalar (tarayıcı denemesinde)**
- Demo sağlayıcının istekleri "fiyatı tanımlı olmayan kullanım" uyarısına giriyordu → demo maliyeti 0 kaydediliyor ve rapordan hariç tutuluyor
- Türkçe ek hatası: "%82'i kullanıldı" (doğrusu %82'si; ek sayıya göre değişir) → ek gerektirmeyen "bütçesi: %82 kullanıldı" biçimi
- Ondalıklar noktalıydı (%0.0, $0.5, 6.3 sn, grafik ekseni, denetim açıklaması) → Türkçe biçim (virgül)
- Dar ekranda ay seçimi ve gösterge açıklamaları sıkışıyor/kesiliyordu → düzen düzeltildi

### Doğrulama

| Kontrol | Sonuç |
| --- | --- |
| `npm run typecheck` | ✅ Hatasız |
| `npm run lint` | ✅ Hatasız |
| `npm run build` | ✅ Başarılı |
| `npm test` | ✅ 168/168 test geçti (16 dosya) |
| Tarayıcı — Admin (selin) | ✅ Kullanım sayfası; boş fiyat formu reddi; Türkçe virgüllü fiyat (0,50) kaydı → bu ayın 6 Gemini kaydı yeniden hesaplandı, uyarı kalktı, maliyet elle hesapla aynı (0,00717 USD); 1.000 USD üstü fiyat reddi (422); 1 USD altı bütçe reddi; bütçe kaydı; eşik bildirimi (%91) ve "bütçe doldu" bildirimi tek sefer; bütçe dolunca istek 429 ile engellendi ve sayfada kırmızı uyarı; bildirime tıklayınca kullanım sayfası; denetim kaydında "Yapay zekâ" kategorisi |
| Tarayıcı — Ekip Yöneticisi (mert) | ✅ Sayfa ana sayfaya yönlendiriyor, menüde yok; 4 yönetim API'si 403; kişisel kullanım sayfası çalışıyor |
| Tarayıcı — Çalışan (burak) | ✅ Aynı şekilde erişim yok (403 / yönlendirme); kişisel sayfa kendi 11 isteğini gösteriyor |
| Mobil (375 px) | ✅ Yatay taşma yok; tablolar kendi içinde kayıyor |
| Gerçek Gemini | ✅ Yeni fiyatla otomatik maliyet: 304 + 130 token → 0,000542 USD (elle hesapla aynı), 1 deneme. Not: bu istek Google tarafında 32 sn sürdü (önceki gün 1,6 sn) |

Tarayıcı denemesindeki geçici değerler geri alındı (fiyat 0,50 / 3,00, bütçe 50 USD) ve deneme bildirimleri silindi. **0,50 / 3,00 USD deneme fiyatıdır, Gemini'nin gerçek fiyatı olarak doğrulanmadı**; denetim kaydında deneme işlemleri duruyor (kayıtlar değiştirilemez).

Yeni testler: `tests/unit/validation.test.ts` (bütçe, fiyat ve ay şemaları) ve `tests/integration/ai-cost.test.ts` (21 senaryo): deneme sayısı, şirket/sistem fiyatı önceliği, yeniden hesaplama aralığı, gelecek tarih, yetkiler, bütçe uyarılarının ayda bir gitmesi ve bildirim tercihi, bütçe/limit ayarları ve denetim kaydı, kullanım raporu toplamları ve kişisel kullanım.

### Bilinen sınırlamalar

- Maliyetler tahmindir; sağlayıcının gerçek faturasıyla otomatik karşılaştırma yok.
- Bildirimler yalnızca uygulama içi (e-posta gönderimi yok).
- Kullanım grafiği ve tablolar tek ay gösterir; AI kullanım raporunun dışa aktarması yok (Aşama 7'de PDF yalnızca çalışma raporları için eklendi).
- Fiyat silme yok; yanlış fiyat aynı gün için yeniden girilerek düzeltilir.

---

## Canlı AI denemesi (Gemini) — 16 Aralık 2026

Kullanıcı kendi Gemini anahtarını `.env` dosyasına ekledi (anahtar sohbette paylaşılmadı, git'e gönderilmez). Çalışan rolüyle (burak) beş AI özelliği gerçek Gemini ile denendi:

| Özellik | Sonuç | Süre |
| --- | --- | --- |
| İş kaydı analizi | ✅ Proje eşleşti, "yarın" doğru tarihe çevrildi, tamamlanan/bekleyen işler ve görev önerileri ayrıldı | ~4 sn |
| AI asistanı | ✅ Kayıtlara dayalı cevap, doğru kaynak bağlantıları, markdown başlık/liste | ~6 sn |
| Rapor yorumu | ✅ Rapordaki sayılarla tutarlı yorum | ~6 sn |
| Toplantı özeti | ✅ Notu olmayan toplantıda karar/görev uydurmadı | ~7 sn |
| Günlük değerlendirme | ✅ Geciken görevi doğru belirtti | ~2 sn |

**Canlı denemenin ortaya çıkardığı ve düzeltilen sorunlar** (demo sağlayıcıda görülmüyordu):
- **Model kapatılmış:** `gemini-2.0-flash` artık sunulmuyor (404). Varsayılan model `gemini-3.5-flash` yapıldı (`.env.example`, kod, README).
- **Kaynak biçimi:** Model birden çok kaynağı `[K6, K8]` biçiminde yazınca cevapta ham metin kalıyordu. `services/ai/citations.ts` gruplu referansları `[K6][K8]` biçimine çevirir ve uydurma referansları metinden siler; arayüz eski mesajlardaki bu biçimi de tanır.
- **İngilizce durum kodları:** Modele görev durumu/önceliği `IN_PROGRESS`, `HIGH` gibi kodlarla gidiyordu ve cevaba sızıyordu. Artık Türkçe etiketlerle gider ("Devam Ediyor", "Yüksek", tür: "Görev").
- **Yavaşlık ve eksik maliyet:** İlk asistan cevabı 52 sn sürdü; modelin "düşünme" tokenleri (~1100) hem gecikmeye hem ücrete ekleniyordu ve maliyet hesabında sayılmıyordu. `thinkingLevel: "low"` varsayılan yapıldı (`GEMINI_THINKING_LEVEL`), düşünme tokenleri çıktı tokenlerine eklendi. Aynı soru tipi ~6 sn'ye indi.
- **Testlerin gerçek API'ye gitme riski:** Testler `.env` dosyasını okuduğu için gerçek anahtara erişebiliyordu. Test ortamında AI anahtarları artık her zaman silinir (anahtarsız da 144/144 test geçiyor).
- Yöneticiye gösterilen "yapılandırılmadı" uyarısı artık yalnızca seçili sağlayıcının anahtarını ister ("OpenAI veya Gemini" yerine).

Yeni testler: `tests/unit/gemini-provider.test.ts` (istek biçimi, anahtarın URL'de olmaması, düşünme tokenlerinin sayılması, 503 sınıflandırması), kaynak referansı birim testleri, asistan entegrasyon testi (gruplu referans + Türkçe durumlar).

**Bilinen durumlar**
- `gemini-3.5-flash` için sistem varsayılan fiyatı yok; fiyat uydurulmadı. Aşama 6'dan itibaren yönetici fiyatı `/sirket/yapay-zeka` ekranından girer ve geçmiş kayıtlar yeniden hesaplanır.
- Google tarafında yoğunluk olduğunda (503) bazı modeller yanıt vermiyor veya çok yavaşlıyor; uygulama yeniden dener ve sonunda anlaşılır bir hata gösterir.
- OpenAI canlı test edilmedi; `gpt-4o-mini` modelinin hâlâ sunulduğu doğrulanmadı.

---

## Aşama 5 — Şirket yönetimi ✅

### Tamamlananlar

**Şirket bölümü** — `/sirket` (rol filtreli alt menü)
- **Genel bakış** (yalnızca admin): aktif/devre dışı çalışan, bekleyen davet, ekip, proje, açık/geciken/atanmamış görev; son 14 gün etkinlik grafiği; rol ve proje dağılımı; bu ayın AI istek sayısı ve tahmini maliyeti ("gerçek fatura değildir" notuyla); son yönetim işlemleri
- **Çalışanlar**: ad/e-posta araması, rol ve durum filtresi (URL'de: `?ara&rol&durum`), unvan, ekip rozetleri (lider tacı). Admin unvan düzenler, rol değiştirir, hesabı devre dışı bırakır; kendi rolünü/durumunu değiştiremez
- **Ekipler**: admin ekip oluşturur/düzenler/siler, çalışan ekler/çıkarır, lider atar. Ekip yöneticisi yalnızca lideri olduğu ekipleri salt okunur görür. Her üye için açık, geciken ve son 7 günde tamamlanan görev sayısı
- **Roller ve izinler**: rol kartları, Türkçe izin matrisi, gizlilik kuralları
- **Denetim kaydı** (yalnızca admin): kategori filtresi (şirket, çalışanlar, davetler, ekipler), sayfalama, Türkçe açıklama, IP
- **Şirket ayarları** (yalnızca admin): ad, açıklama, logo (PNG/JPEG/WebP, kırpılmadan 128 px kareye sığdırılır, en fazla 100 KB). Logo şirket değiştiricide görünür

**Kurallar**
- Ekip lideri yalnızca Ekip Yöneticisi veya Admin olabilir; bir kişi Çalışan rolüne düşürülünce liderliği kalkar
- Devre dışı çalışan ekibe eklenemez; aynı ad iki kez kullanılamaz (Türkçe büyük/küçük harf duyarsız)
- Ekip silinince kalıcı olarak silinir; projeleri silinmez, yalnızca ekip bağlantısı kalkar (denetim kaydında kaç projenin etkilendiği yazar)
- Tüm yönetim işlemleri denetim kaydına yazılır (önceki/sonraki değerlerle)

**Yeni rapor türleri** — `/raporlar`
- **Çalışan raporu**: admin herkes için, ekip yöneticisi yalnızca kendi ekip üyeleri için
- **Ekip raporu**: admin tüm ekipler, ekip yöneticisi yalnızca lideri olduğu ekipler
- **Şirket genel raporu**: yalnızca admin
- Gizlilik: bu raporlarda başkalarının iş kayıtları **yalnızca adet** olarak sayılır (başlık/içerik yok); özel notlar hiçbir raporda yer almaz. AI yorumuna da yalnızca sayılar gider ve "kişilik/performans yargısı uydurma" kuralı eklendi
- Çalışan bazlı tablo (tamamlanan, açık, iş kaydı sayısı); görev ve toplantılar yine görünürlük kurallarıyla sınırlı

**Diğer**
- Proje formunda ekip seçimi; proje detayında ekip adı
- Menüde Şirket Yönetimi etkinleştirildi, "Ekipler" eklendi

**Bulunan ve düzeltilen hatalar**
- **Türkçe arama:** yerel PostgreSQL `C` yerel ayarında `ILIKE` Türkçe harfleri (ç/Ç, ü/Ü, i/İ…) eşleştirmiyordu; "çelik" araması "Çelik"i bulmuyordu ve "ürün ekibi" adı mevcut "Ürün Ekibi" ile çakışma olarak algılanmıyordu. Aşama 3–4'teki 5 arama noktasını da etkiliyordu (çalışanlar, notlar, görevler, iş kayıtları, AI bağlamı). `lib/search.ts` ile Türkçe büyük/küçük harf varyantları aranacak şekilde düzeltildi; testlerle korunuyor
- **Hydration uyarısı (Aşama 2–4 kodu):** "3 dakika önce" gibi göreli zamanlar sunucuda ve tarayıcıda farklı dakikaya denk gelince React hata veriyordu (tarayıcı konsolunda AI asistanı sohbet listesinde görüldü). Ortak `RelativeTime` bileşeni eklendi (6 yerde kullanılıyor): hydration farkını bastırır, tarayıcı saatiyle yeniden çizer, dakikada bir güncellenir; tarih biçimi Europe/Istanbul'a sabitlendi
- **Mobil düzen:** şirket genel bakış sayfası 375 px genişlikte yatay taşıyordu (ızgara sütunu kısaltılmış metnin tam genişliğine uzuyordu); ekip kartında açıklama dar sütuna sıkışıyordu. İkisi de düzeltildi
- Silme onay penceresinde başarısız işlem işlenmemiş promise hatası bırakıyordu; yakalandı

### Doğrulama

| Kontrol | Sonuç |
| --- | --- |
| `npm run typecheck` | ✅ Hatasız |
| `npm run lint` | ✅ Hatasız |
| `npm run build` | ✅ Başarılı |
| `npm test` | ✅ 137/137 test geçti (14 dosya; canlı AI düzeltmeleriyle 144/144, 15 dosya) |
| Tarayıcı — Admin (selin) | ✅ Genel bakış, ekip oluşturma (Türkçe yinelenen ad reddi), çalışan ekleme (Çalışan rolünde liderlik kutusu kapalı), ekip silme, denetim kaydında üç işlem, logo yükleme/kaldırma ve değiştiricide görünme, boş şirket adı reddi, rol filtresi, unvan düzenleme, kendi rolünü değiştirme reddi (403), şirket raporu (çalışan bazlı sayılar toplamla tutarlı, iş kaydı içeriği yok) |
| Tarayıcı — Ekip Yöneticisi (mert) | ✅ Alt menüde Genel bakış/Denetim/Ayarlar yok; Ekipler'de yalnızca Ürün Ekibi, düzenleme düğmesi yok; ekip raporu ve Burak için çalışan raporu oluşturuldu; admin için çalışan raporu 404, şirket raporu 403 |
| Tarayıcı — Çalışan (burak) | ✅ Menüde yalnızca Çalışanlar; `/sirket` ana sayfaya yönlendiriyor; Türkçe arama ("çelik" → Zeynep Çelik); rapor türlerinde yalnızca 6 kişisel tür; ekip oluşturma, denetim kaydı ve şirket güncelleme API'leri 403 |
| Mobil (375 px) | ✅ Şirket sayfalarında ve şirket raporunda yatay taşma yok (düzeltmelerden sonra) |
| AI yapılandırılmamış uyarısı | ✅ Admin'e .env talimatı, ekip yöneticisine "yöneticinizle iletişime geçin" |
| Gerçek OpenAI / Gemini | Aşama 5 sırasında: ⚠️ test edilmemişti. Sonradan Gemini canlı test edildi (aşağıdaki "Canlı AI denemesi" bölümü) |

Yeni testler:
- `tests/integration/admin.test.ts` (16 senaryo): ekip yetkileri ve kuralları, şirket ayarları ve unvan, denetim kaydı, genel bakış, çalışan/ekip/şirket raporu yetkileri ve gizlilik (iş kaydı içeriği ve özel notlar sızmaz), kişisel raporun değişmediği, Türkçe arama
- `tests/unit/validation.test.ts`: Türkçe harf varyantları ve Aşama 5 şemaları

### Bilinen sınırlamalar

- Ekip silme kalıcıdır (geri alma yok); onay penceresi bunu açıkça yazar.
- Logo veritabanında data URL olarak saklanır (100 KB sınırı); dosya depolama servisi yok.
- Denetim kaydında oturum açma/kapama işlemleri yer almaz (şirkete bağlı değiller).
- Türkçe arama varyantlarla yapılır; karışık harfli aramalarda (ör. "çElİk") tüm biçimler yakalanmayabilir. Production'da `tr-TR` collation'lı veritabanı önerilir.
- Tarayıcı denemesinde oluşturulan birkaç rapor (ekip, çalışan, şirket) yerel demo veritabanında duruyor; `npm run db:seed` ile sıfırlanabilir.

---

## Aşama 4 — Yapay zekâ ✅

> **Güncelleme (16 Aralık 2026):** Gemini gerçek anahtarla canlı test edildi (bkz. "Canlı AI denemesi"). OpenAI adaptörü hâlâ canlı test edilmedi.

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
| Gerçek OpenAI / Gemini | O tarihte ⚠️ test edilmemişti; Gemini sonradan canlı test edildi |

Yeni test dosyaları:
- `tests/integration/ai.test.ts` (19 senaryo): yapılandırılmamış sağlayıcı, AI kapalı, günlük limit, aylık bütçe, maliyet hesabı, yeniden deneme, kota hatası, geçersiz JSON, önbellek, proje eşleştirme, çıktı kırpma, onaylı görev oluşturma, asistan bağlam izolasyonu (başkasının iş kaydı/özel notu/toplantısı girmez), uydurma kaynak filtresi, rapor gizliliği
- `tests/unit/ai.test.ts` (12 senaryo): Türkçe tarih aralıkları, retry/jitter/Retry-After, HTTP hata sınıflandırması, çıktı şemaları, rapor isteği doğrulaması

### Bilinen sınırlamalar

- OpenAI canlı test edilmedi; demo sağlayıcı gerçek dil anlama yapmaz (basit kurallar).
- Asistan bağlam seçimi anahtar kelime ve kurallara dayanır (vektör arama yok); çok genel sorularda ilgili kayıt kaçabilir.
- Cevaplar akış (streaming) olmadan tek seferde gelir.
- Bütçe uyarı bildirimi ve kullanım/maliyet ekranları Aşama 6'da; PDF dışa aktarma Aşama 7'de. (Çalışan, ekip ve şirket raporları Aşama 5'te eklendi.)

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

## Dış bağlantılar / API anahtarları

| Gereksinim | Ne zaman | Durum |
| --- | --- | --- |
| `OPENAI_API_KEY` | Aşama 4 (kod hazır) | Yok — OpenAI canlı test edilmedi (isteğe bağlı) |
| `GEMINI_API_KEY` | Aşama 4 (kod hazır) | ✅ Eklendi, canlı test edildi (yalnızca kullanıcının yerel `.env` dosyasında) |
| Production PostgreSQL (`DATABASE_URL`) | Yayına alma | Gerekmiyor (yerel sunucu kullanılıyor) |
| `CRON_SECRET` | Yayına alma (hatırlatma zamanlayıcısı) | İsteğe bağlı — yerelde tanımsız; uç kapalı, hatırlatmalar uygulama açılınca üretiliyor |

Gemini entegrasyonu canlı test edildi. OpenAI entegrasyonu gerçek anahtar olmadığı için canlı test edilmedi.
