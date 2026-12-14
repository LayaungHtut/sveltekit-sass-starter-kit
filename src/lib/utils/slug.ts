/** "Acme Corp." → "acme-corp". Shared by the server and the live slug preview in forms. */
export function slugify(value: string, maxLength = 48): string {
	return value
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, maxLength)
		.replace(/-+$/g, '');
}
