import type { IDataObject, IExecuteFunctions, IHttpRequestOptions, JsonObject } from 'n8n-workflow';
import { NodeApiError, NodeOperationError, sleep } from 'n8n-workflow';

const API = 'https://api.apify.com/v2';
const ACTOR = 'carae~scan-to-text';
const TRIES = 5;
const WAIT_SECONDS = 15; // Apify answers when the run ends, or after this time
const ENDED = ['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'];

export interface Run {
	id: string;
	status: string;
	statusMessage?: string | null;
	defaultKeyValueStoreId: string;
}

/** One record of the Actor's dataset, see the output of apify.com/carae/scan-to-text. */
export interface FileRecord extends IDataObject {
	url?: string;
	fileName: string | null;
	status: string;
	error: string | null;
	pageCount?: number;
	pagesRead?: number;
	text?: string;
	textCut?: boolean;
	tablesCut?: boolean;
	pagesCut?: boolean;
	textFile?: string;
	excelFile?: string | null;
	tableCount?: number;
	pages?: Array<{
		page: number;
		method: string;
		confidence?: number | null;
		characters: number;
		tables: string[][][];
	}>;
}

export function isCancelled(ctx: IExecuteFunctions): boolean {
	return ctx.getExecutionCancelSignal()?.aborted ?? false;
}

/** The same error as an n8n error, with a note for the user added to its description. */
export function asNodeError(
	ctx: IExecuteFunctions,
	error: unknown,
	itemIndex: number,
	note?: string,
): NodeApiError | NodeOperationError {
	const known =
		error instanceof NodeApiError
			? error
			: new NodeOperationError(ctx.getNode(), error as Error, { itemIndex });
	if (note) known.description = [known.description, note].filter(Boolean).join(' ');
	return known;
}

function httpStatus(error: unknown): number | undefined {
	const e = error as {
		httpCode?: string | number | null;
		statusCode?: number;
		response?: { status?: number };
	};
	const status = Number(e.httpCode ?? e.statusCode ?? e.response?.status);
	return Number.isInteger(status) && status > 0 ? status : undefined;
}

/**
 * Calls the Apify API with the user's token, which only ever goes into the request header.
 * `repeatable` calls are tried again after a network or server problem. Other calls are tried again
 * only after 429, because then Apify has surely done nothing yet.
 * `cleanup` calls also go out after the user has cancelled the workflow.
 */
async function call<T>(
	ctx: IExecuteFunctions,
	itemIndex: number,
	options: Omit<IHttpRequestOptions, 'url'> & { path: string },
	kind: { repeatable: boolean; cleanup?: boolean },
): Promise<T> {
	const { path, ...rest } = options;
	const request: IHttpRequestOptions = { json: true, ...rest, url: `${API}${path}` };
	// A call that starts something is never cut off: without its answer, the run could not be stopped.
	const signal = kind.cleanup || !kind.repeatable ? undefined : ctx.getExecutionCancelSignal();
	if (signal) request.abortSignal = signal;

	for (let attempt = 1; ; attempt++) {
		try {
			return (await ctx.helpers.httpRequestWithAuthentication.call(
				ctx,
				'scanToTextApifyApi',
				request,
			)) as T;
		} catch (error) {
			const status = httpStatus(error);
			const again = status === 429 || (kind.repeatable && (status === undefined || status >= 500));
			if (!again || attempt >= TRIES || signal?.aborted) {
				throw new NodeApiError(ctx.getNode(), error as JsonObject, { itemIndex });
			}
			await sleep(1000 * 2 ** attempt);
		}
	}
}

/** Creates a store without a name: if deleting it ever fails, Apify removes it by itself later. */
export async function createStore(ctx: IExecuteFunctions, itemIndex: number): Promise<string> {
	const answer = await call<{ data: { id: string } }>(
		ctx,
		itemIndex,
		{ method: 'POST', path: '/key-value-stores' },
		{ repeatable: false },
	);
	return answer.data.id;
}

export async function deleteStore(ctx: IExecuteFunctions, itemIndex: number, storeId: string) {
	await call(
		ctx,
		itemIndex,
		{ method: 'DELETE', path: `/key-value-stores/${encodeURIComponent(storeId)}` },
		{ repeatable: true, cleanup: true },
	);
}

/** Apify allows only some characters in the name of a record. Keeps the end, where the file type is. */
export function recordKey(fileName: string): string {
	return fileName.replace(/[^a-zA-Z0-9.-]/g, '_').slice(-100) || 'file';
}

/**
 * Uploads the file and returns Apify's own link to this one record. The link carries a signature
 * for the record, not the token, and it stops working when the store is deleted.
 */
export async function uploadFile(
	ctx: IExecuteFunctions,
	itemIndex: number,
	storeId: string,
	file: { name: string; mimeType: string; data: Buffer },
): Promise<string> {
	const key = recordKey(file.name);
	const store = `/key-value-stores/${encodeURIComponent(storeId)}`;
	await call(
		ctx,
		itemIndex,
		{
			method: 'PUT',
			path: `${store}/records/${encodeURIComponent(key)}`,
			headers: { 'Content-Type': file.mimeType || 'application/octet-stream' },
			body: file.data,
			json: false,
		},
		{ repeatable: true },
	);

	for (let attempt = 1; attempt <= TRIES; attempt++) {
		const answer = await call<{
			data: { items: Array<{ key: string; recordPublicUrl?: string }> };
		}>(ctx, itemIndex, { method: 'GET', path: `${store}/keys` }, { repeatable: true });
		const link = answer.data.items.find((item) => item.key === key)?.recordPublicUrl;
		if (link) {
			if (!link.startsWith(`${API}${store}/records/`) || /[?&]token=|apify_api_/i.test(link)) {
				throw new NodeOperationError(
					ctx.getNode(),
					'Apify returned an unexpected link to the uploaded file, so the file was not read',
					{ itemIndex },
				);
			}
			return link;
		}
		await sleep(1000 * attempt); // the list of records can be a moment behind the upload
	}
	throw new NodeOperationError(ctx.getNode(), 'Apify gave no link to the uploaded file', {
		itemIndex,
	});
}

export async function startRun(
	ctx: IExecuteFunctions,
	itemIndex: number,
	input: IDataObject,
	limits: { timeoutSeconds: number; maxTotalChargeUsd?: number },
): Promise<Run> {
	const qs: IDataObject = {
		timeout: limits.timeoutSeconds, // Apify stops the run even if n8n itself goes down
		forcePermissionLevel: 'LIMITED_PERMISSIONS', // the run cannot open the user's other data
	};
	if (limits.maxTotalChargeUsd !== undefined) qs.maxTotalChargeUsd = limits.maxTotalChargeUsd;
	const answer = await call<{ data: Run }>(
		ctx,
		itemIndex,
		{ method: 'POST', path: `/actors/${ACTOR}/runs`, qs, body: input },
		{ repeatable: false },
	);
	return answer.data;
}

/** Stops the run. Returns what to tell the user if that did not work. */
async function abortRun(
	ctx: IExecuteFunctions,
	itemIndex: number,
	runId: string,
): Promise<string | undefined> {
	try {
		await call(
			ctx,
			itemIndex,
			{ method: 'POST', path: `/actor-runs/${encodeURIComponent(runId)}/abort` },
			{ repeatable: true, cleanup: true },
		);
		return undefined;
	} catch {
		return `The run ${runId} could not be stopped. Please check it in Apify Console.`;
	}
}

/**
 * Waits until the run ends and returns the record of the file. Whatever goes wrong on the way, the
 * run is stopped: pages are charged when a file is finished, so a stopped run costs nothing more.
 */
export async function waitForRecord(
	ctx: IExecuteFunctions,
	itemIndex: number,
	started: Run,
	timeoutSeconds: number,
): Promise<FileRecord> {
	const node = ctx.getNode();
	const path = `/actor-runs/${encodeURIComponent(started.id)}`;
	const deadline = Date.now() + timeoutSeconds * 1000;
	let run = started;
	let late = false;
	let note: string | undefined;

	try {
		while (!ENDED.includes(run.status)) {
			if (isCancelled(ctx)) {
				throw new NodeOperationError(node, 'The workflow was cancelled', { itemIndex });
			}
			const left = Math.ceil((deadline - Date.now()) / 1000);
			if (left <= 0) {
				late = true;
				break;
			}
			const answer = await call<{ data: Run }>(
				ctx,
				itemIndex,
				{ method: 'GET', path, qs: { waitForFinish: Math.min(WAIT_SECONDS, left) } },
				{ repeatable: true },
			);
			run = answer.data;
		}
	} catch (error) {
		note = await abortRun(ctx, itemIndex, run.id);
		throw asNodeError(ctx, error, itemIndex, note);
	}
	if (late) note = await abortRun(ctx, itemIndex, run.id);

	// Also after a failure or a timeout: the record has the reason, or the file was finished just in time.
	const records = await call<FileRecord[]>(
		ctx,
		itemIndex,
		{ method: 'GET', path: `${path}/dataset/items` },
		{ repeatable: true },
	);
	const record = records[0];
	if (record && record.status !== 'failed') return record;
	if (record) {
		throw new NodeOperationError(node, record.error ?? 'The file could not be read', {
			itemIndex,
			description: `Apify run ${run.id}`,
		});
	}
	if (late || run.status === 'TIMED-OUT') {
		throw new NodeOperationError(
			node,
			`The file was not finished within ${timeoutSeconds / 60} minutes, so the run was stopped`,
			{
				itemIndex,
				description: note ?? 'Raise the timeout, or read the file in parts with the option Pages.',
			},
		);
	}
	if (run.status === 'SUCCEEDED') {
		throw new NodeOperationError(node, 'The spending limit is too low to read the first page', {
			itemIndex,
			description: `Raise the option Spending Limit. Apify run ${run.id}`,
		});
	}
	throw new NodeOperationError(
		node,
		`The Apify run ended with status ${run.status}${run.statusMessage ? `: ${run.statusMessage}` : ''}`,
		{ itemIndex, description: `Apify run ${run.id}` },
	);
}

/** Downloads a result file of the run. The token goes to api.apify.com only, never to the link itself. */
export async function downloadResult(
	ctx: IExecuteFunctions,
	itemIndex: number,
	storeId: string,
	link: string,
): Promise<Buffer> {
	const key = link.split('?')[0].split('/').pop() ?? '';
	const data = await call<ArrayBuffer>(
		ctx,
		itemIndex,
		{
			method: 'GET',
			path: `/key-value-stores/${encodeURIComponent(storeId)}/records/${key}`,
			encoding: 'arraybuffer',
			json: false,
		},
		{ repeatable: true },
	);
	return Buffer.from(data);
}
