# Everymind cloud beta — activation gated

This is a separate development branch, not a production deployment. No provider
credential, database credential or beta token belongs in the repository or PWA.
No real AI call or billing change is made by the tests.

## Current safeguards
- Disabled by default. Authenticated beta callers only, using randomly generated
  256-bit base64url bearer tokens. Store only the SHA-256 hash on the gateway.
  Never embed the beta token in public JS. CORS is not authentication.
- Explicit cloud consent per request; bounded chat history, no provider tools,
  no provider-response storage request, no prompts in gateway logs.
  Provider retention policies still apply: explain them before beta access.
- Server-selected models and max 512 output tokens; fail closed and no retries.
- Durable PostgreSQL global one-time budget, with an execute-only reservation function: fixed maximum $4.00 in reservations,
  $0.02 normal and $0.08 deep reservations; these are conservative engineering
  allocations, not measured actual costs. The runtime never replenishes the row
  and never refunds failed requests. Rate limit is six admissions per minute.
- No production client changes; existing PWA URL and service worker are untouched.

## Tests
Node >=22: `npm test` executes non-billable local security/contract tests with
provider stubs. Run `npm install --ignore-scripts` then
`TEST_DATABASE_URL=... npm run test:postgres` only against a disposable test
database named everymind_test: this test creates a table and a disposable runtime role. Never use a production database; it refuses other database names.

## Activation gates (all currently pending unless documented by evidence)
1. Execute PostgreSQL integration test and verify database role permissions,
   encrypted connection, backups and no silent budget-row recreation on restore.
2. Confirm model identifiers, standard-tier pricing and account access, including
   maximum billed input/output under this gateway's limits. Adjust conservative
   reservations if needed. Confirm server host and database cost/overage limits.
3. Provision separate restricted provider project/key; verify spend/credit controls,
   auto-reload off and no recurring commitment. The overall authorized one-time
   ceiling is $10 including hosting, fees and taxes, with an initial $5 ceiling.
   Provider credit cutoffs may lag; the conservative app budget is an additional
   safeguard, not a verified hard billing limit until the gates above pass.
4. Grant only EXECUTE on the reservation function to a least-privilege database role; verify no direct table access. Use a dedicated TLS-protected HTTPS beta host.
   Set secret environment variables in the host, not in source. Provision budget
   row manually once with a fixed expiry and cap within the authorized ceiling.
5. Verify disabled HTTP mode and then run a small authenticated AI conversation
   using synthetic non-sensitive prompts. Verify actual metered costs, quality,
   timeout, consent, phone behavior and rollback before any production release.

No automatic activation script is included. To pause, disable the budget row
and/or `PAID_ENABLED`; revoke the isolated provider key if needed. A paused
or missing row must never be re-created automatically.
