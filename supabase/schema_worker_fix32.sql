-- ============================================================
-- fix32: TIMER for the booking worker (sends the vendor mails, reads the replies)
-- Run after fix31, in the Supabase SQL Editor. Safe to re-run: the secret stays the same.
--
-- The secret is made here, by the database. It is never written into a file or into Git.
-- The last line shows it ONCE for you: copy it into Vercel → Settings → Environment Variables
--   Name: WORKER_SECRET      Value: (the text shown below)      then redeploy.
-- Never send it in a chat or e-mail.
-- Stop the timer:  select cron.unschedule('rebook-worker');
-- ============================================================
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $$ begin
  if not exists (select 1 from vault.secrets where name = 'rebook_worker_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'rebook_worker_secret', 'Rebook: /api/worker');
  end if;
end $$;
select public.set_worker_secret((select decrypted_secret from vault.decrypted_secrets where name = 'rebook_worker_secret'));

-- every 2 minutes; the secret is read from the vault at that moment, it is not stored in the job
select cron.schedule('rebook-worker', '*/2 * * * *', $job$
  select net.http_post(
    url := 'https://rebooksp.vercel.app/api/worker',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'rebook_worker_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000)
$job$);

select decrypted_secret as "copy this into Vercel as WORKER_SECRET" from vault.decrypted_secrets where name = 'rebook_worker_secret';
