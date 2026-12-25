-- Apply once using a separate administrator/owner, never the runtime identity.
CREATE TABLE public.everymind_budget (
  id text PRIMARY KEY CHECK (id='everymind-pilot-20261225'),
  cap_microusd bigint NOT NULL CHECK (cap_microusd BETWEEN 1 AND 4000000),
  reserved_microusd bigint NOT NULL DEFAULT 0 CHECK (reserved_microusd>=0 AND reserved_microusd<=cap_microusd),
  enabled boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL,
  minute_start timestamptz NOT NULL DEFAULT '1970-01-01 00:00:00+00',
  minute_attempts integer NOT NULL DEFAULT 0 CHECK (minute_attempts BETWEEN 0 AND 6)
);
-- The runtime cannot directly read or write the table, including reservations.
-- The only capability is a fixed, forward-only reservation operation.
CREATE FUNCTION public.everymind_reserve(amount integer)
RETURNS boolean LANGUAGE sql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
  WITH admission AS (
    UPDATE public.everymind_budget
    SET reserved_microusd=reserved_microusd+amount,
        minute_attempts=CASE WHEN minute_start=date_trunc('minute',statement_timestamp())
                             THEN minute_attempts+1 ELSE 1 END,
        minute_start=date_trunc('minute',statement_timestamp())
    WHERE id='everymind-pilot-20261225'
      AND amount IN (20000,80000)
      AND enabled AND expires_at>statement_timestamp()
      AND cap_microusd<=4000000
      AND reserved_microusd<=cap_microusd-amount
      AND (minute_start<date_trunc('minute',statement_timestamp())
           OR (minute_start=date_trunc('minute',statement_timestamp()) AND minute_attempts<6))
    RETURNING 1
  )
  SELECT EXISTS(SELECT 1 FROM admission);
$$;
REVOKE ALL ON TABLE public.everymind_budget FROM PUBLIC;
REVOKE ALL ON FUNCTION public.everymind_reserve(integer) FROM PUBLIC;
-- Administrator grants EXECUTE on the function only to a separately created
-- non-owner, non-superuser runtime role. It must have no table access, DDL,
-- privileged role memberships, or CREATE permission on the public schema.
-- Intentionally no INSERT: a separate human-approved activation sets cap and expiry.
