-- Il job dei rinnovi legge la chiave dal Vault (segreto 'service_role_key'),
-- che deve contenere la chiave di tipo "secret" del progetto. Nessuna chiave
-- va scritta nel comando del job ne' in questo file.
select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'landing-sellers-renewal-notifications'),
  command := $job$
  select net.http_post(
    url := 'https://mptbmhqnsvpiflzjzbea.supabase.co/functions/v1/check-renewals',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'),
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $job$
);
