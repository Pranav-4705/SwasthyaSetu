'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function WorkerDashboardPage() {
  const households = useQuery({
    queryKey: ['worker-households'],
    queryFn: async () => (await api.get('/worker/households', { params: { page: 1, pageSize: 50 } })).data as any,
  });
  const followUps = useQuery({
    queryKey: ['worker-followups'],
    queryFn: async () => (await api.get('/worker/next-followups', { params: { limit: 20 } })).data as any,
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold">Field Health Worker Portal</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Assigned households, offline-friendly visit drafts, and follow-up tasks.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Assigned households</CardTitle>
          </CardHeader>
          <CardContent>
            {households.isLoading ? (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading households…</div>
            ) : (households.data?.items ?? []).length ? (
              <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {(households.data.items as any[]).map((h) => (
                  <div key={h.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="text-sm font-medium">
                        {h.householdCode} · {h.ward?.name}
                      </div>
                      <div className="text-xs text-zinc-600 dark:text-zinc-400">
                        {h.addressLine1}
                        {h.slumCluster?.name ? ` · ${h.slumCluster.name}` : ''}
                      </div>
                      <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        Members: {(h.citizens ?? []).length}{' '}
                        {h.visits?.[0]?.nextFollowUpAt ? `· Next follow-up: ${new Date(h.visits[0].nextFollowUpAt).toLocaleDateString()}` : ''}
                      </div>
                    </div>
                    <Link href={`/worker/households/${h.id}`}>
                      <Button>Open</Button>
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">
                No assigned households found.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Next follow-ups</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {followUps.isLoading ? (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading tasks…</div>
            ) : (followUps.data?.items ?? []).length ? (
              (followUps.data.items as any[]).map((v) => (
                <div key={v.id} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                  <div className="font-medium">{v.household?.householdCode}</div>
                  <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                    Due: {v.nextFollowUpAt ? new Date(v.nextFollowUpAt).toLocaleDateString() : '—'}
                  </div>
                  <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {v.household?.ward?.name}
                    {v.household?.slumCluster?.name ? ` · ${v.household.slumCluster.name}` : ''}
                  </div>
                  <div className="mt-2">
                    <Link href={`/worker/households/${v.householdId}`}>
                      <Button variant="secondary">Open household</Button>
                    </Link>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">No follow-ups due soon.</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

