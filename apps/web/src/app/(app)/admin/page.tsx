'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, getErrorMessage } from '@/lib/api';
import { StatCard } from '@/components/dashboard/stat-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DateRangeFilter } from '@/components/filters/date-range-filter';
import { toast } from 'sonner';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';

type Zone = { id: string; code: string; name: string };
type Ward = { id: string; code: string; name: string; zoneId: string; zone: Zone };

export default function AdminCommandCenterPage() {
  const [zoneId, setZoneId] = useState<string>('');
  const [wardId, setWardId] = useState<string>('');
  const [range, setRange] = useState<{ from?: string; to?: string }>({});

  const zones = useQuery({
    queryKey: ['zones'],
    queryFn: async () => (await api.get('/geo/zones')).data as { items: Zone[] },
  });
  const wards = useQuery({
    queryKey: ['wards', zoneId],
    queryFn: async () => (await api.get('/geo/wards', { params: { zoneId: zoneId || undefined } })).data as { items: Ward[] },
  });

  const overview = useQuery({
    queryKey: ['dashboard-overview', zoneId, wardId, range.from, range.to],
    queryFn: async () =>
      (
        await api.get('/dashboard/overview', {
          params: { zoneId: zoneId || undefined, wardId: wardId || undefined, from: range.from, to: range.to },
        })
      ).data as any,
  });

  const scopeParams = {
    scope: wardId ? 'WARD' : zoneId ? 'ZONE' : 'CITY',
    scopeId: (wardId || zoneId) || undefined,
  } as const;

  const outbreak = useQuery({
    queryKey: ['intel-outbreak', zoneId, wardId],
    queryFn: async () => (await api.get('/intelligence/outbreak', { params: scopeParams })).data as any,
  });

  const beneficiaries = useQuery({
    queryKey: ['intel-beneficiaries', zoneId, wardId],
    queryFn: async () => (await api.get('/intelligence/beneficiaries', { params: { ...scopeParams, limit: 20 } })).data as any,
  });

  const actionCards = useQuery({
    queryKey: ['intel-action-cards', zoneId, wardId],
    queryFn: async () => (await api.get('/intelligence/action-cards', { params: scopeParams })).data as any,
  });

  const forecast7 = useQuery({
    queryKey: ['intel-forecast', zoneId, wardId, 'COMMUNICABLE', 7],
    queryFn: async () =>
      (
        await api.get('/intelligence/forecast', {
          params: { ...scopeParams, series: 'COMMUNICABLE', horizonDays: 7 },
        })
      ).data as any,
  });

  const wardOptions = useMemo(() => wards.data?.items ?? [], [wards.data?.items]);

  const data = overview.data;
  const loading = zones.isLoading || wards.isLoading || overview.isLoading;

  if (overview.isError) toast.error(getErrorMessage(overview.error));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Admin Command Center</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            City-wide overview with ward/zone filters and actionable alerts.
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
              disabled={!wardOptions.length}
            >
              <option value="">All wards</option>
              {wardOptions.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} · {w.name}
                </option>
              ))}
            </select>
          </div>
          <DateRangeFilter value={range} onChange={setRange} />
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
          <StatCard title="Households" value={data?.cards?.households ?? 0} />
          <StatCard title="Citizens" value={data?.cards?.citizens ?? 0} />
          <StatCard title="High-risk pregnancies" value={data?.cards?.highRiskPregnancies ?? 0} />
          <StatCard title="Child nutrition risk" value={data?.cards?.childUndernutritionRisk ?? 0} />
          <StatCard title="Elderly follow-ups" value={data?.cards?.elderlyFollowUps ?? 0} />
          <StatCard title="Open alerts" value={data?.cards?.openAlerts ?? 0} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Health trends (12 weeks)</CardTitle>
          </CardHeader>
          <CardContent className="h-[320px]">
            {data?.trend?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.trend}>
                  <XAxis dataKey="week" />
                  <YAxis />
                  <Tooltip />
                  <Line type="monotone" dataKey="maternalHighRisk" stroke="#0284c7" strokeWidth={2} />
                  <Line type="monotone" dataKey="childRisk" stroke="#f97316" strokeWidth={2} />
                  <Line type="monotone" dataKey="communicable" stroke="#ef4444" strokeWidth={2} />
                  <Line type="monotone" dataKey="ncd" stroke="#8b5cf6" strokeWidth={2} />
                  <Line type="monotone" dataKey="elderlyFollowup" stroke="#16a34a" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-zinc-600 dark:text-zinc-400">
                No trend data for the selected range.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Outbreak & operational alerts</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(data?.outbreakAlerts ?? []).length ? (
              (data.outbreakAlerts as any[]).map((a) => (
                <div key={a.id} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-medium">{a.title}</div>
                    <div className="text-xs rounded bg-zinc-100 px-2 py-1 dark:bg-zinc-900">{a.severity}</div>
                  </div>
                  <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                    {a.ward?.name ?? 'City'} · {a.status}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">No active alerts in this scope.</div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>AI insights (Phase 3)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="text-sm font-semibold">Outbreak early warning</div>
                  <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                    Risk score with explainable reasons and uncertainty label.
                  </div>
                </div>
                <div className="text-xs rounded bg-zinc-100 px-2 py-1 dark:bg-zinc-900">
                  {outbreak.data?.band ?? '—'} · confidence {outbreak.data?.confidence ?? '—'}
                </div>
              </div>

              <div className="mt-2 flex items-baseline gap-2">
                <div className="text-2xl font-semibold">{outbreak.data?.risk_score_0_100 ?? 0}</div>
                <div className="text-xs text-zinc-600 dark:text-zinc-400">/ 100</div>
              </div>

              <div className="mt-2 space-y-1">
                {(outbreak.data?.reasons ?? []).slice(0, 4).map((r: string, i: number) => (
                  <div key={i} className="text-sm text-zinc-700 dark:text-zinc-300">
                    - {r}
                  </div>
                ))}
              </div>

              {(outbreak.data?.admin_suggestions ?? []).length ? (
                <div className="mt-3">
                  <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Admin suggestions</div>
                  <ul className="mt-1 list-disc pl-5 text-sm">
                    {(outbreak.data.admin_suggestions as string[]).slice(0, 4).map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
              <div className="text-sm font-semibold">Forecasting widget (7-day, communicable)</div>
              {forecast7.isLoading ? (
                <div className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Loading forecast…</div>
              ) : (forecast7.data?.forecast?.points ?? []).length ? (
                <div className="mt-2 overflow-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-zinc-600 dark:text-zinc-400">
                        <th className="py-1 pr-2">Day</th>
                        <th className="py-1 pr-2">Projected</th>
                        <th className="py-1 pr-2">Range</th>
                        <th className="py-1 pr-2">Confidence</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(forecast7.data.forecast.points as any[]).slice(0, 7).map((p) => (
                        <tr key={p.day} className="border-t border-zinc-200 dark:border-zinc-800">
                          <td className="py-1 pr-2">{p.day}</td>
                          <td className="py-1 pr-2">{p.projected}</td>
                          <td className="py-1 pr-2">
                            {p.low}–{p.high}
                          </td>
                          <td className="py-1 pr-2">{p.confidence}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="mt-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                    {(forecast7.data?.forecast?.notes ?? []).slice(0, 2).join(' ')}
                  </div>
                </div>
              ) : (
                <div className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  No forecast available (missing data or AI service offline).
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Priority beneficiaries (explainable)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {beneficiaries.isLoading ? (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading…</div>
            ) : (beneficiaries.data?.items ?? []).length ? (
              (beneficiaries.data.items as any[]).slice(0, 8).map((b) => (
                <div key={b.citizen_id} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-medium">{b.citizen?.full_name ?? b.citizen_id}</div>
                    <div className="text-xs rounded bg-zinc-100 px-2 py-1 dark:bg-zinc-900">
                      {b.priority_score_0_100} · {b.band}
                    </div>
                  </div>
                  <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                    {b.citizen?.ward_name ?? '—'} · {b.confidence} confidence
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(b.reason_tags ?? []).slice(0, 4).map((t: string) => (
                      <span key={t} className="rounded bg-zinc-100 px-2 py-1 text-[11px] dark:bg-zinc-900">
                        {t}
                      </span>
                    ))}
                  </div>
                  {(b.suggested_schemes ?? []).length ? (
                    <div className="mt-2 text-xs">
                      <div className="font-semibold text-zinc-600 dark:text-zinc-400">Scheme Match Assistant</div>
                      {(b.suggested_schemes as any[]).slice(0, 2).map((s, i) => (
                        <div key={i} className="mt-1">
                          <span className="font-medium">{s.code}</span>: {(s.why ?? []).slice(0, 2).join(' · ')}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
            ) : (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">No prioritized beneficiaries available.</div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Action cards (downloadable)</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {(actionCards.data?.cards ?? []).length ? (
            (actionCards.data.cards as any[]).map((c: any, i: number) => (
              <div key={i} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-semibold">{c.title}</div>
                  <span className="text-xs rounded bg-zinc-100 px-2 py-1 dark:bg-zinc-900">{c.priority}</span>
                </div>
                <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
                  Owner: {c.suggested_owner} · Due: {c.suggested_due_days} day(s)
                </div>
                <div className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">
                  {(c.why ?? []).slice(0, 3).map((w: string, idx: number) => (
                    <div key={idx}>- {w}</div>
                  ))}
                </div>
                <div className="mt-3 flex gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const blob = new Blob([JSON.stringify(c.download_payload ?? {}, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `action-card-${i + 1}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Download
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      toast.message('Why this alert was generated', {
                        description: (c.why ?? []).slice(0, 4).join(' • '),
                      });
                    }}
                  >
                    Why
                  </Button>
                </div>
              </div>
            ))
          ) : (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">No action cards yet.</div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Vulnerable population summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span>High-risk pregnancies</span>
              <span className="font-semibold">{data?.vulnerable?.highRiskPregnancies ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span>Child undernutrition risk</span>
              <span className="font-semibold">{data?.vulnerable?.undernutrition ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span>Elderly follow-ups due</span>
              <span className="font-semibold">{data?.vulnerable?.elderlyFollowups ?? 0}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Scheme coverage tracker</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {(data?.schemes ?? []).length ? (
              (data.schemes as any[]).map((s) => (
                <div key={s.schemeId} className="flex items-center justify-between">
                  <span className="truncate pr-3">{s.name}</span>
                  <span className="font-semibold">{s.enrolled}</span>
                </div>
              ))
            ) : (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">No scheme data yet.</div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recommended actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(data?.recommendations ?? []).length ? (
              (data.recommendations as any[]).map((r: any, i: number) => (
                <div key={i} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">{r.title}</div>
                    <span className="text-[11px] rounded bg-zinc-100 px-2 py-1 dark:bg-zinc-900">
                      {r.priority}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{r.description}</div>
                </div>
              ))
            ) : (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">No recommendations right now.</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

