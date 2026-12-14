/**
 * Builds the distribution archive: release/<name>-v<version>.zip plus a SHA-256 checksum.
 * Usage: npm run release
 *
 * Only source, documentation and setup files are included. Local data, secrets, dependencies,
 * build output, test artifacts, editor/AI-assistant folders and seller-only documents are
 * excluded, and every file is scanned so a stray .env, database or credential can never ship.
 *
 * Reproducible: entries are sorted and every timestamp is the release date from CHANGELOG.md
 * (or SOURCE_DATE_EPOCH), so the same sources produce a byte-identical archive with the same
 * checksum on any machine and time zone (for a given Node.js version, which bundles zlib).
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { runScript } from './lib/context';

/** Paths (relative, forward slashes) that are never packaged. */
const EXCLUDE = [
	/^node_modules\//,
	/^\.git\//,
	/^\.data\//,
	/^\.svelte-kit\//,
	/^build\//,
	/^release\//,
	/^test-results\//,
	/^playwright-report\//,
	/^\.claude\//,
	/^\.cursor\//,
	/^\.gemini\//,
	/^\.opencode\//,
	/^\.github\/(agents|skills)\//,
	/^GEMINI\.md$/,
	/^AGENTS\.md$/,
	/^\.vscode\/mcp\.json$/,
	// Seller-only documents: business decisions, positioning and internal build history.
	/^COMMERCIALIZATION\.md$/,
	/^COMMERCIAL_GAP_ANALYSIS\.md$/,
	/^POSITIONING\.md$/,
	/^LICENSE_OPTIONS\.md$/,
	/^REPOSITORY_STRATEGY\.md$/,
	/^YOUTHS_BRANDING_MIGRATION\.md$/,
	/^FINAL_AUDIT\.md$/,
	/^FINAL_COMMERCIAL_READINESS\.md$/,
	/^IMPLEMENTATION_PLAN\.md$/,
	/(^|\/)\.env$/,
	/(^|\/)\.env\.(?!example$)[^/]+$/,
	/\.log$/,
	/\.tmp\.[a-z]+$/,
	/(^|\/)\.DS_Store$/,
	/(^|\/)Thumbs\.db$/,
	/\.lock$/
];

/** Files that must be present in every release. */
const REQUIRED = [
	'package.json',
	'package-lock.json',
	'.env.example',
	'README.md',
	'LICENSE',
	'CHANGELOG.md',
	'VERSIONING.md',
	'THIRD_PARTY_LICENSES.md',
	'SECURITY_AUDIT.md',
	'BILLING.md',
	'Dockerfile',
	'docs/getting-started.md',
	'drizzle/meta/_journal.json',
	'scripts/release.ts',
	'src/hooks.server.ts'
];

/** Content that must never appear in a packaged file (real-looking credentials). */
const FORBIDDEN_CONTENT = [
	/\b[sr]k_(live|test)_[0-9A-Za-z]{20,}/, // Stripe secret / restricted keys
	/\bwhsec_[0-9A-Za-z+/]{24,}/, // Stripe webhook signing secrets
	/\bre_[0-9A-Za-z]{8}_[0-9A-Za-z]{16,}/, // Resend API keys
	/\bsfk_[A-Za-z0-9_-]{43}\b/, // SaaSForge API keys (e.g. printed by the seed script)
	/\bAKIA[0-9A-Z]{16}\b/, // AWS access key ids
	/\bgh[pousr]_[A-Za-z0-9]{36}\b/, // GitHub tokens
	/-----BEGIN [A-Z ]*PRIVATE KEY-----/
];

/** Timestamp for every entry: SOURCE_DATE_EPOCH, or the version's date in CHANGELOG.md. */
function releaseDate(version: string): Date {
	if (process.env.SOURCE_DATE_EPOCH) return new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000);
	const changelog = readFileSync('CHANGELOG.md', 'utf8');
	const escaped = version.replaceAll('.', '\\.');
	const match = new RegExp(`^## \\[${escaped}\\] — (\\d{4}-\\d{2}-\\d{2})`, 'm').exec(changelog);
	if (!match) {
		throw new Error(
			`CHANGELOG.md has no "## [${version}] — YYYY-MM-DD" heading. Add the release entry first.`
		);
	}
	return new Date(`${match[1]}T00:00:00Z`);
}

function collect(dir: string, root: string, out: string[]) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		const rel = relative(root, full).split(sep).join('/');
		if (EXCLUDE.some((pattern) => pattern.test(entry.isDirectory() ? `${rel}/` : rel))) continue;
		if (entry.isDirectory()) collect(full, root, out);
		else if (entry.isFile()) out.push(rel);
	}
}

/** Minimal ZIP writer (deflate, no dependencies). */
function zip(entries: { name: string; data: Buffer; mtime: Date }[]): Buffer {
	const chunks: Buffer[] = [];
	const central: Buffer[] = [];
	let offset = 0;
	for (const entry of entries) {
		const name = Buffer.from(entry.name, 'utf8');
		const compressed = deflateRawSync(entry.data, { level: 9 });
		const crc = crc32(entry.data);
		// UTC, so the archive does not depend on the machine's time zone.
		const d = entry.mtime;
		const time =
			(d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2);
		const date = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();

		const local = Buffer.alloc(30);
		local.writeUInt32LE(0x04034b50, 0);
		local.writeUInt16LE(20, 4);
		local.writeUInt16LE(0x0800, 6); // UTF-8 names
		local.writeUInt16LE(8, 8); // deflate
		local.writeUInt16LE(time, 10);
		local.writeUInt16LE(date, 12);
		local.writeUInt32LE(crc, 14);
		local.writeUInt32LE(compressed.length, 18);
		local.writeUInt32LE(entry.data.length, 22);
		local.writeUInt16LE(name.length, 26);
		chunks.push(local, name, compressed);

		const header = Buffer.alloc(46);
		header.writeUInt32LE(0x02014b50, 0);
		header.writeUInt16LE(20, 4);
		header.writeUInt16LE(20, 6);
		header.writeUInt16LE(0x0800, 8);
		header.writeUInt16LE(8, 10);
		header.writeUInt16LE(time, 12);
		header.writeUInt16LE(date, 14);
		header.writeUInt32LE(crc, 16);
		header.writeUInt32LE(compressed.length, 20);
		header.writeUInt32LE(entry.data.length, 24);
		header.writeUInt16LE(name.length, 28);
		header.writeUInt32LE(offset, 42);
		central.push(header, name);
		offset += local.length + name.length + compressed.length;
	}
	const centralBuffer = Buffer.concat(central);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(entries.length, 8);
	end.writeUInt16LE(entries.length, 10);
	end.writeUInt32LE(centralBuffer.length, 12);
	end.writeUInt32LE(offset, 16);
	return Buffer.concat([...chunks, centralBuffer, end]);
}

const TEXT_EXTENSIONS =
	/\.(ts|js|mjs|cjs|svelte|css|html|json|md|sql|yml|yaml|txt|svg|example|npmrc|gitignore|dockerignore|prettierignore)$/;
const TEXT_NAMES = new Set(['Dockerfile', 'LICENSE']);

/** Normalizes line endings of text files so Windows and Unix checkouts package identically. */
function normalizeText(file: string, data: Buffer): Buffer {
	const name = file.split('/').pop() ?? file;
	if (!TEXT_EXTENSIONS.test(file) && !TEXT_NAMES.has(name)) return data;
	return Buffer.from(data.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
}

await runScript('Release', async () => {
	const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { name: string; version: string };
	const base = `${pkg.name}-v${pkg.version}`;

	const files: string[] = [];
	collect(process.cwd(), process.cwd(), files);
	files.sort();

	const missing = REQUIRED.filter((file) => !files.includes(file));
	if (missing.length > 0)
		throw new Error(`Required files missing from the release: ${missing.join(', ')}`);

	for (const file of files) {
		if (statSync(file).size > 5 * 1024 * 1024) throw new Error(`Unexpectedly large file: ${file}`);
		const text = readFileSync(file, 'latin1');
		const hit = FORBIDDEN_CONTENT.find((pattern) => pattern.test(text));
		if (hit) throw new Error(`Refusing to package ${file}: it matches ${hit}`);
	}

	const mtime = releaseDate(pkg.version);
	const entries = files.map((file) => ({
		name: `${base}/${file}`,
		data: normalizeText(file, readFileSync(file)),
		mtime
	}));
	const archive = zip(entries);

	mkdirSync('release', { recursive: true });
	const zipPath = `release/${base}.zip`;
	writeFileSync(zipPath, archive);
	const checksum = createHash('sha256').update(archive).digest('hex');
	writeFileSync(`${zipPath}.sha256`, `${checksum}  ${base}.zip\n`);
	writeFileSync(`release/${base}.files.txt`, `${files.join('\n')}\n`);

	console.log(`✔ ${zipPath} (${files.length} files, ${(archive.length / 1024).toFixed(0)} KB)`);
	console.log(`  sha256 ${checksum}`);
	console.log(`  file list: release/${base}.files.txt`);
});
