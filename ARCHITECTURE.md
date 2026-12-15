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
  - `AppError` → uygun HTTP kodu (401/403/404/409/422/429),
  - `ZodError` → 422 + alan bazlı hatalar,
  - beklenmeyen hata → 500 (ayrıntı istemciye sızdırılmaz, loglara hassas veri yazılmaz),
  - `connection()` ile handler'ın build sırasında önceden render edilmesi engellenir.
- "Aktif şirket" uç noktaları `/api/companies/current/...` biçimindedir. URL'de `companyId` bulunmaz, şirket oturumdan çözülür.

| Uç nokta | Açıklama |
| --- | --- |
| `POST /api/auth/sign-up/email`, `/sign-in/email`, `/sign-out` | Better Auth |
| `GET /api/me` | Kullanıcı, üyelikler, aktif şirket, yetkiler |
| `GET/POST /api/companies` | Şirketlerim / şirket oluştur |
| `POST /api/companies/active` | Aktif şirketi değiştir |
| `GET /api/companies/current` | Aktif şirket bilgisi |
| `GET /api/companies/current/members` | Üyeler |
| `PATCH /api/companies/current/members/:id` | Rol / durum (ADMIN) |
| `GET/POST /api/companies/current/invitations` | Davetler (ADMIN) |
| `DELETE /api/companies/current/invitations/:id` | Daveti iptal et |
| `GET /api/invitations` | Bana gelen davetler |
| `POST /api/invitations/:id/accept` | Daveti kimlikle kabul et |
| `GET/POST /api/invitations/token/:token` | Davet önizleme / bağlantıyla kabul |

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
- **AI maliyeti:** Model fiyatları kodda değil `AIModelPrice` tablosunda tutulur. `AIUsageLog` sağlayıcının döndürdüğü gerçek token sayılarını saklar. Maliyet alanı açıkça `estimatedCostUsd` olarak adlandırıldı: gerçek fatura değil, tahmindir.
- **Raporlar:** `Report.data` (gerçek metrikler) ile `Report.aiNarrative` (AI yorumu) ayrı sütunlarda tutulur.
- **Denetim:** `AuditLog` yönetim işlemlerini (rol değişikliği, davet, devre dışı bırakma) kaydeder. `ActivityLog` görev ve proje geçmişini tutar.
- Kimlikler `cuid()` (uygulama tabloları) ve `UUID` (kimlik tabloları) biçimindedir; tahmin edilemezler.

## 8. Next.js 16 ve Cache Components

`cacheComponents` ve `partialPrefetching` açık. Next.js dokümantasyonuna göre bu iki özellik bir sonraki ana sürümde zorunlu olacak; proje baştan bu modele göre kuruldu:

- Oturum veya veritabanı okuyan her bileşen bir `<Suspense>` sınırı içindedir. Sayfanın statik iskeleti anında gösterilir, kullanıcıya özel içerik akış (streaming) ile gelir. Build çıktısında sayfalar `◐ Partial Prerender` olarak görünür.
- API route'ları `connection()` ile her zaman istek anında çalışır.
- `middleware.ts` yerine yeni `proxy.ts` kullanılır.

## 9. Yapay zekâ mimarisi (Aşama 4'te uygulanacak)

```
services/ai/
  providers/OpenAIProvider.ts   ┐
  providers/GeminiProvider.ts   ┘ ortak AIProvider arayüzü
  AIService.ts      → yetki + limit kontrolü, retry/backoff, kullanım kaydı, önbellek
  WorkAnalyzer.ts   → iş metni → Zod ile doğrulanmış yapılandırılmış çıktı
  WorkAssistant.ts  → yetkiye göre filtrelenmiş kayıtlar + soru → kaynaklı cevap
  ReportGenerator.ts→ gerçek metrikler + AI yorumu
```

Sağlayıcı `AI_PROVIDER` ortam değişkeniyle seçilir. API anahtarları yalnızca sunucuda kullanılır.

## 10. Yerel geliştirme veritabanı

Sistemde PostgreSQL kurulu olmayabileceği için `scripts/db-dev.ts`, `@embedded-postgres` paketindeki PostgreSQL 17 ikili dosyalarıyla yerel bir sunucu çalıştırır. PostgreSQL, ASCII dışı karakter içeren yollarla çalışamadığından ikili dosyalar ve veri klasörü `~/.project-ai-assistant/` altına kopyalanır. Windows'un Türkçe yerel ayar adı da aynı sorunu çıkardığı için veritabanı `UTF8` kodlama ve `C` yerel ayarıyla oluşturulur. Production ortamında yönetilen bir PostgreSQL kullanılmalıdır.

## 11. Bilinen sınırlamalar / sonraki adımlar

- Uygulama API'lerindeki rate limiter süreç belleğindedir. Birden fazla sunucu örneğiyle çalışırken Redis gibi paylaşılan bir depoya taşınmalıdır (arayüz buna hazır).
- E-posta gönderim altyapısı yok: davet bağlantıları yöneticiye gösterilir ve elle paylaşılır, e-posta doğrulaması kapalıdır.
- `C` yerel ayarı nedeniyle veritabanı düzeyindeki metin sıralaması Türkçe alfabeye göre değildir; gerektiğinde ICU collation eklenebilir.
