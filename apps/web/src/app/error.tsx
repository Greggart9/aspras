"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) { return <main className="p-6 space-y-4"><h1>Something went wrong.</h1><Button onClick={reset}>Try again</Button></main>; }
