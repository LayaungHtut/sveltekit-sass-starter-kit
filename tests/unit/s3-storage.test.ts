import { describe, expect, it } from 'vitest';
import {
	buildS3ObjectUrl,
	createS3Storage,
	signS3Request,
	type S3StorageConfig
} from '$lib/server/storage/s3';

const baseConfig: S3StorageConfig = {
	bucket: 'my-bucket',
	region: 'us-east-1',
	accessKeyId: 'AKIAEXAMPLE',
	secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'
};

describe('S3 storage driver', () => {
	it('builds virtual-hosted AWS URLs and path-style custom endpoint URLs', () => {
		expect(buildS3ObjectUrl(baseConfig, 'avatars/123.png').toString()).toBe(
			'https://my-bucket.s3.us-east-1.amazonaws.com/avatars/123.png'
		);

		expect(
			buildS3ObjectUrl(
				{
					...baseConfig,
					endpoint: 'https://r2.example.com',
					prefix: 'prod/'
				},
				'avatars/123.png'
			).toString()
		).toBe('https://r2.example.com/my-bucket/prod/avatars/123.png');
	});

	it('produces deterministic AWS SigV4 authorization headers', () => {
		const url = buildS3ObjectUrl(baseConfig, 'avatars/abc.webp');
		const headers = signS3Request({
			method: 'PUT',
			url,
			region: baseConfig.region,
			accessKeyId: baseConfig.accessKeyId,
			secretAccessKey: baseConfig.secretAccessKey,
			body: new TextEncoder().encode('hello'),
			contentType: 'image/webp',
			date: new Date('2026-09-26T12:00:00.000Z')
		});

		expect(headers['x-amz-date']).toBe('20260926T120000Z');
		expect(headers.authorization).toMatch(
			/^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE\/20260926\/us-east-1\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[a-f0-9]{64}$/
		);
	});

	it('puts, gets, handles 404, deletes, and rejects invalid keys', async () => {
		const store = new Map<string, { body: Uint8Array; contentType: string }>();

		const mockFetch: typeof fetch = async (input, init) => {
			const url = input.toString();
			const method = init?.method ?? 'GET';
			const headers = new Headers(init?.headers);
			expect(headers.get('authorization')).toMatch(/^AWS4-HMAC-SHA256 /);

			if (method === 'PUT') {
				const body =
					init?.body instanceof Uint8Array
						? init.body
						: new Uint8Array(await new Response(init?.body).arrayBuffer());
				store.set(url, {
					body,
					contentType: headers.get('content-type') ?? 'application/octet-stream'
				});
				return new Response(null, { status: 200 });
			}
			if (method === 'GET') {
				const item = store.get(url);
				if (!item) return new Response(null, { status: 404 });
				return new Response(Buffer.from(item.body), {
					status: 200,
					headers: { 'content-type': item.contentType }
				});
			}
			if (method === 'DELETE') {
				store.delete(url);
				return new Response(null, { status: 204 });
			}
			return new Response(null, { status: 405 });
		};

		const s3 = createS3Storage(baseConfig, { fetchImpl: mockFetch });
		const payload = new Uint8Array([1, 2, 3, 4]);

		await s3.put('avatars/user-1.png', payload, 'image/png');
		const fetched = await s3.get('avatars/user-1.png');
		expect(fetched?.contentType).toBe('image/png');
		expect(Array.from(fetched?.data ?? [])).toEqual([1, 2, 3, 4]);

		await s3.delete('avatars/user-1.png');
		expect(await s3.get('avatars/user-1.png')).toBeNull();

		await expect(s3.put('../evil.png', payload, 'image/png')).rejects.toThrow(
			/Invalid storage key/
		);
		expect(await s3.get('../evil.png')).toBeNull();
	});
});
