import type { IDataObject, IExecuteFunctions, IHttpRequestOptions } from 'n8n-workflow';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { recordKey } from '../nodes/ScanToText/apify';
import { ScanToText } from '../nodes/ScanToText/ScanToText.node';

vi.mock('n8n-workflow', async (original) => ({
	...(await original<typeof import('n8n-workflow')>()),
	sleep: async () => {},
}));

const TOKEN = 'secret-token-of-the-user';
const API = 'https://api.apify.com/v2';

const RECORD = {
	url: 'https://example.com/a.pdf',
	fileName: 'a.pdf',
	status: 'ok',
	error: null,
	pageCount: 2,
	pagesRead: 2,
	text: 'Hello',
	textCut: false,
	tablesCut: false,
	pagesCut: false,
	textFile: `${API}/key-value-stores/runStore/records/a-1.txt?signature=x`,
	tableCount: 1,
	excelFile: `${API}/key-value-stores/runStore/records/a-1.xlsx?signature=x`,
	pages: [
		{ page: 1, method: 'ocr', confidence: 0.9, characters: 5, tables: [[['a', 'b']]] },
		{ page: 2, method: 'text layer', confidence: null, characters: 0, tables: [] },
	],
};

type Handler = (request: IHttpRequestOptions) => unknown;

/** A small stand-in for the Apify API. `routes` replaces single answers. */
function setup(
	params: IDataObject,
	routes: Record<string, Handler> = {},
	extra: { continueOnFail?: boolean; items?: number; signal?: AbortSignal; data?: Buffer } = {},
) {
	const calls: Array<{ name: string; request: IHttpRequestOptions }> = [];
	const defaults: Record<string, Handler> = {
		createStore: () => ({ data: { id: 'upload1' } }),
		upload: () => '',
		keys: () => ({
			data: {
				items: [
					{
						key: 'my_scan.pdf',
						recordPublicUrl: `${API}/key-value-stores/upload1/records/my_scan.pdf?signature=abc`,
					},
				],
			},
		}),
		deleteStore: () => '',
		start: () => ({ data: { id: 'run1', status: 'READY', defaultKeyValueStoreId: 'runStore' } }),
		poll: () => ({
			data: { id: 'run1', status: 'SUCCEEDED', defaultKeyValueStoreId: 'runStore' },
		}),
		abort: () => ({ data: { id: 'run1', status: 'ABORTING' } }),
		records: () => [structuredClone(RECORD)],
		download: () => Buffer.from('content'),
	};
	const nameOf = ({ method, url }: IHttpRequestOptions): string => {
		const path = url.slice(API.length);
		if (!url.startsWith(`${API}/`)) throw new Error(`Call to another host: ${url}`);
		if (method === 'POST' && path === '/key-value-stores') return 'createStore';
		if (method === 'PUT') return 'upload';
		if (path === '/key-value-stores/upload1/keys') return 'keys';
		if (method === 'DELETE' && path === '/key-value-stores/upload1') return 'deleteStore';
		if (method === 'POST' && path === '/actors/carae~scan-to-text/runs') return 'start';
		if (method === 'POST' && path === '/actor-runs/run1/abort') return 'abort';
		if (path === '/actor-runs/run1') return 'poll';
		if (path === '/actor-runs/run1/dataset/items') return 'records';
		if (path.startsWith('/key-value-stores/runStore/records/')) return 'download';
		throw new Error(`Unexpected call: ${method} ${url}`);
	};
	const values: IDataObject = {
		operation: 'readBinary',
		binaryPropertyName: 'data',
		simplify: true,
		options: {},
		...params,
	};
	const ctx = {
		getInputData: () => Array.from({ length: extra.items ?? 1 }, () => ({ json: {} })),
		getNodeParameter: (name: string) => values[name],
		getNode: () => ({
			id: '1',
			name: 'Scan to Text',
			type: 'scanToText',
			typeVersion: 1,
			position: [0, 0],
			parameters: {},
		}),
		getCredentials: async () => ({ apiToken: TOKEN }),
		continueOnFail: () => extra.continueOnFail ?? false,
		getExecutionCancelSignal: () => extra.signal,
		helpers: {
			assertBinaryData: () => ({ fileName: 'my scan.pdf', mimeType: 'application/pdf', data: '' }),
			getBinaryDataBuffer: async () => extra.data ?? Buffer.from('%PDF'),
			prepareBinaryData: async (data: Buffer, fileName: string, mimeType: string) => ({
				data: data.toString('base64'),
				fileName,
				mimeType,
			}),
			httpRequestWithAuthentication: async (credential: string, request: IHttpRequestOptions) => {
				expect(credential).toBe('scanToTextApifyApi');
				const name = nameOf(request);
				calls.push({ name, request });
				return await (routes[name] ?? defaults[name])(request);
			},
		},
	} as unknown as IExecuteFunctions;
	return {
		calls,
		names: () => calls.map((c) => c.name),
		request: (name: string) => calls.find((c) => c.name === name)!.request,
		run: async () => (await new ScanToText().execute.call(ctx))[0],
	};
}

const httpError = (status: number) =>
	Object.assign(new Error(`Status ${status}`), { httpCode: String(status) });
const fail = (error: Error) => () => {
	throw error;
};
const url = { operation: 'readAddress', url: ' https://example.com/a.pdf ' };

beforeEach(() => {
	vi.useRealTimers();
});

describe('binary file', () => {
	it('uploads, reads and deletes the upload', async () => {
		const t = setup({});
		const [item] = await t.run();
		expect(t.names()).toEqual([
			'createStore',
			'upload',
			'keys',
			'start',
			'poll',
			'records',
			'deleteStore',
		]);
		expect(t.request('createStore').qs).toBeUndefined(); // no name: Apify removes it by itself
		expect(t.request('upload').url).toBe(`${API}/key-value-stores/upload1/records/my_scan.pdf`);
		expect(t.request('upload').headers).toEqual({ 'Content-Type': 'application/pdf' });
		expect(t.request('upload').body).toEqual(Buffer.from('%PDF'));
		expect(item.pairedItem).toEqual({ item: 0 });
		expect(item.binary).toBeUndefined();
		expect(item.json).toEqual({
			fileName: 'my scan.pdf',
			pageCount: 2,
			pagesRead: 2,
			text: 'Hello',
			tables: [{ page: 1, rows: [['a', 'b']] }],
			pages: [
				{ page: 1, method: 'ocr', confidence: 0.9, characters: 5 },
				{ page: 2, method: 'text layer', confidence: null, characters: 0 },
			],
			textFile: RECORD.textFile,
			excelFile: RECORD.excelFile,
			warning: null,
		});
		expect(Object.keys(item.json).length).toBeLessThanOrEqual(10); // n8n's rule for Simplify
	});

	it('gives the Actor the signed link and never the token', async () => {
		const t = setup({ options: { password: 'pw' } });
		await t.run();
		expect(t.request('start').body).toEqual({
			fileUrls: [{ url: `${API}/key-value-stores/upload1/records/my_scan.pdf?signature=abc` }],
			tables: true,
			forceOcr: false,
			maxFileMb: 200,
			password: 'pw',
		});
		expect(JSON.stringify(t.calls)).not.toContain(TOKEN);
	});

	it.each([
		`${API}/key-value-stores/upload1/records/my_scan.pdf?token=${TOKEN}`,
		`${API}/key-value-stores/upload1/records/my_scan.pdf?a=1&token=${TOKEN}`,
		'https://example.com/my_scan.pdf',
	])('refuses a link with a token or to another place: %s', async (recordPublicUrl) => {
		const t = setup(
			{},
			{ keys: () => ({ data: { items: [{ key: 'my_scan.pdf', recordPublicUrl }] } }) },
		);
		await expect(t.run()).rejects.toThrow('unexpected link');
		expect(t.names()).not.toContain('start');
		expect(t.names()).toContain('deleteStore');
	});

	it('waits until the upload is in the list', async () => {
		let n = 0;
		const link = `${API}/key-value-stores/upload1/records/my_scan.pdf?signature=abc`;
		const t = setup(
			{},
			{
				keys: () => ({
					data: { items: n++ ? [{ key: 'my_scan.pdf', recordPublicUrl: link }] : [] },
				}),
			},
		);
		await t.run();
		expect(n).toBe(2);
	});

	it.each(['upload', 'keys', 'start', 'poll', 'records'])(
		'deletes the upload when "%s" fails',
		async (step) => {
			const t = setup({}, { [step]: fail(httpError(403)) });
			await expect(t.run()).rejects.toThrow();
			expect(t.names().at(-1)).toBe('deleteStore');
			expect(t.names().includes('abort')).toBe(step === 'poll');
		},
	);

	it('keeps the result and warns when the upload cannot be deleted', async () => {
		const t = setup({}, { deleteStore: fail(httpError(403)) });
		const [item] = await t.run();
		expect(item.json.text).toBe('Hello');
		expect(item.json.warning).toContain('delete the key-value store upload1');
	});

	it('keeps the first error and adds a note when the upload cannot be deleted either', async () => {
		const t = setup(
			{},
			{
				records: () => [{ ...RECORD, status: 'failed', error: 'The file is empty' }],
				deleteStore: fail(httpError(403)),
			},
		);
		await expect(t.run()).rejects.toMatchObject({
			message: 'The file is empty',
			description: expect.stringContaining('upload1'),
		});
	});

	it('refuses an empty file without any call', async () => {
		const t = setup({}, {}, { data: Buffer.alloc(0) });
		await expect(t.run()).rejects.toThrow('The file is empty');
		expect(t.calls).toEqual([]);
	});

	it('makes names that Apify accepts', () => {
		expect(recordKey('Über uns/ scan (1).PDF')).toBe('_ber_uns__scan__1_.PDF');
		expect(recordKey('')).toBe('file');
		expect(recordKey('x'.repeat(300) + '.pdf')).toMatch(/^x{96}\.pdf$/);
	});
});

describe('file address', () => {
	it('starts the run with the options and touches no store', async () => {
		const t = setup({
			...url,
			simplify: false,
			options: {
				pages: '1-3',
				findTables: false,
				forceOcr: true,
				maxTotalChargeUsd: 0.05,
				timeoutMinutes: 2,
			},
		});
		const [item] = await t.run();
		expect(t.names()).toEqual(['start', 'poll', 'records']);
		expect(t.request('start').body).toEqual({
			fileUrls: [{ url: 'https://example.com/a.pdf' }],
			pages: '1-3',
			tables: false,
			forceOcr: true,
			maxFileMb: 200,
		});
		expect(t.request('start').qs).toEqual({
			timeout: 120,
			maxTotalChargeUsd: 0.05,
			forcePermissionLevel: 'LIMITED_PERMISSIONS',
		});
		expect(item.json).toEqual({ ...RECORD, runId: 'run1', warning: null });
	});

	it('sends no spending limit when none is set', async () => {
		const t = setup(url);
		await t.run();
		expect(t.request('start').qs).not.toHaveProperty('maxTotalChargeUsd');
	});

	it.each([
		[{ url: 'ftp://example.com/a.pdf' }, 'must start with http'],
		[{ url: 'https://api.apify.com/v2/x?token=apify_api_abc' }, 'contains an Apify API token'],
		[{ options: { maxTotalChargeUsd: 0 } }, 'spending limit must be more than 0'],
		[{ options: { timeoutMinutes: 0 } }, 'timeout must be more than 0'],
	])('refuses %j before any call', async (params, message) => {
		const t = setup({ ...url, ...params });
		await expect(t.run()).rejects.toThrow(message);
		expect(t.calls).toEqual([]);
	});

	it('attaches the result files', async () => {
		const t = setup({ ...url, options: { attachFiles: ['excel', 'text'] } });
		const [item] = await t.run();
		expect(item.binary?.excel.fileName).toBe('a.xlsx');
		expect(item.binary?.text.fileName).toBe('a.txt');
		expect(t.request('download').url).toBe(`${API}/key-value-stores/runStore/records/a-1.xlsx`);
	});

	it('still returns the text when a result file cannot be downloaded', async () => {
		const t = setup(
			{ ...url, options: { attachFiles: ['excel'] } },
			{ download: fail(httpError(404)) },
		);
		const [item] = await t.run();
		expect(item.json.text).toBe('Hello');
		expect(item.json.warning).toContain('excel file could not be downloaded');
	});

	it('warns about a partly read file', async () => {
		const t = setup(url, {
			records: () => [{ ...RECORD, status: 'partly read: spending limit reached', textCut: true }],
		});
		const [item] = await t.run();
		expect(item.json.warning).toContain('partly read: spending limit reached');
		expect(item.json.warning).toContain('this is cut: text');
	});
});

describe('problems', () => {
	it('gives the reason of the Actor when the file failed', async () => {
		const t = setup(url, {
			poll: () => ({ data: { id: 'run1', status: 'FAILED', statusMessage: '0 files read' } }),
			records: () => [{ status: 'failed', error: 'The server answered 404. Is the file public?' }],
		});
		await expect(t.run()).rejects.toThrow('The server answered 404. Is the file public?');
	});

	it('gives the status of the run when there is no record', async () => {
		const t = setup(url, {
			poll: () => ({ data: { id: 'run1', status: 'FAILED', statusMessage: 'Out of memory' } }),
			records: () => [],
		});
		await expect(t.run()).rejects.toThrow('ended with status FAILED: Out of memory');
	});

	it('explains a spending limit that is too low', async () => {
		const t = setup(url, { records: () => [] });
		await expect(t.run()).rejects.toThrow('spending limit is too low');
	});

	it('polls until the run ends, also through short network problems', async () => {
		let n = 0;
		const t = setup(url, {
			poll: () => {
				n++;
				if (n === 2) throw new Error('socket hang up');
				if (n === 3) throw httpError(502);
				return { data: { id: 'run1', status: n < 5 ? 'RUNNING' : 'SUCCEEDED' } };
			},
		});
		await t.run();
		expect(n).toBe(5);
		expect(t.names()).not.toContain('abort');
	});

	it('never starts a run twice after a network problem, but does after 429', async () => {
		const broken = setup(url, { start: fail(new Error('socket hang up')) });
		await expect(broken.run()).rejects.toThrow();
		expect(broken.names()).toEqual(['start']);

		let n = 0;
		const busy = setup(url, {
			start: () => {
				if (!n++) throw httpError(429);
				return { data: { id: 'run1', status: 'READY' } };
			},
		});
		await busy.run();
		expect(n).toBe(2);
	});

	const slow = (records: Handler) => {
		vi.useFakeTimers({ toFake: ['Date'] });
		return setup(
			{ options: { timeoutMinutes: 1 } },
			{
				poll: () => {
					vi.setSystemTime(Date.now() + 15_000);
					return { data: { id: 'run1', status: 'RUNNING', defaultKeyValueStoreId: 'runStore' } };
				},
				records,
			},
		);
	};

	it('stops the run at the timeout and deletes the upload', async () => {
		const t = slow(() => []);
		await expect(t.run()).rejects.toThrow('not finished within 1 minutes');
		expect(t.names().filter((n) => n === 'poll')).toHaveLength(4);
		expect(t.names().slice(-3)).toEqual(['abort', 'records', 'deleteStore']);
	});

	it('returns a file that was finished just before the timeout', async () => {
		const [item] = await slow(() => [structuredClone(RECORD)]).run();
		expect(item.json.text).toBe('Hello');
	});

	it('stops the run and deletes the upload when the workflow is cancelled', async () => {
		const abort = new AbortController();
		const t = setup(
			{},
			{
				poll: () => {
					abort.abort();
					throw new Error('canceled');
				},
			},
			{ signal: abort.signal, continueOnFail: true, items: 2 },
		);
		await expect(t.run()).rejects.toThrow();
		expect(t.names().slice(-3)).toEqual(['poll', 'abort', 'deleteStore']);
		expect(t.request('poll').abortSignal).toBe(abort.signal);
		expect(t.request('abort').abortSignal).toBeUndefined();
		expect(t.request('deleteStore').abortSignal).toBeUndefined();
	});

	it('still learns the run and stops it when the cancel comes during the start', async () => {
		const abort = new AbortController();
		const t = setup(
			url,
			{
				start: () => {
					abort.abort();
					return { data: { id: 'run1', status: 'READY' } };
				},
			},
			{ signal: abort.signal },
		);
		await expect(t.run()).rejects.toThrow('cancelled');
		expect(t.request('start').abortSignal).toBeUndefined();
		expect(t.names()).toEqual(['start', 'abort']);
	});

	it('goes on with the next item when "continue on fail" is on', async () => {
		let n = 0;
		const t = setup(
			url,
			{
				records: () => [n++ ? structuredClone(RECORD) : { status: 'failed', error: 'Bad file' }],
			},
			{ continueOnFail: true, items: 2 },
		);
		const items = await t.run();
		expect(items[0]).toEqual({
			json: { error: 'Bad file. Apify run run1' },
			pairedItem: { item: 0 },
		});
		expect(items[1].json.text).toBe('Hello');
		expect(items[1].pairedItem).toEqual({ item: 1 });
	});
});
