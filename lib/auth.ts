import 'server-only';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export type Role = 'buyer' | 'seller' | 'admin';

/** The signed-in user (verified with Supabase Auth) and their roles. Cached per request. */
export const getViewer = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, roles: new Set<Role>() };
  const { data } = await supabase.from('user_roles').select('role').eq('user_id', user.id);
  const roles = new Set<Role>((data ?? []).map((r: { role: Role }) => r.role));
  return { supabase, user, roles };
});

export async function requireUser(next = '/') {
  const viewer = await getViewer();
  if (!viewer.user) redirect(`/auth/sign-in?next=${encodeURIComponent(next)}`);
  return { ...viewer, user: viewer.user };
}

/** Page and action guard. RLS is the real enforcement; this keeps UI honest. */
export async function requireRole(role: Role, next = '/') {
  const viewer = await requireUser(next);
  if (!viewer.roles.has(role)) notFound();
  return viewer;
}
