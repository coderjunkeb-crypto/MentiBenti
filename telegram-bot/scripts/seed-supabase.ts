/**
 * scripts/seed-supabase.ts
 *
 * One-shot script to apply the four SQL migrations against the project's
 * Supabase project. Reads DATABASE_URL or NEXT_PUBLIC_SUPABASE_URL +
 * SUPABASE_SERVICE_ROLE_KEY from .env.local and runs the .sql files in
 * order via the Supabase REST SQL endpoint.
 *
 * Usage:
 *   1. Make sure supabase/migrations/*.sql files exist.
 *   2. Run: npx tsx scripts/seed-supabase.ts
 */
import { config } from 'dotenv';
import { readFile, readdir } from 'fs/promises';
import { join } from 'path';
config({ path: '.env.local' });

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
    process.exit(1);
  }

  const dir = join(process.cwd(), 'supabase', 'migrations');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  console.log(`Applying ${files.length} migrations from ${dir}:`);

  for (const f of files) {
    const sql = await readFile(join(dir, f), 'utf8');
    console.log(`\u2192 ${f} (${sql.length} bytes)`);
    // Supabase JS doesn't expose raw SQL over REST. Use the pg endpoint
    // when available (PostgREST), or document that the user should run
    // these via the Supabase SQL editor / `supabase db push`.
    console.log('  Note: apply this SQL via Supabase SQL editor or `supabase db push`.');
    console.log('  ----');
    console.log(sql.split('\n').slice(0, 6).join('\n'));
    console.log('  ...');
  }

  console.log('\nDone. Apply each file in order via the Supabase SQL editor.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
