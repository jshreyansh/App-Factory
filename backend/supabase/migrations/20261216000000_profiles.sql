-- One profile row per user, shared by every app in the factory.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  avatar_url text,
  -- The app the user first signed up in, e.g. 'carousel'. Handy for cross-promotion later.
  signup_app text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Public profile for each auth user. Rows are created by a trigger on sign-up and deleted with the user.';

alter table public.profiles enable row level security;

-- Users can only see and edit their own row.
create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- No insert or delete policies: the trigger below inserts rows, and deleting the auth user
-- deletes the profile through the foreign key.

-- Users may only change these columns (not id, email or timestamps).
revoke update on public.profiles from anon, authenticated;
grant update (display_name, avatar_url, signup_app) on public.profiles to authenticated;

-- Create a profile whenever someone signs up. The app passes { app: '<slug>' } as user metadata.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name, signup_app)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'app'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep updated_at current.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();
