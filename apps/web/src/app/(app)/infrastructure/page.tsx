'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function InfrastructurePage() {
  const [q, setQ] = useState('');

  const facilities = useQuery({
    queryKey: ['facilities', q],
    queryFn: async () => (await api.get('/facilities', { params: { q, page: 1, pageSize: 50 } })).data as any,
  });

  const lowStock = useQuery({
    queryKey: ['facilities-low-stock'],
    queryFn: async () => (await api.get('/facilities/alerts/low-stock')).data as any,
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Public Health Infrastructure Monitoring</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Beds, stock levels, and maintenance flags.</p>
        </div>
        <div className="flex items-end gap-2">
          <input
            className="w-72 rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            placeholder="Search facilities…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Button variant="secondary" onClick={() => facilities.refetch()}>
            Search
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Facilities</CardTitle>
          </CardHeader>
          <CardContent>
            {facilities.isLoading ? (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading…</div>
            ) : (facilities.data?.items ?? []).length ? (
              <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {(facilities.data.items as any[]).map((f) => (
                  <div key={f.id} className="p-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="text-sm font-medium">{f.name}</div>
                        <div className="text-xs text-zinc-600 dark:text-zinc-400">
                          {f.type} · {f.ward?.name ?? '—'} · {f.address}
                        </div>
                      </div>
                      <div className="flex gap-2 text-xs">
                        <div className="rounded bg-emerald-50 px-2 py-1 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-200">
                          Available: {f.beds?.available ?? 0}
                        </div>
                        <div className="rounded bg-amber-50 px-2 py-1 text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                          Occupied: {f.beds?.occupied ?? 0}
                        </div>
                        <div className="rounded bg-zinc-100 px-2 py-1 dark:bg-zinc-900">
                          Maint: {f.beds?.maintenance ?? 0}
                        </div>
                      </div>
                    </div>
                    <FacilityInventory facilityId={f.id} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">No facilities found.</div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Low-stock & maintenance alerts</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {lowStock.isLoading ? (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading…</div>
            ) : (lowStock.data?.items ?? []).length ? (
              (lowStock.data.items as any[]).map((x) => (
                <div key={x.facility.id} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                  <div className="font-medium">{x.facility.name}</div>
                  {x.overload ? (
                    <div className="mt-2 rounded bg-rose-50 px-2 py-1 text-xs text-rose-700 dark:bg-rose-950/30 dark:text-rose-200">
                      Facility overload: {x.bedUtilization?.occupied ?? 0}/{x.bedUtilization?.total ?? 0} beds occupied (
                      {x.bedUtilization?.occupancyPct ?? 0}%)
                    </div>
                  ) : null}
                  {x.lowStock?.length ? (
                    <div className="mt-2">
                      <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">Low stock</div>
                      <ul className="mt-1 list-disc pl-5 text-xs text-zinc-700 dark:text-zinc-300">
                        {x.lowStock.slice(0, 4).map((i: any) => (
                          <li key={i.id}>
                            {i.name} ({i.quantity} {i.unit}) · reorder ≤ {i.reorderLevel}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {x.maintenance?.length ? (
                    <div className="mt-2">
                      <div className="text-xs font-semibold text-amber-800 dark:text-amber-200">Maintenance</div>
                      <ul className="mt-1 list-disc pl-5 text-xs text-zinc-700 dark:text-zinc-300">
                        {x.maintenance.slice(0, 4).map((i: any) => (
                          <li key={i.id}>
                            {i.name}: {i.statusNote}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {x.equipmentFailures?.length ? (
                    <div className="mt-2">
                      <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">Equipment failure</div>
                      <ul className="mt-1 list-disc pl-5 text-xs text-zinc-700 dark:text-zinc-300">
                        {x.equipmentFailures.slice(0, 3).map((i: any) => (
                          <li key={i.id}>
                            {i.name}: {i.statusNote}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ))
            ) : (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">No issues detected.</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function FacilityInventory({ facilityId }: { facilityId: string }) {
  const [type, setType] = useState<'MEDICINE' | 'VACCINE' | 'EQUIPMENT'>('MEDICINE');
  const inv = useQuery({
    queryKey: ['facility-inventory', facilityId, type],
    queryFn: async () => (await api.get(`/facilities/${facilityId}/inventory`, { params: { type } })).data as any,
  });

  return (
    <div className="mt-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold">Inventory</div>
        <div className="flex gap-1">
          {(['MEDICINE', 'VACCINE', 'EQUIPMENT'] as const).map((t) => (
            <Button key={t} size="sm" variant={t === type ? 'primary' : 'secondary'} onClick={() => setType(t)}>
              {t}
            </Button>
          ))}
        </div>
      </div>
      {inv.isLoading ? (
        <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">Loading inventory…</div>
      ) : (inv.data?.items ?? []).length ? (
        <div className="mt-2 overflow-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-zinc-600 dark:text-zinc-400">
                <th className="py-1 pr-2">Item</th>
                <th className="py-1 pr-2">Qty</th>
                <th className="py-1 pr-2">Reorder</th>
                <th className="py-1 pr-2">Note</th>
              </tr>
            </thead>
            <tbody>
              {(inv.data.items as any[]).slice(0, 8).map((i) => (
                <tr key={i.id} className="border-t border-zinc-200 dark:border-zinc-800">
                  <td className="py-1 pr-2">{i.name}</td>
                  <td className="py-1 pr-2">
                    {i.quantity} {i.unit}
                  </td>
                  <td className="py-1 pr-2">≤ {i.reorderLevel}</td>
                  <td className="py-1 pr-2">{i.statusNote ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">No items of this type.</div>
      )}
    </div>
  );
}

