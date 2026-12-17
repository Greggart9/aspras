import type { ComponentProps } from "react";
import { UserRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export interface UserAvatarProps extends Omit<ComponentProps<typeof Avatar>, "children"> {
  name: string;
  src?: string | null;
  decorative?: boolean;
}

const TITLE_PREFIXES = new Set(["prof", "prof.", "dr", "dr.", "mr", "mr.", "mrs", "mrs.", "ms", "ms."]);

function extractInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const meaningful = parts.filter((part, idx) => !(idx === 0 && TITLE_PREFIXES.has(part.toLowerCase())));
  const source = meaningful.length > 0 ? meaningful : parts;
  return source
    .slice(0, 2)
    .map((word) => Array.from(word)[0]?.toUpperCase() ?? "")
    .join("");
}

export function UserAvatar({ name, src, decorative, ...props }: UserAvatarProps) {
  const initials = extractInitials(name);

  return (
    <Avatar
      {...props}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : name || "User"}
      aria-hidden={decorative || undefined}
    >
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback aria-hidden="true">{initials || <UserRound className="size-1/2" />}</AvatarFallback>
    </Avatar>
  );
}
