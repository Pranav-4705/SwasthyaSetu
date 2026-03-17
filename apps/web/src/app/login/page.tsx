'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { api, getErrorMessage } from '@/lib/api';
import { defaultRouteForRole, setSession } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const Schema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});
type FormValues = z.infer<typeof Schema>;

export default function LoginPage() {
  const router = useRouter();
  const form = useForm<FormValues>({ resolver: zodResolver(Schema), defaultValues: { email: '', password: '' } });

  const login = useMutation({
    mutationFn: async (values: FormValues) => {
      const res = await api.post('/auth/login', values);
      return res.data as { accessToken: string; user: { id: string; email: string; name: string; role: any } };
    },
    onSuccess: (data) => {
      setSession(data.accessToken, data.user);
      toast.success(`Welcome, ${data.user.name}`);
      router.replace(defaultRouteForRole(data.user.role));
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>SwasthyaSetu SMC</CardTitle>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Sign in with demo credentials from the API seed.
          </p>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={form.handleSubmit((v) => login.mutate(v))}
          >
            <div>
              <label className="text-sm font-medium">Email</label>
              <input
                className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                placeholder="asha.w02@smc.local"
                {...form.register('email')}
              />
              {form.formState.errors.email && (
                <p className="mt-1 text-xs text-rose-600">{form.formState.errors.email.message}</p>
              )}
            </div>
            <div>
              <label className="text-sm font-medium">Password</label>
              <input
                type="password"
                className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                placeholder="Password@123"
                {...form.register('password')}
              />
              {form.formState.errors.password && (
                <p className="mt-1 text-xs text-rose-600">{form.formState.errors.password.message}</p>
              )}
            </div>
            <Button type="submit" className="w-full" disabled={login.isPending}>
              {login.isPending ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <div className="mt-6 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/30 dark:text-zinc-300">
            <div className="font-semibold mb-1">Demo accounts</div>
            <div>superadmin@smc.local</div>
            <div>admin@smc.local</div>
            <div>mo.central@smc.local</div>
            <div>asha.w02@smc.local</div>
            <div>asha.w03@smc.local</div>
            <div className="mt-2">Password: <span className="font-mono">Password@123</span></div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

