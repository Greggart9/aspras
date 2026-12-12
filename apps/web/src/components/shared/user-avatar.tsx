import type { ComponentProps } from "react";
import { UserRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export interface UserAvatarProps extends Omit<ComponentProps<typeof Avatar>, "children"> {
  name: string;
  src?: string | null;
  decorative?: boolean;
}

export function UserAvatar({ name, src, decorative, ...props }: UserAvatarProps) {
  const initials = name.trim().split(/\s+/).slice(0, 2)
    .map((word) => Array.from(word)[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <Avatar {...props} role={decorative ? undefined : "img"} aria-label={decorative ? undefined : name || "User"} aria-hidden={decorative || undefined}>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback aria-hidden="true">{initials || <UserRound className="size-1/2" />}</AvatarFallback>
    </Avatar>
  );
}
