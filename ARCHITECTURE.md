# Mimari

Bu belge, projenin teknik mimarisini ve önemli kararların gerekçelerini açıklar.
Uygulama geçici olarak "Project AI Assistant" adıyla geliştirilmektedir.

## 1. Genel bakış

```
Tarayıcı (React, shadcn/ui)
   │  fetch /api/*  (JSON: { data } | { error })
   ▼
proxy.ts ───────── iyimser oturum çerezi kontrolü (yalnızca yönlendirme)
   │
   ▼
Route Handlers (app/api/**)      Server Components (app/(app)/**)
   │  route() sarmalayıcı            │  requirePageContext()
   │  requireTenant(permission)      │
   ▼                                 ▼
lib/tenant  ── aktif şirket + rol (oturum + üyelik tablosundan doğrulanır)
   │
   ▼
services/*  ── iş mantığı (Actor parametresi alır, Next.js'ten bağımsız)
   │
   ▼
Prisma 7 + PostgreSQL
```

Katmanlar birbirinden ayrıdır:

| Katman | Sorumluluk | Örnek |
| --- | --- | --- |
| `app/` | Yönlendirme, sayfa ve API girişleri | `app/api/companies/route.ts` |
| `components/` | Arayüz | `components/company/company-switcher.tsx` |
| `lib/` | Altyapı: auth, db, yetki, doğrulama | `lib/tenant/context.ts` |
| `services/` | İş kuralları | `services/company.service.ts` |

## 2. Çok şirketli (multi-tenant) yapı

**Model:** Paylaşılan veritabanı, paylaşılan şema. Şirkete ait her tabloda `companyId` sütunu ve buna dayalı indeksler bulunur.

**Üyelik:** `CompanyMember` tablosu kullanıcı ile şirketi bağlar (`@@unique([companyId, userId])`). Bir kullanıcı birden fazla şirkete üye olabilir. Rol (`ADMIN | MANAGER | EMPLOYEE`) ve durum (`ACTIVE | DISABLED`) bilgisi kullanıcıda değil üyelikte tutulur; böylece aynı kişi bir şirkette yönetici, diğerinde çalışan olabilir.

**Aktif şirket bağlamı:**

1. Aktif şirket, `Session.activeCompanyId` alanında **sunucu tarafında** saklanır. Bu alan Better Auth'ta `input: false` olarak tanımlıdır, yani istemci doğrudan yazamaz.
2. Her istekte `resolveMembership()` şunları doğrular: kullanıcı bu şirketin üyesi mi, üyelik `ACTIVE` mi, şirket silinmemiş mi.
3. Doğrulama başarısız olursa kullanıcının ilk aktif üyeliğine düşülür, hiçbiri yoksa bağlam `null` olur (→ `/baslangic`).
4. Şirket değiştirme (`POST /api/companies/active`) istemciden bir `companyId` alır, ancak bu yalnızca bir istektir: servis önce üyeliği doğrular, sonra oturuma yazar.

**Kural:** Servis fonksiyonları `companyId`'yi her zaman `Actor` nesnesinden alır. `Actor` ise yalnızca `requireTenant()` tarafından, sunucuda doğrulanmış verilerden oluşturulur. Sorgular `where: { id, companyId: actor.companyId }` biçimindedir; başka şirketin kaydının kimliği bilinse bile sonuç `NOT_FOUND` olur.

Bu kurallar `tests/integration/tenant-isolation.test.ts` dosyasındaki testlerle doğrulanır.

## 3. Kimlik doğrulama

**Seçim: Better Auth.** Auth.js (next-auth) v5 hâlâ beta sürümde ve Auth.js ekibi projeyi Better Auth'a devretti. Better Auth şunları hazır sunuyor:

- E-posta/parola girişi, scrypt ile parola hash'leme,
- veritabanında tutulan oturumlar (iptal edilebilir; JWT'de bu mümkün değil),
- kimlik doğrulama uç noktalarında veritabanı destekli rate limiting (giriş: 5/dk, kayıt: 3/dk),
- Prisma adapter'ı.

**Oturum okuma:** `lib/auth/session.ts` içindeki `getSession()`, React `cache()` ile sarılıdır; aynı istek içinde birden çok çağrı tek sorguya iner. Soft delete edilmiş hesaplar oturum açamaz.

**proxy.ts:** Yalnızca oturum çerezinin *varlığına* bakar ve giriş yapmamış kullanıcıyı `/giris` sayfasına yönlendirir. Çerezin geçerliliği burada **doğrulanmaz**; asıl doğrulama her sayfada ve API'de yapılır. Next.js de bu deseni öneriyor.

## 4. Yetkilendirme (RBAC)

`lib/permissions/roles.ts` dosyası tek bir yetki matrisi tanımlar (`company:update`, `member:invite`, `ai:budget-manage` …).

- Backend: `requireTenant("member:invite")` ve servis içindeki `assertCan()` kontrolleri.
- Arayüz: aynı `can()` fonksiyonu yalnızca menü/buton görünürlüğü için kullanılır; güvenlik sağlamaz.
- Ek kurallar: yönetici yalnızca kendi seviyesindeki veya altındaki rolleri yönetebilir, kendi rolünü değiştiremez, son aktif ADMIN düşürülemez.

MANAGER rolünün kapsamı `Team` / `TeamMember` tablolarıyla belirlenir (ekip lideri = `isLead`). Ekip bazlı filtreler Aşama 3 ve 5'te iş modüllerine uygulanacak.

## 5. API tasarımı

- REST; tüm yanıtlar `{ data }` veya `{ error: { code, message, details } }` biçimindedir. Bu biçim ileride mobil istemcilerin de aynı API'yi kullanabilmesi için seçildi.
- `route()` sarmalayıcısı (`lib/api/handler.ts`):
  - `AppError` → uygun HTTP kodu (401/403/404/409/422/429; AI hataları 502/503; yapılandırılmamış özellik `NOT_CONFIGURED` 503),
  - `ZodError` → 422 + alan bazlı hatalar,
  - beklenmeyen hata → 500 (ayrıntı istemciye sızdırılmaz, loglara hassas veri yazılmaz),
  - `connection()` ile handler'ın build sırasında önceden render edilmesi engellenir.
- "Aktif şirket" uç noktaları `/api/companies/current/...` biçimindedir. URL'de `companyId` bulunmaz, şirket oturumdan çözülür.

| Uç nokta | Açıklama |
| --- | --- |
| `POST /api/auth/sign-up/email`, `/sign-in/email`, `/sign-out` | Better Auth |
| `GET/PATCH /api/me` | Kullanıcı, üyelikler, aktif şirket, yetkiler / ad ve unvan güncelleme |
| `PUT/DELETE /api/me/avatar` | Profil fotoğrafı (PNG/JPEG/WebP data URL, ≤200 KB) |
| `POST /api/me/password` | Parola değiştirme (isteğe bağlı diğer oturumları kapatma) |
| `GET/DELETE /api/me/sessions` | Açık oturumlar / diğer tüm oturumları kapat |
| `DELETE /api/me/sessions/:id` | Kendi oturumlarından birini kapat |
| `GET/PUT /api/me/notification-preferences` | Bildirim tercihleri |
| `GET /api/notifications?filter=all\|unread&cursor=&limit=` | Bildirimler (imleçli sayfalama) |
| `PATCH /api/notifications/:id` | `{ read }` okundu / okunmadı |
| `POST /api/notifications/read-all` | Tümünü okundu yap |
| `GET/POST /api/companies` | Şirketlerim / şirket oluştur |
| `POST /api/companies/active` | Aktif şirketi değiştir |
| `GET/PATCH /api/companies/current` | Aktif şirket bilgisi / ad ve açıklama güncelleme (ADMIN) |
| `PUT/DELETE /api/companies/current/logo` | Şirket logosu (PNG/JPEG/WebP data URL, ≤100 KB, ADMIN) |
| `GET /api/companies/current/overview` | Admin genel bakış sayıları (ADMIN) |
| `GET /api/companies/current/audit-logs?page=&kategori=` | Denetim kaydı (ADMIN) |
| `GET/POST /api/teams` | Ekipler (ADMIN tümü, MANAGER lideri olduğu ekipler) / ekip oluştur (ADMIN) |
| `PATCH/DELETE /api/teams/:id` | Ekip güncelle / sil (ADMIN) |
| `POST /api/teams/:id/members` | Ekibe çalışan ekle `{ memberId, isLead }` (ADMIN) |
| `PATCH/DELETE /api/teams/:id/members/:memberId` | Liderlik `{ isLead }` / ekipten çıkar (ADMIN) |
| `GET /api/companies/current/members` ve `PATCH …/members/:id` | Rol / durum / unvan (ADMIN; kendi rolü ve durumu değiştirilemez) |
| `GET/POST /api/companies/current/invitations` | Davetler (ADMIN) |
| `DELETE /api/companies/current/invitations/:id` | Daveti iptal et |
| `GET /api/invitations` | Bana gelen davetler |
| `POST /api/invitations/:id/accept` | Daveti kimlikle kabul et |
| `GET/POST /api/invitations/token/:token` | Davet önizleme / bağlantıyla kabul |
| `GET/POST /api/projects` | Görünür projeler (`?status=`) / proje oluştur (MANAGER+) |
| `GET/PATCH/DELETE /api/projects/:id` | Proje detayı / güncelle / sil (soft) |
| `POST /api/projects/:id/members`, `DELETE …/members/:userId` | Proje üyesi ekle / çıkar |
| `GET/POST /api/tasks` | Görevler (`scope, status, priority, projectId, assigneeId, q, due=overdue\|today\|week\|none, sort=due\|priority\|updated\|created, page`; sayfalı: `{ items, total, page, pageCount, pageSize }`, 25'er) / oluştur |
| `GET/PATCH/DELETE /api/tasks/:id` | Görev detayı / güncelle (durum, sıra, atama…) / sil |
| `GET /api/tasks/:id/activity` | Görevin değişiklik geçmişi |
| `GET/POST /api/work-logs`, `GET/PATCH/DELETE /api/work-logs/:id` | Kişisel iş kayıtları (`projectId, from, to, q, category, page`; sayfalı, 20'şer) |
| `GET/POST /api/meetings`, `GET/PATCH/DELETE /api/meetings/:id` | Toplantılar (`when=upcoming\|past`) |
| `POST /api/meetings/:id/notes`, `DELETE …/notes/:noteId` | Toplantı notları |
| `POST /api/meetings/:id/tasks` | Toplantıdan görev oluştur |
| `GET/POST /api/notes`, `PATCH/DELETE /api/notes/:id` | Notlar (`scope=mine\|company, q, projectId`) |
| `GET /api/ai/status` | Sağlayıcı durumu (anahtar içermez) ve bugünkü kullanım |
| `POST /api/ai/work-analysis` | İş metni analizi (yalnızca öneri, kaydetmez) |
| `POST /api/ai/chat` | Asistana soru (`conversationId` yoksa yeni sohbet) |
| `GET /api/ai/conversations`, `GET/DELETE /api/ai/conversations/:id` | Sohbet geçmişi |
| `POST /api/ai/daily-insight` | Günlük değerlendirme (günde bir kez üretilir) |
| `GET /api/ai/usage?ay=YYYY-MM` | Şirketin AI kullanımı, tahmini maliyeti, dağılımlar, hatalar (ADMIN, `ai:usage-read`) |
| `GET /api/ai/usage/me` | Kullanıcının bugünkü kullanımı/limitleri ve bu ayki kullanımı |
| `PATCH /api/ai/budget` | AI açık/kapalı, aylık bütçe, eşik, kişi başı günlük limitler (ADMIN, `ai:budget-manage`) |
| `GET/POST /api/ai/prices` | Kullanılan modeller ve geçerli fiyatları / şirkete özel fiyat (POST: ADMIN; ilgili kayıtlar yeniden hesaplanır) |
| `POST /api/meetings/:id/summary` | Toplantı özeti + karar/görev önerileri |
| `GET/POST /api/reports`, `GET/DELETE /api/reports/:id` | Raporlar (gerçek verilerden; `type`, `memberId`, `teamId`) |
| `POST /api/reports/:id/narrative` | Rapora AI yorumu |
| `GET /api/reports/:id/pdf` | Raporun PDF'i (yalnızca sahibi; `Content-Disposition: attachment`, `no-store`) |
| `GET\|POST /api/cron/reminders` | Zamanlanmış hatırlatmalar, tüm şirketler (`Authorization: Bearer CRON_SECRET`; tanımsızsa 503, yanlışsa 401) |

## 6. Davet güvenliği

- Token: 32 bayt rastgele değer (`base64url`). Veritabanında yalnızca **SHA-256 hash'i** saklanır; veritabanı sızsa bile davet bağlantıları kullanılamaz.
- Ham token yalnızca davet oluşturulduğunda bir kez döner. Bildirimlere de yazılmaz; kullanıcı kendi e-postasına gelen davetleri `/baslangic` ekranında görür.
- Davet yalnızca gönderildiği e-posta adresine sahip hesap tarafından kabul edilebilir. Süresi 7 gündür ve tek kullanımlıktır (eşzamanlı kabul isteklerine karşı koşullu güncelleme yapılır).

## 7. Veritabanı

Şema: [`prisma/schema.prisma`](prisma/schema.prisma). Tüm modüllerin tabloları Aşama 1'de tasarlandı; böylece sonraki aşamalarda büyük şema değişikliği gerekmeyecek.

- **Kimlik:** `User`, `Session`, `Account`, `Verification`, `RateLimit`
- **Tenant:** `Company`, `CompanyMember`, `Invitation`, `Team`, `TeamMember`
- **İş:** `Project`, `ProjectMember`, `Task`, `WorkLog`, `Meeting`, `MeetingParticipant`, `MeetingNote`, `Note`
- **AI:** `AIConversation`, `AIConversationMessage`, `AIUsageLog`, `AIUsageBudget`, `AIModelPrice`, `AIAnalysisCache`
- **Diğer:** `Notification`, `NotificationPreference`, `Report`, `AuditLog`, `ActivityLog`

Kararlar:

- **Soft delete** (`deletedAt`): kullanıcı, şirket, proje, görev, iş kaydı, toplantı, not, sohbet ve raporlarda.
- **Özel notlar:** `Note.visibility = PRIVATE` olan notlar yöneticiler dahil yalnızca yazarına görünür.
- **AI maliyeti:** Model fiyatları kodda değil `AIModelPrice` tablosunda tutulur. `AIUsageLog` sağlayıcının döndürdüğü gerçek token sayılarını saklar. Maliyet alanı açıkça `estimatedCostUsd` olarak adlandırıldı: gerçek fatura değil, tahmindir. Fiyatlar sistem varsayılanı (`companyId = null`) veya şirkete özel olabilir (bkz. §9.2).
- **Raporlar:** `Report.data` (gerçek metrikler) ile `Report.aiNarrative` (AI yorumu) ayrı sütunlarda tutulur.
- **Denetim:** `AuditLog` yönetim işlemlerini (rol değişikliği, davet, devre dışı bırakma) kaydeder. `ActivityLog` görev ve proje geçmişini tutar.
- Kimlikler `cuid()` (uygulama tabloları) ve `UUID` (kimlik tabloları) biçimindedir; tahmin edilemezler.

## 8. Next.js 16 ve Cache Components

`cacheComponents` ve `partialPrefetching` açık. Next.js dokümantasyonuna göre bu iki özellik bir sonraki ana sürümde zorunlu olacak; proje baştan bu modele göre kuruldu:

- Oturum veya veritabanı okuyan her bileşen bir `<Suspense>` sınırı içindedir. Sayfanın statik iskeleti anında gösterilir, kullanıcıya özel içerik akış (streaming) ile gelir. Build çıktısında sayfalar `◐ Partial Prerender` olarak görünür.
- API route'ları `connection()` ile her zaman istek anında çalışır.
- `middleware.ts` yerine yeni `proxy.ts` kullanılır.

## 8.1 Arayüz kabuğu ve navigasyon (Aşama 2)

- `app/(app)/layout.tsx`: shadcn `Sidebar` (masaüstünde ikon moduna daraltılabilir, mobilde soldan açılan çekmece) + üst bar (menü düğmesi, sayfa başlığı, bildirim zili) + içerik.
- Menü `config/navigation.ts` dosyasından üretilir. Her öğe bir yetki (`permission`) ve hazır olup olmadığı bilgisini taşır: yetkisi olmayan rol öğeyi hiç görmez, henüz geliştirilmemiş modüller devre dışı ve "Yakında" etiketiyle gösterilir (sahte bağlantı yok).
- Sayfa başlığı da aynı yapılandırmadan türetilir (`findNavItem` en uzun eşleşen yolu seçer).
- `Sidebar` bir `<Suspense>` içinde, `SidebarProvider`'dan sonra hydrate olur. Mobilde hydration uyuşmazlığı olmaması için kendi hydration'ı bitene kadar sunucuyla aynı (masaüstü) dalı çizer (`components/ui/sidebar.tsx`).
- `useIsMobile` `useSyncExternalStore` ile `matchMedia`'ya abone olur (effect içinde setState yok).

## 8.2 Dashboard ve saat dilimi

- `services/dashboard.service.ts → getDashboard(actor, now)`: tüm sorgular hem aktif şirkete hem kullanıcıya göre filtrelenir (atanan görevler, kendi iş kayıtları, katıldığı/düzenlediği toplantılar, üyesi veya sahibi olduğu aktif projeler). Silinmiş kayıtlar sayılmaz. Sorgular `Promise.all` ile paralel çalışır.
- "Bugün" ve "son 7 gün" sınırları sunucunun saat diliminden bağımsız olarak `config/app.config.ts → timeZone` (Europe/Istanbul) üzerinden hesaplanır (`lib/utils/dates.ts`). `now` parametresi sayesinde testler sabit bir zamanla çalışır.
- Hiç verisi olmayan kullanıcıya grafik yerine gerçek durumu işaretlenen bir başlangıç rehberi gösterilir.
- AI içgörü kartı bilinçli olarak eklenmedi; Aşama 4'te gerçek AI analizine bağlanacak.

## 8.3 Bildirimler ve hesap ayarları

- `services/notification.service.ts → notify()` tek giriş noktasıdır ve kullanıcının `NotificationPreference` tercihlerine uyar. Şirket daveti ve sistem bildirimleri kapatılamaz.
- Şirkete bağlı bildirimler yalnızca o şirket aktifken görünür; şirketsiz bildirimler (ör. davet) her zaman görünür. Okundu işaretleme `userId` koşuluyla yapılır, başka kullanıcının bildirimi `404` döner.
- Parola değişikliği Better Auth `changePassword` ile yapılır (mevcut parola doğrulaması + scrypt). "Diğer oturumları kapat" seçildiğinde Better Auth yeni bir oturum açar; aktif şirket bağlamı yeni oturuma taşınır ve işlem `AuditLog`'a yazılır.
- Oturum listesi token değerlerini asla döndürmez; kapatma işlemleri `userId` koşuluyla yapılır.
- Profil fotoğrafı tarayıcıda 256×256 kare WebP'ye küçültülür, sunucuda biçim (PNG/JPEG/WebP) ve boyut (≤200 KB) yeniden doğrulanır ve `User.image`'da saklanır. SVG kabul edilmez (betik içerebilir). Ayrı dosya depolaması gerektiğinde (S3 vb.) yalnızca `setAvatar` değişir.

## 8.4 İş yönetimi erişim kuralları (Aşama 3)

Kimin neyi gördüğü tek dosyada tanımlıdır: `services/access.ts`. Servisler Prisma `where` koşullarını buradan alır; sayfa ve API katmanında ayrıca kural yazılmaz.

| Kayıt | Kim görür | Kim değiştirir |
| --- | --- | --- |
| Proje | Sahip ve üyeler; ADMIN tümü | Sahip, OWNER rolündeki üye, ADMIN |
| Görev | Atanan, oluşturan, projenin üyeleri, atananın **ekip lideri**; ADMIN tümü | Atanan, oluşturan, `task:assign` yetkisi olan, proje yöneticisi |
| İş kaydı | Yalnızca sahibi (ADMIN dahil kimse) | Yalnızca sahibi |
| Toplantı | Düzenleyen ve katılımcılar; ADMIN tümü | Düzenleyen ve ADMIN (notları tüm katılımcılar ekler) |
| Not | Özel: yalnızca yazar. Şirket: tüm üyeler | Yalnızca yazar |

- Görünmeyen kayıt `404` döner (varlığı sızdırılmaz); görünüp değiştirilemeyen kayıt `403` döner.
- Atanan kişi, katılımcı ve proje üyesi kimlikleri istemciden gelir ama her zaman "bu şirketin aktif üyesi mi" diye doğrulanır (`assertActiveMembers`).
- **Koşul birleştirme:** Görünürlük koşulları `OR` içerdiği için başka filtrelerle nesne yayma (`{...a, ...b}`) ile değil, `{ AND: [a, b] }` ile birleştirilir. Yayma, ikinci `OR`'un ilkini sessizce ezmesine yol açar (Aşama 3'te toplantı listesinde bulunup düzeltildi, regresyon testi var).
- **Kanban sıralaması:** `Task.position` ondalıklı sayıdır. Kart iki kartın arasına bırakılınca yeni değer komşuların ortalaması olur; yalnızca taşınan kart güncellenir. Yeni görevler sütunun sonuna `max + 1024` ile eklenir.
- **Etkinlik geçmişi:** `lib/activity.ts` değişiklikleri `{alan: [eski, yeni]}` biçiminde `ActivityLog`'a yazar; görev panelindeki geçmiş buradan okunur.
- **Tarihler:** `datetime-local` girdileri `zonedToUtc` ile İstanbul saatinden UTC'ye çevrilir. Yalnızca gün içeren alanlar (iş kaydı tarihi, proje tarihleri) UTC gece yarısı olarak saklanır ve UTC'de biçimlenir; görev teslim tarihi İstanbul'da günün sonuna (23:59:59) ayarlanır.

## 9. Yapay zekâ mimarisi (Aşama 4)

```
services/ai/
  types.ts              AIProvider arayüzü, ProviderError (rate_limit | unavailable | timeout | quota | auth | bad_request)
  providers/openai.ts   OpenAI Chat Completions adaptörü (fetch, JSON modu)
  providers/gemini.ts   Gemini generateContent adaptörü (anahtar başlıkta, URL'de değil; düşünme seviyesi "low", düşünme tokenleri çıktıya sayılır)
  citations.ts          cevaptaki [K1, K2] gruplarını [K1][K2]'ye çevirir, uydurma referansları siler
  providers/mock.ts     DEMO sağlayıcı — yalnızca geliştirme/test, production'da seçilemez
  provider.ts           AI_PROVIDER'a göre sağlayıcı seçimi; anahtar yoksa null ("yapılandırılmadı")
  retry.ts              exponential backoff + full jitter, Retry-After'a uyum (en fazla 3 deneme)
  ai.service.ts         runAI(): tüm AI çağrılarının tek giriş noktası
  access.ts             sayfalara gönderilen AI erişim durumu (anahtar içermez)
  context.ts            asistan için yetkiye göre bağlam seçimi (retrieval)
  work-analyzer.ts      WORK ANALYZER
  work-assistant.ts     WORK ASSISTANT + sohbet geçmişi
  report-generator.ts   REPORT GENERATOR (yalnızca yorum; sayılar sunucuda hesaplanır)
  meeting-summarizer.ts toplantı özeti + görev önerileri
  daily-insight.ts      dashboard günlük değerlendirmesi
lib/validations/ai.ts   AI çıktı şemaları (istemci + sunucu)
```

**`runAI()` akışı** — her AI özelliği bu sırayla çalışır:
1. `ai:use` yetkisi; sağlayıcı yoksa `AI_NOT_CONFIGURED` (503).
2. Şirket `aiEnabled`, kullanıcının günlük istek/token limiti, şirketin aylık bütçesi (`AIUsageBudget`). Engellenen istek `BLOCKED` olarak kaydedilir ve sağlayıcı çağrılmaz.
3. Önbellek (`AIAnalysisCache`): anahtar `sha256(işlem + sağlayıcı + model + girdi)`. İş analizi anahtarı kullanıcıya özeldir. Önbellekten dönen sonuç limitlere sayılmaz ve maliyeti 0'dır.
4. Sağlayıcı çağrısı + yeniden deneme. Kota/ödeme, kimlik ve hatalı istek hataları tekrar denenmez. Kullanıcıya sağlayıcı ayrıntısı değil, anlaşılır Türkçe mesaj gösterilir.
5. Çıktı Zod ile doğrulanır. Şemalar "toleranslıdır": metinler kırpılır, geçersiz öğeler atılır, eksik alanlar null olur. Ayrıştırılamayan çıktı `AI_INVALID_OUTPUT` döner ve veritabanına yazılmaz (harcanan token yine kaydedilir).
6. `AIUsageLog`: sağlayıcının döndürdüğü GERÇEK token sayıları ve `AIModelPrice` tablosundaki fiyattan TAHMİNİ maliyet. Fiyat tanımlı değilse maliyet uydurulmaz (null). Prompt ve yanıt içerikleri loglanmaz.

**Prompt güvenliği:** Kullanıcı verisi talimattan ayrı, `VERİ (JSON):` bölümünde gönderilir ve sistem mesajı içerideki talimatların uygulanmamasını söyler. Modelin ürettiği kimlikler kullanılmaz: proje adı ve sorumlu adı sunucuda, kullanıcının görebildiği kayıtlarla eşleştirilir.

**Asistan bağlamı (`context.ts`):** Bütün veritabanı modele gönderilmez. Sorudan Türkçe tarih ifadesi ("bu hafta", "geçen ay", "son 30 gün", "yarın"…), proje adı, konu (toplantı/not/açık görev) ve anahtar kelimeler çıkarılır. Kayıtlar §8.4 erişim kurallarıyla sorgulanır: iş kayıtları yalnızca kendi kayıtları, özel notlar yalnızca kendi notları. En fazla ~14 bin karakterlik özet seçilir ve her kayda `K1, K2…` referansı verilir. Model kaynaklarını bu referanslarla gösterir; sunucu yalnızca gerçekten gönderilmiş referansları kabul eder.

**Onay ilkesi:** AI'nın çıkardığı görev, tarih ve kararlar hiçbir zaman kendiliğinden kaydedilmez. İş analizinde kullanıcı önerileri forma uygular ve görevleri tek tek işaretler; görevler iş kaydıyla aynı işlemde (`source: AI`) oluşturulur ve analizin anlık görüntüsü `WorkLog.aiAnalysis`'e yazılır. Toplantı önerileri normal görev oluşturma API'siyle (atama kurallarıyla) eklenir.

**Raporlar:** `Report.data` veritabanından hesaplanır, `Report.aiNarrative` ayrı saklanır ve arayüzde ayrı, etiketli bir bölümde gösterilir. Raporlar ve sohbetler kişiseldir (ADMIN dahil yalnızca sahibi görür).

**Maliyet kontrolü:** Dashboard değerlendirmesi ve rapor yorumu sayfa açılışında AI çağırmaz; yalnızca kullanıcı isteyince üretilir, sonra önbellekten (`peekCache`) gösterilir.

## 9.1 Şirket yönetimi (Aşama 5)

```
services/admin.service.ts  genel bakış sayıları, denetim kaydı listesi (Türkçe açıklamalar)
services/team.service.ts   ekipler, üyelik, liderlik, ekip iş yükü
lib/audit-labels.ts        denetim işlem adları ve kategorileri
lib/permissions/labels.ts  izinlerin Türkçe adları (roller sayfası)
lib/search.ts              Türkçe harf duyarsız arama yardımcısı
components/ui/relative-time.tsx  hydration güvenli "… önce" gösterimi
```

**Ekip lideri:** `TeamMember.isLead`. Yalnızca MANAGER veya ADMIN lider olabilir; ÇALIŞAN rolüne düşürülen kişinin liderlikleri aynı işlemde kaldırılır. Ekip lideri, ekip üyelerinin görevlerini görür (§8.4) ve ekip/çalışan raporu oluşturabilir. Ekip silme kalıcıdır; projeler silinmez, `teamId` boşaltılır.

**Rapor kapsamları** (`REPORT_TYPE_PERMISSION`):

| Tür | Yetki | Kapsam |
| --- | --- | --- |
| Kişisel türler, proje | `report:own` | Kullanıcının kendi kayıtları / üyesi olduğu proje |
| Çalışan | `report:team` | ADMIN herkes; MANAGER yalnızca lideri olduğu ekiplerin üyeleri (diğerleri 404) |
| Ekip | `report:team` | ADMIN tüm ekipler; MANAGER yalnızca lideri olduğu ekipler (diğerleri 404) |
| Şirket | `report:company` | Yalnızca ADMIN |

Toplu raporlarda (çalışan, ekip, şirket) başkalarının iş kayıtları `groupBy` ile **yalnızca sayılır**; başlık ve içerik sorgulanmaz bile (`workLogDetail: false`). Özel notlar hiçbir rapora girmez. Görev ve toplantılar yine raporu oluşturanın görünürlük kurallarıyla (`visibleTaskWhere`, `visibleMeetingWhere`) kesiştirilir. AI yorumuna yalnızca bu sayılar gider.

**Denetim kaydı:** Tüm yönetim işlemleri `writeAudit` ile aynı veritabanı işleminde yazılır (`company.*`, `member.*`, `invitation.*`, `team.*`; önceki/sonraki değerler `metadata`'da). Liste, kişi adlarını yalnızca aynı şirketin üyelerinden çözer. Oturum işlemleri şirkete bağlı olmadığı için bu ekranda yoktur.

**Türkçe arama:** Yerel veritabanı `C` yerel ayarında olduğundan `ILIKE` Türkçe harfleri katlamaz (`ç`≠`Ç`, `i`≠`İ`). `textSearch(alanlar, sorgu)` sorgunun Türkçe küçük/büyük, cümle ve başlık biçimlerini `OR` ile arar. Ekip adı benzersizliği JS'te `toLocaleLowerCase("tr-TR")` ile karşılaştırılır.

## 9.2 AI maliyet yönetimi (Aşama 6)

```
services/ai/budget.ts         ay aralığı, fiyat çözümleme, tahmini maliyet, aylık harcama, bütçe uyarıları
services/ai/usage.service.ts  kullanım raporu, kişisel kullanım, bütçe/limit güncelleme, fiyat tanımlama
lib/ai-labels.ts              işlem ve hata türlerinin Türkçe adları
lib/validations/ai-admin.ts   bütçe ve fiyat şemaları
```

**Sayılan istek:** `status ∈ {SUCCESS, ERROR}` ve `cached = false`. Önbellekten dönenler ve `BLOCKED` kayıtlar maliyete, bütçeye ve günlük limite sayılmaz; raporda ayrı gösterilir. Demo sağlayıcının maliyeti 0 yazılır.

**Fiyat çözümleme (`resolvePrice`):** İsteğin tarihinde geçerli (`effectiveFrom ≤ tarih`) en yeni **şirket** fiyatı; yoksa en yeni **sistem** fiyatı; o da yoksa maliyet `null` (uydurulmaz) ve rapor "fiyatı tanımlı olmayan kullanım" uyarısı verir. Benzersizlik: `(companyId, provider, model, effectiveFrom)`; aynı gün için tekrar girilen fiyat günceller.

**Yeniden hesaplama (`setModelPrice`):** Fiyat, geçerlilik gününün İstanbul gece yarısından itibaren geçerlidir (gelecek tarih reddedilir). Aynı işlemde şirketin bu sağlayıcı/model kayıtlarının maliyeti `[effectiveFrom, şirketin bir sonraki fiyatı)` aralığında tek bir SQL `UPDATE` ile yeniden hesaplanır: `round((promptTokens × girdi + completionTokens × çıktı) / 1e6, 6)`. Gemini düşünme tokenleri `completionTokens` içindedir (çıktı olarak ücretlendirilir). Fiyat değişikliği denetim kaydına (`ai.price-set`) kaç kaydın etkilendiğiyle yazılır.

**Bütçe uyarıları (`checkBudgetAlerts`):** Bu ayın tahmini harcaması bütçeye bölünür. `≥ %100` ise `limitAlertSentAt`, eşik üstündeyse `lastAlertSentAt` bu ayın başından eskiyse koşullu `updateMany` ile "sahiplenilir"; yalnızca sahiplenen süreç bildirim gönderir (eşzamanlı isteklerde çift bildirim olmaz). Doğrudan bütçe aşılınca iki alan birlikte işaretlenir ve yalnızca "doldu" uyarısı gider. Bildirim aktif ADMIN üyelerine `AI_BUDGET_WARNING` türüyle gider ve kullanıcının `aiBudget` tercihine uyar. Bütçe veya eşik değiştirilirse iki alan sıfırlanıp yeniden değerlendirilir. Uyarı hatası AI yanıtını bozmaz.

**Yeniden deneme kaydı:** `AIUsageLog.attempts` sağlayıcıya yapılan deneme sayısını tutar (yalnızca geçici hatalar tekrar denenir, en fazla 3).

**Gizlilik:** Kullanım raporu kişi başına yalnızca istek/token/maliyet sayılarını gösterir; prompt ve yanıt içerikleri hiçbir zaman kaydedilmediği için raporda da yoktur. Kişi adları yalnızca aynı şirketin üyelerinden çözülür.

## 9.3 Son dokunuşlar (Aşama 7)

```
services/pdf/report-pdf.ts       rapor → PDF (pdfkit, gömülü Geist yazı tipi)
services/reminder.service.ts     görev/toplantı hatırlatmaları (zamanlayıcı + kullanıcı kapsamı)
lib/api/cron-auth.ts             zamanlayıcı uçlarının sabit süreli Bearer kontrolü
components/work/pager.tsx        URL tabanlı sayfalama
```

**PDF:** `reportPdf()` önce `getReport()` ile sahiplik kuralını uygular (başkasının raporu 404), sonra aynı `ReportData` anlık görüntüsünden PDF üretir; web sayfasıyla aynı veri ve görünürlük. pdfkit `serverExternalPackages` ile paketlenmeden yüklenir. Standart PDF yazı tiplerinde Türkçe harfler olmadığından `assets/fonts/Geist-*.ttf` gömülür; dosyalar `outputFileTracingIncludes` ile yalnızca PDF rotasının production çıktısına eklenir (anahtar picomatch kalıbı olduğu için köşeli parantezler kaçışlıdır). AI yorumu markdown'dan sade bloklara çevrilir ve ayrı, etiketli bölümde basılır.

**Hatırlatmalar:** `runReminders(now, scope)` üç tür bildirim üretir: teslimi bugün/yarın (İstanbul günü) olan açık görev, son 30 günde teslimi geçmiş açık görev, 24 saat içinde başlayacak toplantı. Her bildirimin `dedupeKey` değeri vardır (`task-due:{id}:{gün}`, `task-overdue:{id}:{teslim günü}`, `meeting:{id}:{başlangıç}`); `(userId, dedupeKey)` benzersiz indeksi ve `createMany({ skipDuplicates })` ile aynı hatırlatma iki kez yazılmaz, eşzamanlı çalıştırmalar da güvenlidir. Anahtar teslim/başlangıç tarihini içerdiği için tarih değişirse yeni hatırlatma gider. Alıcılar aktif üyeliğe göre süzülür, `notify()` bildirim tercihine uyar.
- Tetikleyiciler: `/api/cron/reminders` (tüm şirketler; Vercel Cron, GitHub Actions veya sistem cron'u ile örn. saatte bir) ve uygulama kabuğu (`app/(app)/layout.tsx`): okunmamış sayısından önce `ensureUserReminders()` yalnızca o kullanıcı ve aktif şirket için çalışır; süreç belleğinde kişi başı 10 dakikalık sınır vardır, hata olursa loglanır ve sayfa etkilenmez. Menü ve zil aynı istekte React `cache()` ile tek hesap paylaşır.

**Filtreler ve sayfalama:** Görev sorgusu `taskWhere()` içinde birleşir (görünürlük kuralı + filtreler + teslim aralığı). Liste görünümü `listTasksPage()` ile sunucuda sıralanır ve `skip/take` ile sayfalanır; sıralamalar kararlı olsun diye her zaman `id` ile biter. "Teslim tarihi" sıralamasında açık görevler (`completedAt` boş) önce gelir; tarihsizler sonda. Kanban ve proje sayfası `listTasks()` ile en fazla 500 görev alır. Sayfa ve filtreler URL'de tutulur; aralık dışı sayfa son sayfaya çekilir.

**Güvenlik başlıkları:** `next.config.ts` tüm yanıtlara CSP (`default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, görseller yalnızca `data:`/`blob:`), `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` ve production'da HSTS ekler. Nonce kullanılmaz: nonce her isteği dinamik yapar ve Cache Components'in önceden üretilen statik kabuğunu kaldırır; bu yüzden betiklerde `'unsafe-inline'` vardır. `upgrade-insecure-requests` eklenmedi (HTTPS'i HSTS zorunlu kılar; yerelde http://localhost bozulmaz).

**Hata sınırları:** `app/(app)/error.tsx` (kabuk korunur), `app/error.tsx` (giriş/kayıt/davet/başlangıç), `app/global-error.tsx` (kök düzen; kendi `<html>` etiketiyle). Hepsi `retry()` ile sayfa verisini yeniden çeker ve yalnızca hata kodunu (`digest`) gösterir.

## 9.4 Herkese açık demo (Aşama 8)

```
lib/demo/accounts.ts             demo hesapları, şirket slug'ı, demo AI limitleri (server-only değil: seed CLI de kullanır)
lib/demo/guard.ts                isDemoMode(), assertNotDemoUser/Company, arayüz için isDemoLocked*
prisma/seed-demo.ts              seedDemo(): demo şirketini tek transaction içinde baştan kurar
services/demo.service.ts         resetDemo(): yalnızca DEMO_MODE açıkken seedDemo(publicDemo)
app/api/cron/demo-reset          gece sıfırlaması (authorizeCron, maxDuration 60)
app/api/demo/sign-in             "Demo olarak dene": sunucu tarafında signInEmail
components/demo/                 DemoLock (fieldset disabled + açıklama), DemoSignIn
vercel.json                      derlemede migrate deploy, zamanlanmış görevler
```

**İki anahtar:** Kısıtlar yalnızca `DEMO_MODE=true` iken ve yalnızca `isDemo = true` işaretli kayıtlarda uygulanır. Kullanıcı düzeyindeki işlemler (`updateProfile`, `setAvatar`, oturum kapatma, parola, şirket oluşturma) `user.isDemo`, şirket düzeyindekiler (`updateCompany`, logo, üye rolü/durumu, davet, AI bütçesi ve fiyatları) `company.isDemo` ile korunur. Kontroller servis katmanındadır; arayüzdeki kilit yalnızca bilgilendirir. Hata kodu `DEMO_RESTRICTED` (403). Görev, iş kaydı, proje, toplantı, not, rapor ve ekip işlemleri serbesttir: gece sıfırlaması onları geri getirir.

**Better Auth yüzeyi:** Uygulamanın kendi uçlarıyla değiştirdiği Better Auth uçları (`/update-user`, `/change-password`, `/revoke-session(s)`, `/delete-user`, parola sıfırlama vb.) demo modundan bağımsız olarak `disabledPaths` ile HTTP'ye kapatılır; aksi halde servis katmanındaki kontroller ve denetim kaydı atlanabilirdi. `disabledPaths` yalnızca HTTP yönlendiricisini etkiler; sunucu içi `auth.api.*` çağrıları çalışır. Demo modunda `emailAndPassword.disableSignUp` açıktır.

**Demo girişi:** `POST /api/demo/sign-in { role }` rolü Zod ile doğrular, IP başına dakikada 10 istekle sınırlar ve `auth.api.signInEmail()` çağırır; oturum çerezini `nextCookies` eklentisi yazar. Giriş sayfasına yalnızca rol etiketi ve açıklaması gider; e-posta ve parola sunucuda kalır.

**Sıfırlama:** `seedDemo()` parola karmasını transaction dışında üretir, sonra tek transaction'da demo şirketini (slug + `isDemo`) siler ve yeniden kurar. Kullanıcılar silinmez, `upsert` ile ad/unvan/fotoğraf/parola varsayılana döner; böylece açık oturumlar geçerli kalır ve aktif şirket çözümlemesi yeni şirkete düşer. Örnek verinin tarihleri her çağrıda `now` değerinden hesaplanır (eskiden modül yüklendiği güne sabitti; uzun çalışan sunucuda bayatlardı). Gerçek şirketlere dokunulmaz. `publicDemo` iken demo şirketine `DEMO_AI_LIMITS` uygulanır; AI koruması günlük istek/token limitlerine dayanır, çünkü `gemini-3.5-flash` için fiyat tanımlı olmadığından aylık bütçe tahmini maliyet saymaz.

**Denetim kaydı ve sıfırlama:** `AuditLog.company` ilişkisi `onDelete: SetNull`'dır (gerçek bir şirket silinse de denetim izi kalır). Bu yüzden `seedDemo()` şirketi silmeden önce demo şirketinin kayıtlarını, kullanıcıları güncelledikten sonra da demo hesaplarına ait sahipsiz kayıtları siler. Ardından uygulamanın gerçek işlemlerde yazdığı metadata biçimiyle geçmiş tarihli bir yönetim geçmişi yazar; denetim ekranı demoda boş görünmez. Örnek verinin gün farkları iş günüdür (`businessToCalendar`); 0 her zaman bugündür.

**Gizli anahtar:** `lib/auth/secret.ts`, production çalışma zamanında `BETTER_AUTH_SECRET` eksik, 32 karakterden kısa veya `.env.example` yer tutucusuysa açılışı durdurur; `next build` aşamasında ve geliştirme/test ortamında engellemez.

**Migration bağlantısı:** `prisma.config.ts` migration'lar için `DIRECT_URL`, yoksa `DATABASE_URL` kullanır (Neon'un havuzlu bağlantısı migration kilitleriyle uyumsuzdur). Uygulama her zaman `DATABASE_URL` kullanır.

## 10. Yerel geliştirme veritabanı

Sistemde PostgreSQL kurulu olmayabileceği için `scripts/db-dev.ts`, `@embedded-postgres` paketindeki PostgreSQL 17 ikili dosyalarıyla yerel bir sunucu çalıştırır. PostgreSQL, ASCII dışı karakter içeren yollarla çalışamadığından ikili dosyalar ve veri klasörü `~/.project-ai-assistant/` altına kopyalanır. Windows'un Türkçe yerel ayar adı da aynı sorunu çıkardığı için veritabanı `UTF8` kodlama ve `C` yerel ayarıyla oluşturulur. Düzgün kapanmamış bir sunucu açılışta kurtarma yaptığı için başlatma betiği bağlantıyı 3 dakikaya kadar bekler; daha erken vazgeçmek kurtarmayı yarıda keserdi. Production ortamında yönetilen bir PostgreSQL kullanılmalıdır.

## 11. Bilinen sınırlamalar / sonraki adımlar

- Uygulama API'lerindeki rate limiter ve kişisel hatırlatma sınırı süreç belleğindedir. Birden fazla sunucu örneğiyle (ör. Vercel) çalışırken sınırlar örnek başına uygulanır; Redis gibi paylaşılan bir depoya taşınmalıdır (arayüz buna hazır).
- E-posta gönderim altyapısı yok: davet bağlantıları yöneticiye gösterilir ve elle paylaşılır, e-posta doğrulaması kapalıdır.
- `C` yerel ayarı nedeniyle veritabanı düzeyindeki metin sıralaması Türkçe alfabeye göre değildir; arama `lib/search.ts` varyantlarıyla telafi edilir. Production'da `tr-TR` ICU collation önerilir.
- Şirket logosu ve profil fotoğrafları veritabanında data URL olarak saklanır; ölçeklenince nesne depolamaya taşınmalıdır.
- Hatırlatmalar yalnızca uygulama içidir (e-posta/push yok).
- `npm audit` temiz (0 zafiyet). Prisma 7 `effect` paketinin açıklı 3.20.0 sürümüne sabitliyordu; `package.json` içindeki `overrides` ile aynı ana sürümün düzeltilmiş 3.22.6 sürümü kullanılır (Prisma'yı 6'ya düşüren otomatik düzeltme uygulanmadı). Prisma bağımlılığını güncellediğinde bu satır kaldırılabilir.
