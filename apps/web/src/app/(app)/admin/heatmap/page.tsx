'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

function color(score: number) {
  if (score >= 70) return 'bg-rose-600';
  if (score >= 40) return 'bg-amber-500';
  return 'bg-emerald-600';
}

export default function RiskHeatmapPage() {
  const heat = useQuery({
    queryKey: ['intel-heatmap'],
    queryFn: async () => (await api.get('/intelligence/heatmap', { params: { scope: 'CITY' } })).data as any,
  });

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-lg font-semibold">Risk Heatmap (Wards)</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Map-ready ward risk data with explainable drivers.</p>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            const blob = new Blob([JSON.stringify(heat.data ?? {}, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'risk-heatmap-wards.json';
            a.click();
            URL.revokeObjectURL(url);
          }}
          disabled={!heat.data}
        >
          Download JSON
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Legend</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 text-sm">
          <span className="inline-flex items-center gap-2 rounded bg-zinc-100 px-3 py-2 dark:bg-zinc-900">
            <span className="h-3 w-3 rounded bg-emerald-600" /> LOW (0–39)
          </span>
          <span className="inline-flex items-center gap-2 rounded bg-zinc-100 px-3 py-2 dark:bg-zinc-900">
            <span className="h-3 w-3 rounded bg-amber-500" /> MODERATE (40–69)
          </span>
          <span className="inline-flex items-center gap-2 rounded bg-zinc-100 px-3 py-2 dark:bg-zinc-900">
            <span className="h-3 w-3 rounded bg-rose-600" /> HIGH (70–100)
          </span>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Ward grid heatmap</CardTitle>
        </CardHeader>
        <CardContent>
          {heat.isLoading ? (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading heatmap…</div>
          ) : (heat.data?.items ?? []).length ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(heat.data.items as any[]).map((w) => (
                <button
                  key={w.id}
                  className="text-left rounded-xl border border-zinc-200 p-4 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900/30"
                  onClick={() => {
                    toast.message(`Why: ${w.name}`, { description: (w.why ?? []).join(' • ') });
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold">
                        {w.code} · {w.name}
                      </div>
                      <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{w.zone?.name ?? '—'}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`h-3 w-3 rounded ${color(w.risk_score_0_100)}`} />
                      <span className="text-sm font-semibold">{w.risk_score_0_100}</span>
                    </div>
                  </div>
                  <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">{w.band}</div>
                </button>
              ))}
            </div>
          ) : (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">No ward heatmap data available.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

