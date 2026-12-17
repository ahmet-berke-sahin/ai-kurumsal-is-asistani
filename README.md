# Project AI Assistant

> **Not:** "Project AI Assistant" geçici bir çalışma adıdır. Ürünün kalıcı adı, logosu ve favicon'u henüz belirlenmedi.
> Marka bilgileri yalnızca [`config/app.config.ts`](config/app.config.ts) dosyasında tutulur; isim belirlendiğinde tek dosyanın güncellenmesi yeterlidir.

Şirket çalışanlarının günlük işlerini, projelerini, toplantılarını ve notlarını tek platformda toplayan, iş geçmişini analiz eden **yapay zekâ destekli kurumsal iş asistanı** (çok şirketli SaaS).

**Canlı demo: [ai-kurumsal-is-asistani.vercel.app](https://ai-kurumsal-is-asistani.vercel.app)** — kayıt gerekmez; giriş sayfasında Yönetici, Ekip Yöneticisi veya Çalışan rolünü seçmeniz yeterli. Veriler her gece sıfırlanır.

Proje sekiz aşamada geliştirildi ve tamamlandı. Aşamaların ayrıntıları için [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md), mimari kararlar için [ARCHITECTURE.md](ARCHITECTURE.md), yayına alma için [DEPLOYMENT.md](DEPLOYMENT.md) dosyasına bakın.

## Neler yapabilir?

**Çalışan için**
- **İş kayıtları:** Günün işini serbest metinle yazın; yapay zekâ tamamlanan/bekleyen işleri, tarihleri ve olası görevleri çıkarır, görev önerilerini tek tıkla görevlere dönüştürür.
- **Görevler:** Liste ve Kanban görünümü, öncelik, teslim tarihi, proje ve kişi filtreleri, sıralama ve sayfalama; geciken ve yaklaşan görevler için hatırlatma bildirimleri.
- **Projeler, toplantılar, notlar:** Proje ilerlemesi, toplantı notları ve kararları, AI ile toplantı özeti ve görev önerileri; kişisel ve şirketle paylaşılan notlar.
- **AI asistanı:** "Geçen hafta CRM için neler yaptım?" gibi soruları kullanıcının **görmeye yetkili olduğu** kayıtlara dayanarak yanıtlar ve kaynak kayıtları gösterir.
- **Raporlar:** Günlük, haftalık, aylık çalışma raporları; gerçek verilerden hesaplanır, AI yorumu ayrı ve etiketli bölümde; PDF olarak indirilebilir (Türkçe karakterler için Geist yazı tipi gömülür).

**Yönetici için**
- **Çok şirketli yapı ve roller:** Admin, Ekip Yöneticisi, Çalışan; her rol yalnızca yetkili olduğu veriyi görür. Çalışanların kişisel notları yöneticilere otomatik açılmaz; şirket raporlarında iş kayıtlarının içeriği değil yalnızca adedi görünür.
- **Şirket yönetimi:** Çalışan daveti, rol ve durum yönetimi, ekipler ve ekip liderleri, şirket ve ekip raporları, değiştirilemez denetim kaydı.
- **AI maliyet yönetimi:** Token kullanımı ve tahmini maliyet panosu, aylık bütçe ve uyarı eşiği, kişi başı günlük istek/token limitleri, model fiyat tablosu.

**Teknik açıdan öne çıkanlar**
- Sağlayıcıdan bağımsız AI katmanı (OpenAI ve Gemini adaptörleri, yeniden deneme, yapılandırılmış JSON çıktı doğrulaması, kullanım kaydı).
- Her istekte oturumdan çözülen ve üyelikten yeniden doğrulanan tenant bağlamı; istemciden gelen `companyId` kullanılmaz.
- Servis katmanında yetki kontrolü, Zod ile girdi doğrulama, hız sınırı, CSP ve güvenlik başlıkları.
- Gerçek PostgreSQL'e karşı çalışan **200'ü aşkın birim ve entegrasyon testi**.
- Herkese açık demo modu: tek tıkla rol seçerek giriş, paylaşımlı hesapların korunması, gece otomatik sıfırlama.

## Teknolojiler

| Katman | Teknoloji |
| --- | --- |
| Arayüz | Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Lucide |
| Backend | Next.js Route Handlers (REST), Zod doğrulama |
| Veritabanı | PostgreSQL 17, Prisma 7 (driver adapter: `@prisma/adapter-pg`) |
| Kimlik doğrulama | Better Auth (e-posta/parola, veritabanı oturumları, rate limiting) |
| Test | Vitest (birim + gerçek veritabanına karşı entegrasyon testleri) |
| Yapay zekâ | Google Gemini ve OpenAI (sağlayıcıdan bağımsız katman) |
| PDF | pdfkit (gömülü Geist yazı tipi) |
| Yayına alma | Vercel (zamanlanmış görevler), Neon PostgreSQL |

## Gereksinimler

- Node.js 20.9 veya üzeri (geliştirme Node 26 ile yapıldı)
- npm 10 veya üzeri
- PostgreSQL: **kurulum gerekmez**. Yerel geliştirme için proje kendi PostgreSQL 17 sunucusunu çalıştırır (aşağıya bakın). İsterseniz kendi PostgreSQL sunucunuzu da kullanabilirsiniz.

## Kurulum

```bash
# 1. Bağımlılıkları kurun (Prisma istemcisi otomatik üretilir)
npm install

# 2. Ortam değişkenlerini hazırlayın
cp .env.example .env
#    .env içindeki BETTER_AUTH_SECRET değerini değiştirin:
#    node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

> npm 11, paketlerin kurulum betiklerini onay olmadan çalıştırmaz. `package.json` içindeki `allowScripts` alanında
> yalnızca Prisma, esbuild ve PostgreSQL ikili dosya paketi onaylıdır.

## Veritabanı

### Yerel PostgreSQL'i başlatma

```bash
npm run db:start
```

Bu komut ayrı bir terminalde açık kalmalıdır (durdurmak için `Ctrl+C`). İlk çalıştırmada:

- PostgreSQL 17 ikili dosyaları `@embedded-postgres` npm paketinden `~/.project-ai-assistant/` klasörüne kopyalanır,
- veri klasörü (`~/.project-ai-assistant/pgdata`) oluşturulur,
- `project_ai_dev` (geliştirme) ve `project_ai_test` (testler) veritabanları açılır.

Sunucu `localhost:5433` portunda çalışır. Dosyaların proje dışında tutulmasının sebebi şudur: PostgreSQL, Türkçe karakter içeren klasör yollarıyla (ör. `Yapay zekâ … iş`) çalışamıyor.

Kendi PostgreSQL sunucunuzu kullanacaksanız `db:start` komutunu atlayın ve `.env` dosyasındaki `DATABASE_URL` ile `TEST_DATABASE_URL` değerlerini o sunucuya göre düzenleyin.

### Migration ve seed

```bash
npm run db:migrate   # migration'ları uygular (geliştirme), şema değiştiyse yeni migration oluşturur
npm run db:seed      # demo verilerini yükler
npm run db:studio    # Prisma Studio ile veritabanını tarayıcıda görüntüler
```

Production ortamında migration'lar `npm run db:deploy` komutuyla uygulanır.

## Çalıştırma

```bash
npm run dev     # geliştirme sunucusu → http://localhost:3000
npm run build   # production build
npm run start   # production sunucusu
```

## Zamanlanmış hatırlatmalar (yayına alma)

Hatırlatmalar iki yolla üretilir:

1. **Kullanıcı uygulamayı açtığında**, yalnızca onun için (kişi başı en fazla 10 dakikada bir). Ek ayar gerekmez; yerel geliştirmede bu yeterlidir.
2. **Zamanlayıcıyla, tüm şirketler için:** `.env` içinde en az 16 karakterlik `CRON_SECRET` tanımlayın ve bir zamanlayıcının (Vercel Cron, GitHub Actions, sistem cron'u) örneğin saatte bir şu isteği atmasını sağlayın:

```bash
curl -X POST https://<alan-adınız>/api/cron/reminders -H "Authorization: Bearer $CRON_SECRET"
```

`CRON_SECRET` tanımlı değilse bu uç kapalıdır (503); yanlış değer 401 döner. Uç idempotenttir, sık çağrılması güvenlidir.

## Yayına alma notları

- Yönetilen bir PostgreSQL kullanın; migration'ları `npm run db:deploy` ile uygulayın. Demo seed production'da çalışmaz. Havuzlu bağlantı veren sağlayıcılarda (Neon) migration'lar için `DIRECT_URL` tanımlayın.
- Vercel için hazır yapılandırma `vercel.json` içindedir (derlemede migration, zamanlanmış görevler). Adımlar: [DEPLOYMENT.md](DEPLOYMENT.md).
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` ve seçilen AI sağlayıcısının anahtarını sunucu ortam değişkeni olarak tanımlayın; anahtarlar tarayıcıya gönderilmez.
- API hız sınırı ve hatırlatma sınırı süreç belleğindedir; birden fazla sunucu örneğinde Redis gibi paylaşılan bir depoya taşınmalıdır.
- Yanıtlara CSP, HSTS (production), `X-Frame-Options` ve diğer güvenlik başlıkları eklenir (`next.config.ts`).
- `npm audit` temiz (0 zafiyet). Prisma 7 `effect` paketinin açıklı 3.20.0 sürümüne sabitliyordu; `package.json` içindeki `overrides` ile aynı ana sürümün düzeltilmiş 3.22.6 sürümü kullanılır (Prisma'yı 6'ya düşüren otomatik düzeltme uygulanmadı). Prisma bağımlılığını güncellediğinde bu satır kaldırılabilir.

## Yapay zekâ yapılandırması

AI özellikleri (iş kaydı analizi, asistan, rapor yorumu, toplantı özeti, günlük değerlendirme) `.env` dosyasındaki sağlayıcıyla çalışır:

| Değişken | Açıklama |
| --- | --- |
| `AI_PROVIDER` | `openai`, `gemini` veya `mock` |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | OpenAI anahtarı ve modeli (varsayılan `gpt-4o-mini`) |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Gemini anahtarı ve modeli (varsayılan `gemini-3.5-flash`; Google eski modelleri kapatır, gerekirse AI Studio’daki güncel model adını yazın) |
| `GEMINI_THINKING_LEVEL` | Gemini 3 "düşünme" seviyesi: `low` (varsayılan; hızlı ve ucuz), `medium`, `high`. Düşünme desteklemeyen modelde boş bırakın |

Yalnızca `AI_PROVIDER` ile seçilen sağlayıcının anahtarı gerekir.

**Gemini anahtarı alma:** [Google AI Studio](https://aistudio.google.com) → *Get API key* → *Create API key* (varsayılan proje yeterli). Anahtarı `.env` içinde `GEMINI_API_KEY` satırına yazın, `AI_PROVIDER="gemini"` yapın ve sunucuyu yeniden başlatın. Anahtarı kimseyle paylaşmayın; `.env` git'e gönderilmez.

- Anahtar yoksa AI özellikleri "yapılandırılmadı" uyarısıyla devre dışı kalır; uygulamanın geri kalanı normal çalışır.
- `AI_PROVIDER="mock"` yalnızca yerel geliştirme için **demo sağlayıcıyı** açar. Gerçek bir yapay zekâ değildir: basit kurallarla, "Demo yanıt" etiketli cevaplar üretir. Production'da seçilemez.
- Ortam değişkenini değiştirdikten sonra dev sunucusunu yeniden başlatın.
- Model fiyatları `ai_model_prices` tablosundadır (seed yalnızca `gpt-4o-mini` ve `gemini-2.0-flash` için örnek değerler ekler). Gösterilen maliyetler bu fiyatlarla hesaplanan **tahminlerdir**, gerçek fatura değildir.
- **Maliyet yönetimi:** Admin, *Şirket → Yapay zekâ* (`/sirket/yapay-zeka`) ekranında kullanımı, tahmini maliyeti ve hataları görür; aylık bütçeyi, uyarı eşiğini ve kişi başı günlük limitleri belirler. Kullanılan modelin fiyatı tanımlı değilse ekran uyarır: sağlayıcının güncel fiyat sayfasındaki **1 milyon token başına USD** değerini *Fiyat gir* ile girin; geçmiş kayıtların maliyeti yeniden hesaplanır. `gemini-3.5-flash` için hazır fiyat yoktur (fiyat uydurulmadı). Her çalışan kendi kullanımını *Ayarlar → Yapay zekâ kullanımım* sayfasında görür.

> **Durum:** **Gemini** (`gemini-3.5-flash`) 16 Aralık 2026'da gerçek anahtarla **canlı test edildi**: iş kaydı analizi, asistan, rapor yorumu, toplantı özeti ve günlük değerlendirme çalışıyor. **OpenAI adaptörü canlı test edilmedi** (anahtar yok); varsayılan `gpt-4o-mini` modelinin hâlâ sunulduğu da doğrulanmadı. Otomatik testler gerçek sağlayıcıya hiç istek atmaz (test ortamında anahtarlar yok sayılır).

## Canlı demo (herkese açık tanıtım)

Proje herkese açık bir demo olarak yayında: **https://ai-kurumsal-is-asistani.vercel.app** (Vercel + Neon, Frankfurt). Ziyaretçiler giriş sayfasındaki
**"Demoyu hemen deneyin"** düğmeleriyle kayıt olmadan Yönetici (Admin), Ekip Yöneticisi veya Çalışan rolüyle girer.

Bu davranış `DEMO_MODE="true"` ile açılır ve yalnızca tanıtım kurulumu içindir:

- Yeni kayıt kapalıdır; demo parolası tarayıcıya gönderilmez (giriş sunucuda yapılır).
- Demo hesaplarının parolası, profili ve oturumları; demo şirketinin adı, logosu, rolleri, davetleri ve AI bütçesi değiştirilemez.
  Görev, iş kaydı, proje, toplantı, not ve rapor oluşturmak serbesttir.
- Veriler her gece 03:00'te (TSİ) `/api/cron/demo-reset` ile sıfırlanır.
- Demo şirketinde hesap başına günde 25 AI isteği ve 60.000 token sınırı vardır.

Adım adım kurulum (GitHub, Neon, Vercel): **[DEPLOYMENT.md](DEPLOYMENT.md)**.

> **Durum:** 18 Aralık 2026'da Vercel ve Neon üzerinde yayına alındı ve canlıda doğrulandı: üç rolle giriş, yetki yönlendirmeleri, demo kilitleri (davet, kayıt, parola değişikliği kapalı), elle tetiklenen ilk sıfırlama ve Gemini ile canlı AI yanıtları çalışıyor. Gece otomatik sıfırlama ve hatırlatma zamanlanmış görevleri Vercel'de kuruldu; ilk otomatik çalışmaları henüz gözlenmedi.

## Demo hesapları (yalnızca yerel geliştirme)

`npm run db:seed` komutu **Nova Teknoloji** demo şirketini oluşturur. Tüm hesapların parolası **`Demo1234!`**.

| E-posta | Rol | Unvan |
| --- | --- | --- |
| `selin@nova.test` | ADMIN | İnsan Kaynakları Uzmanı |
| `mert@nova.test` | MANAGER | Proje Yöneticisi |
| `burak@nova.test` | EMPLOYEE | Yazılım Geliştirici |
| `zeynep@nova.test` | EMPLOYEE | UI/UX Tasarımcısı |

Mert, Burak ve Zeynep'in bulunduğu **Ürün Ekibi**'nin lideridir. Rolleri denemek için: Selin ile `/sirket` (admin paneli, ekipler, denetim kaydı, şirket ayarları, şirket raporu), Mert ile ekip ve çalışan raporu, Burak ile yalnızca kişisel kapsam.

Seed ayrıca örnek veriler oluşturur: 4 proje, 23 görev, 15 iş kaydı, 6 toplantı, notlar ve birkaç bildirim. Geciken/yaklaşan görev ve toplantı hatırlatmaları seed'de yazılmaz; kullanıcı uygulamayı açtığında gerçek verilerden üretilir. Tarihler seed'in çalıştığı güne göre hesaplanır; dashboard her zaman güncel görünür. Seed'i tekrar çalıştırmak yalnızca demo şirketini silip yeniden oluşturur.

Demo şirketi ve demo kullanıcıları veritabanında `isDemo = true` ile işaretlenir. Seed betiği production ortamında çalışmayı reddeder. Herkese açık demoda bu hesaplar giriş sayfasındaki düğmelerle kullanılır; ayrıntılar yukarıdaki *Canlı demo* bölümünde.

## Testler ve kalite kontrolleri

```bash
npm test            # tüm testler (PostgreSQL çalışıyor olmalı)
npm run typecheck   # TypeScript kontrolü
npm run lint        # ESLint
```

Entegrasyon testleri yalnızca `TEST_DATABASE_URL` veritabanına bağlanır ve her testten önce o veritabanını temizler.
Test altyapısı, `DATABASE_URL` ile `TEST_DATABASE_URL` aynıysa çalışmayı reddeder.

## Proje yapısı

```
app/                   Sayfalar ve API route'ları (App Router)
  (auth)/              Giriş ve kayıt ekranları
  (app)/               Oturum gerektiren uygulama alanı
  api/                 REST API uç noktaları (cron/ = zamanlanmış görevler, demo/ = demo girişi)
components/            Arayüz bileşenleri (ui/ = shadcn/ui, demo/ = demo kilidi ve girişi)
config/                Merkezi yapılandırma (marka, saat dilimi, menü)
hooks/                 React hook'ları
lib/
  auth/                Better Auth yapılandırması, oturum katmanı, gizli anahtar doğrulaması
  db/                  Prisma istemcisi
  demo/                Demo hesapları ve demo modu korumaları
  permissions/         Rol ve yetki matrisi
  tenant/              Aktif şirket (tenant) bağlamı
  validations/         Zod şemaları
  security/            Rate limiting
  api/                 API yardımcıları (hata biçimi, doğrulama, cron yetkilendirmesi)
services/              İş mantığı (Next.js'ten bağımsız, test edilebilir)
  access.ts            Görünürlük ve yetki kuralları (projeler, görevler, toplantılar)
  ai/                  AI katmanı: sağlayıcılar, analiz, asistan, rapor yorumu, kullanım ve bütçe
  pdf/                 Rapor PDF'i
  reminder.service.ts  Zamanlanmış hatırlatmalar
  demo.service.ts      Demo şirketinin gece sıfırlaması
assets/fonts/          PDF'e gömülen yazı tipleri (SIL OFL 1.1)
prisma/                Şema, migration'lar ve seed
scripts/               Geliştirme betikleri (yerel PostgreSQL)
tests/                 Birim ve entegrasyon testleri
vercel.json            Vercel derleme komutu ve zamanlanmış görevler
```

## Güvenlik notları

- `.env` dosyası Git'e gönderilmez; şablon olarak `.env.example` kullanılır.
- Parolalar scrypt ile hash'lenir. Oturumlar veritabanında tutulur ve iptal edilebilir.
- Şirket kimliği (`companyId`) hiçbir zaman istemciden alınmaz. Aktif şirket oturumdan okunur ve her istekte üyelik tablosundan yeniden doğrulanır.
- Davet bağlantılarındaki token'ların veritabanında yalnızca SHA-256 hash'i saklanır.
- Production'da `BETTER_AUTH_SECRET` eksik, kısa veya `.env.example`'daki örnek değerde ise uygulama açılmaz.
- Uygulamanın kullanmadığı Better Auth uçları (profil/parola değiştirme, hesap silme vb.) HTTP'ye kapalıdır; bu işlemler yalnızca yetki kontrolü ve denetim kaydı olan uygulama uçlarından yapılır.
- Tüm yanıtlarda CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` ve production'da HSTS vardır.
- Herkese açık demoda paylaşımlı hesapların parola, profil ve oturumları; demo şirketinin ayarları değiştirilemez.
