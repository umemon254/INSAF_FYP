-- INSAF - full database structure (Supabase / PostgreSQL)
-- Made from the live database on 23/12/2026.
-- Use on a NEW, empty Supabase project only (SQL Editor > paste > Run). No data is included.
-- pg_cron must be turned on first (Database > Extensions > pg_cron) for the last part.


-- ============================================================
-- 1. Tables
-- ============================================================

create table public.admin_audit_log (
  id bigint generated always as identity not null,
  admin_id uuid,
  action text not null,
  target_id uuid,
  target_name text,
  details text,
  created_at timestamp with time zone default now() not null
);

create table public.admins (
  user_id uuid not null
);

create table public.appointments (
  id bigint generated always as identity not null,
  user_id uuid not null,
  lawyer_id uuid not null,
  appointment_at timestamp with time zone not null,
  consultation_type text not null,
  reason text not null,
  status text default 'pending'::text not null,
  created_at timestamp with time zone default now(),
  phone text,
  case_type text,
  city text,
  evidence_paths text[] default '{}'::text[] not null,
  proposed_at timestamp with time zone,
  time_changed boolean default false not null,
  reject_reason text,
  reminder_24h_sent boolean default false not null,
  reminder_1h_sent boolean default false not null,
  cancel_reason text
);

create table public.lawyer_applications (
  user_id uuid not null,
  full_name text not null,
  email text not null,
  phone text not null,
  bar_council_id text not null,
  specializations text[] not null,
  picture_path text,
  status text default 'pending'::text not null,
  rejection_reason text,
  created_at timestamp with time zone default now(),
  cnic_path text,
  cnic text,
  province text,
  license_level text,
  qualification text,
  experience_years integer,
  services text,
  city text,
  block_reason text
);

create table public.lawyer_directory (
  user_id uuid not null,
  full_name text not null,
  email text not null,
  phone text not null,
  specializations text[] not null,
  picture_path text,
  license_level text,
  qualification text,
  experience_years integer,
  services text,
  city text,
  accepting_bookings boolean default true not null
);

create table public.lawyer_hours (
  lawyer_id uuid not null,
  day integer not null,
  start_time time without time zone not null,
  end_time time without time zone not null
);

create table public.notifications (
  id bigint generated always as identity not null,
  user_id uuid not null,
  appointment_id bigint,
  message text not null,
  link text,
  is_read boolean default false not null,
  created_at timestamp with time zone default now()
);

create table public.profiles (
  id uuid not null,
  email text not null,
  created_at timestamp with time zone default now(),
  full_name text not null,
  picture_path text,
  blocked boolean default false not null
);

create table public.reviews (
  id bigint generated always as identity not null,
  appointment_id bigint not null,
  user_id uuid not null,
  lawyer_id uuid not null,
  reviewer_name text,
  rating integer not null,
  comment text,
  created_at timestamp with time zone default now()
);

create table public.user_verifications (
  user_id uuid not null,
  cnic text not null,
  front_path text not null,
  back_path text not null,
  status text default 'pending'::text not null,
  rejection_reason text,
  created_at timestamp with time zone default now(),
  phone text,
  city text
);

-- ============================================================
-- 2. Constraints
-- ============================================================

alter table public.admin_audit_log add constraint admin_audit_log_pkey PRIMARY KEY (id);

alter table public.admins add constraint admins_pkey PRIMARY KEY (user_id);

alter table public.appointments add constraint appointments_pkey PRIMARY KEY (id);

alter table public.lawyer_applications add constraint app_bar_unique UNIQUE (province, bar_council_id);

alter table public.lawyer_applications add constraint lawyer_applications_pkey PRIMARY KEY (user_id);

alter table public.lawyer_directory add constraint lawyer_directory_pkey PRIMARY KEY (user_id);

alter table public.lawyer_hours add constraint lawyer_hours_pkey PRIMARY KEY (lawyer_id, day);

alter table public.notifications add constraint notifications_pkey PRIMARY KEY (id);

alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);

alter table public.reviews add constraint reviews_appointment_id_key UNIQUE (appointment_id);

alter table public.reviews add constraint reviews_pkey PRIMARY KEY (id);

alter table public.user_verifications add constraint user_verifications_pkey PRIMARY KEY (user_id);

alter table public.appointments add constraint appt_cancel_reason CHECK ((char_length(cancel_reason) <= 300));

alter table public.appointments add constraint appt_case_type CHECK (((case_type IS NULL) OR ((string_to_array(case_type, ', '::text) <@ ARRAY['Estate Planning'::text, 'Personal Injury'::text, 'Family'::text, 'Immigration'::text, 'Employment'::text, 'Civil Rights'::text, 'Criminal Defense'::text, 'Harassment'::text, 'Tax'::text, 'Real Estate'::text, 'Intellectual Property (IP)'::text, 'Corporate'::text, 'Other'::text]) AND ((cardinality(string_to_array(case_type, ', '::text)) >= 1) AND (cardinality(string_to_array(case_type, ', '::text)) <= 3)))));

alter table public.appointments add constraint appt_city_length CHECK ((char_length(city) <= 50));

alter table public.appointments add constraint appt_max_3_files CHECK ((COALESCE(array_length(evidence_paths, 1), 0) <= 3));

alter table public.appointments add constraint appt_not_self CHECK ((user_id <> lawyer_id));

alter table public.appointments add constraint appt_phone_11 CHECK (((phone IS NULL) OR (phone ~ '^[0-9]{11}$'::text)));

alter table public.appointments add constraint appt_reason_length CHECK (((char_length(reason) >= 3) AND (char_length(reason) <= 300)));

alter table public.appointments add constraint appt_reject_reason CHECK ((char_length(reject_reason) <= 300));

alter table public.appointments add constraint appt_status CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'rejected'::text, 'cancelled'::text, 'completed'::text, 'expired'::text])));

alter table public.appointments add constraint appt_type CHECK ((consultation_type = ANY (ARRAY['In-person'::text, 'Phone call'::text])));

alter table public.lawyer_applications add constraint app_bar_format CHECK ((bar_council_id ~ '^[A-Za-z0-9/-]{3,20}$'::text));

alter table public.lawyer_applications add constraint app_city_length CHECK (((city IS NULL) OR ((char_length(TRIM(BOTH FROM city)) >= 2) AND (char_length(TRIM(BOTH FROM city)) <= 50))));

alter table public.lawyer_applications add constraint app_cnic_format CHECK (((cnic IS NULL) OR (cnic ~ '^[0-9]{5}-[0-9]{7}-[0-9]$'::text)));

alter table public.lawyer_applications add constraint app_experience_range CHECK (((experience_years >= 0) AND (experience_years <= 60)));

alter table public.lawyer_applications add constraint app_license_length CHECK ((char_length(license_level) <= 100));

alter table public.lawyer_applications add constraint app_name_letters CHECK ((full_name ~ '^[A-Za-z][A-Za-z .''-]{1,49}$'::text));

alter table public.lawyer_applications add constraint app_phone_11 CHECK ((phone ~ '^[0-9]{11}$'::text));

alter table public.lawyer_applications add constraint app_province_valid CHECK (((province IS NULL) OR (province = ANY (ARRAY['Punjab'::text, 'Sindh'::text, 'Khyber Pakhtunkhwa'::text, 'Balochistan'::text, 'Islamabad'::text, 'Gilgit-Baltistan'::text]))));

alter table public.lawyer_applications add constraint app_qualification_length CHECK ((char_length(qualification) <= 100));

alter table public.lawyer_applications add constraint app_services_length CHECK ((char_length(services) <= 300));

alter table public.lawyer_applications add constraint lawyer_applications_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'blocked'::text])));

alter table public.lawyer_directory add constraint dir_city_length CHECK (((city IS NULL) OR ((char_length(TRIM(BOTH FROM city)) >= 2) AND (char_length(TRIM(BOTH FROM city)) <= 50))));

alter table public.lawyer_directory add constraint dir_experience_range CHECK (((experience_years >= 0) AND (experience_years <= 60)));

alter table public.lawyer_directory add constraint dir_license_length CHECK ((char_length(license_level) <= 100));

alter table public.lawyer_directory add constraint dir_name_letters CHECK ((full_name ~ '^[A-Za-z][A-Za-z .''-]{1,49}$'::text));

alter table public.lawyer_directory add constraint dir_phone_11 CHECK ((phone ~ '^[0-9]{11}$'::text));

alter table public.lawyer_directory add constraint dir_qualification_length CHECK ((char_length(qualification) <= 100));

alter table public.lawyer_directory add constraint dir_services_length CHECK ((char_length(services) <= 300));

alter table public.lawyer_hours add constraint hours_day CHECK (((day >= 0) AND (day <= 6)));

alter table public.lawyer_hours add constraint hours_order CHECK ((start_time < end_time));

alter table public.profiles add constraint profiles_name_not_empty CHECK ((length(TRIM(BOTH FROM full_name)) >= 2));

alter table public.reviews add constraint review_comment_length CHECK (((comment IS NULL) OR (char_length(comment) <= 500)));

alter table public.reviews add constraint review_rating_1_to_5 CHECK (((rating >= 1) AND (rating <= 5)));

alter table public.user_verifications add constraint ver_city_length CHECK (((char_length(city) >= 2) AND (char_length(city) <= 50)));

alter table public.user_verifications add constraint ver_cnic_format CHECK ((cnic ~ '^[0-9]{5}-[0-9]{7}-[0-9]$'::text));

alter table public.user_verifications add constraint ver_phone_11 CHECK ((phone ~ '^[0-9]{11}$'::text));

alter table public.user_verifications add constraint ver_status CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));

alter table public.admin_audit_log add constraint admin_audit_log_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES auth.users(id) ON DELETE SET NULL;

alter table public.admins add constraint admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.appointments add constraint appointments_lawyer_id_fkey FOREIGN KEY (lawyer_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.appointments add constraint appointments_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.lawyer_applications add constraint lawyer_applications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.lawyer_directory add constraint dir_follows_application FOREIGN KEY (user_id) REFERENCES lawyer_applications(user_id) ON DELETE CASCADE;

alter table public.lawyer_directory add constraint lawyer_directory_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.lawyer_hours add constraint lawyer_hours_lawyer_id_fkey FOREIGN KEY (lawyer_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.notifications add constraint notifications_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE;

alter table public.notifications add constraint notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.reviews add constraint reviews_appointment_id_fkey FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE;

alter table public.reviews add constraint reviews_lawyer_id_fkey FOREIGN KEY (lawyer_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.reviews add constraint reviews_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.user_verifications add constraint user_verifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- ============================================================
-- 3. Indexes
-- ============================================================

CREATE UNIQUE INDEX appt_no_double_booking ON public.appointments USING btree (lawyer_id, appointment_at) WHERE (status = 'accepted'::text);

CREATE UNIQUE INDEX appt_no_duplicate_request ON public.appointments USING btree (user_id, lawyer_id, appointment_at) WHERE (status = ANY (ARRAY['pending'::text, 'accepted'::text]));

CREATE INDEX notifications_by_user ON public.notifications USING btree (user_id, created_at DESC);

CREATE UNIQUE INDEX ver_cnic_unique ON public.user_verifications USING btree (cnic);

-- ============================================================
-- 5. Functions
-- ============================================================

CREATE OR REPLACE FUNCTION public.answer_proposal(p_id bigint, p_accept boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a appointments;
  user_name text;
begin
  select * into a from appointments where id = p_id;
  if a.id is null or a.user_id <> auth.uid() then
    raise exception 'This is not your appointment.';
  end if;
  if a.proposed_at is null or a.status not in ('pending', 'accepted') then
    raise exception 'There is no new time to answer.';
  end if;

  perform set_config('insaf.reschedule', 'on', true);
  if p_accept then
    if a.proposed_at <= now() then
      raise exception 'The proposed time has already passed.';
    end if;
    if not slot_is_free(a.lawyer_id, a.proposed_at, a.id) then
      raise exception 'The lawyer is no longer free at this time.';
    end if;
    update appointments
    set appointment_at = a.proposed_at, status = 'accepted', proposed_at = null, time_changed = true
    where id = p_id;
  else
    update appointments set proposed_at = null where id = p_id;
  end if;
  perform set_config('insaf.reschedule', 'off', true);

  select coalesce(full_name, email) into user_name from profiles where id = a.user_id;
  insert into notifications (user_id, appointment_id, message, link)
  values (a.lawyer_id, a.id,
          coalesce(user_name, 'Your client') || case when p_accept then ' accepted' else ' declined' end
            || ' the new time you proposed.',
          '/lawyer/dashboard');
end $function$
;

CREATE OR REPLACE FUNCTION public.block_lawyer(p_lawyer uuid, p_reason text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  lawyer_name text;
  lawyer_email text;
  users json;
begin
  if not exists (select 1 from admins where user_id = auth.uid()) then
    raise exception 'Admins only.';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Please write the reason for blocking.';
  end if;

  update lawyer_applications set status = 'blocked', block_reason = trim(p_reason)
  where user_id = p_lawyer and status = 'approved'
  returning full_name, email into lawyer_name, lawyer_email;
  if lawyer_name is null then
    raise exception 'Only an approved lawyer can be blocked.';
  end if;

  -- cancel the pending requests and tell each user. notify_appointment stays quiet
  -- during this (same flag as reschedule.sql), because the message below is clearer.
  perform set_config('insaf.reschedule', 'on', true);
  with cancelled as (
    update appointments set status = 'cancelled'
    where lawyer_id = p_lawyer and status = 'pending'
    returning id, user_id, appointment_at
  ), sent as (
    insert into notifications (user_id, appointment_id, message, link)
    select user_id, id,
           'Your appointment request with Adv. ' || lawyer_name || ' was cancelled because the lawyer is no longer available on INSAF.',
           '/dashboard/appointments'
    from cancelled
  )
  select coalesce(json_agg(json_build_object('full_name', p.full_name, 'email', p.email,
                                             'appointment_at', c.appointment_at)), '[]'::json)
  into users
  from cancelled c join profiles p on p.id = c.user_id;
  perform set_config('insaf.reschedule', 'off', true);

  -- hide the lawyer from the directory and tell them
  delete from lawyer_directory where user_id = p_lawyer;
  insert into notifications (user_id, message, link)
  values (p_lawyer, 'Your lawyer account was blocked by the INSAF admin. Reason: ' || trim(p_reason), '/lawyer/dashboard');

  return json_build_object('lawyer', json_build_object('full_name', lawyer_name, 'email', lawyer_email),
                           'users', users);
end $function$
;

CREATE OR REPLACE FUNCTION public.check_lawyer_hours()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  local_time timestamp := new.appointment_at at time zone 'Asia/Karachi';
begin
  if new.appointment_at > now() + interval '31 days' then
    raise exception 'You can book up to 30 days ahead.';
  end if;

  if exists (select 1 from lawyer_directory where user_id = new.lawyer_id and accepting_bookings = false) then
    raise exception 'This lawyer is not taking new appointments right now.';
  end if;

  -- only check the hours if the lawyer has saved some
  if exists (select 1 from lawyer_hours where lawyer_id = new.lawyer_id)
     and not exists (
       select 1 from lawyer_hours
       where lawyer_id = new.lawyer_id
         and day = extract(dow from local_time)
         and local_time::time >= start_time
         and local_time::time < end_time
     ) then
    raise exception 'This time is outside the lawyer''s working hours.';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.copy_contact_to_appointment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  select phone, city into new.phone, new.city
  from user_verifications where user_id = new.user_id;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.expire_old_requests()
 RETURNS void
 LANGUAGE sql
AS $function$
  update public.appointments
  set status = 'expired'
  where status = 'pending' and appointment_at <= now();
$function$
;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.email_confirmed_at is not null then
    begin
      insert into public.profiles(id, email, full_name)
      values (
        new.id,
        new.email,
        coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1))
      )
      on conflict (id) do nothing;
    exception when others then
      raise warning 'profile insert failed: %', sqlerrm;
    end;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.home_stats()
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select json_build_object(
    'lawyers', (select count(*) from lawyer_directory),
    'cities',  (select count(distinct lower(trim(city))) from lawyer_directory where coalesce(trim(city), '') <> ''),
    'reviews', (select count(*) from reviews),
    'rating',  (select round(avg(rating)::numeric, 1) from reviews)
  )
$function$
;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from admins where user_id = auth.uid())
$function$
;

CREATE OR REPLACE FUNCTION public.lock_appointment_columns()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if auth.uid() is null then return new; end if;   -- edits in the Supabase dashboard are allowed
  if current_setting('insaf.reschedule', true) = 'on' then return new; end if;   -- set by the reschedule functions
  new.user_id := old.user_id;
  new.lawyer_id := old.lawyer_id;
  new.appointment_at := old.appointment_at;
  new.consultation_type := old.consultation_type;
  new.reason := old.reason;
  new.created_at := old.created_at;
  new.phone := old.phone;
  new.case_type := old.case_type;
  new.city := old.city;
  new.evidence_paths := old.evidence_paths;
  new.proposed_at := old.proposed_at;
  new.time_changed := old.time_changed;
  if new.status = 'rejected' and old.status <> 'rejected' then
    if trim(coalesce(new.reject_reason, '')) = '' then
      raise exception 'Please write a reason for rejecting.';
    end if;
  else
    new.reject_reason := old.reject_reason;
  end if;
  if not (new.status = 'cancelled' and old.status <> 'cancelled' and auth.uid() = old.lawyer_id) then
    new.cancel_reason := old.cancel_reason;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.lock_directory_columns()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if auth.uid() is null then return new; end if;   -- admin edits in the dashboard are allowed
  new.user_id := old.user_id;
  new.full_name := old.full_name;
  new.email := old.email;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.lock_profile_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then return new; end if;   -- edits in the Supabase dashboard are allowed
  new.id := old.id;
  new.email := old.email;
  new.created_at := old.created_at;
  if not exists (select 1 from admins where user_id = auth.uid()) then
    new.blocked := old.blocked;
  end if;
  if exists (select 1 from lawyer_applications where user_id = old.id) then
    new.full_name := old.full_name;
  end if;
  if new.full_name is distinct from old.full_name
     and new.full_name !~ '^[A-Za-z][A-Za-z .''-]{1,49}$' then
    raise exception 'Name can have letters and spaces only (2 to 50 characters).';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.log_admin_action()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  act text;
  tid uuid;
  tname text;
  info text;
begin
  -- only actions done by an admin are logged
  if not exists (select 1 from admins where user_id = auth.uid()) then
    return null;
  end if;

  if tg_table_name = 'lawyer_applications' then
    if tg_op = 'DELETE' then
      act := 'Lawyer removed';
      tid := old.user_id;
      tname := old.full_name;
    elsif new.status is distinct from old.status then
      act := case when old.status = 'blocked' and new.status = 'approved' then 'Lawyer unblocked'
                  else 'Lawyer ' || new.status end;
      tid := new.user_id;
      tname := new.full_name;
      if new.status = 'rejected' then info := new.rejection_reason; end if;

      -- tell the lawyer when their application is decided
      if old.status = 'pending' and new.status = 'approved' then
        insert into notifications (user_id, message, link)
        values (new.user_id, 'Your lawyer application was approved. You can now receive appointments.', '/lawyer/dashboard');
      elsif old.status = 'pending' and new.status = 'rejected' then
        insert into notifications (user_id, message, link)
        values (new.user_id, 'Your lawyer application was rejected. Reason: ' || coalesce(new.rejection_reason, '-'), '/lawyer/dashboard');
      end if;
    else
      return null;
    end if;

  elsif tg_table_name = 'user_verifications' then
    if new.status is not distinct from old.status then return null; end if;
    act := 'User CNIC ' || new.status;
    tid := new.user_id;
    select coalesce(full_name, email) into tname from profiles where id = new.user_id;
    if new.status = 'rejected' then info := new.rejection_reason; end if;

  elsif tg_table_name = 'profiles' then
    if new.blocked is not distinct from old.blocked then return null; end if;
    act := case when new.blocked then 'User blocked' else 'User unblocked' end;
    tid := new.id;
    tname := coalesce(new.full_name, new.email);
  end if;

  insert into admin_audit_log (admin_id, action, target_id, target_name, details)
  values (auth.uid(), act, tid, tname, info);
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_appointment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  user_name text;
  lawyer_name text;
begin
  if current_setting('insaf.reschedule', true) = 'on' then return new; end if;

  select coalesce(full_name, email) into user_name from profiles where id = new.user_id;
  select 'Adv. ' || full_name into lawyer_name from lawyer_directory where user_id = new.lawyer_id;
  lawyer_name := coalesce(lawyer_name, 'Your lawyer');   -- the lawyer may have been removed by the admin

  if tg_op = 'INSERT' then
    insert into notifications (user_id, appointment_id, message, link)
    values (new.lawyer_id, new.id, 'New appointment request from ' || coalesce(user_name, 'a user') || '.', '/lawyer/dashboard');
    return new;
  end if;

  if new.status = old.status then return new; end if;

  if new.status = 'accepted' then
    insert into notifications (user_id, appointment_id, message, link)
    values (new.user_id, new.id, lawyer_name || ' accepted your appointment.', '/dashboard/appointments');

  elsif new.status = 'rejected' then
    insert into notifications (user_id, appointment_id, message, link)
    values (new.user_id, new.id, lawyer_name || ' rejected your appointment request.'
            || coalesce(' Reason: ' || new.reject_reason, ''), '/dashboard/appointments');

  elsif new.status = 'completed' then
    insert into notifications (user_id, appointment_id, message, link)
    values (new.user_id, new.id, lawyer_name || ' marked your appointment as completed.', '/dashboard/appointments');

  elsif new.status = 'cancelled' then
    -- tell the other side: if the user cancelled, tell the lawyer, otherwise tell the user
    if auth.uid() = new.user_id then
      insert into notifications (user_id, appointment_id, message, link)
      values (new.lawyer_id, new.id, coalesce(user_name, 'A user') || ' cancelled their appointment.', '/lawyer/dashboard');
    else
      insert into notifications (user_id, appointment_id, message, link)
      values (new.user_id, new.id, lawyer_name || ' cancelled your appointment.'
              || coalesce(' Reason: ' || nullif(trim(new.cancel_reason), ''), ''), '/dashboard/appointments');
    end if;
  end if;

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.notify_cnic()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status = old.status then return new; end if;

  if new.status = 'approved' then
    insert into notifications (user_id, message, link)
    values (new.user_id, 'Your CNIC is verified. You can now book appointments.', '/dashboard/verify');
  elsif new.status = 'rejected' then
    insert into notifications (user_id, message, link)
    values (new.user_id, 'Your CNIC was rejected. Reason: ' || coalesce(new.rejection_reason, 'not given'), '/dashboard/verify');
  end if;

  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.one_request_per_lawyer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.time_changed := false;   -- only answer_proposal sets this
  if exists (
    select 1 from appointments
    where user_id = new.user_id and lawyer_id = new.lawyer_id
      and (status = 'pending' or (status = 'accepted' and appointment_at > now()))
  ) then
    raise exception 'You already have an open appointment with this lawyer. See "My appointments".';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.propose_time(p_id bigint, p_time timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a appointments;
  lawyer_name text;
begin
  select * into a from appointments where id = p_id;
  if a.id is null or a.lawyer_id <> auth.uid() then
    raise exception 'This is not your appointment.';
  end if;
  if a.status not in ('pending', 'accepted') then
    raise exception 'Only pending or accepted appointments can get a new time.';
  end if;
  if a.proposed_at is not null then
    raise exception 'You already proposed a new time. Wait for the client to accept or decline it.';
  end if;
  if p_time <= now() then
    raise exception 'Pick a time in the future.';
  end if;
  if not slot_is_free(a.lawyer_id, p_time, a.id) then
    raise exception 'You already have an accepted appointment within 10 minutes of this time.';
  end if;

  perform set_config('insaf.reschedule', 'on', true);
  update appointments set proposed_at = p_time where id = p_id;
  perform set_config('insaf.reschedule', 'off', true);

  select 'Adv. ' || full_name into lawyer_name from lawyer_directory where user_id = a.lawyer_id;
  insert into notifications (user_id, appointment_id, message, link)
  values (a.user_id, a.id, coalesce(lawyer_name, 'Your lawyer') || ' proposed a new time for your appointment.', '/dashboard/appointments');
end $function$
;

CREATE OR REPLACE FUNCTION public.reset_reminders()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.appointment_at is distinct from old.appointment_at then
    new.reminder_24h_sent := false;
    new.reminder_1h_sent := false;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.set_reviewer_name()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.reviewer_name := (select full_name from profiles where id = new.user_id);
  new.created_at := now();
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.slot_is_free(p_lawyer uuid, p_time timestamp with time zone, p_skip bigint DEFAULT NULL::bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select not exists (
    select 1 from appointments
    where lawyer_id = p_lawyer and status = 'accepted'
      and id is distinct from p_skip              -- don't compare an appointment with itself
      and appointment_at > p_time - interval '10 minutes'
      and appointment_at < p_time + interval '10 minutes'
  )
$function$
;

CREATE OR REPLACE FUNCTION public.sync_application_from_directory()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update lawyer_applications
  set phone = new.phone,
      specializations = new.specializations,
      picture_path = new.picture_path,
      qualification = new.qualification,
      license_level = new.license_level,
      experience_years = new.experience_years,
      services = new.services,
      city = new.city
  where user_id = new.user_id;
  return new;
end $function$
;

-- ============================================================
-- 6. Triggers
-- ============================================================

CREATE TRIGGER appointment_contact BEFORE INSERT ON public.appointments FOR EACH ROW EXECUTE FUNCTION copy_contact_to_appointment();

CREATE TRIGGER appointment_hours BEFORE INSERT ON public.appointments FOR EACH ROW EXECUTE FUNCTION check_lawyer_hours();

CREATE TRIGGER appointment_lock BEFORE UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION lock_appointment_columns();

CREATE TRIGGER appointment_notify AFTER INSERT OR UPDATE OF status ON public.appointments FOR EACH ROW EXECUTE FUNCTION notify_appointment();

CREATE TRIGGER appointment_one_per_lawyer BEFORE INSERT ON public.appointments FOR EACH ROW EXECUTE FUNCTION one_request_per_lawyer();

CREATE TRIGGER appointment_reset_reminders BEFORE UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION reset_reminders();

CREATE TRIGGER lawyer_app_audit AFTER DELETE OR UPDATE ON public.lawyer_applications FOR EACH ROW EXECUTE FUNCTION log_admin_action();

CREATE TRIGGER directory_lock BEFORE UPDATE ON public.lawyer_directory FOR EACH ROW EXECUTE FUNCTION lock_directory_columns();

CREATE TRIGGER directory_sync AFTER UPDATE ON public.lawyer_directory FOR EACH ROW EXECUTE FUNCTION sync_application_from_directory();

CREATE TRIGGER profile_block_audit AFTER UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION log_admin_action();

CREATE TRIGGER profile_lock BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION lock_profile_columns();

CREATE TRIGGER review_set_name BEFORE INSERT ON public.reviews FOR EACH ROW EXECUTE FUNCTION set_reviewer_name();

CREATE TRIGGER cnic_notify AFTER UPDATE OF status ON public.user_verifications FOR EACH ROW EXECUTE FUNCTION notify_cnic();

CREATE TRIGGER user_cnic_audit AFTER UPDATE ON public.user_verifications FOR EACH ROW EXECUTE FUNCTION log_admin_action();

CREATE TRIGGER on_auth_user_created AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ============================================================
-- 7. Row level security
-- ============================================================

alter table public.admin_audit_log enable row level security;

alter table public.admins enable row level security;

alter table public.appointments enable row level security;

alter table public.lawyer_applications enable row level security;

alter table public.lawyer_directory enable row level security;

alter table public.lawyer_hours enable row level security;

alter table public.notifications enable row level security;

alter table public.profiles enable row level security;

alter table public.reviews enable row level security;

alter table public.user_verifications enable row level security;

-- ============================================================
-- 8. Policies
-- ============================================================

create policy "admins read audit log" on public.admin_audit_log as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));

create policy "check own admin row" on public.admins as PERMISSIVE for SELECT to authenticated using ((user_id = auth.uid()));

create policy "book own appointment" on public.appointments as PERMISSIVE for INSERT to authenticated with check (((user_id = auth.uid()) AND (status = 'pending'::text) AND (appointment_at > now()) AND (EXISTS ( SELECT 1
   FROM lawyer_directory d
  WHERE (d.user_id = appointments.lawyer_id))) AND (EXISTS ( SELECT 1
   FROM user_verifications v
  WHERE ((v.user_id = auth.uid()) AND (v.status = 'approved'::text)))) AND (phone IS NOT NULL) AND (case_type IS NOT NULL) AND slot_is_free(lawyer_id, appointment_at)));

create policy "lawyer updates appointment" on public.appointments as PERMISSIVE for UPDATE to authenticated using (((lawyer_id = auth.uid()) AND (status = ANY (ARRAY['pending'::text, 'accepted'::text])))) with check (((lawyer_id = auth.uid()) AND (status = ANY (ARRAY['accepted'::text, 'rejected'::text, 'cancelled'::text, 'completed'::text])) AND ((status <> 'accepted'::text) OR slot_is_free(lawyer_id, appointment_at, id))));

create policy "see own appointments" on public.appointments as PERMISSIVE for SELECT to authenticated using (((user_id = auth.uid()) OR (lawyer_id = auth.uid())));

create policy "user cancels appointment" on public.appointments as PERMISSIVE for UPDATE to authenticated using (((user_id = auth.uid()) AND (status = ANY (ARRAY['pending'::text, 'accepted'::text])))) with check (((user_id = auth.uid()) AND (status = 'cancelled'::text)));

create policy "admin decides" on public.lawyer_applications as PERMISSIVE for UPDATE to authenticated using (is_admin());

create policy "admin deletes application" on public.lawyer_applications as PERMISSIVE for DELETE to authenticated using (is_admin());

create policy "edit pending application" on public.lawyer_applications as PERMISSIVE for UPDATE to authenticated using (((user_id = auth.uid()) AND (status = 'pending'::text))) with check (((user_id = auth.uid()) AND (status = 'pending'::text)));

create policy "read own application or admin" on public.lawyer_applications as PERMISSIVE for SELECT to authenticated using (((user_id = auth.uid()) OR is_admin()));

create policy "reapply after rejection" on public.lawyer_applications as PERMISSIVE for UPDATE to authenticated using (((user_id = auth.uid()) AND (status = 'rejected'::text))) with check (((user_id = auth.uid()) AND (status = 'pending'::text)));

create policy "submit own application" on public.lawyer_applications as PERMISSIVE for INSERT to authenticated with check (((user_id = auth.uid()) AND (status = 'pending'::text)));

create policy "admin adds lawyer" on public.lawyer_directory as PERMISSIVE for INSERT to authenticated with check (is_admin());

create policy "admin removes lawyer" on public.lawyer_directory as PERMISSIVE for DELETE to authenticated using (is_admin());

create policy "anyone logged in sees lawyers" on public.lawyer_directory as PERMISSIVE for SELECT to authenticated using (true);

create policy "lawyer edits own directory row" on public.lawyer_directory as PERMISSIVE for UPDATE to authenticated using ((user_id = auth.uid())) with check ((user_id = auth.uid()));

create policy "lawyer adds own hours" on public.lawyer_hours as PERMISSIVE for INSERT to authenticated with check ((lawyer_id = auth.uid()));

create policy "lawyer removes own hours" on public.lawyer_hours as PERMISSIVE for DELETE to authenticated using ((lawyer_id = auth.uid()));

create policy "logged in users see hours" on public.lawyer_hours as PERMISSIVE for SELECT to authenticated using (true);

create policy "mark own notifications read" on public.notifications as PERMISSIVE for UPDATE to authenticated using ((user_id = auth.uid())) with check ((user_id = auth.uid()));

create policy "read own notifications" on public.notifications as PERMISSIVE for SELECT to authenticated using ((user_id = auth.uid()));

create policy "admin edits profiles" on public.profiles as PERMISSIVE for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid())))) with check ((EXISTS ( SELECT 1
   FROM admins
  WHERE (admins.user_id = auth.uid()))));

create policy "edit own profile" on public.profiles as PERMISSIVE for UPDATE to authenticated using ((id = auth.uid())) with check ((id = auth.uid()));

create policy "lawyer sees own clients" on public.profiles as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM appointments a
  WHERE ((a.user_id = profiles.id) AND (a.lawyer_id = auth.uid())))));

create policy "own profile or admin" on public.profiles as PERMISSIVE for SELECT to authenticated using (((id = auth.uid()) OR is_admin()));

create policy "logged in users read reviews" on public.reviews as PERMISSIVE for SELECT to authenticated using (true);

create policy "review own completed appointment" on public.reviews as PERMISSIVE for INSERT to authenticated with check (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM appointments a
  WHERE ((a.id = reviews.appointment_id) AND (a.user_id = auth.uid()) AND (a.lawyer_id = reviews.lawyer_id) AND (a.status = 'completed'::text))))));

create policy "admin decides cnic" on public.user_verifications as PERMISSIVE for UPDATE to authenticated using (is_admin());

create policy "read own cnic or admin" on public.user_verifications as PERMISSIVE for SELECT to authenticated using (((user_id = auth.uid()) OR is_admin()));

create policy "resubmit cnic after rejection" on public.user_verifications as PERMISSIVE for UPDATE to authenticated using (((user_id = auth.uid()) AND (status = 'rejected'::text))) with check (((user_id = auth.uid()) AND (status = 'pending'::text) AND (phone IS NOT NULL) AND (city IS NOT NULL)));

create policy "submit own cnic" on public.user_verifications as PERMISSIVE for INSERT to authenticated with check (((user_id = auth.uid()) AND (status = 'pending'::text) AND (phone IS NOT NULL) AND (city IS NOT NULL)));

create policy "admin deletes cnic" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'cnic-images'::text) AND is_admin()));

create policy "admin deletes pictures" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'lawyer-pictures'::text) AND is_admin()));

create policy "admin reads cnic" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'cnic-images'::text) AND is_admin()));

create policy "update own picture" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'lawyer-pictures'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "upload own cnic" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'cnic-images'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "upload own evidence" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'appointment-files'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "upload own picture" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'lawyer-pictures'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "user or lawyer reads evidence" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'appointment-files'::text) AND (((storage.foldername(name))[1] = (auth.uid())::text) OR (EXISTS ( SELECT 1
   FROM appointments a
  WHERE ((a.lawyer_id = auth.uid()) AND (objects.name = ANY (a.evidence_paths))))))));

-- ============================================================
-- 9. Storage buckets
-- ============================================================

insert into storage.buckets (id, name, public) values ('appointment-files', 'appointment-files', false);

insert into storage.buckets (id, name, public) values ('cnic-images', 'cnic-images', false);

insert into storage.buckets (id, name, public) values ('lawyer-pictures', 'lawyer-pictures', true);

-- ============================================================
-- 10. Scheduled jobs
-- ============================================================

select cron.schedule('expire-old-requests', '*/5 * * * *', 'select public.expire_old_requests()');