/** Public URL for a stored file key (served by src/routes/media/[...key]/+server.ts). */
export function mediaUrl(key: string | null | undefined): string | null {
	return key ? `/media/${key}` : null;
}
