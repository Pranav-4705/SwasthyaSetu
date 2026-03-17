'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { defaultRouteForRole, getToken, getUser } from '@/lib/auth';

export function AuthGate({
  children,
  allowAnonymous = false,
}: {
  children: React.ReactNode;
  allowAnonymous?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = getToken();
    const user = getUser();
    if (!allowAnonymous && (!token || !user)) {
      router.replace('/login');
      return;
    }
    // Prevent landing on wrong role root routes (basic UX guard)
    if (pathname === '/admin' || pathname === '/worker' || pathname === '/infrastructure' || pathname === '/alerts' || pathname === '/citizen') {
      if (user) {
        const correct = defaultRouteForRole(user.role);
        if (pathname !== correct && pathname === '/worker' && user.role !== 'ASHA_WORKER') router.replace(correct);
      }
    }
    setReady(true);
  }, [allowAnonymous, pathname, router]);

  if (!ready) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-sm text-zinc-600 dark:text-zinc-400">
        Loading…
      </div>
    );
  }

  return <>{children}</>;
}

