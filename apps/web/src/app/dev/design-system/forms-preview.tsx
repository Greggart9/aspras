"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { FormActions } from "@/components/forms/form-actions";
import { PasswordField } from "@/components/forms/password-field";
import { SelectField } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { FileUpload } from "@/components/shared/file-upload";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/sonner";

const exampleSchema = z.object({
  email: z.string().email("Enter a valid example email."),
  password: z.string().min(1, "Enter an example password."),
  format: z.string().min(1, "Choose a format."),
  notes: z.string()
});

type ExampleValues = z.infer<typeof exampleSchema>;

export function FormsPreview() {
  const [files, setFiles] = useState<File[]>([]);
  const form = useForm<ExampleValues>({
    resolver: zodResolver(exampleSchema),
    defaultValues: { email: "", password: "", format: "", notes: "" }
  });
  const { errors } = form.formState;

  return (
    <section id="form-examples" aria-labelledby="form-examples-title" className="space-y-4">
      <h2 id="form-examples-title" className="text-heading-2">Forms and selection</h2>
      <div className="grid items-start gap-dashboard-gap lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Validation form</CardTitle>
            <CardDescription>Use fictional values. The form validates locally and shows a toast after a successful submission.</CardDescription>
          </CardHeader>
          <CardContent>
            <form noValidate className="grid gap-form-gap" onSubmit={form.handleSubmit(() => toast.success("Example form accepted"))}>
              <TextField
                {...form.register("email")} label="Example email" type="email" autoComplete="email"
                required error={errors.email?.message} description="Use an address such as reader@example.test."
              />
              <PasswordField
                {...form.register("password")} label="Example password" autoComplete="new-password"
                required error={errors.password?.message}
              />
              <Controller
                control={form.control} name="format"
                render={({ field }) => (
                  <SelectField
                    label="Preferred format" required
                    name={field.name} value={field.value} onValueChange={field.onChange}
                    triggerProps={{ ref: field.ref, onBlur: field.onBlur }}
                    error={errors.format?.message}
                    options={[
                      { label: "Summary", value: "summary" },
                      { label: "Full text", value: "full" },
                      { label: "Print (unavailable)", value: "print", disabled: true }
                    ]}
                  />
                )}
              />
              <TextareaField {...form.register("notes")} label="Notes" rows={3} />
              <FormActions submitLabel="Submit example" cancelLabel="Reset form" onCancel={() => form.reset()} isLoading={form.formState.isSubmitting} />
            </form>
          </CardContent>
        </Card>
        <div className="grid gap-dashboard-gap">
          <Card>
            <CardHeader><CardTitle>Checkbox, radio group and switch</CardTitle></CardHeader>
            <CardContent>
              <div className="grid gap-form-gap">
                <div className="flex items-center gap-2">
                  <Checkbox id="library-included" defaultChecked="indeterminate" />
                  <Label htmlFor="library-included">Include all formats</Label>
                </div>
                <div className="grid gap-field-gap">
                  <p id="preview-radio-label" className="font-medium">Display order</p>
                  <RadioGroup defaultValue="recent" aria-labelledby="preview-radio-label">
                    <div className="flex items-center gap-2">
                      <RadioGroupItem id="library-recent" value="recent" /><Label htmlFor="library-recent">Newest first</Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <RadioGroupItem id="library-title" value="title" /><Label htmlFor="library-title">By title</Label>
                    </div>
                  </RadioGroup>
                </div>
                <div className="flex items-center gap-2">
                  <Switch id="library-density" /><Label htmlFor="library-density">Compact view preference</Label>
                </div>
                <SelectField label="Empty select" options={[]} />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>File selection</CardTitle></CardHeader>
            <CardContent>
              <FileUpload
                label="Choose example files" description="Select text files up to 4 KB each."
                accept=".txt,text/plain" maxSizeBytes={4096} multiple allowDrop
                files={files} onFilesChange={setFiles}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
