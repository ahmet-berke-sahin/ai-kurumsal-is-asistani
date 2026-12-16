import { FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/** Demo sağlayıcı yanıtlarını gerçek AI çıktısından ayırt etmek için gösterilir. */
export function DemoBadge() {
  return (
    <Badge variant="outline" className="gap-1 border-warning/50 font-normal text-warning" title="Gerçek bir yapay zekâ modeli kullanılmadı (yerel demo sağlayıcı).">
      <FlaskConical className="size-3" />
      Demo yanıt
    </Badge>
  );
}
