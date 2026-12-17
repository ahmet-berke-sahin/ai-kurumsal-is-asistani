# Canlı demoyu yayına alma (GitHub + Neon + Vercel)

Bu rehber, projeyi CV'de paylaşılabilecek **herkese açık bir demo** olarak yayına almayı adım adım anlatır.
Üç ücretsiz hizmet kullanılır:

| Hizmet | Ne için | Ücret |
| --- | --- | --- |
| **GitHub** | Kaynak kodun barındırıldığı yer | Ücretsiz |
| **Neon** | Yönetilen PostgreSQL veritabanı | Ücretsiz plan |
| **Vercel** | Next.js uygulamasını çalıştırır, gece sıfırlamasını tetikler | Hobby (ücretsiz) plan |

Yapay zekâ için Google AI Studio'nun **ücretsiz (Free tier)** Gemini anahtarı kullanılır. Faturalandırma açık olmadığı sürece
ne siz ne de ziyaretçiler ödeme yaparsınız; kota dolarsa AI özellikleri o gün için "kullanılamıyor" uyarısı verir, uygulamanın geri kalanı çalışır.

> **Hesapları siz oluşturursunuz.** Parolaları ve anahtarları kimseyle paylaşmayın, sohbetlere yapıştırmayın; yalnızca ilgili hizmetin kendi
> ayar ekranına girin.

---

## Demo modu ne yapar?

`DEMO_MODE="true"` ortam değişkeni yalnızca bu tanıtım kurulumunda açılır:

- Giriş sayfasında **"Demoyu hemen deneyin"** kartı çıkar: Yönetici (Admin), Ekip Yöneticisi ve Çalışan rolleriyle tek tıkla giriş.
  Giriş sunucuda yapılır; demo parolası tarayıcıya gönderilmez. IP başına dakikada 10 deneme sınırı vardır.
- **Yeni kayıt kapalıdır** (sayfa ve Better Auth uç noktası). Ziyaretçilerden kişisel veri toplanmaz.
- Demo hesaplarında **parola, ad/unvan, profil fotoğrafı ve oturum kapatma**; demo şirketinde **ad, logo, roller, davetler ve AI bütçesi** değiştirilemez.
  Böylece bir ziyaretçi diğerlerinin deneyimini bozamaz. Arayüzde bu formlar kilitli görünür ve nedeni yazar.
- Görev, iş kaydı, proje, toplantı, not ve rapor oluşturmak **serbesttir**: uygulamanın asıl işlevleri denenebilir.
- Her sayfanın üstünde "Demo ortamı · veriler her gece sıfırlanır · gerçek kişisel bilgi girmeyin" şeridi görünür.
- **Her gece 03:00'te (TSİ)** `/api/cron/demo-reset` demo şirketini baştan kurar: ziyaretçilerin eklediği her şey silinir, tarihler o güne göre yeniden hesaplanır.
- Demo şirketinde sıkı AI limitleri vardır: hesap başına günde **25 istek** ve **60.000 token** (ücretsiz kotayı tüm ziyaretçiler paylaşır).

Demo modu kapalıyken (yerel geliştirme) bu kısıtların hiçbiri uygulanmaz.

---

## 1. GitHub deposu

1. <https://github.com> adresinde hesap açın (varsa giriş yapın).
2. Sağ üstteki **+** → **New repository**. Ad örneği: `ai-kurumsal-is-asistani`. **Public** seçin (CV'de kodu gösterebilmek için).
   *README, .gitignore, license eklemeyin*: proje zaten bunları içeriyor.
3. Bilgisayarınızda proje klasöründe (depo adresini kendi adresinizle değiştirin):

```powershell
git remote add origin https://github.com/<kullanici-adiniz>/<depo-adi>.git
```

```powershell
git push -u origin main
```

> `.env` dosyası `.gitignore` ile dışarıda tutulur; anahtarlarınız GitHub'a gitmez. Göndermeden önce `git status` çıktısında `.env` olmadığını kontrol edin.

## 2. Neon veritabanı

1. <https://neon.tech> → **Sign up** (GitHub hesabıyla girebilirsiniz).
2. **Create project**: Postgres sürümü **17**, bölge **AWS Europe Central 1 (Frankfurt)** (Vercel'deki `fra1` bölgesine yakın olsun diye).
3. Proje panelinde **Connect** düğmesine basın. İki bağlantı adresi alacaksınız:
   - **Pooled connection** (adreste `-pooler` geçer) → Vercel'de `DATABASE_URL`
   - **Direct connection** (*Connection pooling* kapalıyken görünen adres) → Vercel'de `DIRECT_URL` (migration'lar için)

   Adreslerin sonunda `?sslmode=require` olmalıdır.

## 3. Vercel projesi

1. <https://vercel.com> → **Sign up** → **Continue with GitHub**.
2. **Add New… → Project** → GitHub deponuzu seçip **Import**.
3. *Framework* otomatik **Next.js** gelir. Derleme komutu `vercel.json` içinde tanımlıdır (`prisma migrate deploy && next build`): her yayında migration'lar otomatik uygulanır.
4. **Environment Variables** bölümüne şunları ekleyin (hepsi *Production* için):

| Değişken | Değer |
| --- | --- |
| `DATABASE_URL` | Neon **pooled** adresi |
| `DIRECT_URL` | Neon **direct** adresi |
| `BETTER_AUTH_SECRET` | Rastgele en az 32 karakter. Üretmek için: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `BETTER_AUTH_URL` | Vercel adresiniz, ör. `https://<proje-adi>.vercel.app` (ilk yayından sonra kesinleşir, bkz. 5. adım) |
| `NEXT_PUBLIC_APP_URL` | `BETTER_AUTH_URL` ile aynı |
| `AI_PROVIDER` | `gemini` |
| `GEMINI_API_KEY` | Google AI Studio'daki ücretsiz anahtarınız |
| `GEMINI_MODEL` | `gemini-3.5-flash` |
| `GEMINI_THINKING_LEVEL` | `low` |
| `CRON_SECRET` | Rastgele en az 16 karakter (yukarıdaki komutla üretin) |
| `DEMO_MODE` | `true` |

5. **Deploy**. Yayın bitince Vercel size bir adres verir (ör. `https://<proje-adi>.vercel.app`). `BETTER_AUTH_URL` ve
   `NEXT_PUBLIC_APP_URL` farklıysa düzeltin ve **Deployments → … → Redeploy** ile yeniden yayınlayın.

## 4. Demo verisini ilk kez oluşturma

Veritabanı başta boştur. Sıfırlama ucunu bir kez elle çağırın (`<CRON_SECRET>` yerine kendi değerinizi yazın):

```powershell
curl.exe -H "Authorization: Bearer <CRON_SECRET>" https://<proje-adi>.vercel.app/api/cron/demo-reset
```

Başarılı yanıt örneği: `{"data":{"projects":4,"tasks":23,"workLogs":15,"meetings":6,...}}`.
Sonra siteyi açın ve "Demoyu hemen deneyin" düğmelerinden biriyle giriş yapın.

## 5. Zamanlanmış görevler

`vercel.json` iki zamanlanmış görev tanımlar; Vercel bunları otomatik kurar ve `CRON_SECRET` ile yetkilendirir:

| Uç | Zaman (UTC) | Türkiye saati |
| --- | --- | --- |
| `/api/cron/demo-reset` | `0 0 * * *` | 03:00 |
| `/api/cron/reminders` | `0 4 * * *` | 07:00 |

Hobby planında zamanlanmış görevler günde bir kez çalışır ve belirtilen saatin içinde herhangi bir dakikada tetiklenebilir.
Hatırlatmalar ayrıca her kullanıcı uygulamayı açtığında onun için üretilir. Kontrol: Vercel → proje → **Settings → Cron Jobs**.

## 6. CV'de paylaşma

- Canlı demo: `https://<proje-adi>.vercel.app` (bu projeninki: https://ai-kurumsal-is-asistani.vercel.app)
- Kaynak kod: `https://github.com/<kullanici-adiniz>/<depo-adi>` (bu projeninki: https://github.com/ahmet-berke-sahin/ai-kurumsal-is-asistani)

Ziyaretçiye giriş bilgisi vermenize gerek yoktur: giriş sayfasındaki düğmeler yeterlidir.

---

## Sorun giderme

- **Derleme `P1001` / veritabanına ulaşılamıyor:** `DIRECT_URL` ve `DATABASE_URL` değerlerini ve sonlarındaki `?sslmode=require` kısmını kontrol edin.
- **Giriş sonrası tekrar giriş sayfasına dönüyor:** `BETTER_AUTH_URL` gerçek Vercel adresiyle aynı olmalı (sonunda `/` olmadan). Değiştirdikten sonra yeniden yayınlayın.
- **Sıfırlama ucu 503:** `DEMO_MODE` `true` değil ya da `CRON_SECRET` 16 karakterden kısa. **401:** gönderilen değer `CRON_SECRET` ile aynı değil.
- **AI "kullanılamıyor" diyor:** Gemini ücretsiz kotası dolmuş olabilir (ertesi gün yenilenir) ya da kişi başı günlük demo limiti dolmuştur. Anahtarı ve `GEMINI_MODEL` değerini kontrol edin.
- **AI yanıtı bir dakikadan uzun sürüyor:** Gemini yavaş yanıt verdiğinde uygulama 45 saniye bekleyip yeniden dener. Yönetici panelindeki
  *Şirket → Yapay zekâ* ekranında ortalama süre ve yeniden deneme sayısı görünür. Aynı istek yerel bilgisayardan da yavaşsa sorun sağlayıcı tarafındadır.
  Sonuç 24 saat önbellekte tutulduğu için aynı gün tekrar istendiğinde anında gelir.

## Bilinmesi gerekenler

- **Canlıda doğrulandı (18 Aralık 2026):** bu rehberle Vercel (Hobby) ve Neon (ücretsiz, Frankfurt, Postgres 17) üzerinde kuruldu.
  Derleme sırasında migration'lar uygulandı; ilk sıfırlama elle tetiklendi; üç rolle giriş, yetki yönlendirmeleri, demo kilitleri ve Gemini yanıtları canlıda denendi.
  Zamanlanmış görevlerin (gece sıfırlaması, hatırlatmalar) ilk otomatik çalışması henüz gözlenmedi.
- Vercel, ilk yayında hesap sahibinden e-postayla kimlik doğrulaması isteyebilir.
- Neon'un **Copy snippet** düğmesi bazı gömülü tarayıcılarda panoya yazamaz; bu durumda parolayı gösterip adresi elle seçerek kopyalayın.
- API hız sınırları süreç belleğindedir; Vercel'de her sunucu örneği kendi sayacını tutar, bu yüzden sınırlar yaklaşık uygulanır.
  AI günlük limitleri ise veritabanında tutulduğu için kesindir.
- Gemini ücretsiz katmanında Google, istekleri ürünlerini geliştirmek için kullanabilir. Bu nedenle ziyaretçilerden gerçek kişisel bilgi girmemeleri istenir.
- Demo modu gerçek müşterilerin kullanacağı bir kurulumda **açılmamalıdır**.
