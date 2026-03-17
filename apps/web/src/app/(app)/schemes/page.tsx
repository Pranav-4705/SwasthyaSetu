'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, getErrorMessage } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function SchemeMonitoringPage() {
  const [scheme, setScheme] = useState<'PMJAY' | 'JSY' | 'POSHAN'>('PMJAY');

  const overview = useQuery({
    queryKey: ['schemes-overview'],
    queryFn: async () => (await api.get('/schemes/overview')).data as any,
  });

  const eligible = useQuery({
    queryKey: ['schemes-eligible', scheme],
    queryFn: async () => (await api.get('/schemes/eligible', { params: { scheme, limit: 50 } })).data as any,
  });

  if (overview.isError) toast.error(getErrorMessage(overview.error));
  if (eligible.isError) toast.error(getErrorMessage(eligible.error));

  const schemes = (overview.data?.items ?? []) as any[];
  const selected = useMemo(() => schemes.find((s) => s.code === scheme), [schemes, scheme]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Government Scheme Monitoring</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Available schemes, coverage statistics, and eligible beneficiaries (rule-based on seeded health records).
          </p>
        </div>
        <div className="flex items-end gap-2">
          <div>
            <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Scheme</div>
            <select
              className="mt-1 rounded-md border border-zinc-200 bg-white px-2 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              value={scheme}
              onChange={(e) => setScheme((e.target.value as any) || 'PMJAY')}
            >
              <option value="PMJAY">PM-JAY</option>
              <option value="JSY">JSY</option>
              <option value="POSHAN">POSHAN</option>
            </select>
          </div>
          <Button variant="secondary" onClick={() => eligible.refetch()}>
            Refresh eligible
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Scheme coverage</CardTitle>
          </CardHeader>
          <CardContent className="overflow-auto">
            {overview.isLoading ? (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading…</div>
            ) : schemes.length ? (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-zinc-600 dark:text-zinc-400">
                    <th className="py-1 pr-2">Code</th>
                    <th className="py-1 pr-2">Name</th>
                    <th className="py-1 pr-2">Enrolled</th>
                    <th className="py-1 pr-2">Active</th>
                  </tr>
                </thead>
                <tbody>
                  {schemes.map((s) => (
                    <tr key={s.schemeId} className="border-t border-zinc-200 dark:border-zinc-800">
                      <td className="py-2 pr-2">
                        <span className="rounded bg-zinc-100 px-2 py-1 text-[11px] dark:bg-zinc-900">{s.code}</span>
                      </td>
                      <td className="py-2 pr-2">
                        <div className="font-medium">{s.name}</div>
                        <div className="text-[11px] text-zinc-600 dark:text-zinc-400">{s.description}</div>
                      </td>
                      <td className="py-2 pr-2">{s.enrolledTotal}</td>
                      <td className="py-2 pr-2">{s.enrolledActive}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">No scheme data.</div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Selected scheme</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="font-semibold">{selected?.name ?? scheme}</div>
            <div className="text-xs text-zinc-600 dark:text-zinc-400">{selected?.description ?? '—'}</div>
            <div className="mt-2 flex justify-between">
              <span>Enrolled</span>
              <span className="font-semibold">{selected?.enrolledTotal ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span>Active</span>
              <span className="font-semibold">{selected?.enrolledActive ?? 0}</span>
            </div>
            <div className="mt-3 text-xs text-zinc-600 dark:text-zinc-400">
              Eligibility rules: JSY=pregnancy, POSHAN=child nutrition risk, PMJAY=elderly NCD/follow-up risk.
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Eligible beneficiaries</CardTitle>
        </CardHeader>
        <CardContent className="overflow-auto">
          {eligible.isLoading ? (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading…</div>
          ) : (eligible.data?.items ?? []).length ? (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-zinc-600 dark:text-zinc-400">
                  <th className="py-1 pr-2">Citizen</th>
                  <th className="py-1 pr-2">Ward</th>
                  <th className="py-1 pr-2">Zone</th>
                  <th className="py-1 pr-2">Why eligible</th>
                </tr>
              </thead>
              <tbody>
                {(eligible.data.items as any[]).slice(0, 50).map((b) => (
                  <tr key={b.citizenId} className="border-t border-zinc-200 dark:border-zinc-800">
                    <td className="py-2 pr-2">
                      <div className="font-medium">{b.name}</div>
                      <div className="text-[11px] text-zinc-600 dark:text-zinc-400">{b.citizenId}</div>
                    </td>
                    <td className="py-2 pr-2">{b.ward}</td>
                    <td className="py-2 pr-2">{b.zone}</td>
                    <td className="py-2 pr-2">{(b.why ?? []).slice(0, 3).join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">No eligible beneficiaries found.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

