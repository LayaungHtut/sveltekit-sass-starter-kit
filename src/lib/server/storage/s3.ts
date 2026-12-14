import { createHash, createHmac } from 'node:crypto';
import { isValidStorageKey, type StorageProvider, type StoredFile } from './index';

export interface S3StorageConfig {
	bucket: string;
	region: string;
	accessKeyId: string;
	secretAccessKey: string;
	/** Custom endpoint for R2, MinIO, Backblaze B2, etc. Defaults to AWS S3 for `region`. */
	endpoint?: string | null;
	/** Use `endpoint/bucket/key` instead of `bucket.endpoint/key`. Defaults to true when `endpoint` is set. */
	forcePathStyle?: boolean;
	/** Optional prefix prepended to every object key (e.g. `uploads`). */
	prefix?: string | null;
}

export interface S3StorageOptions {
	fetchImpl?: typeof fetch;
	now?: () => Date;
}

function sha256Hex(data: Uint8Array | string): string {
	return createHash('sha256').update(data).digest('hex');
}

function hmac(key: Uint8Array | string, data: string): Buffer {
	return createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986(value: string): string {
	return encodeURIComponent(value).replace(
		/[!'()*]/g,
		(c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
	);
}

function canonicalUri(pathname: string): string {
	return pathname
		.split('/')
		.map((segment) => encodeRfc3986(decodeURIComponent(segment)))
		.join('/');
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
	const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
	return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

export function buildS3ObjectUrl(config: S3StorageConfig, key: string): URL {
	const cleanPrefix = config.prefix?.replace(/^\/+|\/+$/g, '') ?? '';
	const objectKey = cleanPrefix ? `${cleanPrefix}/${key}` : key;
	const usePathStyle = config.forcePathStyle ?? Boolean(config.endpoint);

	if (config.endpoint) {
		const base = new URL(config.endpoint.replace(/\/+$/, ''));
		if (usePathStyle) {
			const basePath = base.pathname.replace(/\/+$/, '');
			base.pathname = `${basePath}/${config.bucket}/${objectKey}`;
			return base;
		}
		base.hostname = `${config.bucket}.${base.hostname}`;
		base.pathname = `/${objectKey}`;
		return base;
	}

	if (usePathStyle) {
		return new URL(`https://s3.${config.region}.amazonaws.com/${config.bucket}/${objectKey}`);
	}
	return new URL(`https://${config.bucket}.s3.${config.region}.amazonaws.com/${objectKey}`);
}

/**
 * Signs an S3 HTTP request using AWS Signature Version 4 (AWS4-HMAC-SHA256).
 */
export function signS3Request(params: {
	method: 'GET' | 'PUT' | 'DELETE';
	url: URL;
	region: string;
	accessKeyId: string;
	secretAccessKey: string;
	body?: Uint8Array;
	contentType?: string;
	date?: Date;
}): Record<string, string> {
	const { amzDate, dateStamp } = formatAmzDate(params.date ?? new Date());
	const payloadHash = sha256Hex(params.body ?? new Uint8Array());

	const headers: Record<string, string> = {
		host: params.url.host,
		'x-amz-content-sha256': payloadHash,
		'x-amz-date': amzDate
	};
	if (params.contentType) {
		headers['content-type'] = params.contentType;
	}

	const sortedKeys = Object.keys(headers).sort();
	const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k].trim()}\n`).join('');
	const signedHeaders = sortedKeys.join(';');

	const queryEntries = [...params.url.searchParams.entries()].sort(([a], [b]) =>
		a.localeCompare(b)
	);
	const canonicalQuery = queryEntries
		.map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
		.join('&');

	const canonicalRequest = [
		params.method,
		canonicalUri(params.url.pathname),
		canonicalQuery,
		canonicalHeaders,
		signedHeaders,
		payloadHash
	].join('\n');

	const credentialScope = `${dateStamp}/${params.region}/s3/aws4_request`;
	const stringToSign = [
		'AWS4-HMAC-SHA256',
		amzDate,
		credentialScope,
		sha256Hex(canonicalRequest)
	].join('\n');

	const kDate = hmac(`AWS4${params.secretAccessKey}`, dateStamp);
	const kRegion = hmac(kDate, params.region);
	const kService = hmac(kRegion, 's3');
	const kSigning = hmac(kService, 'aws4_request');
	const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

	headers.authorization =
		`AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, ` +
		`SignedHeaders=${signedHeaders}, Signature=${signature}`;

	return headers;
}

/**
 * S3-compatible object storage driver (AWS S3, Cloudflare R2, MinIO, Backblaze B2, GCS S3).
 * Uses plain HTTP + AWS SigV4 with zero external SDK dependencies.
 */
export function createS3Storage(
	config: S3StorageConfig,
	options: S3StorageOptions = {}
): StorageProvider {
	const fetchImpl = options.fetchImpl ?? fetch;
	const now = options.now ?? (() => new Date());

	return {
		name: 's3',

		async put(key: string, data: Uint8Array, contentType: string): Promise<void> {
			if (!isValidStorageKey(key)) throw new Error(`Invalid storage key: ${key}`);
			const url = buildS3ObjectUrl(config, key);
			const headers = signS3Request({
				method: 'PUT',
				url,
				region: config.region,
				accessKeyId: config.accessKeyId,
				secretAccessKey: config.secretAccessKey,
				body: data,
				contentType,
				date: now()
			});

			const response = await fetchImpl(url, {
				method: 'PUT',
				headers,
				body: Buffer.from(data)
			});
			if (!response.ok) {
				const text = await response.text().catch(() => '');
				throw new Error(`S3 PUT failed (${response.status}): ${text.slice(0, 200)}`);
			}
		},

		async get(key: string): Promise<StoredFile | null> {
			if (!isValidStorageKey(key)) return null;
			const url = buildS3ObjectUrl(config, key);
			const headers = signS3Request({
				method: 'GET',
				url,
				region: config.region,
				accessKeyId: config.accessKeyId,
				secretAccessKey: config.secretAccessKey,
				date: now()
			});

			const response = await fetchImpl(url, { method: 'GET', headers });
			if (response.status === 404) return null;
			if (!response.ok) {
				const text = await response.text().catch(() => '');
				throw new Error(`S3 GET failed (${response.status}): ${text.slice(0, 200)}`);
			}

			const buffer = await response.arrayBuffer();
			return {
				data: new Uint8Array(buffer),
				contentType: response.headers.get('content-type') ?? 'application/octet-stream'
			};
		},

		async delete(key: string): Promise<void> {
			if (!isValidStorageKey(key)) return;
			const url = buildS3ObjectUrl(config, key);
			const headers = signS3Request({
				method: 'DELETE',
				url,
				region: config.region,
				accessKeyId: config.accessKeyId,
				secretAccessKey: config.secretAccessKey,
				date: now()
			});

			const response = await fetchImpl(url, { method: 'DELETE', headers });
			if (response.status === 404) return;
			if (!response.ok) {
				const text = await response.text().catch(() => '');
				throw new Error(`S3 DELETE failed (${response.status}): ${text.slice(0, 200)}`);
			}
		}
	};
}
