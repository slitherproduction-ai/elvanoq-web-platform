# Paginated portal loading

`overview-page.sql` installs the read-only RPC used by the authenticated `overview-page` action in `portal-control`. The function is SECURITY INVOKER, executable only by service_role, and validates an active staff actor. The Edge Function supplies the actor from Supabase Auth, never the request body. The legacy overview action is retained for compatibility.

The query unifies managed and Roku devices, calculates existing license functions without modifying their rules, filters globally, and returns a stable page ordered by creation date and ID. Device data and playlist metadata are limited to 100 records per request (default 20). It returns global metrics and platform options. Device/page requests skip account and administrative sections; the initial snapshot includes them. Auth email resolution fetches only referenced accounts with a concurrency limit of four.

The client aborts superseded requests, ignores stale responses, debounces filters, merges paged responses with the current account snapshot, and preserves login on network errors. Adding playlists includes an independent global device search. Mutations remain guarded by the existing server actions.

## Verification, 2026-12-04

- 12 Node tests: entry routing, authorization, filters, paging, stale responses, retry and bounded account lookup.
- Live SQL tests: all 106 devices across 6 pages of 20, no duplicates or omissions, platform/state filters, empty search, last-page clamping, per-device license equivalence, partner scope, and denial of RPC access to anon/authenticated.
- First-page EXPLAIN ANALYZE: 24.126 ms in the database. This excludes HTTP/authentication and is not an end-to-end login benchmark.
- Published endpoint smoke checks: security-config 200; unauthenticated overview-page 401.
- No authenticated browser session was available for end-to-end visual verification.

Backend is based on the exact published version 65; version 66 adds only the paginated action, its handler and the password-change allowlist entry. Runtime API secrets are not stored in this repository.
