-- Flexible refunds for tourism trip bookings.
-- The admin picks the refund amount case by case (0 .. amount paid).
-- A refunded booking: status = 'refunded', QR pass dead, seat freed
-- (tourism_seats_taken only counts pending/approved), money tracked.

alter table public.trip_bookings
  add column if not exists refund_amount numeric not null default 0,
  add column if not exists refunded_at   timestamptz,
  add column if not exists refund_reason text,
  add column if not exists refunded_by   uuid references auth.users(id) on delete set null;

alter table public.trip_bookings drop constraint if exists trip_bookings_status_check;
alter table public.trip_bookings add constraint trip_bookings_status_check
  check (status = any (array['pending','approved','rejected','refunded']));

alter table public.trip_bookings drop constraint if exists trip_bookings_refund_amount_check;
alter table public.trip_bookings add constraint trip_bookings_refund_amount_check
  check (refund_amount >= 0 and refund_amount <= amount);

alter table public.trip_bookings drop constraint if exists trip_bookings_refund_consistency;
alter table public.trip_bookings add constraint trip_bookings_refund_consistency
  check (status <> 'refunded' or refunded_at is not null);

-- ───────── Admin RPC: atomic refund ─────────
create or replace function public.refund_trip_booking(
  p_booking_id uuid, p_refund_amount numeric, p_reason text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v record; v_amt numeric;
begin
  if not is_admin(auth.uid()) then raise exception 'Admin access required' using errcode='42501'; end if;
  select id, status, amount into v from trip_bookings where id = p_booking_id for update;
  if not found then return jsonb_build_object('error','الحجز غير موجود'); end if;
  if v.status = 'refunded' then return jsonb_build_object('error','تم استرداد هذا الحجز من قبل'); end if;
  if v.status <> 'approved' then return jsonb_build_object('error','الاسترداد متاح للحجوزات المؤكدة فقط'); end if;
  if p_refund_amount is null or p_refund_amount < 0 then
    return jsonb_build_object('error','مبلغ الاسترداد غير صحيح'); end if;
  v_amt := round(p_refund_amount, 2);
  if v_amt > v.amount then
    return jsonb_build_object('error','مبلغ الاسترداد أكبر من المبلغ المدفوع (' || v.amount || ')'); end if;

  update trip_bookings
     set status = 'refunded', refund_amount = v_amt, refunded_at = now(),
         refunded_by = auth.uid(), refund_reason = nullif(btrim(coalesce(p_reason,'')), '')
   where id = p_booking_id;   -- fires tourism_refresh_on_booking → trip full ⇄ active
  return jsonb_build_object('ok', true, 'status', 'refunded', 'refund_amount', v_amt);
end $$;
revoke all on function public.refund_trip_booking(uuid, numeric, text) from public, anon;
grant execute on function public.refund_trip_booking(uuid, numeric, text) to authenticated;

-- A refunded booking can't be silently re-approved/rejected through the review RPC.
create or replace function public.review_trip_booking(p_booking_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_cur text;
begin
  if not is_admin(auth.uid()) then raise exception 'Admin access required' using errcode='42501'; end if;
  if p_status not in ('approved','rejected','pending') then raise exception 'bad status' using errcode='P0001'; end if;
  select status into v_cur from trip_bookings where id = p_booking_id for update;
  if not found then return jsonb_build_object('error','Booking not found'); end if;
  if v_cur = 'refunded' then return jsonb_build_object('error','الحجز مسترد ولا يمكن تغيير حالته'); end if;
  update trip_bookings set status = p_status,
    reviewed_by = case when p_status='pending' then null else auth.uid() end,
    reviewed_at = case when p_status='pending' then null else now() end
  where id = p_booking_id;
  return jsonb_build_object('ok', true, 'status', p_status);
end $$;

-- ───────── Student pass: refunded → no QR, but a clear status ─────────
create or replace function public.get_trip_pass(p_token uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v record;
begin
  select b.id, b.status, b.package_type, b.pass_token, b.refund_amount, b.refunded_at, t.title, t.trip_date into v
    from trip_bookings b join tourism_trips t on t.id = b.trip_id where b.pass_token = p_token;
  if found and v.status = 'refunded' then
    -- 'error' keeps older cached frontends on their generic "pass not available" screen.
    return jsonb_build_object('error','refunded','refunded',true,'refund_amount',v.refund_amount,
      'refunded_at',v.refunded_at,'title',v.title,'trip_date',v.trip_date,'package_type',v.package_type);
  end if;
  if not found or v.status <> 'approved' then return jsonb_build_object('error','Pass not found'); end if;
  return jsonb_build_object('title', v.title, 'trip_date', v.trip_date, 'package_type', v.package_type,
    'pass_token', v.pass_token,
    'passengers', (select coalesce(jsonb_agg(jsonb_build_object('position', position, 'full_name', full_name) order by position), '[]'::jsonb)
                   from trip_booking_passengers where booking_id = v.id));
end $$;

-- ───────── Scanner: refunded → hard reject, never boards ─────────
create or replace function public.scan_trip_pass(p_token uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v record; v_today date := (now() at time zone 'Africa/Cairo')::date; v_already boolean := false;
begin
  if not is_staff(auth.uid()) then raise exception 'Staff access required' using errcode='42501'; end if;
  select b.id, b.status, b.package_type, b.refund_amount, b.refunded_at, t.title, t.trip_date into v
    from trip_bookings b join tourism_trips t on t.id = b.trip_id where b.pass_token = p_token;
  if not found then return jsonb_build_object('error','Pass not found'); end if;
  if v.status = 'refunded' then
    return jsonb_build_object('error','Booking refunded','status','refunded','refund_amount',v.refund_amount,
      'refunded_at',v.refunded_at,'title',v.title,'trip_date',v.trip_date);
  end if;
  if v.status <> 'approved' then return jsonb_build_object('error','Booking not approved','status', v.status); end if;
  if v.trip_date <> v_today then
    return jsonb_build_object('error','Pass not valid today','trip_date', v.trip_date, 'title', v.title);
  end if;
  if v.package_type = 'standard' then
    select boarded_at is not null into v_already from trip_booking_passengers where booking_id = v.id and position = 1;
    if not v_already then
      update trip_booking_passengers set boarded_at = now(), boarded_by = auth.uid() where booking_id = v.id and position = 1;
    end if;
  end if;
  return jsonb_build_object('kind','trip','status', case when v_already then 'scanned_earlier' else 'booked' end,
    'package_type', v.package_type, 'title', v.title, 'trip_date', v.trip_date,
    'passengers', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'position', position, 'full_name', full_name,
        'boarded', boarded_at is not null) order by position), '[]'::jsonb) from trip_booking_passengers where booking_id = v.id));
end $$;

create or replace function public.scan_trip_pass_test(p_token uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v record;
begin
  if not is_admin(auth.uid()) then raise exception 'Admin access required' using errcode='42501'; end if;
  select b.id, b.status, b.package_type, b.refund_amount, b.refunded_at, t.title, t.trip_date into v
    from trip_bookings b join tourism_trips t on t.id = b.trip_id where b.pass_token = p_token;
  if not found then return jsonb_build_object('error','Pass not found'); end if;
  if v.status = 'refunded' then
    return jsonb_build_object('error','Booking refunded','status','refunded','refund_amount',v.refund_amount,
      'refunded_at',v.refunded_at,'title',v.title,'trip_date',v.trip_date);
  end if;
  if v.status <> 'approved' then return jsonb_build_object('error','Booking not approved','status', v.status); end if;
  return jsonb_build_object('kind','trip','test_mode',true,'status','booked',
    'package_type', v.package_type, 'title', v.title, 'trip_date', v.trip_date,
    'passengers', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'position', position, 'full_name', full_name,
        'boarded', false) order by position), '[]'::jsonb) from trip_booking_passengers where booking_id = v.id));
end $$;

create or replace function public.board_trip_passengers(p_token uuid, p_passenger_ids uuid[] default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v record; v_cnt int;
begin
  if not is_staff(auth.uid()) then raise exception 'Staff access required' using errcode='42501'; end if;
  select b.id, b.status, b.refund_amount, t.trip_date into v from trip_bookings b join tourism_trips t on t.id = b.trip_id where b.pass_token = p_token;
  if found and v.status = 'refunded' then
    return jsonb_build_object('error','Booking refunded','status','refunded','refund_amount',v.refund_amount);
  end if;
  if not found or v.status <> 'approved' then return jsonb_build_object('error','Pass not found'); end if;
  if v.trip_date <> (now() at time zone 'Africa/Cairo')::date then return jsonb_build_object('error','Pass not valid today'); end if;
  update trip_booking_passengers set boarded_at = now(), boarded_by = auth.uid()
   where booking_id = v.id and boarded_at is null and (p_passenger_ids is null or id = any(p_passenger_ids));
  get diagnostics v_cnt = row_count;
  return jsonb_build_object('ok', true, 'boarded_now', v_cnt,
    'passengers', (select jsonb_agg(jsonb_build_object('id', id, 'position', position, 'full_name', full_name, 'boarded', boarded_at is not null) order by position)
                   from trip_booking_passengers where booking_id = v.id));
end $$;

-- ───────── Trip financial totals ─────────
create or replace function public.admin_list_tourism_trips()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not is_admin(auth.uid()) then raise exception 'Admin access required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(public._tourism_trip_json(t) || jsonb_build_object(
      'bookings_total', (select count(*) from trip_bookings b where b.trip_id = t.id),
      'bookings_pending', (select count(*) from trip_bookings b where b.trip_id = t.id and b.status='pending'),
      'bookings_approved', (select count(*) from trip_bookings b where b.trip_id = t.id and b.status='approved'),
      'bookings_rejected', (select count(*) from trip_bookings b where b.trip_id = t.id and b.status='rejected'),
      'bookings_refunded', (select count(*) from trip_bookings b where b.trip_id = t.id and b.status='refunded'),
      'revenue_approved', (select coalesce(sum(amount),0) from trip_bookings b where b.trip_id = t.id and b.status='approved'),
      'revenue_collected', (select coalesce(sum(amount),0) from trip_bookings b where b.trip_id = t.id and b.status in ('approved','refunded')),
      'revenue_refunded', (select coalesce(sum(refund_amount),0) from trip_bookings b where b.trip_id = t.id and b.status='refunded'),
      'revenue_net', (select coalesce(sum(amount - case when status='refunded' then refund_amount else 0 end),0) from trip_bookings b where b.trip_id = t.id and b.status in ('approved','refunded')),
      'created_at', t.created_at) order by t.trip_date desc, t.created_at desc), '[]'::jsonb)
    from tourism_trips t);
end $$;
