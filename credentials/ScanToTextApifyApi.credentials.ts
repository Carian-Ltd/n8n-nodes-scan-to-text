import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

// The name is not "apifyApi", because Apify's own n8n node already uses that name.
export class ScanToTextApifyApi implements ICredentialType {
	name = 'scanToTextApifyApi';

	displayName = 'Scan to Text (Apify Token) API';

	icon: Icon = {
		light: 'file:../nodes/ScanToText/scanToText.svg',
		dark: 'file:../nodes/ScanToText/scanToText.dark.svg',
	};

	documentationUrl =
		'https://github.com/Carian-Ltd/n8n-nodes-scan-to-text?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Apify API Token',
			name: 'apiToken',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'You find it in Apify Console under Settings > API & Integrations. Apify charges this account for the pages you read.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiToken}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.apify.com/v2',
			url: '/users/me',
		},
	};
}
