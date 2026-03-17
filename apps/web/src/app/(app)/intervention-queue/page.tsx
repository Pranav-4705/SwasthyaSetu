'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, getErrorMessage } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';

type Zone = { id: string; code: string; name: string };
type Ward = { id: string; code: string; name: string; zoneId: string; zone: Zone };

export default function SmartInterventionQueuePage() {
  const [zoneId, setZoneId] = useState<string>('');
  const [wardId, setWardId] = useState<string>('');

  const zones = useQuery({
    queryKey: ['zones'],
    queryFn: async () => (await api.get('/geo/zones')).data as { items: Zone[] },
  });
  const wards = useQuery({
    queryKey: ['wards', zoneId],
    queryFn: async () => (await api.get('/geo/wards', { params: { zoneId: zoneId || undefined } })).data as { items: Ward[] },
  });

  const queue = useQuery({
    queryKey: ['intervention-queue', zoneId, wardId],
    queryFn: async () =>
      (
        await api.get('/intervention-queue', {
          params: { zoneId: zoneId || undefined, wardId: wardId || undefined },
        })
      ).data as any,
  });

  if (queue.isError) toast.error(getErrorMessage(queue.error));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">SMART INTERVENTION QUEUE</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Prioritized health actions for administrators (generated from surveillance, vulnerable lists, and infrastructure signals).
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Zone</div>
            <select
              className="mt-1 rounded-md border border-zinc-200 bg-white px-2 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              value={zoneId}
              onChange={(e) => {
                setZoneId(e.target.value);
                setWardId('');
              }}
            >
              <option value="">All zones</option>
              {(zones.data?.items ?? []).map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Ward</div>
            <select
              className="mt-1 rounded-md border border-zinc-200 bg-white px-2 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              value={wardId}
              onChange={(e) => setWardId(e.target.value)}
              disabled={!(wards.data?.items ?? []).length}
            >
              <option value="">All wards</option>
              {(wards.data?.items ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} · {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Prioritized queue</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {queue.isLoading ? (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading…</div>
          ) : (queue.data?.items ?? []).length ? (
            (queue.data.items as any[]).map((x, idx) => (
              <div key={idx} className="rounded-xl border border-zinc-200 p-4 text-sm dark:border-zinc-800">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="font-semibold">{x.problem}</div>
                    <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                      {x.location} · Affected: {x.affectedGroup}
                    </div>
                  </div>
                  <span className="text-[11px] rounded bg-zinc-100 px-2 py-1 dark:bg-zinc-900">{x.priority}</span>
                </div>

                <div className="mt-3 rounded-lg bg-zinc-50 p-3 text-sm text-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-100">
                  <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Suggested action</div>
                  <div className="mt-1">{x.suggestedAction}</div>
                </div>

                {(x.why ?? []).length ? (
                  <div className="mt-3 text-xs text-zinc-600 dark:text-zinc-400">
                    Why: {(x.why as string[]).slice(0, 4).join(' · ')}
                  </div>
                ) : null}

                {x.downloadPayload ? (
                  <div className="mt-3">
                    <button
                      className="text-xs underline text-sky-700 dark:text-sky-300"
                      onClick={() => {
                        const blob = new Blob([JSON.stringify(x.downloadPayload, null, 2)], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `intervention-${idx + 1}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                    >
                      Download payload
                    </button>
                  </div>
                ) : null}
              </div>
            ))
          ) : (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">No queue items in this scope.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

