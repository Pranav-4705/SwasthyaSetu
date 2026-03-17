'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { api, getErrorMessage } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const AppointmentSchema = z.object({
  name: z.string().min(2),
  phone: z.string().min(10).max(15),
  facilityId: z.string().optional(),
  reason: z.string().min(5),
  preferredDate: z.string().optional(),
});
type AppointmentForm = z.infer<typeof AppointmentSchema>;

const ReminderSchema = z.object({
  phone: z.string().min(10).max(15),
  wardId: z.string().optional(),
  language: z.string().min(2).max(10).optional(),
});
type ReminderForm = z.infer<typeof ReminderSchema>;

const TeleSchema = z.object({
  citizenId: z.string().min(1),
  facilityId: z.string().optional(),
  symptoms: z.string().min(5),
});
type TeleForm = z.infer<typeof TeleSchema>;

const EmergencySchema = z.object({
  name: z.string().min(2),
  phone: z.string().min(10).max(15),
  locationText: z.string().min(3),
  details: z.string().optional(),
});
type EmergencyForm = z.infer<typeof EmergencySchema>;

export default function CitizenServicesPage() {
  const [lang, setLang] = useState<'en' | 'mr'>('en');
  const [q, setQ] = useState('');
  const [historyPhone, setHistoryPhone] = useState<string>('');
  const [historyCitizenId, setHistoryCitizenId] = useState<string>('');

  const facilities = useQuery({
    queryKey: ['citizen-facilities', q],
    queryFn: async () => (await api.get('/citizen/facilities', { params: { q: q || undefined } })).data as any,
  });

  const tips = useQuery({
    queryKey: ['tips', lang],
    queryFn: async () => (await api.get('/citizen/tips', { params: { lang } })).data as any,
  });

  const history = useQuery({
    queryKey: ['citizen-history', historyPhone, historyCitizenId],
    queryFn: async () =>
      (
        await api.get('/citizen/history', {
          params: { phone: historyPhone || undefined, citizenId: historyCitizenId || undefined },
        })
      ).data as any,
    enabled: Boolean(historyPhone || historyCitizenId),
  });

  const appointmentForm = useForm<AppointmentForm>({ resolver: zodResolver(AppointmentSchema) });
  const reminderForm = useForm<ReminderForm>({ resolver: zodResolver(ReminderSchema), defaultValues: { language: lang } });
  const teleForm = useForm<TeleForm>({ resolver: zodResolver(TeleSchema) });
  const emergencyForm = useForm<EmergencyForm>({ resolver: zodResolver(EmergencySchema) });

  const appointment = useMutation({
    mutationFn: async (values: AppointmentForm) =>
      (
        await api.post('/citizen/appointments', {
          ...values,
          preferredDate: values.preferredDate ? new Date(values.preferredDate) : undefined,
        })
      ).data,
    onSuccess: () => {
      toast.success('Appointment request submitted');
      const phone = (appointmentForm.getValues('phone') ?? '').trim();
      if (phone) setHistoryPhone(phone);
      appointmentForm.reset();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const reminders = useMutation({
    mutationFn: async (values: ReminderForm) => (await api.post('/citizen/vaccination-reminders', values)).data,
    onSuccess: () => {
      toast.success('Vaccination reminder registered');
      const phone = (reminderForm.getValues('phone') ?? '').trim();
      if (phone) setHistoryPhone(phone);
      reminderForm.reset({ language: lang });
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const tele = useMutation({
    mutationFn: async (values: TeleForm) => (await api.post('/citizen/telemedicine', values)).data,
    onSuccess: () => {
      toast.success('Telemedicine request submitted');
      const cid = (teleForm.getValues('citizenId') ?? '').trim();
      if (cid) setHistoryCitizenId(cid);
      teleForm.reset();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const emergency = useMutation({
    mutationFn: async (values: EmergencyForm) => (await api.post('/citizen/emergency', values)).data,
    onSuccess: () => {
      toast.success('Emergency request submitted');
      const phone = (emergencyForm.getValues('phone') ?? '').trim();
      if (phone) setHistoryPhone(phone);
      emergencyForm.reset();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const facilityOptions = useMemo(() => (facilities.data?.items ?? []) as any[], [facilities.data?.items]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Citizen Services</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Appointment requests, telemedicine, vaccination reminders, tips, and nearby facilities.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-xs text-zinc-600 dark:text-zinc-400">Language</div>
          <select
            className="rounded-md border border-zinc-200 bg-white px-2 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
            value={lang}
            onChange={(e) => {
              const v = e.target.value === 'mr' ? 'mr' : 'en';
              setLang(v);
              reminderForm.setValue('language', v);
            }}
          >
            <option value="en">English</option>
            <option value="mr">मराठी</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Nearby facility finder</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <input
                className="flex-1 rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                placeholder="Search facility name or address…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <Button variant="secondary" onClick={() => facilities.refetch()}>
                Search
              </Button>
            </div>
            <div className="mt-3 space-y-2">
              {facilities.isLoading ? (
                <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading…</div>
              ) : facilityOptions.length ? (
                facilityOptions.slice(0, 10).map((f) => (
                  <div key={f.id} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                    <div className="font-medium">{f.name}</div>
                    <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                      {f.type} · {f.address} · {f.ward?.name ?? '—'}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-sm text-zinc-600 dark:text-zinc-400">No facilities found.</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Preventive tips</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {tips.isLoading ? (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading tips…</div>
            ) : (tips.data?.items ?? []).length ? (
              (tips.data.items as any[]).map((t, idx) => (
                <div key={idx} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                  <div className="font-medium">{t.title}</div>
                  <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{t.body}</div>
                </div>
              ))
            ) : (
              <div className="text-sm text-zinc-600 dark:text-zinc-400">No tips.</div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Appointment request</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={appointmentForm.handleSubmit((v) => appointment.mutate(v))}>
              <input className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" placeholder="Name" {...appointmentForm.register('name')} />
              <input className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" placeholder="Phone" {...appointmentForm.register('phone')} />
              <select className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" {...appointmentForm.register('facilityId')}>
                <option value="">Preferred facility (optional)</option>
                {facilityOptions.slice(0, 20).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <input type="date" className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" {...appointmentForm.register('preferredDate')} />
              <textarea className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" rows={3} placeholder="Reason" {...appointmentForm.register('reason')} />
              <Button type="submit" className="w-full" disabled={appointment.isPending}>
                {appointment.isPending ? 'Submitting…' : 'Submit'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Telemedicine request</CardTitle>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              For seeded demo, use a citizenId from a household detail (ASHA portal).
            </p>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={teleForm.handleSubmit((v) => tele.mutate(v))}>
              <input className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" placeholder="Citizen ID" {...teleForm.register('citizenId')} />
              <select className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" {...teleForm.register('facilityId')}>
                <option value="">Facility (optional)</option>
                {facilityOptions.slice(0, 20).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <textarea className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" rows={3} placeholder="Symptoms" {...teleForm.register('symptoms')} />
              <Button type="submit" className="w-full" disabled={tele.isPending}>
                {tele.isPending ? 'Submitting…' : 'Submit'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Vaccination reminders</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={reminderForm.handleSubmit((v) => reminders.mutate(v))}>
              <input className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" placeholder="Phone" {...reminderForm.register('phone')} />
              <input className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" placeholder="Ward ID (optional)" {...reminderForm.register('wardId')} />
              <Button type="submit" className="w-full" disabled={reminders.isPending}>
                {reminders.isPending ? 'Registering…' : 'Register'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Emergency request</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="grid grid-cols-1 gap-3 sm:grid-cols-4" onSubmit={emergencyForm.handleSubmit((v) => emergency.mutate(v))}>
            <input className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" placeholder="Name" {...emergencyForm.register('name')} />
            <input className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" placeholder="Phone" {...emergencyForm.register('phone')} />
            <input className="sm:col-span-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" placeholder="Location details" {...emergencyForm.register('locationText')} />
            <textarea className="sm:col-span-4 rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950" rows={2} placeholder="Details (optional)" {...emergencyForm.register('details')} />
            <div className="sm:col-span-4">
              <Button type="submit" disabled={emergency.isPending}>
                {emergency.isPending ? 'Submitting…' : 'Submit emergency request'}
              </Button>
            </div>
          </form>
          {appointment.isError || tele.isError || reminders.isError || emergency.isError ? (
            <div className="mt-3 text-xs text-rose-600">
              {getErrorMessage(appointment.error ?? tele.error ?? reminders.error ?? emergency.error)}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent requests (demo)</CardTitle>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            After submitting, your recent requests will appear here (filtered by phone/citizenId when available).
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              placeholder="Filter by phone (optional)"
              value={historyPhone}
              onChange={(e) => setHistoryPhone(e.target.value)}
            />
            <input
              className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              placeholder="Filter by citizenId (optional)"
              value={historyCitizenId}
              onChange={(e) => setHistoryCitizenId(e.target.value)}
            />
            <Button variant="secondary" onClick={() => history.refetch()} disabled={!history.isFetched && !history.isFetching && !(historyPhone || historyCitizenId)}>
              Refresh
            </Button>
          </div>

          {!historyPhone && !historyCitizenId ? (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">Submit a request or add a filter to view history.</div>
          ) : history.isLoading ? (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">Loading history…</div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Appointments</div>
                {(history.data?.appointments ?? []).length ? (
                  <ul className="mt-2 space-y-2">
                    {(history.data.appointments as any[]).slice(0, 6).map((a) => (
                      <li key={a.id} className="rounded border border-zinc-200 p-2 text-xs dark:border-zinc-800">
                        <div className="font-medium">{a.reason}</div>
                        <div className="mt-1 text-zinc-600 dark:text-zinc-400">
                          {a.facility?.name ?? 'Any facility'} · {new Date(a.createdAt).toLocaleString()}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">No appointments yet.</div>
                )}
              </div>
              <div className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Telemedicine</div>
                {(history.data?.telemedicine ?? []).length ? (
                  <ul className="mt-2 space-y-2">
                    {(history.data.telemedicine as any[]).slice(0, 6).map((t) => (
                      <li key={t.id} className="rounded border border-zinc-200 p-2 text-xs dark:border-zinc-800">
                        <div className="font-medium">{t.symptoms}</div>
                        <div className="mt-1 text-zinc-600 dark:text-zinc-400">
                          {t.facility?.name ?? 'Unspecified facility'} · {new Date(t.createdAt).toLocaleString()}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">No telemedicine requests yet.</div>
                )}
              </div>
              <div className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Vaccination reminders</div>
                {(history.data?.reminders ?? []).length ? (
                  <ul className="mt-2 space-y-2">
                    {(history.data.reminders as any[]).slice(0, 6).map((r) => (
                      <li key={r.id} className="rounded border border-zinc-200 p-2 text-xs dark:border-zinc-800">
                        <div className="font-medium">{r.phone}</div>
                        <div className="mt-1 text-zinc-600 dark:text-zinc-400">
                          {r.ward?.name ?? 'Any ward'} · lang {r.language ?? 'en'} · {new Date(r.createdAt).toLocaleString()}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">No reminders yet.</div>
                )}
              </div>
              <div className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Emergency requests</div>
                {(history.data?.emergencies ?? []).length ? (
                  <ul className="mt-2 space-y-2">
                    {(history.data.emergencies as any[]).slice(0, 6).map((e) => (
                      <li key={e.id} className="rounded border border-zinc-200 p-2 text-xs dark:border-zinc-800">
                        <div className="font-medium">{e.locationText}</div>
                        <div className="mt-1 text-zinc-600 dark:text-zinc-400">
                          {e.ward?.name ?? 'Ward unknown'} · {new Date(e.createdAt).toLocaleString()}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">No emergency requests yet.</div>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

