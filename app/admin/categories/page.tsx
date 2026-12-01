import { requireRole } from '@/lib/auth';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Card, Field, PageTitle, SectionTitle, inputClass } from '@/components/ui';
import { addCategory, addSubject } from '../actions';

export default async function AdminCategoriesPage() {
  const { supabase } = await requireRole('admin', '/admin/categories');
  const [{ data: categories }, { data: levels }, { data: subjects }] = await Promise.all([
    supabase.from('categories').select('*').order('division').order('sort_order'),
    supabase.from('education_levels').select('*').order('sort_order'),
    supabase.from('subjects').select('*').order('name_en'),
  ]);
  const divisions = ['digital', 'physical_teaching', 'stationery'] as const;
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Categories, levels and subjects</PageTitle>
      {divisions.map((d) => (
        <Card key={d}>
          <SectionTitle>{d.replace('_', ' ')}</SectionTitle>
          <ul className="grid gap-1 text-sm md:grid-cols-2">
            {(categories ?? []).filter((c) => c.division === d).map((c) => <li key={c.id}>{c.name_en} · <span className="text-slate">{c.name_sw}</span></li>)}
          </ul>
        </Card>
      ))}
      <Card>
        <SectionTitle>Add a category</SectionTitle>
        <ActionForm action={addCategory} className="grid gap-3 md:grid-cols-4" resetOnSuccess>
          <Field label="Division" name="division">
            <select id="division" name="division" className={inputClass}>{divisions.map((d) => <option key={d} value={d}>{d}</option>)}</select>
          </Field>
          <Field label="Name in English" name="nameEn"><input id="nameEn" name="nameEn" required className={inputClass} /></Field>
          <Field label="Name in Kiswahili" name="nameSw"><input id="nameSw" name="nameSw" required className={inputClass} /></Field>
          <Field label="Order" name="sortOrder"><input id="sortOrder" name="sortOrder" inputMode="numeric" defaultValue="100" className={inputClass} /></Field>
          <div className="md:col-span-4"><SubmitButton pendingLabel="Working…">Add category</SubmitButton></div>
        </ActionForm>
      </Card>
      <Card>
        <SectionTitle>Levels</SectionTitle>
        <ul className="grid gap-1 text-sm md:grid-cols-2">{(levels ?? []).map((l) => <li key={l.id}>{l.name_en} · <span className="text-slate">{l.name_sw}</span></li>)}</ul>
      </Card>
      <Card>
        <SectionTitle>Subjects</SectionTitle>
        <ul className="mb-4 grid gap-1 text-sm md:grid-cols-2">{(subjects ?? []).map((s) => <li key={s.id}>{s.name_en} · <span className="text-slate">{s.name_sw}</span></li>)}</ul>
        <ActionForm action={addSubject} className="grid gap-3 md:grid-cols-2" resetOnSuccess>
          <Field label="Name in English" name="sNameEn"><input id="sNameEn" name="nameEn" required className={inputClass} /></Field>
          <Field label="Name in Kiswahili" name="sNameSw"><input id="sNameSw" name="nameSw" required className={inputClass} /></Field>
          <div className="md:col-span-2"><SubmitButton pendingLabel="Working…" variant="secondary">Add subject</SubmitButton></div>
        </ActionForm>
      </Card>
    </div>
  );
}
