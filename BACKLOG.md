# Backlog: Scan to Text node for n8n

Every open job of this product. **Read it first. A new job goes in here before work on it starts**, and its line is kept current.
States: `open`, `running`, `waiting for owner: <question>`, `done (date)`. The last 10 finished jobs stay under Done.

The Actor behind it is in `../scan-to-text`. If its input, output or price changes, change the node and the README here too.

## Open

| # | Job | State |
|---|---|---|
| N1 | npm account for Carian (sign-in with two factors) | waiting for owner: please create it, or say who does |
| N2 | Make this one GitHub repository public: `Carian-Ltd/n8n-nodes-scan-to-text`. n8n requires it for verification | waiting for owner: yes or no? |
| N3 | First publish, after N1 and N2. npm lets you set a trusted publisher only for a package that exists. So the first time: a short-lived npm token as the GitHub secret `NPM_TOKEN`, then push the tag `0.1.0`. After that: set the trusted publisher (`publish.yml`), delete the secret and the token | open |
| N4 | After N3: run `npx @n8n/scan-community-package n8n-nodes-scan-to-text`, then submit in the n8n Creator Portal. Tick "official representative" only if it fits: the service behind the node is our Actor, but it runs on Apify | open |
| N5 | After N3: link the node on the Actor's page and on carianltd.com | open |

## Done

- 2026-12-24: built, unit tests, loaded in a local n8n 3.7.6, one real run with a 2-page scan ($0.006), test data deleted
