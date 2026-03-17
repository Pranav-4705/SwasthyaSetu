'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getErrorMessage } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function AlertsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<string>('');
  const [severity, setSeverity] = useState<string>('');
  const [q, setQ] = useState('');

  const alerts = useQuery({
    queryKey: ['alerts', status, severity, q],
    queryFn: async () =>
      (
        await api.get('/alerts', {
          params: { status: status || undefined, severity: severity || undefined, q: q || undefined, page: 1, pageSize: 50 },
        })
      ).data as any,
  });

  const setStatusMut = useMutation({
    mutationFn: async (vars: { id: string; status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' }) =>
      (await api.post(`/alerts/${vars.id}/status`, { status: vars.status })).data,
    onSuccess: () => {
      toast.success('Status updated');
      qc.invalidateQueries({ queryKey: ['alerts'] });
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const addIntervention = useMutation({
    mutationFn: async (vars: { id: string; notes: string }) =>
      (await api.post(`/alerts/${vars.id}/interventions`, { status: 'IN_PROGRESS', notes: vars.notes })).data,
    onSuccess: () => {
      toast.success('Intervention added');
      qc.invalidateQueries({ queryKey: ['alerts'] });
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Alerts & Intervention Tracking</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Track severity, assignment, and status lifecycle.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <input
            className="w-64 rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            placeholder="Search alerts…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select
            className="rounded-md border border-zinc-200 bg-white px-2 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
          >
            <option value="">All severity</option>
            <option value="LOW">LOW</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="HIGH">HIGH</option>
            <option value="CRITICAL">CRITICAL</option>
          </select>
          <select
            className="rounded-md border border-zinc-200 bg-white px-2 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All status</option>
            <option value="OPEN">OPEN</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="RESOLVED">RESOLVED</option>
          </select>
          <Button variant="secondary" onClick={() => alerts.refetch()}>
            Apply
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Alert list</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {alerts.isLoading ? (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading…</div>
          ) : (alerts.data?.items ?? []).length ? (
            (alerts.data.items as any[]).map((a) => (
              <div key={a.id} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="text-sm font-semibold">{a.title}</div>
                    <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                      {a.ward?.name ?? 'City'} · {a.severity} · {a.status}
                    </div>
                    {a.description ? (
                      <div className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">{a.description}</div>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setStatusMut.mutate({ id: a.id, status: 'OPEN' })}>
                      Open
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setStatusMut.mutate({ id: a.id, status: 'IN_PROGRESS' })}>
                      In progress
                    </Button>
                    <Button size="sm" onClick={() => setStatusMut.mutate({ id: a.id, status: 'RESOLVED' })}>
                      Resolve
                    </Button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <div className="rounded-lg border border-zinc-200 p-3 text-xs dark:border-zinc-800">
                    <div className="font-semibold mb-1">Assigned</div>
                    {(a.assignments ?? []).length ? (
                      <ul className="list-disc pl-5">
                        {(a.assignments as any[]).slice(0, 6).map((x) => (
                          <li key={x.id}>{x.user?.name ?? x.userId}</li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-zinc-600 dark:text-zinc-400">No assignees yet.</div>
                    )}
                  </div>
                  <div className="rounded-lg border border-zinc-200 p-3 text-xs dark:border-zinc-800">
                    <div className="font-semibold mb-1">Interventions</div>
                    {(a.interventions ?? []).length ? (
                      <ul className="list-disc pl-5">
                        {(a.interventions as any[]).slice(0, 6).map((x) => (
                          <li key={x.id}>
                            {x.status} · {x.assignedTo?.name ?? 'Unassigned'}
                            {x.notes ? ` · ${x.notes}` : ''}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-zinc-600 dark:text-zinc-400">No interventions recorded.</div>
                    )}
                    <div className="mt-2 flex gap-2">
                      <input
                        className="flex-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                        placeholder="Add intervention note…"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const notes = (e.currentTarget.value ?? '').trim();
                            if (!notes) return;
                            addIntervention.mutate({ id: a.id, notes });
                            e.currentTarget.value = '';
                          }
                        }}
                      />
                      <Button size="sm" variant="secondary" onClick={() => toast.message('Type note and press Enter')}>
                        Add
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">No alerts found.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

