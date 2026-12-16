import type { Metadata } from "next";
import { Suspense } from "react";
import { Check, Minus } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PERMISSION_GROUPS, ROLE_DESCRIPTIONS } from "@/lib/permissions/labels";
import { can, ROLE_LABELS, ROLES } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";

export const metadata: Metadata = { title: "Roller ve izinler" };

export default function RolesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <Roles />
    </Suspense>
  );
}

async function Roles() {
  const ctx = await requirePageContext("member:read");
  const isAdmin = can(ctx.role, "member:update-role");

  return (
    <>
      <div className="grid gap-3 md:grid-cols-3">
        {ROLES.map((role) => (
          <Card key={role} className="gap-1.5 px-5 py-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              {ROLE_LABELS[role]}
              {role === ctx.role && <span className="rounded bg-accent px-1.5 py-0.5 text-[11px] font-medium text-accent-foreground">Sizin rolünüz</span>}
            </p>
            <p className="text-sm text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</p>
          </Card>
        ))}
      </div>

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CardTitle className="text-base">İzin tablosu</CardTitle>
          <CardDescription>
            Roller sabittir; her izin sunucu tarafında da denetlenir.{" "}
            {isAdmin ? "Bir çalışanın rolünü Çalışanlar sayfasından değiştirebilirsiniz." : "Rol değişiklikleri şirket yöneticisi tarafından yapılır."}
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto px-0">
          <table className="w-full min-w-[34rem] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-6 py-2.5 font-medium">İzin</th>
                {ROLES.map((r) => (
                  <th key={r} className="w-32 px-3 py-2.5 text-center font-medium">{ROLE_LABELS[r]}</th>
                ))}
              </tr>
            </thead>
            {PERMISSION_GROUPS.map((group) => (
              <tbody key={group.title} className="border-b last:border-b-0">
                <tr>
                  <th colSpan={ROLES.length + 1} scope="colgroup" className="bg-muted/50 px-6 py-2 text-left text-xs font-semibold">
                    {group.title}
                  </th>
                </tr>
                {group.items.map((p) => (
                  <tr key={p.key} className="border-t first:border-t-0">
                    <td className="px-6 py-2.5">{p.label}</td>
                    {ROLES.map((r) => (
                      <td key={r} className="px-3 py-2.5 text-center">
                        {can(r, p.key) ? (
                          <Check className="mx-auto size-4 text-[oklch(0.45_0.11_155)]" aria-label="Var" />
                        ) : (
                          <Minus className="mx-auto size-4 text-muted-foreground/50" aria-label="Yok" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </CardContent>
      </Card>

      <Card className="gap-2 px-5 py-4">
        <p className="text-sm font-semibold">Gizlilik kuralları (rolden bağımsız)</p>
        <ul className="grid list-disc gap-1 pl-5 text-sm text-muted-foreground">
          <li>Özel notlar yalnızca yazarına görünür; Yönetici dahil kimse göremez.</li>
          <li>İş kayıtlarının içeriği yalnızca sahibine açıktır. Çalışan, ekip ve şirket raporlarında yalnızca adetleri yer alır.</li>
          <li>AI sohbetleri ve kişisel raporlar yalnızca oluşturan kişiye görünür.</li>
          <li>Yönetici, maliyet takibi için kişi başına AI istek ve token sayılarını görür; soruların ve cevapların içeriği kaydedilmez.</li>
        </ul>
      </Card>
    </>
  );
}
