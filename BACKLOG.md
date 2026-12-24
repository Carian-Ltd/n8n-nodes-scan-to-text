# Backlog: Scan to Text node for n8n

Every open job of this product. **Read it first. A new job goes in here before work on it starts**, and its line is kept current.
States: `open`, `running`, `waiting for owner: <question>`, `done (date)`. The last 10 finished jobs stay under Done.

The Actor behind it is in `../scan-to-text`. If its input, output or price changes, change the node and the README here too.

## Open

| # | Job | State |
|---|---|---|
| N1 | npm account for Carian (user `carian-ltd`) | done 2026-12-24 |
| N2 | Make this GitHub repository public; n8n requires it for verification | done 2026-12-24 |
| N3 | 0.1.0 is on npm since 2026-12-24. Trusted publisher is set and the GitHub secret `NPM_TOKEN` is deleted, but publishing 0.1.1 fails with "OIDC permission denied for this action": the allowed action `npm publish` is probably not ticked. Then: rerun the publish run of tag `0.1.1` (before 2026-12-26 11:05 UTC, or the setting must be made again); the owner deletes the npm token | waiting for owner: tick `npm publish` under Allowed actions on npmjs.com |
| N4 | n8n review: package check passed, owner submitted it on 2026-12-24 (advice: "official representative" left empty). Answer by e-mail, up to 4 weeks (about 2027-01-21) | waiting for n8n |
| N5 | Link the node on the Actor's page and on carianltd.com | carianltd.com done 2026-12-24; the line is in the Actor's README, on Apify with its next upload |

## Done

- 2026-12-24: built, unit tests, loaded in a local n8n 3.7.6, one real run with a 2-page scan ($0.006), test data deleted
