# Changelog

## 0.2.0

Prepared for a second verification review. No change to what the node reads or returns.

- A **Document** resource now sits above the operation, so the node follows n8n's resource and operation convention for service integrations. The operations are renamed **Read From File** and **Read From URL** (their stored values `readBinary` and `readAddress` are unchanged, so existing workflows keep working).
- Operation actions now name the resource ("Read a document from a file", "Read a document from a URL").
- Codex categories are now just `Productivity`; the node no longer labels itself a utility.
- Field names in option descriptions use single quotes, per n8n's UX guidelines.

## 0.1.1

No change in the node. Published by GitHub directly, without a stored npm token.

## 0.1.0

First version: read a binary file or a file address into text and tables.
