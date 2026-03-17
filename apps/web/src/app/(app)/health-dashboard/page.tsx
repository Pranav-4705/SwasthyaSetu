'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, getErrorMessage } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatCard } from '@/components/dashboard/stat-card';
import { toast } from 'sonner';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type Zone = { id: string; code: string; name: string };
type Ward = { id: string; code: string; name: string; zoneId: string; zone: Zone };

export default function HealthDataDashboardPage() {
  const [zoneId, setZoneId] = useState<string>('');

  const zones = useQuery({
    queryKey: ['zones'],
    queryFn: async () => (await api.get('/geo/zones')).data as { items: Zone[] },
  });

  const wardIndicators = useQuery({
    queryKey: ['analytics-wards', zoneId],
    queryFn: async () => (await api.get('/analytics/wards', { params: { zoneId: zoneId || undefined } })).data as any,
  });

  const zoneIndicators = useQuery({
    queryKey: ['analytics-zones'],
    queryFn: async () => (await api.get('/analytics/zones')).data as any,
  });

  const overview = useQuery({
    queryKey: ['dashboard-overview', zoneId],
    queryFn: async () =>
      (
        await api.get('/dashboard/overview', {
          params: { zoneId: zoneId || undefined },
        })
      ).data as any,
  });

  const wards = useQuery({
    queryKey: ['wards', zoneId],
    queryFn: async () => (await api.get('/geo/wards', { params: { zoneId: zoneId || undefined } })).data as { items: Ward[] },
  });

  const loading = zones.isLoading || wardIndicators.isLoading || zoneIndicators.isLoading || overview.isLoading;
  if (wardIndicators.isError) toast.error(getErrorMessage(wardIndicators.error));
  if (zoneIndicators.isError) toast.error(getErrorMessage(zoneIndicators.error));

  const wardRows = (wardIndicators.data?.items ?? []) as any[];
  const wardBar = useMemo(
    () =>
      wardRows.slice(0, 12).map((w) => ({
        ward: w.wardCode,
        maternal: w.maternalHighRisk,
        child: w.childUndernutritionRisk,
        immun: w.underImmunizedProxy,
        comm: w.communicable30d,
        ncd: w.ncd30d,
        elderly: w.elderlyFollowUpsDue,
      })),
    [wardRows],
  );

  const zoneRows = (zoneIndicators.data?.items ?? []) as any[];
  const zoneSummary = useMemo(() => {
    const scoped = zoneId ? zoneRows.filter((z) => z.zoneId === zoneId) : zoneRows;
    const agg = scoped.reduce(
      (acc, z) => {
        acc.population += z.populationProxy ?? 0;
        acc.maternal += z.maternal?.highRiskPregnancies ?? 0;
        acc.child += z.child?.undernutritionRisk ?? 0;
        acc.immun += z.immunization?.givenLast30Days ?? 0;
        acc.nutrition += z.nutrition?.checksLast30Days ?? 0;
        acc.comm += z.diseases?.communicableLast30Days ?? 0;
        acc.ncd += z.diseases?.ncdLast30Days ?? 0;
        acc.elderly += z.elderly?.followUpsDue ?? 0;
        return acc;
      },
      { population: 0, maternal: 0, child: 0, immun: 0, nutrition: 0, comm: 0, ncd: 0, elderly: 0 },
    );
    return agg;
  }, [zoneRows, zoneId]);

  const wardNameById = useMemo(() => Object.fromEntries(((wards.data?.items ?? []) as Ward[]).map((w) => [w.id, `${w.code} · ${w.name}`])), [wards.data?.items]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Health Data Dashboard</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Centralized analytics across wards/zones: maternal, child, immunization, nutrition, diseases, and elderly insights.
          </p>
        </div>
        <div>
          <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Zone filter</div>
          <select
            className="mt-1 rounded-md border border-zinc-200 bg-white px-2 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            value={zoneId}
            onChange={(e) => setZoneId(e.target.value)}
          >
            <option value="">All zones</option>
            {(zones.data?.items ?? []).map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="py-8" />
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <StatCard title="Ward population (proxy)" value={zoneSummary.population} />
          <StatCard title="Maternal high-risk" value={zoneSummary.maternal} />
          <StatCard title="Child nutrition risk" value={zoneSummary.child} />
          <StatCard title="Immunizations (30d)" value={zoneSummary.immun} />
          <StatCard title="Communicable (30d)" value={zoneSummary.comm} />
          <StatCard title="Elderly follow-ups due" value={zoneSummary.elderly} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Disease trends (12 weeks)</CardTitle>
          </CardHeader>
          <CardContent className="h-[320px]">
            {(overview.data?.trend ?? []).length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={overview.data.trend}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="week" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="communicable" stroke="#ef4444" strokeWidth={2} />
                  <Line type="monotone" dataKey="ncd" stroke="#8b5cf6" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-zinc-600 dark:text-zinc-400">No trend data.</div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Nutrition & immunization activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span>Nutrition checks (30d)</span>
              <span className="font-semibold">{zoneSummary.nutrition}</span>
            </div>
            <div className="flex justify-between">
              <span>Immunizations given (30d)</span>
              <span className="font-semibold">{zoneSummary.immun}</span>
            </div>
            <div className="flex justify-between">
              <span>NCD cases (30d)</span>
              <span className="font-semibold">{zoneSummary.ncd}</span>
            </div>
            <div className="flex justify-between">
              <span>Communicable cases (30d)</span>
              <span className="font-semibold">{zoneSummary.comm}</span>
            </div>
            <div className="mt-3 text-xs text-zinc-600 dark:text-zinc-400">
              Data uses seeded ward/household/citizen records; “population” is a proxy from registered citizens.
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Ward-wise health indicators (top 12 wards)</CardTitle>
          </CardHeader>
          <CardContent className="h-[360px]">
            {wardBar.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={wardBar}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="ward" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="comm" name="Communicable (30d)" fill="#ef4444" />
                  <Bar dataKey="ncd" name="NCD (30d)" fill="#8b5cf6" />
                  <Bar dataKey="immun" name="Under-immunized (proxy)" fill="#f59e0b" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-zinc-600 dark:text-zinc-400">No ward indicators.</div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Ward table</CardTitle>
          </CardHeader>
          <CardContent className="overflow-auto">
            {wardRows.length ? (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-zinc-600 dark:text-zinc-400">
                    <th className="py-1 pr-2">Ward</th>
                    <th className="py-1 pr-2">Maternal</th>
                    <th className="py-1 pr-2">Child</th>
                    <th className="py-1 pr-2">Immun</th>
                    <th className="py-1 pr-2">Comm</th>
                  </tr>
                </thead>
                <tbody>
                  {wardRows.slice(0, 12).map((w) => (
                    <tr key={w.wardId} className="border-t border-zinc-200 dark:border-zinc-800">
                      <td className="py-1 pr-2">{wardNameById[w.wardId] ?? w.wardCode}</td>
                      <td className="py-1 pr-2">{w.maternalHighRisk}</td>
                      <td className="py-1 pr-2">{w.childUndernutritionRisk}</td>
                      <td className="py-1 pr-2">{w.underImmunizedProxy}</td>
                      <td className="py-1 pr-2">{w.communicable30d}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">No ward data.</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

