import type { ReactNode } from "react";
import { SearchField, type SearchFieldProps } from "@/components/forms/search-field";
import { cn } from "@/lib/utils";

export interface SearchBarProps extends SearchFieldProps {
  actions?: ReactNode;
  containerClassName?: string;
}

export function SearchBar({ actions, containerClassName, fieldClassName, ...props }: SearchBarProps) {
  return (
    <div className={cn("flex flex-wrap items-end gap-3", containerClassName)}>
      <SearchField {...props} fieldClassName={cn("w-full sm:max-w-sm", fieldClassName)} />
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
