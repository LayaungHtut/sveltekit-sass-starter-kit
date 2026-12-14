/** "Avery Chen" → "AC", "sam" → "S". */
export function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return '?';
	const first = parts[0][0] ?? '';
	const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '';
	return (first + last).toUpperCase();
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
	['year', 365 * 24 * 3600],
	['month', 30 * 24 * 3600],
	['week', 7 * 24 * 3600],
	['day', 24 * 3600],
	['hour', 3600],
	['minute', 60]
];

const relativeFormatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "3 hours ago", "in 2 days", "just now". */
export function formatRelative(date: Date | string, now: Date = new Date()): string {
	const value = typeof date === 'string' ? new Date(date) : date;
	const seconds = Math.round((value.getTime() - now.getTime()) / 1000);
	const absolute = Math.abs(seconds);
	if (absolute < 45) return 'just now';
	for (const [unit, size] of UNITS) {
		if (absolute >= size || unit === 'minute') {
			return relativeFormatter.format(Math.round(seconds / size), unit);
		}
	}
	return 'just now';
}

const dateFormatter = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
const dateTimeFormatter = new Intl.DateTimeFormat('en', {
	dateStyle: 'medium',
	timeStyle: 'short',
	timeZone: 'UTC'
});

export function formatDate(date: Date | string): string {
	return dateFormatter.format(typeof date === 'string' ? new Date(date) : date);
}

/** Absolute timestamp in UTC, so server-rendered and hydrated output always match. */
export function formatDateTime(date: Date | string): string {
	return `${dateTimeFormatter.format(typeof date === 'string' ? new Date(date) : date)} UTC`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
	return `${count} ${count === 1 ? singular : plural}`;
}

/** Short, human description of a user agent string for the sessions list. */
export function describeUserAgent(userAgent: string | null): string {
	if (!userAgent) return 'Unknown device';
	const browser = /Edg\//.test(userAgent)
		? 'Edge'
		: /Firefox\//.test(userAgent)
			? 'Firefox'
			: /Chrome\//.test(userAgent)
				? 'Chrome'
				: /Safari\//.test(userAgent)
					? 'Safari'
					: /curl|node|undici|python|go-http/i.test(userAgent)
						? 'API client'
						: 'Browser';
	const os = /Windows/.test(userAgent)
		? 'Windows'
		: /Mac OS X|Macintosh/.test(userAgent)
			? 'macOS'
			: /Android/.test(userAgent)
				? 'Android'
				: /iPhone|iPad|iOS/.test(userAgent)
					? 'iOS'
					: /Linux/.test(userAgent)
						? 'Linux'
						: null;
	return os ? `${browser} on ${os}` : browser;
}
