begin;

create or replace function public.delete_pending_member_payment(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_swim_admin() is not true then
    raise exception '관리자만 입금 알림을 삭제할 수 있습니다.';
  end if;

  delete from public.payment_requests
  where id = p_request_id and status = 'pending';

  if not found then
    raise exception '삭제할 확인 대기 입금 알림이 없습니다.';
  end if;
end;
$$;

revoke all on function public.delete_pending_member_payment(uuid) from public, anon;
grant execute on function public.delete_pending_member_payment(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
