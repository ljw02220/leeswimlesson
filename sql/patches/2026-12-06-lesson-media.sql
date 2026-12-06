begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('personal-lesson-media', 'personal-lesson-media', false, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_read_personal_lesson_media(p_lesson_id text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.lessons l
    join public.members m on m.id = l.member_id
    where l.id::text = p_lesson_id and l.lesson_type = 'personal'
      and (public.is_swim_admin() or (m.auth_user_id = auth.uid() and l.status = 'completed'))
  );
$$;
revoke all on function public.can_read_personal_lesson_media(text) from public, anon;
grant execute on function public.can_read_personal_lesson_media(text) to authenticated;

drop policy if exists "personal lesson media read" on storage.objects;
create policy "personal lesson media read" on storage.objects for select to authenticated
using (bucket_id = 'personal-lesson-media' and public.can_read_personal_lesson_media((storage.foldername(name))[1]));

drop policy if exists "personal lesson media upload" on storage.objects;
create policy "personal lesson media upload" on storage.objects for insert to authenticated
with check (bucket_id = 'personal-lesson-media' and public.is_swim_admin()
  and public.can_read_personal_lesson_media((storage.foldername(name))[1]));

drop policy if exists "personal lesson media delete" on storage.objects;
create policy "personal lesson media delete" on storage.objects for delete to authenticated
using (bucket_id = 'personal-lesson-media' and public.is_swim_admin());

commit;
