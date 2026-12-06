begin;

create unique index if not exists payment_requests_pending_date_idx
on public.payment_requests(member_id, payment_date) where status = 'pending';
drop index if exists public.payment_requests_one_pending_idx;

create or replace function public.request_member_payment(
  p_member_id uuid, p_payment_date date, p_payment_amount integer
)
returns uuid language plpgsql security definer set search_path = public
as $$
declare request_id uuid;
begin
  perform 1 from public.members where id = p_member_id and auth_user_id = auth.uid() for update;
  if not found then raise exception '본인의 입금만 알릴 수 있습니다.'; end if;
  if not public.has_personal_lessons(p_member_id) then
    raise exception '결제 알리기는 개인레슨 회원만 이용할 수 있습니다.';
  end if;
  if p_payment_date is null or p_payment_amount is null or p_payment_amount <= 0 then
    raise exception '입금일과 금액을 확인해주세요.';
  end if;

  select id into request_id from public.payment_requests
  where member_id = p_member_id and payment_date = p_payment_date
    and payment_amount = p_payment_amount and status = 'confirmed'
  limit 1;
  if found then raise exception '같은 날짜와 금액의 입금이 이미 확인되었습니다.'; end if;

  insert into public.payment_requests(member_id, payment_date, payment_amount)
  values (p_member_id, p_payment_date, p_payment_amount)
  on conflict (member_id, payment_date) where status = 'pending'
  do update set payment_amount = excluded.payment_amount, requested_at = now()
  returning id into request_id;
  return request_id;
end;
$$;

create or replace function public.admin_confirm_member_payment(
  p_member_id uuid, p_payment_date date, p_payment_amount integer
)
returns uuid language plpgsql security definer set search_path = public
as $$
declare request_id uuid;
begin
  if public.is_swim_admin() is not true then
    raise exception '관리자만 입금을 확인할 수 있습니다.';
  end if;
  perform 1 from public.members where id = p_member_id for update;
  if not found then raise exception '회원을 찾지 못했습니다.'; end if;
  if p_payment_date is null or p_payment_amount is null or p_payment_amount <= 0 then
    raise exception '입금일과 수강료를 입력해주세요.';
  end if;

  select id into request_id from public.payment_requests
  where member_id = p_member_id and payment_date = p_payment_date and status = 'pending';
  if found then
    return public.confirm_member_payment(request_id);
  end if;

  select id into request_id from public.payment_requests
  where member_id = p_member_id and payment_date = p_payment_date
    and payment_amount = p_payment_amount and status = 'confirmed'
  limit 1;
  if found then return request_id; end if;

  insert into public.payment_requests(member_id, payment_date, payment_amount)
  values (p_member_id, p_payment_date, p_payment_amount)
  returning id into request_id;
  return public.confirm_member_payment(request_id);
end;
$$;

revoke all on function public.request_member_payment(uuid,date,integer) from public, anon;
grant execute on function public.request_member_payment(uuid,date,integer) to authenticated;
revoke all on function public.admin_confirm_member_payment(uuid,date,integer) from public, anon;
grant execute on function public.admin_confirm_member_payment(uuid,date,integer) to authenticated;

notify pgrst, 'reload schema';
commit;
