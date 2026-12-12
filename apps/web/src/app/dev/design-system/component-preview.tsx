"use client";

import { toast } from "@/components/ui/sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const durations = ["duration-instant", "duration-fast", "duration-normal", "duration-medium", "duration-slow"];

export function ComponentPreview() {
  return (
    <section id="components" aria-labelledby="components-heading" className="space-y-4">
      <h2 id="components-heading" className="text-heading-2">Components</h2>
      <div className="grid gap-dashboard-gap lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Interaction states</CardTitle>
            <CardDescription>Hover or press the buttons. Use Tab to see keyboard focus.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Destructive</Button>
              <Button disabled>Disabled</Button>
              <Button isLoading>Saving…</Button>
            </div>
            <Tabs defaultValue="profile">
              <TabsList aria-label="Sample views">
                <TabsTrigger value="profile">Profile</TabsTrigger>
                <TabsTrigger value="publications">Publications</TabsTrigger>
              </TabsList>
              <TabsContent value="profile">Profile tab content</TabsContent>
              <TabsContent value="publications">Publications tab content</TabsContent>
            </Tabs>
            <div className="space-y-2">
              <p className="text-body-sm text-muted-foreground">Hover to compare transition durations.</p>
              <ul className="flex flex-wrap gap-2">
                {durations.map((duration) => (
                  <li key={duration} className={`rounded-md border border-border bg-surface px-2 py-1 transition-surface hover:bg-selected-background ${duration}`}>
                    <code className="text-caption">{duration}</code>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Form controls</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-form-gap space-y-0">
            <div className="grid gap-field-gap">
              <Label htmlFor="sample-search">Search</Label>
              <Input id="sample-search" type="search" placeholder="Author or title" />
            </div>
            <div className="grid gap-field-gap">
              <Label htmlFor="sample-year">Publication year</Label>
              <Input id="sample-year" inputMode="numeric" defaultValue="20" aria-invalid aria-describedby="sample-year-error" />
              <p id="sample-year-error" className="text-body-sm text-destructive">Enter a four-digit year.</p>
            </div>
            <div className="grid gap-field-gap">
              <Label htmlFor="sample-record">Record ID (read-only)</Label>
              <Input id="sample-record" defaultValue="ASPRAS-001" readOnly />
            </div>
            <div className="grid gap-field-gap">
              <Label htmlFor="sample-type">Publication type</Label>
              <Select>
                <SelectTrigger id="sample-type"><SelectValue placeholder="Select a type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="journal">Journal article</SelectItem>
                  <SelectItem value="conference">Conference paper</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-field-gap">
              <Label htmlFor="sample-notes">Notes (disabled)</Label>
              <Textarea id="sample-notes" placeholder="Unavailable" disabled />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Feedback and status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              <Badge>Featured</Badge>
              <Badge variant="success">Verified</Badge>
              <Badge variant="warning">Pending review</Badge>
              <Badge variant="destructive">Rejected</Badge>
              <Badge variant="info">Draft</Badge>
            </div>
            <div role="status" className="space-y-2 text-loading-foreground">
              <p>Loading publication details…</p>
              <Skeleton aria-hidden="true" className="h-4 max-w-48" />
            </div>
            <Button variant="outline" onClick={() => toast.success("Profile saved")}>Show toast</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Overlays and data</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              <Dialog>
                <DialogTrigger asChild><Button variant="outline">Open dialog</Button></DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Publication details</DialogTitle>
                    <DialogDescription>Press Escape or use the Close button to dismiss this preview.</DialogDescription>
                  </DialogHeader>
                </DialogContent>
              </Dialog>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild><Button variant="outline">Help tooltip</Button></TooltipTrigger>
                  <TooltipContent>Use the directory to browse profiles.</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <Table aria-label="Sample staff table">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Name</TableHead>
                  <TableHead scope="col">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Avatar aria-hidden="true"><AvatarFallback>AR</AvatarFallback></Avatar>
                      Alex Rivera
                    </div>
                  </TableCell>
                  <TableCell><Badge variant="muted">Sample profile</Badge></TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
