import type { ReactNode } from "react";
import type { ColumnDef, ColumnFiltersState, OnChangeFn, SortingState } from "@tanstack/react-table";
import type { EmptyStateProps } from "@/components/shared/empty-state";
import type { ErrorStateProps } from "@/components/shared/error-state";

export type DataTablePagination =
  | { mode?: "client"; pageSize?: number }
  | { mode: "manual"; pageIndex: number; pageSize: number; pageCount: number; onPageChange: (pageIndex: number) => void };

export type DataTableSearch = {
  label: string;
  placeholder?: string;
  columnIds?: readonly string[];
} & (
  | { value?: undefined; onValueChange?: undefined }
  | { value: string; onValueChange: (value: string) => void }
);

export interface DataTableProps<TData, TValue = unknown> {
  data: TData[];
  columns: ColumnDef<TData, TValue>[];
  label: string;
  getRowId?: (row: TData) => string;
  loading?: boolean;
  loadingLabel?: string;
  emptyState?: EmptyStateProps;
  errorState?: ErrorStateProps;
  search?: DataTableSearch;
  filters?: {
    state: ColumnFiltersState;
    controls?: ReactNode;
    onClear?: () => void;
    manual?: boolean;
  };
  sorting?: boolean | {
    state: SortingState;
    onChange: OnChangeFn<SortingState>;
    manual?: boolean;
  };
  pagination?: false | DataTablePagination;
  tableClassName?: string;
  className?: string;
}
