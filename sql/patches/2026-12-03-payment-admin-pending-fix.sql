-- 관리자 입금 확인 권한과 대기 요청 처리 수정
-- 기존 입금 알림과 보고 내역은 삭제하지 않습니다.
begin;

create or replace function public.is_swim_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select auth.uid() is not null
    and lower(coalesce(auth.jwt() ->> 'email', '')) in (
      'ljw022072@gmail.com',
      'admin@admins.leeswimlesson.com',
      '01010101010@members.leeswimlesson.com'
    );
$$;

revoke all on function public.is_swim_admin() from public, anon;
grant execute on function public.is_swim_admin() to authenticated;

create or replace function public.confirm_member_payment(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  request public.payment_requests%rowtype;
  target_member_id uuid;
begin
  if not public.is_swim_admin() then
    raise exception '관리자만 입금을 확인할 수 있습니다.';
  end if;

  select member_id into target_member_id
  from public.payment_requests
  where id = p_request_id;
  if not found then raise exception '입금 알림을 찾지 못했습니다.'; end if;

  perform 1 from public.members where id = target_member_id for update;
  if not found then raise exception '회원을 찾지 못했습니다.'; end if;

  select * into request
  from public.payment_requests
  where id = p_request_id
  for update;
  if not found then raise exception '입금 알림을 찾지 못했습니다.'; end if;
  if request.status = 'confirmed' then return request.id; end if;

  update public.members
  set payment_date = request.payment_date,
      payment_amount = request.payment_amount,
      payment_status = '완납',
      current_payment_request_id = request.id,
      personal_reported_at = null,
      personal_reported_payment_date = null,
      updated_at = now()
  where id = request.member_id;

  update public.payment_requests
  set status = 'confirmed', reviewed_at = now()
  where id = request.id;

  return request.id;
end;
$$;

create or replace function public.admin_confirm_member_payment(
  p_member_id uuid,
  p_payment_date date,
  p_payment_amount integer
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  member_record public.members%rowtype;
  request public.payment_requests%rowtype;
  request_id uuid;
begin
  if not public.is_swim_admin() then
    raise exception '관리자만 입금을 확인할 수 있습니다.';
  end if;

  select * into member_record
  from public.members
  where id = p_member_id
  for update;
  if not found then raise exception '회원을 찾지 못했습니다.'; end if;

  if p_payment_date is null or p_payment_amount is null or p_payment_amount <= 0 then
    raise exception '입금일과 수강료를 입력해주세요.';
  end if;
  if member_record.payment_amount is distinct from p_payment_amount then
    raise exception '수강료가 변경되었습니다. 새로고침 후 다시 확인해주세요.';
  end if;

  select * into request
  from public.payment_requests
  where id = member_record.current_payment_request_id
    and member_id = member_record.id
    and status = 'confirmed'
    and payment_date = p_payment_date
    and payment_amount = p_payment_amount;
  if found then return request.id; end if;

  select * into request
  from public.payment_requests
  where member_id = member_record.id and status = 'pending'
  order by requested_at desc, id desc
  limit 1
  for update;

  if found then
    -- 관리자가 직접 입력한 값으로 기존 대기 건을 확인합니다.
    update public.payment_requests
    set payment_date = p_payment_date,
        payment_amount = p_payment_amount
    where id = request.id;
    request_id := request.id;
  else
    insert into public.payment_requests(member_id, payment_date, payment_amount)
    values(member_record.id, p_payment_date, p_payment_amount)
    returning id into request_id;
  end if;

  return public.confirm_member_payment(request_id);
end;
$$;

revoke all on function public.confirm_member_payment(uuid) from public, anon;
grant execute on function public.confirm_member_payment(uuid) to authenticated;
revoke all on function public.admin_confirm_member_payment(uuid,date,integer) from public, anon;
grant execute on function public.admin_confirm_member_payment(uuid,date,integer) to authenticated;

notify pgrst, 'reload schema';
commit;
