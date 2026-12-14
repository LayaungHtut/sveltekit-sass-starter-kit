import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { redact, REDACTED, redactPath } from '$lib/server/redact';
import { createLocalStorage, isValidStorageKey, sniffImageType } from '$lib/server/storage';
import { formatRelative, initials, describeUserAgent } from '$lib/utils/format';
import { pageOffset, pageWindow, paginated } from '$lib/utils/pagination';
import { buildQuery } from '$lib/utils/query';
import { safeRedirectPath } from '$lib/utils/safe-redirect';
import { slugify } from '$lib/utils/slug';

describe('safeRedirectPath (open redirect protection)', () => {
	it('keeps same-origin paths', () => {
		expect(safeRedirectPath('/app/acme/projects?page=2')).toBe('/app/acme/projects?page=2');
	});

	it('rejects external and protocol-relative targets', () => {
		for (const target of [
			'https://evil.example',
			'//evil.example',
			'/\\evil.example',
			'javascript:alert(1)',
			'',
			null
		]) {
			expect(safeRedirectPath(target)).toBe('/app');
		}
	});
});

describe('redact', () => {
	it('removes secrets by key name, recursively', () => {
		expect(
			redact({
				email: 'a@b.c',
				password: 'x',
				nested: { apiKey: 'k', token: 't', keyPrefix: 'sfk_1' }
			})
		).toEqual({
			email: 'a@b.c',
			password: REDACTED,
			nested: { apiKey: REDACTED, token: REDACTED, keyPrefix: 'sfk_1' }
		});
	});

	it('serializes errors and dates safely', () => {
		expect(redact({ at: new Date(0), error: new Error('boom') })).toEqual({
			at: '1970-01-01T00:00:00.000Z',
			error: { name: 'Error', message: 'boom' }
		});
	});
});

describe('pagination', () => {
	it('computes offsets and clamps page size', () => {
		expect(pageOffset(3, 20)).toEqual({ limit: 20, offset: 40 });
		expect(pageOffset(0, 1000)).toEqual({ limit: 100, offset: 0 });
		expect(paginated([], 0, 1, 20).pageCount).toBe(1);
		expect(paginated([], 41, 1, 20).pageCount).toBe(3);
	});

	it('builds a compact page window with gaps', () => {
		expect(pageWindow(7, 20)).toEqual([1, null, 6, 7, 8, null, 20]);
		expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
	});
});

describe('small helpers', () => {
	it('slugifies names', () => {
		expect(slugify('Acme Corp. — Europe')).toBe('acme-corp-europe');
		expect(slugify('Café Noël')).toBe('cafe-noel');
	});

	it('builds query strings without defaults or empties', () => {
		expect(
			buildQuery({ q: 'api', page: 1, status: 'active', empty: '' }, { page: 1, status: 'active' })
		).toBe('q=api');
	});

	it('formats names and times', () => {
		expect(initials('Avery Chen')).toBe('AC');
		expect(initials('sam')).toBe('S');
		const now = new Date('2026-01-01T12:00:00Z');
		expect(formatRelative(new Date('2026-01-01T09:00:00Z'), now)).toBe('3 hours ago');
		expect(formatRelative(now, now)).toBe('just now');
		expect(describeUserAgent('Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36')).toBe(
			'Chrome on Windows'
		);
	});
});

describe('storage', () => {
	it('detects images from magic bytes, not names or MIME types', () => {
		const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
		const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
		expect(sniffImageType(png)).toBe('image/png');
		expect(sniffImageType(svg)).toBeNull();
	});

	it('only accepts well-formed keys (no path traversal)', () => {
		expect(isValidStorageKey('avatars/0b7e1c2a-1111-2222-3333-444455556666.png')).toBe(true);
		for (const key of [
			'../secrets.png',
			'avatars/../../x.png',
			'/etc/passwd',
			'avatars/x.svg',
			'avatars\\x.png'
		]) {
			expect(isValidStorageKey(key)).toBe(false);
		}
	});

	it('stores, reads and deletes files on disk', async () => {
		const dir = await mkdtemp(join(tmpdir(), 'saasforge-storage-'));
		try {
			const storage = createLocalStorage(dir);
			const data = new Uint8Array([1, 2, 3]);
			await storage.put('avatars/abc.png', data, 'image/png');
			expect(await storage.get('avatars/abc.png')).toEqual({ data, contentType: 'image/png' });
			await storage.delete('avatars/abc.png');
			expect(await storage.get('avatars/abc.png')).toBeNull();
			await expect(storage.put('../escape.png', data, 'image/png')).rejects.toThrow();
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});

describe('redactPath', () => {
	it('removes tokens from URLs before they are logged', () => {
		expect(redactPath('/reset-password/PW1sSumgXWlHybQrwzRNOs08c0M8_vZlfdvEPZS-HY0')).toBe(
			'/reset-password/[REDACTED]'
		);
		expect(redactPath('/app/acme/projects/0b7e1c2a-1111-2222-3333-444455556666')).toBe(
			'/app/acme/projects/0b7e1c2a-1111-2222-3333-444455556666'
		);
	});
});
