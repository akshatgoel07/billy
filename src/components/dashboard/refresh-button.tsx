"use client";

import * as React from "react";
import { RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { LedgerData } from "@/lib/types";

interface RefreshButtonProps {
  onRefreshed: (ledger: LedgerData) => void;
}

export function RefreshButton({ onRefreshed }: RefreshButtonProps) {
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleClick = async () => {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/refresh", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "failed");
      onRefreshed(json as LedgerData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh failed");
    } finally {
      setPending(false);
    }
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Refresh data"
      disabled={pending}
      title={error ?? undefined}
      onClick={handleClick}
    >
      <RotateCw className={cn("size-4", pending && "animate-spin")} />
    </Button>
  );
}
