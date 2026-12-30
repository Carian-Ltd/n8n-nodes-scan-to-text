import type {
	IBinaryKeyData,
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import type { FileRecord } from './apify';
import {
	asNodeError,
	createStore,
	deleteStore,
	downloadResult,
	isCancelled,
	startRun,
	uploadFile,
	waitForRecord,
} from './apify';

const MAX_FILE_MB = 200; // the Actor's own limit
const DEFAULT_TIMEOUT_MINUTES = 60;

interface Options {
	attachFiles?: Array<'excel' | 'text'>;
	findTables?: boolean;
	forceOcr?: boolean;
	pages?: string;
	password?: string;
	maxTotalChargeUsd?: number;
	timeoutMinutes?: number;
}

const RESULT_FILES = {
	excel: {
		field: 'excelFile',
		extension: 'xlsx',
		mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
	},
	text: { field: 'textFile', extension: 'txt', mimeType: 'text/plain' },
} as const;

export class ScanToText implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Scan to Text',
		name: 'scanToText',
		icon: { light: 'file:scanToText.svg', dark: 'file:scanToText.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle:
			'={{$parameter["operation"] === "readAddress" ? "read from URL" : "read from file"}}',
		description: 'Read scans, photos and PDFs into text and tables',
		defaults: {
			name: 'Scan to Text',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'scanToTextApifyApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Document',
						value: 'document',
					},
				],
				default: 'document',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['document'] } },
				options: [
					{
						name: 'Read From File',
						value: 'readBinary',
						description: 'Read a document from a binary file that an earlier node put on the item',
						action: 'Read a document from a file',
					},
					{
						name: 'Read From URL',
						value: 'readAddress',
						description: 'Read a document from a public web address',
						action: 'Read a document from a URL',
					},
				],
				default: 'readBinary',
			},
			{
				displayName: 'Input Binary Field',
				name: 'binaryPropertyName',
				type: 'string',
				default: 'data',
				required: true,
				placeholder: 'e.g. data',
				hint: 'The name of the input field containing the PDF or image to read',
				description:
					'The file is uploaded to your own Apify account and deleted there after it is read',
				displayOptions: { show: { operation: ['readBinary'] } },
			},
			{
				displayName: 'File Address',
				name: 'url',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'e.g. https://example.com/invoice.pdf',
				description:
					'Web address of a PDF or image. Public share links of Google Drive and Dropbox work too.',
				displayOptions: { show: { operation: ['readAddress'] } },
			},
			{
				displayName: 'Simplify',
				name: 'simplify',
				type: 'boolean',
				default: true,
				description:
					'Whether to return a simplified version of the response instead of the raw data',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				options: [
					{
						displayName: 'Always Read the Picture of the Page',
						name: 'forceOcr',
						type: 'boolean',
						default: false,
						description:
							'Whether to ignore the text stored in a PDF and read the picture of each page. Use it if the stored text is wrong. Each page then costs the price of a scanned page.',
					},
					{
						displayName: 'Attach Result Files',
						name: 'attachFiles',
						type: 'multiOptions',
						options: [
							{
								name: 'Excel File',
								value: 'excel',
								description: "One sheet for each table, in the binary field 'excel'",
							},
							{
								name: 'Text File',
								value: 'text',
								description: "The complete text, in the binary field 'text'",
							},
						],
						default: [],
						description: 'Result files to add to the output item as binary data',
					},
					{
						displayName: 'Find Tables',
						name: 'findTables',
						type: 'boolean',
						default: true,
						description: 'Whether to find tables and return them as rows and columns',
					},
					{
						displayName: 'Pages',
						name: 'pages',
						type: 'string',
						default: '',
						placeholder: 'e.g. 1-3, 7',
						description:
							'Which pages to read, for example 1-3, 7 or 5-. Leave empty for all pages. You pay only for the pages that are read.',
					},
					{
						displayName: 'PDF Password',
						name: 'password',
						type: 'string',
						typeOptions: { password: true },
						default: '',
						description: 'Only for locked PDFs. Apify stores it encrypted.',
					},
					{
						displayName: 'Spending Limit (USD)',
						name: 'maxTotalChargeUsd',
						type: 'number',
						typeOptions: { minValue: 0.01, numberPrecision: 4 },
						default: 1,
						description:
							'The most that one file may cost. At the limit, reading stops and you get the pages read so far. Without this option there is no limit for a file.',
					},
					{
						displayName: 'Timeout (Minutes)',
						name: 'timeoutMinutes',
						type: 'number',
						typeOptions: { minValue: 1 },
						default: DEFAULT_TIMEOUT_MINUTES,
						description: 'How long one file may take. After that, the run on Apify is stopped.',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				returnData.push(await readItem(this, i));
			} catch (error) {
				if (!this.continueOnFail() || isCancelled(this)) throw asNodeError(this, error, i);
				const reason = [error.message, error.description].filter(Boolean).join('. ');
				returnData.push({ json: { error: reason }, pairedItem: { item: i } });
			}
		}

		return [returnData];
	}
}

/** Reads the file of one input item. An uploaded copy is always deleted, also after an error. */
async function readItem(ctx: IExecuteFunctions, i: number): Promise<INodeExecutionData> {
	const node = ctx.getNode();
	const options = ctx.getNodeParameter('options', i, {}) as Options;
	const timeoutSeconds = Math.ceil(Number(options.timeoutMinutes ?? DEFAULT_TIMEOUT_MINUTES) * 60);
	if (!(timeoutSeconds > 0)) {
		throw new NodeOperationError(node, 'The timeout must be more than 0 minutes', { itemIndex: i });
	}
	const maxTotalChargeUsd = options.maxTotalChargeUsd;
	// Apify could take 0 or an empty value as "no limit", which nobody means who sets this option.
	if (maxTotalChargeUsd !== undefined && !(Number(maxTotalChargeUsd) > 0)) {
		throw new NodeOperationError(node, 'The spending limit must be more than 0', { itemIndex: i });
	}

	if (ctx.getNodeParameter('operation', i) === 'readAddress') {
		const url = (ctx.getNodeParameter('url', i) as string).trim();
		if (!/^https?:\/\/\S+$/i.test(url)) {
			throw new NodeOperationError(node, 'The file address must start with http:// or https://', {
				itemIndex: i,
			});
		}
		if (/apify_api_/i.test(url)) {
			throw new NodeOperationError(
				node,
				'The file address contains an Apify API token. Please use an address without it',
				{ itemIndex: i },
			);
		}
		return await readAddress(url);
	}

	const field = ctx.getNodeParameter('binaryPropertyName', i) as string;
	const binary = ctx.helpers.assertBinaryData(i, field);
	const data = await ctx.helpers.getBinaryDataBuffer(i, field);
	if (data.length === 0 || data.length > MAX_FILE_MB * 1024 * 1024) {
		throw new NodeOperationError(
			node,
			data.length ? `The file is larger than ${MAX_FILE_MB} MB` : 'The file is empty',
			{ itemIndex: i },
		);
	}
	const name = binary.fileName || `file.${binary.fileExtension || 'bin'}`;

	const storeId = await createStore(ctx, i);
	let output: INodeExecutionData;
	try {
		const link = await uploadFile(ctx, i, storeId, { name, mimeType: binary.mimeType, data });
		output = await readAddress(link, name);
	} catch (error) {
		const note = await removeUpload();
		throw asNodeError(ctx, error, i, note);
	}
	const note = await removeUpload();
	if (note) output.json.warning = [output.json.warning, note].filter(Boolean).join(' ');
	return output;

	async function removeUpload(): Promise<string | undefined> {
		try {
			await deleteStore(ctx, i, storeId);
			return undefined;
		} catch {
			return `The uploaded file could not be deleted. Please delete the key-value store ${storeId} in Apify Console.`;
		}
	}

	async function readAddress(url: string, uploadedName?: string): Promise<INodeExecutionData> {
		const input: IDataObject = {
			fileUrls: [{ url }],
			tables: options.findTables ?? true,
			forceOcr: options.forceOcr ?? false,
			maxFileMb: MAX_FILE_MB,
		};
		if (options.pages) input.pages = String(options.pages);
		if (options.password) input.password = options.password;

		const run = await startRun(ctx, i, input, { timeoutSeconds, maxTotalChargeUsd });
		const record = await waitForRecord(ctx, i, run, timeoutSeconds);
		if (uploadedName) {
			record.fileName = uploadedName;
			delete record.url; // the link to the uploaded copy, which is deleted now
		}

		const warnings = warningsOf(record);
		const files: IBinaryKeyData = {};
		for (const kind of options.attachFiles ?? []) {
			const { field: linkField, extension, mimeType } = RESULT_FILES[kind];
			const link = record[linkField];
			if (!link) continue; // no Excel file without tables
			try {
				const content = await downloadResult(ctx, i, run.defaultKeyValueStoreId, link);
				const base = (record.fileName ?? 'file').replace(/\.[^.]*$/, '') || 'file';
				files[kind] = await ctx.helpers.prepareBinaryData(
					content,
					`${base}.${extension}`,
					mimeType,
				);
			} catch (error) {
				// The pages are paid for, so the text must not be lost because of this.
				warnings.push(`The ${kind} file could not be downloaded: ${error.message}.`);
			}
		}

		const simplify = ctx.getNodeParameter('simplify', i, true) as boolean;
		const json: IDataObject = simplify ? simplified(record) : { ...record, runId: run.id };
		json.warning = warnings.join(' ') || null;
		return {
			json,
			...(Object.keys(files).length ? { binary: files } : {}),
			pairedItem: { item: i },
		};
	}
}

function warningsOf(record: FileRecord): string[] {
	const warnings: string[] = [];
	if (record.status !== 'ok') warnings.push(`The file was ${record.status}.`);
	if (record.error) warnings.push(`${record.error}.`);
	const cut = [
		record.textCut && 'text',
		record.tablesCut && 'tables',
		record.pagesCut && 'list of pages',
	].filter(Boolean);
	if (cut.length) {
		warnings.push(
			`The file is very long, so this is cut: ${cut.join(', ')}. The text file and the Excel file are complete.`,
		);
	}
	return warnings;
}

function simplified(record: FileRecord): IDataObject {
	const pages = record.pages ?? [];
	return {
		fileName: record.fileName,
		pageCount: record.pageCount,
		pagesRead: record.pagesRead,
		text: record.text,
		tables: pages.flatMap((p) => p.tables.map((rows) => ({ page: p.page, rows }))),
		pages: pages.map((p) => ({
			page: p.page,
			method: p.method,
			confidence: p.confidence ?? null,
			characters: p.characters,
		})),
		textFile: record.textFile,
		excelFile: record.excelFile ?? null,
	};
}
