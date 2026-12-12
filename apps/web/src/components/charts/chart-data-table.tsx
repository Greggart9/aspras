import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function ChartDataTable({ label, headers, rows }: {
  label: string;
  headers: readonly string[];
  rows: readonly (readonly string[])[];
}) {
  return (
    <details className="rounded-md bg-muted p-2">
      <summary className="cursor-pointer rounded-xs px-2 py-1 text-body-sm font-medium">View data for {label}</summary>
      <Table scrollLabel={label + " data table scroll area"}>
        <TableCaption className="sr-only">{label} data</TableCaption>
        <TableHeader>
          <TableRow>{headers.map((header, index) => <TableHead key={index} scope="col">{header}</TableHead>)}</TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(([heading, ...values], index) => (
            <TableRow key={index}>
              <th scope="row" className="p-3 text-left font-medium">{heading}</th>
              {values.map((value, cellIndex) => <TableCell key={cellIndex} className="tabular-nums">{value}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </details>
  );
}
