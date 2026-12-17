// Deletes the signed-in user's account. Apple requires in-app account deletion for any app
// that lets people create an account (App Store Review Guideline 5.1.1(v)).
//
// Deploy: supabase functions deploy delete-account --no-verify-jwt
// The function checks the caller's session itself, so the platform's verify_jwt check stays off
// (it only understands the legacy JWT keys, and those stop working after 2026).
// SUPABASE_URL and SUPABASE_SECRET_KEYS (or the legacy SUPABASE_SERVICE_ROLE_KEY) are provided
// by Supabase.
import { createClient } from "jsr:@supabase/supabase-js@2"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  })
}

/** The project's secret key: the new `default` secret key, or the legacy service role key. */
function secretKey(): string | undefined {
  const keys = Deno.env.get("SUPABASE_SECRET_KEYS")
  if (keys) {
    try {
      const parsed = JSON.parse(keys) as Record<string, string>
      if (parsed.default) return parsed.default
    } catch {
      // fall through to the legacy key
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders })
  if (req.method !== "POST") return json({ error: "Use POST" }, 405)

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "")
  if (!token) return json({ error: "Not signed in" }, 401)

  const key = secretKey()
  if (!key) return json({ error: "Server is missing its secret key" }, 500)

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Checks the session token with Supabase Auth, so only the signed-in user can delete themselves.
  const {
    data: { user },
    error: userError,
  } = await admin.auth.getUser(token)
  if (userError || !user) return json({ error: "Not signed in" }, 401)

  const { error } = await admin.auth.admin.deleteUser(user.id)
  if (error) return json({ error: error.message }, 500)

  return json({ deleted: true })
})
