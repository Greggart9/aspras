"use client";

import { useState } from "react";
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable
} from "@tanstack/react-table";
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import type { DataTableProps } from "@/components/data-table/data-table-types";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FilterBar } from "@/components/shared/filter-bar";
import { LoadingState } from "@/components/shared/loading-state";
import { SearchBar } from "@/components/shared/search-bar";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const noFilters: [] = [];

export function DataTable<TData, TValue = unknown>({
  data, columns, label, getRowId, loading, loadingLabel = "Loading rows…", emptyState, errorState,
  search, filters, sorting = true, pagination, className, tableClassName
}: DataTableProps<TData, TValue>) {
  const [query, setQuery] = useState("");
  const sortable = typeof sorting === "object" ? sorting : undefined;
  const manualPage = pagination && pagination.mode === "manual" ? pagination : undefined;
  const searchValue = search?.value ?? query;
  const searchableColumns = search?.columnIds;
  const clientPagination = pagination !== false && !manualPage;

  const table = useReactTable<TData>({
    columns,
    data,
    getRowId,
    defaultColumn: { sortDescFirst: false },
    enableSorting: sorting !== false,
    enableMultiSort: false,
    enableGlobalFilter: Boolean(search),
    ...(searchableColumns && { getColumnCanGlobalFilter: (column) => searchableColumns.includes(column.id) }),
    globalFilterFn: "includesString",
    manualFiltering: filters?.manual,
    manualSorting: sortable?.manual,
    manualPagination: Boolean(manualPage),
    pageCount: manualPage?.pageCount,
    ...(sortable && { onSortingChange: sortable.onChange }),
    initialState: { pagination: { pageIndex: 0, pageSize: pagination ? pagination.pageSize ?? 10 : 10 } },
    state: {
      globalFilter: searchValue.trim(),
      columnFilters: filters?.state ?? noFilters,
      ...(sortable && { sorting: sortable.state }),
      ...(manualPage && { pagination: { pageIndex: manualPage.pageIndex, pageSize: manualPage.pageSize } })
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: clientPagination ? getPaginationRowModel() : undefined
  });
  const rows = table.getRowModel().rows;
  const pages = table.getPageCount();
  const page = Math.min(table.getState().pagination.pageIndex + 1, Math.max(pages, 1));
  const showPagination = pagination !== false && pages > 1 && !errorState && !loading;

  return (
    <div className={cn("grid min-w-0 gap-4", className)}>
      {(search || filters?.controls) && (
        <div className="flex flex-wrap items-end gap-3">
          {search && (
            <SearchBar
              label={search.label} placeholder={search.placeholder}
              value={searchValue} onValueChange={search.onValueChange ?? setQuery}
            />
          )}
          {filters?.controls && (
            <FilterBar activeCount={filters.state.length} onClear={filters.onClear}>{filters.controls}</FilterBar>
          )}
        </div>
      )}
      <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
        {loading ? (
          <LoadingState label={loadingLabel}>
            <Skeleton className="h-8" />
            <Skeleton className="h-8" />
            <Skeleton className="h-8" />
          </LoadingState>
        ) : errorState ? (
          <ErrorState {...errorState} />
        ) : (
          <>
            <Table className={tableClassName} scrollLabel={label + " table scroll area"}>
              <TableCaption className="sr-only">{label}</TableCaption>
              <TableHeader>
                {table.getHeaderGroups().map((group) => (
                  <TableRow key={group.id}>
                    {group.headers.map((header) => {
                      const direction = header.column.getIsSorted();
                      const title = flexRender(header.column.columnDef.header, header.getContext());
                      return (
                        <TableHead
                          key={header.id} colSpan={header.colSpan}
                          scope={header.colSpan > 1 ? "colgroup" : "col"}
                          aria-sort={direction ? direction === "asc" ? "ascending" : "descending" : undefined}
                        >
                          {!header.isPlaceholder && (
                            header.column.getCanSort()
                              ? <DataTableColumnHeader direction={direction} onSort={() => header.column.toggleSorting()}>{title}</DataTableColumnHeader>
                              : title
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {!rows.length && (
              <EmptyState role="status" title="No records found" description="Try changing the search or filters." {...emptyState} />
            )}
          </>
        )}
      </div>
      {showPagination && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-body-sm text-muted-foreground">Page {page} of {pages}</p>
          <Pagination
            label={label + " pagination"}
            page={page} totalPages={pages}
            onPageChange={(number) => {
              if (manualPage) manualPage.onPageChange(number - 1);
              else table.setPageIndex(number - 1);
            }}
          />
        </div>
      )}
    </div>
  );
}
