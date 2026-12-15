import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/utils/initials";

/** Profil fotoğrafı varsa onu, yoksa baş harfleri gösterir. Sunucu ve istemcide kullanılabilir. */
export function UserAvatar({
  user,
  className,
}: {
  user: { name: string; image: string | null };
  className?: string;
}) {
  return (
    <Avatar className={cn("size-8", className)}>
      {user.image && <AvatarImage src={user.image} alt="" className="object-cover" />}
      <AvatarFallback className={cn("bg-primary text-xs font-medium text-primary-foreground", className)}>
        {initials(user.name)}
      </AvatarFallback>
    </Avatar>
  );
}
