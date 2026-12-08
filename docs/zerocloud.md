# ZeroCloud v1 — HostRx dry-run planner

Open /zerocloud/ on a deployment of this branch. This module is static and dependency-free. It does not change payment, order, domain, or SwarmLab configuration.

- 12 provider capability hints and official documentation links, not verified live entitlements.
- Operator-entered capacity, maximum job duration, RAM, GPU, eligibility, permission, hard zero-charge evidence and expiration. No assumptions about current free quotas.
- Reject unsupported jobs, stale evidence (>24h), expiry before job end, unconfirmed zero cost, commercial restrictions and insufficient capacity.
- Rank eligible candidates by remaining planning minutes (ties by provider ID). No performance benchmark or automatic failover.
- Simulated reservation deducts session-local minutes only; no remote reservation, execution or billing. Re-enter evidence after reload. Do not enter account tokens or private data. Export excludes evidence references.
- All provider fees and limits must be verified manually, including request counts, egress, storage, CPU time, GPU type, electricity and internet. Minutes are a planning proxy, not a normalized billing unit. No permanent hosting guarantee or commercial-use promise.

## Integration
Pure ES module: public/zerocloud/core.mjs exports catalog, plan(job,evidence,now), reserve(evidence,id,job,now).
POST /api/zerocloud/plan with JSON {job,evidence} returns advisory policy result. No external provider calls, credentials or storage. Same-origin request protection and 12 KB existing body limit apply. Inputs are assertions, not trusted entitlements.
Job: {kind,minutes,ramGB,gpu,commercial}. Evidence: {id,checkedAt,expiresAt,eligible,zeroCap,commercial,gpu,remainingMinutes,maxJobMinutes,ramGB,reference}. Timestamps are epoch milliseconds. API results must never authorize deployment.

Run: node tests/zerocloud.test.mjs

## Later phases
Account-scoped read-only quota adapters with provider terms and hard-cost checks; authenticated job queue with transactional reservations, explicit approvals and idempotency; local CPU executor, manual notebook export, then authorized checkpointed execution and monitoring. Do not bypass provider quotas or notebook service restrictions.
