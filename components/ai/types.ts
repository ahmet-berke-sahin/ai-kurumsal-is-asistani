/** İstemciye gönderilen AI erişim durumu (anahtar veya sağlayıcı ayrıntısı içermez). */
export type AIAccess = {
  /** Kullanıcı şu an AI özelliklerini kullanabilir mi? */
  available: boolean;
  /** Demo sağlayıcı (gerçek AI değil) etkin mi? */
  demo: boolean;
  /** available=false ise kullanıcıya gösterilecek kısa açıklama. */
  reason: string | null;
};
