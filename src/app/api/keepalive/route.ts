import { createClient } from '@supabase/supabase-js';

// Supabase pauses a free project after a week without database activity, and a
// paused project's hostname stops resolving, so Nila can no longer sign anyone
// in. Vercel Cron calls this once a day (see vercel.json) to run one real query
// and keep the project awake.
//
// The query is a row count on profiles as the anon role. RLS hides every row,
// so it reads nothing, but it still reaches Postgres, which is what counts.
export async function GET(request: Request) {
  // Vercel sends CRON_SECRET as a bearer token when it is set. Without it the
  // route stays open, which is harmless: it can only do what the public anon
  // key in the app bundle can already do.
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } }
  );

  const { error } = await supabase
    .from('profiles')
    .select('id', { count: 'exact', head: true });

  // A failure returns 503 so it shows up in the Vercel cron logs.
  if (error) {
    return Response.json({ ok: false, error: error.message }, { status: 503 });
  }
  return Response.json({ ok: true, at: new Date().toISOString() });
}
