import type { ReactNode } from "react";
import { ArrowDown, ArrowDownUp, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DataTableColumnHeader({ children, direction, onSort }: {
  children: ReactNode;
  direction: false | "asc" | "desc";
  onSort: () => void;
}) {
  const Icon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ArrowDownUp;

  return (
    <Button
      variant="ghost" size="sm" onClick={onSort}
      className="-ml-2 justify-start px-2 text-left"
      trailingIcon={<Icon className="size-4" />}
    >
      {children}
    </Button>
  );
}
