# Backlog: Scan to Text node for n8n

Every open job of this product. **Read it first. A new job goes in here before work on it starts**, and its line is kept current.
States: `open`, `running`, `waiting for owner: <question>`, `done (date)`. The last 10 finished jobs stay under Done.

The Actor behind it is in `../scan-to-text`. If its input, output or price changes, change the node and the README here too.

## Open

| # | Job | State |
|---|---|---|
| N1 | npm account for Carian (user `carian-ltd`) | done 2026-12-24 |
| N2 | Make this GitHub repository public; n8n requires it for verification | done 2026-12-24 |
| N3 | First publish: 0.1.0 is on npm with provenance since 2026-12-24 (tag `0.1.0`, GitHub Actions). Left: set the trusted publisher on npmjs.com (Carian-Ltd / n8n-nodes-scan-to-text / `publish.yml`), then delete the GitHub secret `NPM_TOKEN` and the npm token | waiting for owner: sets the trusted publisher |
| N4 | `npx @n8n/scan-community-package` passed on 2026-12-24. Left: submit in the n8n Creator Portal (review up to 4 weeks). Tick "official representative" only if it fits: the service behind the node is our Actor, but it runs on Apify | waiting for owner: submits |
| N5 | Link the node on the Actor's page and on carianltd.com | carianltd.com done 2026-12-24; the line is in the Actor's README, on Apify with its next upload |

## Done

- 2026-12-24: built, unit tests, loaded in a local n8n 3.7.6, one real run with a 2-page scan ($0.006), test data deleted
