# Uygulama Durumu

Son güncelleme: 15 Aralık 2026 · Geçici ürün adı: **Project AI Assistant**

| Aşama | Kapsam | Durum |
| --- | --- | --- |
| 1 | Temel altyapı | ✅ Tamamlandı |
| 2 | Profesyonel arayüz (sidebar, dashboard, ayarlar) | ⏳ Sıradaki |
| 3 | İş yönetimi (iş kayıtları, görevler, projeler, toplantılar, notlar) | ⬜ |
| 4 | Yapay zekâ (OpenAI + Gemini, analiz, asistan, raporlama) | ⬜ |
| 5 | Şirket yönetimi (admin paneli) | ⬜ |
| 6 | AI maliyet yönetimi | ⬜ |
| 7 | Son dokunuşlar (PDF, bildirimler, testler, production) | ⬜ |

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
- Üst bar: şirket değiştirici, kullanıcı menüsü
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
- Profil fotoğrafı, şifre değiştirme ve bildirim tercihleri arayüzü Aşama 2'de (Ayarlar).

---

## Sıradaki: Aşama 2 — Profesyonel arayüz

- Sol navigasyon menüsü (Genel Bakış, İş Kayıtlarım, Görevler, Projeler, Toplantılar, Notlar, AI Asistanı, Raporlar, Bildirimler, Ayarlar + yönetici bölümleri)
- Mobil/tablet için daraltılabilir menü
- Dashboard düzeni ve boş durum (empty state) ekranları
- Kullanıcı ayarları: profil, şifre değiştirme, bildirim tercihleri
- Henüz geliştirilmemiş modüllere sahte buton koyulmayacak: menü öğeleri ilgili modül hazır oldukça etkinleşecek

## Dış bağlantılar / API anahtarları

| Gereksinim | Ne zaman | Durum |
| --- | --- | --- |
| `OPENAI_API_KEY` | Aşama 4 | Bekleniyor |
| `GEMINI_API_KEY` | Aşama 4 | Bekleniyor |
| Production PostgreSQL (`DATABASE_URL`) | Yayına alma | Gerekmiyor (yerel sunucu kullanılıyor) |

Yapay zekâ entegrasyonu henüz yazılmadı ve canlı olarak test edilmedi.
