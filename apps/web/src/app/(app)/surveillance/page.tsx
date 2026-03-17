'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, getErrorMessage } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatCard } from '@/components/dashboard/stat-card';
import { toast } from 'sonner';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';

type Zone = { id: string; code: string; name: string };
type Ward = { id: string; code: string; name: string; zoneId: string; zone: Zone };

function pctChange(curr: number, prev: number) {
  if (prev <= 0) return curr > 0 ? 999 : 0;
  return Math.round(((curr - prev) / prev) * 100);
}

export default function DiseaseSurveillancePage() {
  const [zoneId, setZoneId] = useState<string>('');
  const [wardId, setWardId] = useState<string>('');
  const [days, setDays] = useState<number>(30);

  const zones = useQuery({
    queryKey: ['zones'],
    queryFn: async () => (await api.get('/geo/zones')).data as { items: Zone[] },
  });
  const wards = useQuery({
    queryKey: ['wards', zoneId],
    queryFn: async () => (await api.get('/geo/wards', { params: { zoneId: zoneId || undefined } })).data as { items: Ward[] },
  });

  const symptoms = useQuery({
    queryKey: ['surveillance-symptoms', zoneId, wardId, days],
    queryFn: async () =>
      (
        await api.get('/surveillance/symptoms', {
          params: { zoneId: zoneId || undefined, wardId: wardId || undefined, days },
        })
      ).data as any,
  });

  const wardMonitoring = useQuery({
    queryKey: ['surveillance-wards', zoneId, days],
    queryFn: async () => (await api.get('/surveillance/wards', { params: { zoneId: zoneId || undefined, days } })).data as any,
  });

  if (symptoms.isError) toast.error(getErrorMessage(symptoms.error));
  if (wardMonitoring.isError) toast.error(getErrorMessage(wardMonitoring.error));

  const series = (symptoms.data?.series ?? []) as any[];
  const wardItems = (wardMonitoring.data?.items ?? []) as any[];

  const alerts = useMemo(() => {
    if (!series.length) return [];
    const last7 = series.slice(-7);
    const prev7 = series.slice(-14, -7);
    const sum = (arr: any[], k: string) => arr.reduce((a, x) => a + (x[k] ?? 0), 0);

    const feverCurr = sum(last7, 'fever');
    const feverPrev = sum(prev7, 'fever');
    const diarCurr = sum(last7, 'diarrhea');
    const diarPrev = sum(prev7, 'diarrhea');
    const respCurr = sum(last7, 'respiratory');
    const respPrev = sum(prev7, 'respiratory');

    const out: Array<{ title: string; severity: 'LOW' | 'MEDIUM' | 'HIGH'; detail: string }> = [];
    const feverDelta = pctChange(feverCurr, feverPrev);
    const diarDelta = pctChange(diarCurr, diarPrev);
    const respDelta = pctChange(respCurr, respPrev);

    if (feverDelta >= 30 && feverCurr >= 4) out.push({ title: 'Fever trend rising', severity: feverDelta >= 60 ? 'HIGH' : 'MEDIUM', detail: `Last 7 days: ${feverCurr} vs prev 7: ${feverPrev} (${feverDelta}%)` });
    if (diarDelta >= 30 && diarCurr >= 3) out.push({ title: 'Diarrhea trend rising', severity: diarDelta >= 60 ? 'HIGH' : 'MEDIUM', detail: `Last 7 days: ${diarCurr} vs prev 7: ${diarPrev} (${diarDelta}%)` });
    if (respDelta >= 30 && respCurr >= 3) out.push({ title: 'Respiratory trend rising', severity: respDelta >= 60 ? 'HIGH' : 'MEDIUM', detail: `Last 7 days: ${respCurr} vs prev 7: ${respPrev} (${respDelta}%)` });

    if (!out.length) out.push({ title: 'No abnormal rise detected', severity: 'LOW', detail: 'Trends within expected baseline for the selected time window.' });
    return out;
  }, [series]);

  const topRisk = useMemo(() => {
    const xs = wardItems.slice().sort((a, b) => (b.risk_score_0_100 ?? 0) - (a.risk_score_0_100 ?? 0));
    const high = xs.filter((x) => x.band === 'HIGH').length;
    const moderate = xs.filter((x) => x.band === 'MODERATE').length;
    const low = xs.filter((x) => x.band === 'LOW').length;
    return { high, moderate, low, top: xs.slice(0, 5) };
  }, [wardItems]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Disease Surveillance</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Symptom trends, ward-level monitoring, outbreak risk indicators, and rising-case notifications (dummy outbreak patterns from seeded data).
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
          <div>
            <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Window</div>
            <select
              className="mt-1 rounded-md border border-zinc-200 bg-white px-2 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              value={String(days)}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              <option value="14">14 days</option>
              <option value="30">30 days</option>
              <option value="60">60 days</option>
              <option value="90">90 days</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <StatCard title="High risk wards" value={topRisk.high} />
        <StatCard title="Moderate risk wards" value={topRisk.moderate} />
        <StatCard title="Low risk wards" value={topRisk.low} />
        <StatCard title="Active alerts" value={alerts.filter((a) => a.severity !== 'LOW').length} />
        <StatCard title="Window (days)" value={days} />
        <StatCard title="Wards monitored" value={wardItems.length} />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Symptom trend chart</CardTitle>
          </CardHeader>
          <CardContent className="h-[340px]">
            {series.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="day" hide={days > 30} />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="fever" stroke="#ef4444" strokeWidth={2} />
                  <Line type="monotone" dataKey="diarrhea" stroke="#f59e0b" strokeWidth={2} />
                  <Line type="monotone" dataKey="respiratory" stroke="#0284c7" strokeWidth={2} />
                  <Line type="monotone" dataKey="vector_borne" stroke="#16a34a" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-zinc-600 dark:text-zinc-400">No surveillance data.</div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Rising-case notifications</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {alerts.map((a, i) => (
              <div key={i} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium">{a.title}</div>
                  <span className="text-[11px] rounded bg-zinc-100 px-2 py-1 dark:bg-zinc-900">{a.severity}</span>
                </div>
                <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{a.detail}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Ward-level disease monitoring (risk score)</CardTitle>
        </CardHeader>
        <CardContent className="overflow-auto">
          {wardMonitoring.isLoading ? (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading…</div>
          ) : wardItems.length ? (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-zinc-600 dark:text-zinc-400">
                  <th className="py-1 pr-2">Ward</th>
                  <th className="py-1 pr-2">Zone</th>
                  <th className="py-1 pr-2">Risk</th>
                  <th className="py-1 pr-2">Band</th>
                  <th className="py-1 pr-2">Comm</th>
                  <th className="py-1 pr-2">High severity</th>
                  <th className="py-1 pr-2">Fever</th>
                  <th className="py-1 pr-2">Diarrhea</th>
                </tr>
              </thead>
              <tbody>
                {wardItems.slice(0, 30).map((w) => (
                  <tr key={w.wardId} className="border-t border-zinc-200 dark:border-zinc-800">
                    <td className="py-1 pr-2">
                      {w.wardCode} · {w.wardName}
                    </td>
                    <td className="py-1 pr-2">{w.zone?.name ?? '—'}</td>
                    <td className="py-1 pr-2">{w.risk_score_0_100}</td>
                    <td className="py-1 pr-2">
                      <span className="rounded bg-zinc-100 px-2 py-1 text-[11px] dark:bg-zinc-900">{w.band}</span>
                    </td>
                    <td className="py-1 pr-2">{w.metrics?.communicable ?? 0}</td>
                    <td className="py-1 pr-2">{w.metrics?.highSeverity ?? 0}</td>
                    <td className="py-1 pr-2">{w.metrics?.fever ?? 0}</td>
                    <td className="py-1 pr-2">{w.metrics?.diarrhea ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">No ward monitoring results.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

