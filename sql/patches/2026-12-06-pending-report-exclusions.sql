begin;

create table if not exists public.personal_report_exclusions (
  payment_key text primary key
);
alter table public.personal_report_exclusions enable row level security;
revoke all on public.personal_report_exclusions from anon, authenticated;
grant select, insert on public.personal_report_exclusions to authenticated;

drop policy if exists "admin reads report exclusions" on public.personal_report_exclusions;
create policy "admin reads report exclusions" on public.personal_report_exclusions
for select to authenticated using (public.is_swim_admin());

drop policy if exists "admin excludes pending reports" on public.personal_report_exclusions;
create policy "admin excludes pending reports" on public.personal_report_exclusions
for insert to authenticated with check (public.is_swim_admin());

notify pgrst, 'reload schema';
commit;
