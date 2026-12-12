"use client";

import { useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface FileUploadProps {
  label: string;
  description?: ReactNode;
  accept?: string;
  maxSizeBytes?: number;
  files: readonly File[];
  onFilesChange: (files: File[]) => void;
  multiple?: boolean;
  allowDrop?: boolean;
  disabled?: boolean;
  className?: string;
}

function accepts(file: File, accept?: string) {
  const rules = accept?.split(",").map((rule) => rule.trim().toLowerCase()).filter(Boolean);
  if (!rules?.length) return true;

  const mime = file.type.toLowerCase();
  return rules.some((rule) => {
    if (rule === "*/*") return true;
    if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule);
    if (rule.endsWith("/*")) return mime.startsWith(rule.slice(0, -1));
    return mime === rule;
  });
}

function fileKey(file: File) {
  return JSON.stringify([file.name, file.type, file.size, file.lastModified]);
}

const fileSize = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1, notation: "compact" });

export function FileUpload({
  label, description, accept, maxSizeBytes, files, onFilesChange, multiple, allowDrop, disabled, className
}: FileUploadProps) {
  const [error, setError] = useState<string>();

  function select(incoming: File[]) {
    const valid = incoming.filter((file) => accepts(file, accept) && (maxSizeBytes === undefined || file.size <= maxSizeBytes));
    const skipped = incoming.length - valid.length;
    setError(skipped ? "Some files have an unsupported type or exceed the size limit." : undefined);

    if (!valid.length) return;
    if (!multiple) {
      onFilesChange([valid[0]]);
      return;
    }

    const selected = new Map(files.map((file) => [fileKey(file), file]));
    for (const file of valid) selected.set(fileKey(file), file);
    onFilesChange([...selected.values()]);
  }

  return (
    <div
      className={cn("grid min-w-0 gap-3 rounded-lg border border-border p-4", allowDrop && "border-dashed border-input", className)}
      onDragOver={allowDrop && !disabled ? (event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } : undefined}
      onDrop={allowDrop && !disabled ? (event) => { event.preventDefault(); select(Array.from(event.dataTransfer.files)); } : undefined}
    >
      <FormField label={label} description={description} error={error} disabled={disabled}>
        {(control) => (
          <Input
            {...control}
            type="file"
            accept={accept}
            multiple={multiple}
            disabled={disabled}
            className="file:mr-2 file:rounded-xs file:bg-secondary file:px-2 file:py-1 file:font-medium file:text-secondary-foreground"
            onChange={(event) => {
              select(Array.from(event.currentTarget.files ?? []));
              event.currentTarget.value = "";
            }}
          />
        )}
      </FormField>
      {allowDrop && <p className="text-body-sm text-muted-foreground">You can also drop files here.</p>}
      <p role="status" className="sr-only">{files.length} {files.length === 1 ? "file" : "files"} selected.</p>
      {files.length > 0 && (
        <ul className="divide-y divide-border">
          {files.map((file) => (
            <li key={fileKey(file)} className="flex min-w-0 items-center justify-between gap-2 py-1">
              <div className="min-w-0">
                <p className="wrap-anywhere font-medium">{file.name}</p>
                <p className="text-caption text-muted-foreground">{fileSize.format(file.size)} bytes</p>
              </div>
              <Button
                variant="ghost" size="icon" disabled={disabled} aria-label={`Remove ${file.name}`}
                onClick={() => {
                  setError(undefined);
                  onFilesChange(files.filter((selected) => fileKey(selected) !== fileKey(file)));
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
