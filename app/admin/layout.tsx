import { requireRole } from '@/lib/auth';
import { SideNav } from '@/components/SideNav';

export const metadata = { title: 'Admin', robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { supabase } = await requireRole('admin', '/admin');
  const [sellers, products, payments, refunds, payouts, complaints] = await Promise.all([
    supabase.from('seller_profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    supabase.from('products').select('id', { count: 'exact', head: true }).eq('status', 'pending_review'),
    supabase.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'under_review'),
    supabase.from('refunds').select('id', { count: 'exact', head: true }).in('status', ['requested', 'approved']),
    supabase.from('payouts').select('id', { count: 'exact', head: true }).in('status', ['requested', 'approved']),
    supabase.from('copyright_complaints').select('id', { count: 'exact', head: true }).in('status', ['received', 'under_review']),
  ]);
  const items = [
    { href: '/admin', label: 'Overview' },
    { href: '/admin/sellers', label: 'Sellers', badge: sellers.count ?? 0 },
    { href: '/admin/products', label: 'Products', badge: products.count ?? 0 },
    { href: '/admin/payments', label: 'Payments', badge: payments.count ?? 0 },
    { href: '/admin/refunds', label: 'Refunds', badge: refunds.count ?? 0 },
    { href: '/admin/payouts', label: 'Payouts', badge: payouts.count ?? 0 },
    { href: '/admin/copyright', label: 'Copyright', badge: complaints.count ?? 0 },
    { href: '/admin/reviews', label: 'Reviews' },
    { href: '/admin/commissions', label: 'Commission and settings' },
    { href: '/admin/categories', label: 'Categories' },
    { href: '/admin/users', label: 'Users' },
    { href: '/admin/audit', label: 'Audit log' },
  ];
  return (
    <div lang="en" className="md:grid md:grid-cols-[230px_1fr] md:gap-6">
      <SideNav items={items} label="Admin menu" root="/admin" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
