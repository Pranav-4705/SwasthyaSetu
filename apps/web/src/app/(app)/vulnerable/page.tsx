'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, getErrorMessage } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

type Zone = { id: string; code: string; name: string };
type Ward = { id: string; code: string; name: string; zoneId: string; zone: Zone };

type TabKey = 'pregnancy' | 'immunization' | 'nutrition' | 'elderly';

export default function VulnerablePopulationPage() {
  const [zoneId, setZoneId] = useState<string>('');
  const [wardId, setWardId] = useState<string>('');
  const [tab, setTab] = useState<TabKey>('pregnancy');

  const zones = useQuery({
    queryKey: ['zones'],
    queryFn: async () => (await api.get('/geo/zones')).data as { items: Zone[] },
  });
  const wards = useQuery({
    queryKey: ['wards', zoneId],
    queryFn: async () => (await api.get('/geo/wards', { params: { zoneId: zoneId || undefined } })).data as { items: Ward[] },
  });

  const vulnerable = useQuery({
    queryKey: ['analytics-vulnerable', zoneId, wardId],
    queryFn: async () =>
      (
        await api.get('/analytics/vulnerable', {
          params: { zoneId: zoneId || undefined, wardId: wardId || undefined, limit: 25 },
        })
      ).data as any,
  });

  if (vulnerable.isError) toast.error(getErrorMessage(vulnerable.error));

  const lists = vulnerable.data?.lists ?? {};
  const items = useMemo(() => {
    if (tab === 'pregnancy') return (lists.pregnantMissingCheckups ?? []) as any[];
    if (tab === 'immunization') return (lists.childrenMissingImmunization ?? []) as any[];
    if (tab === 'nutrition') return (lists.malnourishedChildren ?? []) as any[];
    return (lists.elderlyHighRisk ?? []) as any[];
  }, [lists, tab]);

  const title =
    tab === 'pregnancy'
      ? 'Pregnant women missing checkups'
      : tab === 'immunization'
        ? 'Children missing immunization (due doses)'
        : tab === 'nutrition'
          ? 'Malnourished / undernutrition risk'
          : 'Elderly high-risk citizens';

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Vulnerable Population</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Prioritized lists for administrators: missed ANC, due immunization, undernutrition, and elderly follow-up risk.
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

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={tab === 'pregnancy' ? 'primary' : 'secondary'} onClick={() => setTab('pregnancy')}>
          Pregnancy
        </Button>
        <Button size="sm" variant={tab === 'immunization' ? 'primary' : 'secondary'} onClick={() => setTab('immunization')}>
          Immunization
        </Button>
        <Button size="sm" variant={tab === 'nutrition' ? 'primary' : 'secondary'} onClick={() => setTab('nutrition')}>
          Nutrition
        </Button>
        <Button size="sm" variant={tab === 'elderly' ? 'primary' : 'secondary'} onClick={() => setTab('elderly')}>
          Elderly
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-auto">
          {vulnerable.isLoading ? (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading…</div>
          ) : items.length ? (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-zinc-600 dark:text-zinc-400">
                  <th className="py-1 pr-2">Priority</th>
                  <th className="py-1 pr-2">Citizen</th>
                  <th className="py-1 pr-2">Ward</th>
                  <th className="py-1 pr-2">Zone</th>
                  <th className="py-1 pr-2">Why</th>
                </tr>
              </thead>
              <tbody>
                {items.slice(0, 25).map((x: any) => (
                  <tr key={x.citizenId} className="border-t border-zinc-200 dark:border-zinc-800">
                    <td className="py-2 pr-2">
                      <span className="rounded bg-zinc-100 px-2 py-1 text-[11px] dark:bg-zinc-900">{x.priorityScore0to100 ?? '—'}</span>
                    </td>
                    <td className="py-2 pr-2">
                      <div className="font-medium">{x.name}</div>
                      <div className="text-[11px] text-zinc-600 dark:text-zinc-400">{x.citizenId}</div>
                    </td>
                    <td className="py-2 pr-2">{x.ward ?? '—'}</td>
                    <td className="py-2 pr-2">{x.zone ?? '—'}</td>
                    <td className="py-2 pr-2">
                      <div className="text-zinc-700 dark:text-zinc-300">{(x.reasons ?? []).slice(0, 3).join(' · ')}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">No matching vulnerable records in this scope.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

