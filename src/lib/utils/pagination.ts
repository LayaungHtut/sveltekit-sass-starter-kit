export interface Paginated<T> {
	items: T[];
	page: number;
	pageSize: number;
	total: number;
	pageCount: number;
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export function pageOffset(page: number, pageSize: number): { limit: number; offset: number } {
	const safePage = Math.max(1, Math.floor(page));
	const safeSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(pageSize)));
	return { limit: safeSize, offset: (safePage - 1) * safeSize };
}

export function paginated<T>(
	items: T[],
	total: number,
	page: number,
	pageSize: number
): Paginated<T> {
	return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

/**
 * Page numbers to show in a pager, with `null` marking a gap:
 * pageWindow(7, 20) → [1, null, 6, 7, 8, null, 20]
 */
export function pageWindow(current: number, pageCount: number, radius = 1): (number | null)[] {
	const pages = new Set<number>([1, pageCount]);
	for (let page = current - radius; page <= current + radius; page++) {
		if (page >= 1 && page <= pageCount) pages.add(page);
	}
	const sorted = [...pages].sort((a, b) => a - b);
	const result: (number | null)[] = [];
	for (const [index, page] of sorted.entries()) {
		if (index > 0 && page - sorted[index - 1] > 1) result.push(null);
		result.push(page);
	}
	return result;
}
