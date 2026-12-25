-- Apply once using an administrator; never as the runtime database identity.
CREATE TABLE everymind_budget (
  id text PRIMARY KEY CHECK (id='everymind-pilot-20261225'),
  cap_microusd bigint NOT NULL CHECK (cap_microusd BETWEEN 1 AND 4000000),
  reserved_microusd bigint NOT NULL DEFAULT 0 CHECK (reserved_microusd>=0 AND reserved_microusd<=cap_microusd),
  enabled boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL,
  minute_start timestamptz NOT NULL DEFAULT '1970-01-01 00:00:00+00',
  minute_attempts integer NOT NULL DEFAULT 0 CHECK (minute_attempts BETWEEN 0 AND 6)
);
-- Intentionally no INSERT here. An administrator must separately set a fixed
-- one-time cap and expiry after the activation gates have been satisfied.
-- Runtime role: SELECT on the table, UPDATE only on reserved_microusd,
-- minute_start and minute_attempts. No INSERT, DELETE, TRUNCATE, DDL, or cap access.
