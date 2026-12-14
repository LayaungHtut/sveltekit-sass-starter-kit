import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

/**
 * File storage abstraction (used for avatars).
 *
 * `local` stores files on disk — fine for development and single-server deployments with a
 * persistent volume. For serverless or multi-instance hosting implement `StorageProvider` for
 * an object store (S3, R2, GCS…); see docs/customization.md#storage.
 */
export interface StoredFile {
	data: Uint8Array;
	contentType: string;
}

export interface StorageProvider {
	readonly name: string;
	put(key: string, data: Uint8Array, contentType: string): Promise<void>;
	get(key: string): Promise<StoredFile | null>;
	delete(key: string): Promise<void>;
}

/** Keys look like `avatars/<uuid>.webp`. Anything else is rejected (prevents path traversal). */
const KEY_PATTERN = /^[a-z0-9-]+\/[a-z0-9-]+\.(png|jpg|webp|gif)$/;

const CONTENT_TYPES: Record<string, string> = {
	png: 'image/png',
	jpg: 'image/jpeg',
	webp: 'image/webp',
	gif: 'image/gif'
};

export function isValidStorageKey(key: string): boolean {
	return KEY_PATTERN.test(key);
}

export function createLocalStorage(directory: string): StorageProvider {
	const root = resolve(directory);

	const pathFor = (key: string) => {
		if (!isValidStorageKey(key)) throw new Error(`Invalid storage key: ${key}`);
		const path = resolve(root, key);
		if (!path.startsWith(root + sep)) throw new Error(`Invalid storage key: ${key}`);
		return path;
	};

	return {
		name: 'local',
		async put(key, data) {
			const path = pathFor(key);
			await mkdir(dirname(path), { recursive: true });
			await writeFile(path, data);
		},
		async get(key) {
			if (!isValidStorageKey(key)) return null;
			try {
				const data = await readFile(pathFor(key));
				const extension = key.split('.').pop() ?? '';
				return {
					data: new Uint8Array(data),
					contentType: CONTENT_TYPES[extension] ?? 'application/octet-stream'
				};
			} catch {
				return null;
			}
		},
		async delete(key) {
			if (!isValidStorageKey(key)) return;
			await rm(pathFor(key), { force: true });
		}
	};
}

export const IMAGE_TYPES = {
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/webp': 'webp',
	'image/gif': 'gif'
} as const;

export type ImageContentType = keyof typeof IMAGE_TYPES;

/**
 * Detects the image type from the file's magic bytes. The browser-supplied MIME type and file
 * name are never trusted. SVG is deliberately unsupported (it can carry scripts).
 */
export function sniffImageType(bytes: Uint8Array): ImageContentType | null {
	const startsWith = (signature: number[], offset = 0) =>
		signature.every((byte, index) => bytes[offset + index] === byte);

	if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
	if (startsWith([0xff, 0xd8, 0xff])) return 'image/jpeg';
	if (startsWith([0x47, 0x49, 0x46, 0x38])) return 'image/gif';
	if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8))
		return 'image/webp';
	return null;
}
