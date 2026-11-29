'use client';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import Logo from '@/components/Logo';
import type { User } from '@/lib/types';

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    api<{ user: User }>('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => router.replace('/login'));
  }, [router]);

  async function signOut() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    router.replace('/login');
  }

  if (!user) {
    return (
      <div className="boot">
        <div className="spinner" aria-label="Loading" />
      </div>
    );
  }

  return (
    <>
      <header className="topbar">
        <Link href="/dashboard" className="logo" aria-label="Flagless home">
          <Logo />
        </Link>
        <div className="topbar-user">
          <span>{user.email}</span>
          <button className="btn btn-quiet btn-sm" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <div className="page">{children}</div>
    </>
  );
}
