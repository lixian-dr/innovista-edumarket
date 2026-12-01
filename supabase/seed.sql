-- Reference data. Safe to re-run.

insert into public.categories (division, slug, name_en, name_sw, sort_order) values
  ('digital', 'lesson-plans', 'Lesson plans', 'Maandalio ya somo', 10),
  ('digital', 'schemes-of-work', 'Schemes of work', 'Maazimio ya kazi', 20),
  ('digital', 'lesson-notes', 'Lesson notes', 'Notisi za masomo', 30),
  ('digital', 'examinations', 'Examinations', 'Mitihani', 40),
  ('digital', 'marking-schemes', 'Marking schemes', 'Miongozo ya usahihishaji', 50),
  ('digital', 'presentations', 'PowerPoint presentations', 'Mawasilisho ya PowerPoint', 60),
  ('digital', 'e-books', 'E-books', 'Vitabu pepe', 70),
  ('digital', 'templates', 'Templates', 'Violezo', 80),
  ('physical_teaching', 'laboratory-equipment', 'Laboratory equipment', 'Vifaa vya maabara', 10),
  ('physical_teaching', 'science-models', 'Science models', 'Mifano ya sayansi', 20),
  ('physical_teaching', 'specimens', 'Specimens', 'Vielelezo', 30),
  ('physical_teaching', 'teaching-aids', 'Teaching aids', 'Zana za kufundishia', 40),
  ('physical_teaching', 'charts', 'Charts', 'Chati', 50),
  ('physical_teaching', 'demonstration-materials', 'Demonstration materials', 'Vifaa vya maonyesho', 60),
  ('stationery', 'exercise-books', 'Exercise books', 'Madaftari', 10),
  ('stationery', 'pens-and-pencils', 'Pens and pencils', 'Kalamu na penseli', 20),
  ('stationery', 'office-supplies', 'Office supplies', 'Vifaa vya ofisi', 30),
  ('stationery', 'classroom-materials', 'Classroom materials', 'Vifaa vya darasani', 40)
on conflict (slug) do nothing;

insert into public.education_levels (code, name_en, name_sw, sort_order) values
  ('pre-primary', 'Pre-primary', 'Elimu ya awali', 10),
  ('primary-lower', 'Standard I to IV', 'Darasa la I hadi IV', 20),
  ('primary-upper', 'Standard V to VII', 'Darasa la V hadi VII', 30),
  ('form-1', 'Form One', 'Kidato cha Kwanza', 40),
  ('form-2', 'Form Two', 'Kidato cha Pili', 50),
  ('form-3', 'Form Three', 'Kidato cha Tatu', 60),
  ('form-4', 'Form Four', 'Kidato cha Nne', 70),
  ('form-5', 'Form Five', 'Kidato cha Tano', 80),
  ('form-6', 'Form Six', 'Kidato cha Sita', 90),
  ('college', 'College and teacher training', 'Chuo na ualimu', 100)
on conflict (code) do nothing;

insert into public.subjects (code, name_en, name_sw) values
  ('biology', 'Biology', 'Biolojia'),
  ('chemistry', 'Chemistry', 'Kemia'),
  ('physics', 'Physics', 'Fizikia'),
  ('mathematics', 'Mathematics', 'Hisabati'),
  ('english', 'English', 'Kiingereza'),
  ('kiswahili', 'Kiswahili', 'Kiswahili'),
  ('geography', 'Geography', 'Jiografia'),
  ('history', 'History', 'Historia'),
  ('civics', 'Civics', 'Uraia'),
  ('ics', 'Information and Computer Studies', 'Elimu ya Kompyuta'),
  ('commerce', 'Commerce', 'Biashara'),
  ('book-keeping', 'Book-keeping', 'Uhasibu'),
  ('agriculture', 'Agriculture', 'Kilimo'),
  ('general-studies', 'General Studies', 'Maarifa ya Jumla'),
  ('science-technology', 'Science and Technology', 'Sayansi na Teknolojia'),
  ('social-studies', 'Social Studies', 'Maarifa ya Jamii'),
  ('other', 'Other', 'Mengineyo')
on conflict (code) do nothing;

-- Operational defaults. Each is editable at /admin/settings and is listed in docs as
-- an open business decision for Innovista Prime to confirm.
-- Commission is deliberately NOT seeded: checkout refuses to run until an admin sets it.
insert into public.platform_settings (key, value) values
  ('order_expiry_minutes', '15'),
  ('digital_hold_days', '7'),
  ('physical_hold_days', '3'),
  ('payout_min_tzs', '10000')
on conflict (key) do nothing;
