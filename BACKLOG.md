# Backlog: Scan to Text node for n8n

Every open job of this product. **Read it first. A new job goes in here before work on it starts**, and its line is kept current.
States: `open`, `running`, `waiting for owner: <question>`, `done (date)`. The last 10 finished jobs stay under Done.

The Actor behind it is in `../scan-to-text`. If its input, output or price changes, change the node and the README here too.

## Open

| # | Job | State |
|---|---|---|
| N1 | npm account for Carian (user `carian-ltd`) | done 2026-12-24 |
| N2 | Make this GitHub repository public; n8n requires it for verification | done 2026-12-24 |
| N3 | First publish 0.1.0, trusted publisher, 0.1.1 published by GitHub without a stored token; a new version now only needs a pushed version tag. The owner may delete the npm token | done 2026-12-24 |
| N4 | n8n review: pre-checks passed 2026-12-24, demo video uploaded 2026-12-24, REJECTED (owner told me 2026-12-28, generic reason). Self-review 2026-12-30 against n8n's current verified-node guidelines: official `@n8n/scan-community-package` scan of 0.1.1 PASSED (provenance + security), so the cause is a human-review judgment (most likely "utility / thin wrapper" or "duplicate of the existing Apify node"). Prepared 0.2.0: added a **Document** resource/operation model, dropped the self-applied "Utility" codex category, single-quoted field refs. Lint/build/tests pass. | waiting for owner: npm-publish 0.2.0 (push a v0.2.0 tag) and resubmit at creators.n8n.io; in the resubmission note, argue it is a distinct OCR *service* (Carian's Scan to Text), not a generic Apify-actor wrapper. 0.1.1 stays published. |
| N5 | Link the node on the Actor's page and on carianltd.com | carianltd.com done 2026-12-24; the line is in the Actor's README, on Apify with its next upload |

## Done

- 2026-12-24: built, unit tests, loaded in a local n8n 3.7.6, one real run with a 2-page scan ($0.006), test data deleted
