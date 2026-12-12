"use client";

import { useState } from "react";
import { Ellipsis } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/data-table/data-table";
import { SelectField } from "@/components/forms/select-field";
import { StatusBadge, type Status } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";

interface SampleStaff {
  id: string;
  name: string;
  area: string;
  status: Status;
}

const sampleStaff: SampleStaff[] = [
  { id: "1", name: "Mara Ashford", area: "Computing", status: "active" },
  { id: "2", name: "Alia Hartwell", area: "History", status: "pending" },
  { id: "3", name: "Dorian Flint", area: "Computing", status: "active" },
  { id: "4", name: "Wren Solis", area: "Linguistics", status: "invited" },
  { id: "5", name: "Kel Rowan", area: "History", status: "inactive" },
  { id: "6", name: "Nella Vale", area: "Linguistics", status: "active" },
  { id: "7", name: "Ivo Merrow", area: "Computing", status: "pending" }
];

const columns: ColumnDef<SampleStaff>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "area", header: "Research area", filterFn: "equalsString" },
  { accessorKey: "status", header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
  {
    id: "actions", header: "Actions", enableSorting: false,
    cell: ({ row }) => (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Actions for ${row.original.name}`}>
            <Ellipsis aria-hidden="true" className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => toast.info(row.original.name + " selected")}>Select sample row</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }
];

export function TablePreview() {
  const [area, setArea] = useState("all");
  const [loading, setLoading] = useState(false);
  return (
    <section id="table-example" aria-labelledby="table-example-title" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="table-example-title" className="text-heading-2">Data table</h2>
          <p className="text-muted-foreground">Fictional staff records for testing sorting, filters, and row actions.</p>
        </div>
        <Button variant="outline" aria-pressed={loading} onClick={() => setLoading(!loading)}>Toggle table loading</Button>
      </div>
      <DataTable
        label="Fictional staff" data={sampleStaff} columns={columns} getRowId={(row) => row.id}
        loading={loading} pagination={{ pageSize: 3 }} tableClassName="min-w-lg"
        search={{ label: "Search staff examples", placeholder: "Name or research area", columnIds: ["name", "area"] }}
        filters={{
          state: area === "all" ? [] : [{ id: "area", value: area }],
          onClear: () => setArea("all"),
          controls: (
            <SelectField
              label="Research area" value={area} onValueChange={setArea}
              options={[
                { value: "all", label: "All areas" }, { value: "Computing", label: "Computing" },
                { value: "History", label: "History" }, { value: "Linguistics", label: "Linguistics" }
              ]}
            />
          )
        }}
        emptyState={{ title: "No matching staff examples", description: "Try another search or clear the research area filter." }}
      />
    </section>
  );
}
