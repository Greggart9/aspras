"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CircleCheck, CircleHelp, Download, Ellipsis, FileText, Info } from "lucide-react";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Logo } from "@/components/shared/logo";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge, type Status } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Pagination } from "@/components/ui/pagination";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/sonner";
import sampleAvatar from "./avatar-placeholder.png";

const sampleStatuses: Status[] = ["active", "inactive", "invited", "draft", "pending", "verified", "rejected"];

export function SharedPreview() {
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const confirmAttempts = useRef(0);
  const [actionPending, setActionPending] = useState(false);
  const [actions, setActions] = useState(0);
  const [showDetails, setShowDetails] = useState(false);
  const [page, setPage] = useState(1);
  const [recovered, setRecovered] = useState(false);

  return (
    <section id="shared-examples" aria-labelledby="shared-examples-title" className="space-y-4">
      <h2 id="shared-examples-title" className="text-heading-2">Shared components</h2>
      <div className="grid items-start gap-dashboard-gap lg:grid-cols-2">
        <Card className="space-y-4 lg:col-span-2">
          <PageHeader
            headingAs="h3" title="Sample collection" description="A page header with breadcrumbs and responsive actions."
            breadcrumbs={
              <Breadcrumb>
                <BreadcrumbList>
                  <BreadcrumbItem><BreadcrumbLink asChild><Link href="/dev/design-system">Design system</Link></BreadcrumbLink></BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem><BreadcrumbPage>Sample collection</BreadcrumbPage></BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            }
            secondaryAction={<Button variant="outline" size="sm" onClick={() => toast.info("Example opened")}>View example</Button>}
            primaryAction={<Button leadingIcon={<Download className="size-4" />} onClick={() => toast.success("Sample action complete")}>Example action</Button>}
          />
          <Separator />
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => { setActions((count) => count + 1); setActionPending(true); }} isLoading={actionPending}>Start sample action</Button>
            <Button variant="secondary" size="sm" disabled={!actionPending} onClick={() => setActionPending(false)}>Finish sample action</Button>
            <Button variant="link" size="lg" asChild trailingIcon={<ArrowRight className="size-4" />}><a href="#table-example">View sample table</a></Button>
            <span role="status" className="text-body-sm text-muted-foreground">Actions started: {actions}</span>
          </div>
        </Card>

        <Card>
          <CardHeader><CardTitle>Identity and status</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-3">
              <Logo size="lg" />
              <UserAvatar size="lg" name="Nora Linden" src={sampleAvatar.src} />
              <UserAvatar size="sm" name="Evan Reed" />
              <UserAvatar name="" />
            </div>
            <div className="flex flex-wrap gap-2">
              {sampleStatuses.map((status) => <StatusBadge key={status} status={status} />)}
              <StatusBadge status="pending" label="Awaiting verification" variant="info" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Confirmation and overlays</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2 space-y-0">
            <ConfirmationDialog
              open={confirmationOpen}
              onOpenChange={(open) => { if (open) confirmAttempts.current = 0; setConfirmationOpen(open); }}
              title="Remove example?" description="The first attempt simulates a failure. You can retry or keep the example."
              confirmLabel="Remove example" cancelLabel="Keep example" variant="destructive"
              trigger={<Button variant="outline">Open confirmation</Button>}
              onCancel={() => toast.info("Example kept")}
              onConfirm={async () => {
                confirmAttempts.current += 1;
                await new Promise<void>((resolve) => window.setTimeout(resolve, 450));
                if (confirmAttempts.current === 1) throw new Error("Simulated failure");
                toast.success("Example removed");
              }}
            />
            <Sheet>
              <SheetTrigger asChild><Button variant="outline">Open sheet</Button></SheetTrigger>
              <SheetContent>
                <SheetHeader><SheetTitle>Example details</SheetTitle><SheetDescription>A sheet for contextual content.</SheetDescription></SheetHeader>
                <SheetFooter><SheetClose asChild><Button>Done</Button></SheetClose></SheetFooter>
              </SheetContent>
            </Sheet>
            <Popover>
              <PopoverTrigger asChild><Button variant="outline">Open popover</Button></PopoverTrigger>
              <PopoverContent aria-label="Optional help" className="space-y-2">
                <p className="font-semibold">Optional help</p>
                <p className="text-muted-foreground">Use the showcase to try component behavior with the keyboard.</p>
              </PopoverContent>
            </Popover>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="outline" aria-label="Example menu"><Ellipsis aria-hidden="true" className="size-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>Display options</DropdownMenuLabel>
                <DropdownMenuCheckboxItem checked={showDetails} onCheckedChange={setShowDetails}>Show details</DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => toast.info("Example selected")}>Select example</DropdownMenuItem>
                <DropdownMenuItem disabled>Unavailable action</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {showDetails && <p className="w-full text-body-sm text-muted-foreground">Details are shown.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Alerts and progress</CardTitle></CardHeader>
          <CardContent>
            <Alert variant="info">
              <Info aria-hidden="true" className="mt-1 size-4 shrink-0" />
              <div><AlertTitle>Example notice</AlertTitle><AlertDescription>Persistent notices can include helpful context below their title.</AlertDescription></div>
            </Alert>
            <div className="space-y-2">
              <label htmlFor="example-progress" className="font-medium">Example progress (60%)</label>
              <Progress id="example-progress" value={60} max={100} />
            </div>
            <div className="space-y-2">
              <label htmlFor="example-indeterminate" className="font-medium">Checking example files</label>
              <Progress id="example-indeterminate" />
            </div>
            <p className="flex items-center gap-2 text-muted-foreground"><Spinner /> Checking an example…</p>
          </CardContent>
          <CardFooter>
            <CardAction><Button variant="outline" onClick={() => toast.warning("Example warning")}>Show warning toast</Button></CardAction>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader><CardTitle>Loading, empty and error states</CardTitle></CardHeader>
          <CardContent>
            <LoadingState className="rounded-md border border-border" label="Loading example content"><Skeleton className="h-6 w-3/4" /></LoadingState>
            <EmptyState
              title="No sample documents" description="Example documents appear here when available."
              icon={<FileText className="size-5" />}
            />
            <Separator />
            {recovered ? (
              <Alert variant="success" role="status"><CircleCheck aria-hidden="true" className="size-4" /><AlertTitle>Example recovered</AlertTitle></Alert>
            ) : (
              <ErrorState
                title="Example unavailable" description="Retry to show the recovery state."
                onRetry={() => setRecovered(true)} retryLabel="Retry example"
                alternativeAction={<Button variant="ghost" leadingIcon={<CircleHelp className="size-4" />} onClick={() => toast.info("This is a sample error")}>Get help</Button>}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Pagination</CardTitle></CardHeader>
          <CardContent>
            <p role="status" className="text-body-sm text-muted-foreground">Showing example page {page} of 8</p>
            <Pagination label="Example pagination" page={page} totalPages={8} onPageChange={setPage} />
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
