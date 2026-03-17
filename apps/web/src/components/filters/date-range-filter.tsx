"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export function DateRangeFilter({
  value,
  onChange,
}: {
  value: { from?: string; to?: string };
  onChange: (v: { from?: string; to?: string }) => void;
}) {
  const [from, setFrom] = useState(value.from ?? "");
  const [to, setTo] = useState(value.to ?? "");

  useEffect(() => {
    setFrom(value.from ?? "");
    setTo(value.to ?? "");
  }, [value.from, value.to]);

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div>
        <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">From</div>
        <input
          type="date"
          className="mt-1 rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
      </div>
      <div>
        <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">To</div>
        <input
          type="date"
          className="mt-1 rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>
      <Button
        variant="secondary"
        onClick={() => onChange({ from: from || undefined, to: to || undefined })}
      >
        Apply
      </Button>
      <Button
        variant="ghost"
        onClick={() => {
          setFrom("");
          setTo("");
          onChange({});
        }}
      >
        Reset
      </Button>
    </div>
  );
}

