"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface PublicationReferenceCardProps {
  referenceText: string;
}

export function PublicationReferenceCard({ referenceText }: PublicationReferenceCardProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(referenceText);
      setCopied(true);
      toast.success("Bibliographic reference copied to clipboard.");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Unable to copy automatically. Select the reference text below to copy it.");
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
        <div className="space-y-1">
          <CardTitle className="text-heading-5">Bibliographic reference</CardTitle>
          <CardDescription>
            General reference formatted from stored publication metadata.
          </CardDescription>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void handleCopy()}>
          {copied ? (
            <>
              <Check aria-hidden="true" className="size-4 text-success" />
              Copied
            </>
          ) : (
            <>
              <Copy aria-hidden="true" className="size-4" />
              Copy reference
            </>
          )}
        </Button>
      </CardHeader>
      <CardContent>
        <p
          className="select-all rounded-md border border-border bg-surface p-3 text-body-sm wrap-anywhere text-foreground"
          aria-label="Formatted bibliographic reference"
        >
          {referenceText}
        </p>
      </CardContent>
    </Card>
  );
}
