# n8n-nodes-scan-to-text

This is an n8n community node. It reads scans, photos and PDFs into text and tables.

Give it a file from your workflow, for example an invoice from an email or a scan from a form. You get the text, the tables as rows and columns, and, if you want, an Excel file.

The node uses the Apify Actor [Scan to Text and Excel](https://apify.com/carae/scan-to-text). You need your own Apify account. The node is free; Apify charges your account for the pages you read.

**Who made this:** Carian Ltd, the maker of the Actor. This is not a product of Apify or n8n.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Output](#output) · [Example workflow](#example-workflow) · [Price](#price) · [Your files](#your-files) · [Limits](#limits) · [Compatibility](#compatibility) · [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) for community nodes. The package name is `n8n-nodes-scan-to-text`.

## Credentials

1. Create an account at [apify.com](https://apify.com), or sign in.
2. In Apify Console, open **Settings > API & Integrations** and create or copy an API token.
3. In n8n, create a credential of the type **Scan to Text (Apify Token) API** and paste the token.
4. Save. n8n checks the token with Apify.

A credential made for Apify's own n8n node cannot be chosen here. Paste the same token, or a second one, into this credential.

## Operations

The node has one resource, **Document**, with two operations:

| Operation | What it reads |
| --- | --- |
| Read From File | A file that an earlier node has put into the item. Enter the name of its field, often `data`. |
| Read From URL | A public web address. Share links of Google Drive and Dropbox work too. |

Files can be PDF, PNG, JPEG, TIFF, WebP, BMP or GIF. Each input item is one file and one run on Apify. The files are read one after the other.

Options:

| Option | Meaning |
| --- | --- |
| Always Read the Picture of the Page | Use it if the text stored in a PDF is wrong. Each page then costs the price of a scanned page. |
| Attach Result Files | Adds the Excel file or the text file to the output item, in the binary fields `excel` and `text`. There is an Excel file only if there are tables. |
| Find Tables | On by default. |
| Pages | For example `1-3, 7` or `5-`. Empty means all pages. |
| PDF Password | For locked PDFs. |
| Spending Limit (USD) | The most that one file may cost. At the limit you get the pages read so far, and `warning` says so. Without this option there is no limit. |
| Timeout (Minutes) | 60 by default. After that the run is stopped. |

The node can also be used as a tool by an AI agent. Set a spending limit there. File addresses work best, because agents cannot pass files well.

## Output

One item for each input item:

```json
{
  "fileName": "invoice.pdf",
  "pageCount": 12,
  "pagesRead": 3,
  "text": "INVOICE No. 2026-0417 ...",
  "tables": [{ "page": 1, "rows": [["Item", "Qty", "Price"], ["Flour 25 kg", "12", "18.45"]] }],
  "pages": [{ "page": 1, "method": "ocr", "confidence": 0.98, "characters": 812 }],
  "textFile": "https://api.apify.com/...",
  "excelFile": "https://api.apify.com/...",
  "warning": null
}
```

- `method` is `text layer` or `ocr`. `confidence` (0 to 1) is given only for OCR. Check pages below about 0.95 by eye.
- `warning` has a text if something is not complete, for example if single pages could not be read. Unread pages are free.
- Turn **Simplify** off to get the full record of the Actor and the number of the run.

If a file cannot be read, the node stops with the reason. To go on with the other files, set **On Error** to **Continue** in the settings of the node. The item then has the field `error`.

## Example workflow

[examples/form-to-text.json](examples/form-to-text.json) shows a form where you upload a document, and reads it. To use it, copy the content of the file, paste it into an empty n8n workflow, and choose your credential in the node **Scan to Text**. Its spending limit is $0.05 for each file.

## Price

| Page | Price |
| --- | --- |
| Scan or photo, read with OCR | $0.003 |
| PDF page with real text | $0.0003 |

Apify charges your account. Its computing costs are included, and there is no fee for starting a run. Empty pages count as pages. Files and pages that cannot be read are free. The current price is always on the [page of the Actor](https://apify.com/carae/scan-to-text). The [terms of Apify](https://docs.apify.com/legal) and the limits of your Apify plan apply.

If the timeout is reached, or you cancel the workflow, the node stops the run. A file is charged when it is finished, so a file that was stopped before that is not charged.

## Your files

**Read From File**

1. The node uploads the file to a new, private store in **your own Apify account**.
2. The Actor gets a signed link to this one file. Your API token is not in the link.
3. When the run ends, also after an error, the node deletes the store. The link then stops working.

If n8n itself is stopped in the middle, the upload can stay in your account. The store has no name, so Apify deletes it when the storage time of your plan ends. Until then, anyone who has the complete link can open the file.

**Read From URL**: the Actor downloads the file from the address. Nothing is uploaded.

**Reading**

- Pages with real text are read inside the run in your own Apify account.
- Pictures of scanned pages are sent, encrypted, to a server of Carian Ltd in Germany. It gets only the picture of the page, not the file, its name or who you are. It keeps the picture and the text in memory while it reads and saves neither.
- No other company and no outside AI service gets your files.

**Results**: the text, the tables and the result files stay in your Apify account until the storage time of your plan ends, or until you delete the run and its storage. Anyone who has a complete `textFile` or `excelFile` link can open that file, so treat these links like the file.

If you have turned on **Share run data with developers** in your Apify account, Apify shows your runs, with their results, to the maker of each Actor. For this Actor that is Carian Ltd.

## Limits

- Files can be up to 200 MB. n8n holds the file in memory during the upload.
- A scanned page takes about 5 to 10 seconds and a PDF page with real text about 4 seconds. For long files, raise the timeout or use **Pages**.
- For very long files, the text or the tables in the item are cut, and `warning` says so. The Excel file and the text file are complete.
- OCR was tested with English and Turkish, and briefly with German. Other languages with Latin letters may work. Handwriting is not promised. HEIC photos are not supported.
- Always check important numbers against the original.

## Compatibility

Tested with n8n 3.7.6. The node needs no other packages.

## Resources

- [The Actor on Apify, with more details about the results](https://apify.com/carae/scan-to-text)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Report a problem](https://github.com/Carian-Ltd/n8n-nodes-scan-to-text/issues)

## License

[MIT](LICENSE)
