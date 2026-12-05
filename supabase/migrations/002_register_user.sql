-- Instant sign-up (no confirmation email needed, so the free email limit never blocks new learners).

create or replace function public.register_user(p_email text, p_password text, p_full_name text default null, p_phone text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(p_email));
  v_id uuid := gen_random_uuid();
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 200 then raise exception 'Please enter a valid email address'; end if;
  if char_length(coalesce(p_password, '')) < 8 or char_length(p_password) > 72 then raise exception 'Password must be 8 to 72 characters'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then raise exception 'An account with this email already exists. Please log in.'; end if;
  if (select count(*) from auth.users where created_at > now() - interval '1 minute') >= 20 then raise exception 'Too many sign-ups right now. Please try again in a minute.'; end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', left(trim(coalesce(p_full_name, '')), 120), 'phone', left(trim(coalesce(p_phone, '')), 30)),
    now(), now(), '', '', '', '');

  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now());
end $$;

revoke execute on function public.register_user(text, text, text, text) from public;
grant execute on function public.register_user(text, text, text, text) to anon, authenticated;

-- Users who signed up through the standard flow are confirmed straight away too.
create or replace function public.auto_confirm_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is null then new.email_confirmed_at := now(); end if;
  return new;
end $$;
drop trigger if exists auto_confirm_email on auth.users;
create trigger auto_confirm_email before insert on auth.users for each row execute function public.auto_confirm_email();
revoke execute on function public.auto_confirm_email() from public, anon, authenticated;
