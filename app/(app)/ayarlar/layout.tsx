import { PageHeader } from "@/components/layout/page-header";
import { SettingsNav } from "@/components/settings/settings-nav";

export default function SettingsLayout({ children }: LayoutProps<"/ayarlar">) {
  return (
    <>
      <PageHeader title="Ayarlar" description="Hesap bilgilerinizi, güvenliğinizi ve bildirim tercihlerinizi yönetin." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <SettingsNav />
        <div className="grid min-w-0 content-start gap-6">{children}</div>
      </div>
    </>
  );
}
