-- handle_new_user() is only meant to run from the auth.users trigger.
-- It runs as its owner (security definer), so nobody should be able to call it over the API.
-- Triggers don't need EXECUTE on their function, so sign-up keeps working.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- set_updated_at() is a trigger helper too; keep it off the API as well.
revoke execute on function public.set_updated_at() from public, anon, authenticated;
