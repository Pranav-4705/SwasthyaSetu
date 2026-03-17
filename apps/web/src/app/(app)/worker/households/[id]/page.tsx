'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import localforage from 'localforage';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { api, getErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function ageFromDob(dob: string | Date) {
  const d = typeof dob === 'string' ? new Date(dob) : dob;
  const diff = Date.now() - d.getTime();
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
}

const VisitDraftSchema = z.object({
  visitDate: z.string().optional(),
  notes: z.string().optional(),
  nextFollowUpAt: z.string().optional(),
  symptoms: z
    .object({
      fever: z.boolean().optional(),
      cough: z.boolean().optional(),
      diarrhea: z.boolean().optional(),
      breathlessness: z.boolean().optional(),
      other: z.string().optional(),
    })
    .optional(),
  maternalUpdates: z
    .array(
      z.object({
        citizenId: z.string().min(1),
        isHighRisk: z.boolean().optional(),
        ancVisits: z.string().optional(),
        hb: z.string().optional(),
      }),
    )
    .optional(),
  childUpdates: z
    .array(
      z.object({
        citizenId: z.string().min(1),
        stuntingRisk: z.boolean().optional(),
        wastingRisk: z.boolean().optional(),
        muacMm: z.string().optional(),
      }),
    )
    .optional(),
  adolescentUpdates: z
    .array(
      z.object({
        citizenId: z.string().min(1),
        anemiaRisk: z.boolean().optional(),
        mentalHealthFlags: z.string().optional(),
      }),
    )
    .optional(),
  elderlyUpdates: z
    .array(
      z.object({
        citizenId: z.string().min(1),
        fallRisk: z.boolean().optional(),
        ncdRisk: z.boolean().optional(),
        followUpNeeded: z.boolean().optional(),
      }),
    )
    .optional(),
});

type VisitDraft = z.infer<typeof VisitDraftSchema>;

export default function HouseholdDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const draftKey = `visit-draft:${id}`;
  const [draftStatus, setDraftStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const household = useQuery({
    queryKey: ['worker-household', id],
    queryFn: async () => (await api.get(`/worker/households/${id}`)).data as any,
  });

  const form = useForm<VisitDraft>({
    resolver: zodResolver(VisitDraftSchema),
    defaultValues: {
      visitDate: new Date().toISOString().slice(0, 10),
      notes: '',
      symptoms: { fever: false, cough: false, diarrhea: false, breathlessness: false, other: '' },
      maternalUpdates: [],
      childUpdates: [],
      adolescentUpdates: [],
      elderlyUpdates: [],
    },
  });

  // Load draft
  useEffect(() => {
    (async () => {
      const raw = await localforage.getItem<unknown>(draftKey);
      const parsed = VisitDraftSchema.safeParse(raw);
      if (parsed.success && parsed.data) {
        form.reset({ ...form.getValues(), ...parsed.data });
        toast.message('Loaded offline draft');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  // Auto-save draft on changes
  useEffect(() => {
    const sub = form.watch(async (v) => {
      setDraftStatus('saving');
      await localforage.setItem(draftKey, v);
      setDraftStatus('saved');
      setTimeout(() => setDraftStatus('idle'), 1200);
    });
    return () => sub.unsubscribe();
  }, [draftKey, form]);

  const members = useMemo(() => (household.data?.citizens ?? []) as any[], [household.data?.citizens]);
  const maternal = members.filter((c) => c.sex === 'FEMALE' && ageFromDob(c.dateOfBirth) >= 15 && ageFromDob(c.dateOfBirth) <= 49);
  const children = members.filter((c) => ageFromDob(c.dateOfBirth) <= 5);
  const adolescents = members.filter((c) => ageFromDob(c.dateOfBirth) >= 10 && ageFromDob(c.dateOfBirth) <= 19);
  const elderly = members.filter((c) => ageFromDob(c.dateOfBirth) >= 55);

  const submitVisit = useMutation({
    mutationFn: async (values: VisitDraft) => {
      const maternalUpdates = (values.maternalUpdates ?? []).map((m) => ({
        ...m,
        ancVisits: m.ancVisits ? Number(m.ancVisits) : undefined,
        hb: m.hb ? Number(m.hb) : undefined,
      }));
      const childUpdates = (values.childUpdates ?? []).map((c) => ({
        ...c,
        muacMm: c.muacMm ? Number(c.muacMm) : undefined,
      }));
      const payload = {
        householdId: id,
        visitDate: values.visitDate ? new Date(values.visitDate) : new Date(),
        notes: values.notes,
        nextFollowUpAt: values.nextFollowUpAt ? new Date(values.nextFollowUpAt) : undefined,
        symptoms: values.symptoms,
        maternalUpdates,
        childUpdates,
        adolescentUpdates: values.adolescentUpdates,
        elderlyUpdates: values.elderlyUpdates,
      };
      const res = await api.post('/worker/visits', payload);
      return res.data as any;
    },
    onSuccess: async () => {
      await localforage.removeItem(draftKey);
      toast.success('Visit submitted');
      qc.invalidateQueries({ queryKey: ['worker-household', id] });
      qc.invalidateQueries({ queryKey: ['worker-households'] });
      router.push('/worker');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (household.isLoading) return <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading household…</div>;
  if (household.isError) return <div className="text-sm text-rose-600">Failed: {getErrorMessage(household.error)}</div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-lg font-semibold">{household.data.householdCode}</div>
          <div className="text-sm text-zinc-600 dark:text-zinc-400">
            {household.data.addressLine1} · {household.data.ward?.name}
            {household.data.slumCluster?.name ? ` · ${household.data.slumCluster.name}` : ''}
          </div>
        </div>
        <div className="text-xs text-zinc-600 dark:text-zinc-400">
          Draft: {draftStatus === 'saving' ? 'Saving…' : draftStatus === 'saved' ? 'Saved offline' : '—'}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Household members</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {members.length ? (
              members.map((c) => (
                <div key={c.id} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                  <div className="font-medium">{c.fullName}</div>
                  <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                    {c.sex} · Age {ageFromDob(c.dateOfBirth)}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">No members found.</div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Add / update visit</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-5" onSubmit={form.handleSubmit((v) => submitVisit.mutate(v))}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Visit date</div>
                  <input
                    type="date"
                    className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                    {...form.register('visitDate')}
                  />
                </div>
                <div>
                  <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Next follow-up</div>
                  <input
                    type="date"
                    className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                    {...form.register('nextFollowUpAt')}
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Visit notes</div>
                <textarea
                  className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                  rows={3}
                  placeholder="Observations, counseling, referrals…"
                  {...form.register('notes')}
                />
              </div>

              <div>
                <div className="text-sm font-semibold">Symptom reporting</div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(['fever', 'cough', 'diarrhea', 'breathlessness'] as const).map((k) => (
                    <label key={k} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" {...form.register(`symptoms.${k}`)} />
                      <span className="capitalize">{k}</span>
                    </label>
                  ))}
                </div>
                <input
                  className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                  placeholder="Other symptoms / notes"
                  {...form.register('symptoms.other')}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <SectionMaternal form={form} citizens={maternal} />
                <SectionChild form={form} citizens={children} />
                <SectionAdolescent form={form} citizens={adolescents} />
                <SectionElderly form={form} citizens={elderly} />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={submitVisit.isPending}>
                  {submitVisit.isPending ? 'Submitting…' : 'Submit visit'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={async () => {
                    await localforage.removeItem(draftKey);
                    form.reset();
                    toast.success('Draft cleared');
                  }}
                >
                  Clear draft
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => router.push('/worker')}
                >
                  Back
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SectionMaternal({ form, citizens }: { form: any; citizens: any[] }) {
  if (!citizens.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Maternal tracking</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-zinc-600 dark:text-zinc-400">No eligible members.</CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Maternal tracking</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {citizens.map((c, idx) => (
          <div key={c.id} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            <div className="font-medium">{c.fullName}</div>
            <input type="hidden" value={c.id} {...form.register(`maternalUpdates.${idx}.citizenId`)} />
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="flex items-center gap-2">
                <input type="checkbox" {...form.register(`maternalUpdates.${idx}.isHighRisk`)} />
                High-risk
              </label>
              <div>
                <div className="text-xs text-zinc-600 dark:text-zinc-400">ANC visits</div>
                <input
                  type="number"
                  className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                  {...form.register(`maternalUpdates.${idx}.ancVisits`)}
                />
              </div>
              <div>
                <div className="text-xs text-zinc-600 dark:text-zinc-400">Hb (g/dL)</div>
                <input
                  type="number"
                  step="0.1"
                  className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                  {...form.register(`maternalUpdates.${idx}.hb`)}
                />
              </div>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function SectionChild({ form, citizens }: { form: any; citizens: any[] }) {
  if (!citizens.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Child nutrition & immunization</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-zinc-600 dark:text-zinc-400">No children under 5.</CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Child nutrition & immunization</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {citizens.map((c, idx) => (
          <div key={c.id} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            <div className="font-medium">{c.fullName}</div>
            <input type="hidden" value={c.id} {...form.register(`childUpdates.${idx}.citizenId`)} />
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="flex items-center gap-2">
                <input type="checkbox" {...form.register(`childUpdates.${idx}.stuntingRisk`)} />
                Stunting risk
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" {...form.register(`childUpdates.${idx}.wastingRisk`)} />
                Wasting risk
              </label>
              <div>
                <div className="text-xs text-zinc-600 dark:text-zinc-400">MUAC (mm)</div>
                <input
                  type="number"
                  className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                  {...form.register(`childUpdates.${idx}.muacMm`)}
                />
              </div>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function SectionAdolescent({ form, citizens }: { form: any; citizens: any[] }) {
  if (!citizens.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Adolescent health</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-zinc-600 dark:text-zinc-400">No adolescents (10–19).</CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Adolescent health</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {citizens.map((c, idx) => (
          <div key={c.id} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            <div className="font-medium">{c.fullName}</div>
            <input type="hidden" value={c.id} {...form.register(`adolescentUpdates.${idx}.citizenId`)} />
            <div className="mt-2 grid grid-cols-1 gap-2">
              <label className="flex items-center gap-2">
                <input type="checkbox" {...form.register(`adolescentUpdates.${idx}.anemiaRisk`)} />
                Anemia risk
              </label>
              <input
                className="w-full rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                placeholder="Mental health flags / notes"
                {...form.register(`adolescentUpdates.${idx}.mentalHealthFlags`)}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function SectionElderly({ form, citizens }: { form: any; citizens: any[] }) {
  if (!citizens.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Elderly follow-up</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-zinc-600 dark:text-zinc-400">No elderly members (55+).</CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Elderly follow-up</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {citizens.map((c, idx) => (
          <div key={c.id} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            <div className="font-medium">{c.fullName}</div>
            <input type="hidden" value={c.id} {...form.register(`elderlyUpdates.${idx}.citizenId`)} />
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="flex items-center gap-2">
                <input type="checkbox" {...form.register(`elderlyUpdates.${idx}.fallRisk`)} />
                Fall risk
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" {...form.register(`elderlyUpdates.${idx}.ncdRisk`)} />
                NCD risk
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" {...form.register(`elderlyUpdates.${idx}.followUpNeeded`)} />
                Follow-up needed
              </label>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

