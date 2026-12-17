/**
 * Demo şirketi için örnek iş verileri: projeler, görevler, iş kayıtları,
 * toplantılar, notlar ve bildirimler.
 *
 * Tüm tarihler seed'in çalıştığı güne göre hesaplanır; böylece demo
 * dashboard'u her zaman "bugün", "bu hafta" ve "geciken" verileri gösterir.
 */
import type { Prisma, Priority, TaskStatus } from "../lib/generated/prisma/client";
import { addDays, startOfDay } from "../lib/utils/dates";

type Users = { selin: string; mert: string; burak: string; zeynep: string };

/**
 * `now` her çağrıda verilir: sürekli çalışan bir sunucuda (gece sıfırlaması) "bugün"
 * modül yüklendiği güne sabitlenmesin. `prisma` bir işlem (transaction) istemcisi de olabilir.
 */
export async function seedWorkData(prisma: Prisma.TransactionClient, companyId: string, teamId: string, u: Users, now = new Date()) {
  const today = startOfDay(now);
  /**
   * Örnek verideki gün farkları iş günüdür: toplantı, teslim ve iş kayıtları hafta sonuna düşmez.
   * 0 her zaman bugündür (dashboard'daki "bugün" göstergeleri için), sıfırlama hafta sonu yapılsa bile.
   */
  const isWeekend = (calendarDays: number) => [0, 6].includes(new Date(addDays(today, calendarDays).getTime() + 12 * 3_600_000).getUTCDay());
  const businessToCalendar = (days: number) => {
    let calendar = 0;
    for (let left = Math.abs(days); left > 0; ) {
      calendar += Math.sign(days);
      if (!isWeekend(calendar)) left--;
    }
    return calendar;
  };
  /** Bugünden `days` iş günü sonra (negatifse önce), İstanbul saatiyle `hour:minute`. */
  const at = (days: number, hour = 10, minute = 0) =>
    new Date(addDays(today, businessToCalendar(days)).getTime() + (hour * 60 + minute) * 60_000);
  /** PostgreSQL DATE sütunları için takvim günü (UTC gece yarısı). */
  const dateOnly = (days: number) => new Date(`${at(days, 12).toISOString().slice(0, 10)}T00:00:00.000Z`);
  // ------------------------------------------------------------------ Projeler
  const projectDefs = [
    {
      key: "mobile",
      name: "Mobil Uygulama Geliştirme",
      description: "Müşteriler için iOS ve Android mobil uygulamasının tasarımı ve geliştirilmesi.",
      status: "ACTIVE" as const,
      start: -45,
      end: 30,
      members: [u.mert, u.burak, u.zeynep],
    },
    {
      key: "web",
      name: "Kurumsal Web Platformu",
      description: "Şirketin yeni kurumsal web sitesi ve içerik yönetim altyapısı.",
      status: "ACTIVE" as const,
      start: -30,
      end: 45,
      members: [u.mert, u.burak, u.zeynep],
    },
    {
      key: "crm",
      name: "CRM Sistemi",
      description: "Satış ve müşteri ilişkileri süreçleri için CRM entegrasyonu.",
      status: "ACTIVE" as const,
      start: -60,
      end: 15,
      members: [u.mert, u.burak, u.selin],
    },
    {
      key: "portal",
      name: "Müşteri Portalı",
      description: "Müşterilerin taleplerini ve faturalarını takip edebileceği self-servis portal.",
      status: "PLANNING" as const,
      start: 7,
      end: 90,
      members: [u.mert, u.zeynep],
    },
  ];

  const projects: Record<string, string> = {};
  for (const p of projectDefs) {
    const project = await prisma.project.create({
      data: {
        companyId,
        teamId,
        name: p.name,
        description: p.description,
        status: p.status,
        startDate: dateOnly(p.start),
        endDate: dateOnly(p.end),
        ownerId: u.mert,
        members: {
          create: p.members.map((userId) => ({ userId, role: userId === u.mert ? ("OWNER" as const) : ("MEMBER" as const) })),
        },
      },
    });
    projects[p.key] = project.id;
  }

  // ------------------------------------------------------------------ Görevler
  type T = {
    title: string;
    project?: string;
    assignee: string;
    status: TaskStatus;
    priority: Priority;
    due?: number;
    doneAt?: [number, number];
    description?: string;
  };
  const tasks: T[] = [
    // Burak — Yazılım Geliştirici
    { title: "Kimlik doğrulama API'sini tamamla", project: "mobile", assignee: u.burak, status: "DONE", priority: "HIGH", due: -3, doneAt: [-4, 16] },
    { title: "Push bildirim servisini entegre et", project: "mobile", assignee: u.burak, status: "DONE", priority: "MEDIUM", due: 0, doneAt: [0, 11] },
    { title: "Ödeme ekranı API bağlantısı", project: "mobile", assignee: u.burak, status: "IN_PROGRESS", priority: "HIGH", due: 3 },
    { title: "CRM veri aktarım betiği", project: "crm", assignee: u.burak, status: "WAITING", priority: "MEDIUM", due: 5, description: "Satış ekibinden örnek veri bekleniyor." },
    { title: "Web platformu performans iyileştirmesi", project: "web", assignee: u.burak, status: "TODO", priority: "LOW", due: 10 },
    { title: "Hata kayıt (logging) altyapısını kur", project: "web", assignee: u.burak, status: "IN_PROGRESS", priority: "URGENT", due: -1 },
    { title: "Birim testlerini güncelle", project: "mobile", assignee: u.burak, status: "DONE", priority: "LOW", doneAt: [-2, 15] },
    // Zeynep — UI/UX Tasarımcısı
    { title: "Mobil uygulama ana ekran tasarımı", project: "mobile", assignee: u.zeynep, status: "DONE", priority: "HIGH", due: -1, doneAt: [-1, 17] },
    { title: "Tasarım sistemi bileşen kütüphanesi", project: "web", assignee: u.zeynep, status: "IN_PROGRESS", priority: "MEDIUM", due: 6 },
    { title: "Müşteri portalı kullanıcı akışları", project: "portal", assignee: u.zeynep, status: "TODO", priority: "MEDIUM", due: 12 },
    { title: "Müşteri sunumunu hazırla", project: "mobile", assignee: u.zeynep, status: "TODO", priority: "HIGH", due: 1 },
    { title: "Kullanılabilirlik testi raporu", project: "mobile", assignee: u.zeynep, status: "WAITING", priority: "MEDIUM", due: -2, description: "Test katılımcılarının geri bildirimleri bekleniyor." },
    { title: "Web sitesi ikon setinin güncellenmesi", project: "web", assignee: u.zeynep, status: "DONE", priority: "LOW", doneAt: [-5, 14] },
    // Mert — Proje Yöneticisi
    { title: "Sprint 14 planlamasını tamamla", project: "mobile", assignee: u.mert, status: "DONE", priority: "HIGH", doneAt: [-3, 10] },
    { title: "CRM teslim planını müşteriyle netleştir", project: "crm", assignee: u.mert, status: "IN_PROGRESS", priority: "URGENT", due: 2 },
    { title: "Müşteri portalı kapsam dokümanı", project: "portal", assignee: u.mert, status: "IN_PROGRESS", priority: "MEDIUM", due: 8 },
    { title: "Proje bütçe revizyonu", project: "web", assignee: u.mert, status: "TODO", priority: "HIGH", due: -2 },
    { title: "Haftalık durum raporu", assignee: u.mert, status: "DONE", priority: "MEDIUM", doneAt: [0, 9] },
    // Selin — İK Uzmanı (Admin)
    { title: "Yeni çalışan oryantasyon planı", assignee: u.selin, status: "IN_PROGRESS", priority: "MEDIUM", due: 4 },
    { title: "CRM kullanıcı eğitim takvimi", project: "crm", assignee: u.selin, status: "TODO", priority: "MEDIUM", due: 7 },
    { title: "Performans değerlendirme formlarını topla", assignee: u.selin, status: "WAITING", priority: "HIGH", due: -1, description: "Üç ekip yöneticisinden form bekleniyor." },
    { title: "Yan haklar politikası güncellemesi", assignee: u.selin, status: "DONE", priority: "LOW", doneAt: [-1, 15] },
    { title: "İşe alım ilanlarını yayınla", assignee: u.selin, status: "DONE", priority: "MEDIUM", doneAt: [0, 10] },
  ];

  let position = 0;
  for (const t of tasks) {
    await prisma.task.create({
      data: {
        companyId,
        projectId: t.project ? projects[t.project] : null,
        title: t.title,
        description: t.description ?? null,
        status: t.status,
        priority: t.priority,
        dueDate: t.due !== undefined ? at(t.due, 18) : null,
        completedAt: t.doneAt ? at(t.doneAt[0], t.doneAt[1]) : null,
        assigneeId: t.assignee,
        creatorId: u.mert,
        position: position++,
      },
    });
  }

  // ------------------------------------------------------------------ İş kayıtları
  type W = { user: string; day: number; title: string; content: string; project?: string; category: string; completed: string[]; pending: string[] };
  const workLogs: W[] = [
    {
      user: u.zeynep,
      day: 0,
      title: "ABC müşteri toplantısı ve mobil tasarım teslimi",
      content:
        "Bugün ABC şirketiyle müşteri toplantısı gerçekleştirdim. Mobil uygulamanın tasarımını tamamladım. Yazılım ekibinden API bağlantısı için dönüş bekliyorum. Yarın müşteri sunumunu hazırlamam gerekiyor.",
      project: "mobile",
      category: "Tasarım",
      completed: ["ABC müşteri toplantısı", "Mobil uygulama tasarımı"],
      pending: ["API bağlantısı için yazılım ekibinden dönüş"],
    },
    { user: u.zeynep, day: -2, title: "Kullanılabilirlik testleri", content: "Beş kullanıcıyla mobil uygulama prototipi üzerinde kullanılabilirlik testi yaptım. Ödeme akışında iki önemli sorun tespit edildi.", project: "mobile", category: "Araştırma", completed: ["5 kullanıcıyla test"], pending: ["Test raporunun yazılması"] },
    { user: u.zeynep, day: -4, title: "Tasarım sistemi renk paleti", content: "Kurumsal web platformu için renk paleti ve tipografi ölçeklerini belirledim, bileşen kütüphanesine başladım.", project: "web", category: "Tasarım", completed: ["Renk paleti", "Tipografi ölçeği"], pending: ["Bileşen kütüphanesi"] },
    { user: u.zeynep, day: -6, title: "İkon seti güncellemesi", content: "Web sitesindeki eski ikonları yeni çizgi stiline uygun şekilde yeniledim.", project: "web", category: "Tasarım", completed: ["İkon seti"], pending: [] },

    { user: u.burak, day: 0, title: "Push bildirim entegrasyonu", content: "Mobil uygulamaya push bildirim servisini entegre ettim ve iOS/Android cihazlarda test ettim. Ödeme ekranı API'si üzerinde çalışmaya başladım.", project: "mobile", category: "Geliştirme", completed: ["Push bildirim servisi"], pending: ["Ödeme ekranı API bağlantısı"] },
    { user: u.burak, day: -1, title: "Logging altyapısı araştırması", content: "Web platformu için merkezi hata kayıt altyapısı seçeneklerini karşılaştırdım. Kurulum yarın tamamlanacak.", project: "web", category: "Geliştirme", completed: ["Logging seçenek analizi"], pending: ["Logging kurulumu"] },
    { user: u.burak, day: -2, title: "Birim testleri", content: "Kimlik doğrulama modülünün birim testlerini güncelledim, kapsama oranı %82'ye çıktı.", project: "mobile", category: "Test", completed: ["Kimlik doğrulama testleri"], pending: [] },
    { user: u.burak, day: -4, title: "Kimlik doğrulama API'si tamamlandı", content: "JWT tabanlı oturum yenileme dahil kimlik doğrulama API'sini tamamlayıp kod incelemesine gönderdim.", project: "mobile", category: "Geliştirme", completed: ["Kimlik doğrulama API'si"], pending: ["Kod incelemesi geri bildirimi"] },
    { user: u.burak, day: -5, title: "CRM veri modeli", content: "CRM sistemi için müşteri ve fırsat veri modellerini çıkardım. Satış ekibinden örnek veri bekliyorum.", project: "crm", category: "Analiz", completed: ["Veri modeli taslağı"], pending: ["Satış ekibinden örnek veri"] },

    { user: u.mert, day: 0, title: "Haftalık durum raporu ve CRM görüşmesi", content: "Haftalık durum raporunu yönetime gönderdim. CRM projesi teslim tarihini müşteriyle görüştüm, yeni plan bu hafta netleşecek.", project: "crm", category: "Proje Yönetimi", completed: ["Haftalık durum raporu"], pending: ["CRM teslim planı onayı"] },
    { user: u.mert, day: -3, title: "Sprint 14 planlaması", content: "Mobil uygulama ekibiyle sprint 14 planlamasını yaptık. 21 puanlık iş alındı.", project: "mobile", category: "Proje Yönetimi", completed: ["Sprint planlama"], pending: [] },
    { user: u.mert, day: -5, title: "Müşteri portalı başlangıç toplantısı", content: "Müşteri portalı projesinin başlangıç toplantısını yaptık; kapsam dokümanı hazırlanacak.", project: "portal", category: "Toplantı", completed: ["Başlangıç toplantısı"], pending: ["Kapsam dokümanı"] },

    { user: u.selin, day: 0, title: "İşe alım ilanları yayınlandı", content: "Yazılım geliştirici ve satış uzmanı pozisyonları için işe alım ilanlarını yayınladım. Oryantasyon planı üzerinde çalışmaya devam ediyorum.", category: "İnsan Kaynakları", completed: ["İşe alım ilanları"], pending: ["Oryantasyon planı"] },
    { user: u.selin, day: -1, title: "Yan haklar politikası", content: "Güncellenen yan haklar politikasını yönetim onayından geçirip çalışanlarla paylaştım.", category: "İnsan Kaynakları", completed: ["Yan haklar politikası"], pending: [] },
    { user: u.selin, day: -3, title: "Performans değerlendirme süreci", content: "Yıl sonu performans değerlendirme formlarını ekip yöneticilerine gönderdim; dönüşleri bekliyorum.", category: "İnsan Kaynakları", completed: ["Formların gönderilmesi"], pending: ["Yöneticilerden form dönüşleri"] },
  ];

  for (const w of workLogs) {
    await prisma.workLog.create({
      data: {
        companyId,
        userId: w.user,
        projectId: w.project ? projects[w.project] : null,
        title: w.title,
        content: w.content,
        category: w.category,
        workDate: dateOnly(w.day),
        completedItems: w.completed,
        pendingItems: w.pending,
        createdAt: at(w.day, 18),
      },
    });
  }

  // ------------------------------------------------------------------ Toplantılar
  type M = { title: string; day: number; hour: number; project?: string; organizer: string; participants: string[]; location?: string; description?: string; decisions?: string[]; note?: string };
  const meetings: M[] = [
    { title: "Sprint 15 planlama", day: 1, hour: 10, project: "mobile", organizer: u.mert, participants: [u.mert, u.burak, u.zeynep], location: "Toplantı Odası 2" },
    { title: "CRM müşteri sunumu", day: 2, hour: 14, project: "crm", organizer: u.mert, participants: [u.mert, u.selin, u.burak], location: "ABC Holding — Merkez Ofis" },
    { title: "Performans değerlendirme görüşmeleri", day: 3, hour: 11, organizer: u.selin, participants: [u.selin, u.mert] },
    { title: "Haftalık ekip toplantısı", day: 4, hour: 9, organizer: u.mert, participants: [u.selin, u.mert, u.burak, u.zeynep], location: "Online" },
    {
      title: "Mobil tasarım inceleme",
      day: -2,
      hour: 15,
      project: "mobile",
      organizer: u.zeynep,
      participants: [u.mert, u.burak, u.zeynep],
      decisions: ["Ana ekran tasarımı onaylandı", "Ödeme akışı sadeleştirilecek", "Karanlık tema ikinci sürüme bırakıldı"],
      note: "Ana ekran tasarımı ekip tarafından onaylandı. Ödeme akışında adım sayısının 4'ten 3'e düşürülmesine karar verildi. Burak API tarafında gerekli değişiklikleri değerlendirecek.",
    },
    {
      title: "Müşteri portalı başlangıç toplantısı",
      day: -5,
      hour: 13,
      project: "portal",
      organizer: u.mert,
      participants: [u.mert, u.zeynep],
      decisions: ["İlk sürüm kapsamı: talep takibi ve fatura görüntüleme"],
      note: "Portalın ilk sürümünde talep oluşturma, talep takibi ve fatura görüntüleme yer alacak.",
    },
  ];

  for (const m of meetings) {
    await prisma.meeting.create({
      data: {
        companyId,
        projectId: m.project ? projects[m.project] : null,
        title: m.title,
        description: m.description ?? null,
        startsAt: at(m.day, m.hour),
        endsAt: at(m.day, m.hour + 1),
        location: m.location ?? null,
        organizerId: m.organizer,
        decisions: m.decisions ?? [],
        participants: { create: m.participants.map((userId) => ({ userId })) },
        notes: m.note ? { create: { authorId: m.organizer, content: m.note } } : undefined,
      },
    });
  }

  // ------------------------------------------------------------------ Notlar
  await prisma.note.createMany({
    data: [
      { companyId, authorId: u.burak, title: "Kişisel: öğrenilecekler", content: "Prisma driver adapter'ları ve React Server Components önbellekleme konularına bak.", visibility: "PRIVATE" },
      { companyId, authorId: u.mert, projectId: projects.mobile, title: "Mobil uygulama sürüm takvimi", content: "Beta: 3 hafta sonra · Mağaza yayını: 6 hafta sonra", visibility: "COMPANY", pinned: true },
      { companyId, authorId: u.selin, title: "Kişisel: mülakat soruları", content: "Teknik mülakat için soru havuzu taslağı.", visibility: "PRIVATE" },
    ],
  });

  // ------------------------------------------------------------------ Bildirimler
  // Teslim/gecikme/toplantı hatırlatmaları burada eklenmez: services/reminder.service.ts gerçek verilerden üretir.
  const n = (userId: string, type: "TASK_ASSIGNED" | "ANNOUNCEMENT", title: string, body: string, hoursAgo: number, read = false) => ({
    userId,
    companyId,
    type,
    title,
    body,
    createdAt: new Date(now.getTime() - hoursAgo * 3_600_000),
    readAt: read ? now : null,
  });
  await prisma.notification.createMany({
    data: [
      n(u.selin, "ANNOUNCEMENT", "Yönetici duyurusu", "Yıl sonu toplantısı 27 Aralık'ta yapılacaktır.", 30, true),
      n(u.burak, "TASK_ASSIGNED", "Yeni görev atandı", "Mert Kaya size \"Ödeme ekranı API bağlantısı\" görevini atadı.", 3),
    ],
  });

  return { projects: projectDefs.length, tasks: tasks.length, workLogs: workLogs.length, meetings: meetings.length };
}
