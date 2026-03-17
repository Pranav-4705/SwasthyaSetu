'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, LayoutDashboard, LogOut, ShieldAlert, Stethoscope, Users, Building2, BarChart3, Activity, UserRoundSearch, Landmark, ListChecks } from 'lucide-react';
import { clsx } from 'clsx';
import { clearSession, getUser } from '@/lib/auth';
import type { AuthedUser } from '@/lib/auth';
import { Button } from '@/components/ui/button';

const nav: Array<{ href: string; label: string; icon: any; roles: AuthedUser['role'][] }> = [
  { href: '/admin', label: 'Admin Command Center', icon: LayoutDashboard, roles: ['SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER'] },
  { href: '/health-dashboard', label: 'Health Data Dashboard', icon: BarChart3, roles: ['SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER'] },
  { href: '/surveillance', label: 'Disease Surveillance', icon: Activity, roles: ['SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER'] },
  { href: '/vulnerable', label: 'Vulnerable Population', icon: UserRoundSearch, roles: ['SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER'] },
  { href: '/schemes', label: 'Scheme Monitoring', icon: Landmark, roles: ['SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER'] },
  { href: '/intervention-queue', label: 'Smart Intervention Queue', icon: ListChecks, roles: ['SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER'] },
  { href: '/worker', label: 'Field Worker Portal', icon: Users, roles: ['ASHA_WORKER'] },
  { href: '/infrastructure', label: 'Infrastructure Monitoring', icon: Building2, roles: ['SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER', 'HOSPITAL_STAFF'] },
  { href: '/alerts', label: 'Alerts & Interventions', icon: ShieldAlert, roles: ['SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER', 'HOSPITAL_STAFF'] },
  { href: '/citizen', label: 'Citizen Services', icon: Stethoscope, roles: ['SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER', 'ASHA_WORKER', 'HOSPITAL_STAFF', 'CITIZEN'] },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = getUser();

  const allowedNav = user ? nav.filter((n) => n.roles.includes(user.role)) : [];

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      <div className="flex">
        <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:gap-2 lg:border-r lg:border-zinc-200 lg:bg-white lg:px-4 lg:py-4 dark:lg:border-zinc-800 dark:lg:bg-zinc-950">
          <div className="px-2 pb-3">
            <div className="text-sm font-semibold">SwasthyaSetu SMC</div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">Solapur Municipal Corporation</div>
          </div>
          <nav className="flex flex-col gap-1">
            {allowedNav.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={clsx(
                    'flex items-center gap-2 rounded-lg px-3 py-2 text-sm',
                    active
                      ? 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200'
                      : 'text-zinc-700 hover:bg-zinc-50 dark:text-zinc-300 dark:hover:bg-zinc-900/40',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto px-2 pt-4">
            {user ? (
              <div className="rounded-lg border border-zinc-200 p-3 text-xs dark:border-zinc-800">
                <div className="font-medium">{user.name}</div>
                <div className="text-zinc-500 dark:text-zinc-400">{user.email}</div>
                <div className="mt-1 inline-flex rounded bg-zinc-100 px-2 py-1 text-[11px] dark:bg-zinc-900">
                  {user.role}
                </div>
                <Button
                  variant="ghost"
                  className="mt-2 w-full justify-start"
                  onClick={() => {
                    clearSession();
                    router.replace('/login');
                  }}
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Sign out
                </Button>
              </div>
            ) : null}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/80 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/80">
            <div className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1">
                <div className="relative">
                  <input
                    placeholder="Search households, wards, facilities, alerts…"
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-950"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const q = (e.currentTarget.value ?? '').trim();
                        router.push(`/admin?q=${encodeURIComponent(q)}`);
                      }
                    }}
                  />
                </div>
              </div>
              <Button variant="secondary" className="gap-2">
                <Bell className="h-4 w-4" />
                <span className="hidden sm:inline">Notifications</span>
              </Button>
            </div>
          </header>

          <main className="px-4 py-5">{children}</main>
        </div>
      </div>
    </div>
  );
}

