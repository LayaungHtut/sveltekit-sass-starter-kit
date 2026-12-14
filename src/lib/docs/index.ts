import { Marked, type Tokens } from 'marked';

/**
 * The /docs pages are generated from the Markdown files in the repository's `docs/` folder at
 * build time (the pages are prerendered). One source of truth: the same files are readable on
 * GitHub and in the app. The content is trusted (it ships with the product), so the rendered
 * HTML is not sanitized — do not feed user input through this module.
 */
const files = import.meta.glob('/docs/*.md', {
	query: '?raw',
	import: 'default',
	eager: true
}) as Record<string, string>;

/** Sidebar order and grouping. Files not listed here appear under "More". */
export const DOC_SECTIONS: { title: string; slugs: string[] }[] = [
	{
		title: 'Start here',
		slugs: ['getting-started', 'architecture', 'configuration', 'customization', 'brand']
	},
	{
		title: 'Core',
		slugs: ['authentication', 'authorization', 'organizations', 'database', 'projects-module']
	},
	{ title: 'Integrations', slugs: ['api', 'api-keys', 'billing', 'email', 'notifications'] },
	{
		title: 'Operations',
		slugs: ['security', 'testing', 'deployment', 'upgrading', 'troubleshooting', 'contributing']
	}
];

export interface DocPage {
	slug: string;
	title: string;
	description: string;
	markdown: string;
}

function slugFromPath(path: string): string {
	return path.split('/').pop()!.replace(/\.md$/, '');
}

function parse(slug: string, markdown: string): DocPage {
	const title = /^#\s+(.+)$/m.exec(markdown)?.[1]?.trim() ?? slug;
	const paragraph = markdown
		.split(/\n{2,}/)
		.map((block) => block.trim())
		.find(
			(block) =>
				block &&
				!block.startsWith('#') &&
				!block.startsWith('>') &&
				!block.startsWith('|') &&
				!block.startsWith('```') &&
				!block.startsWith('-')
		);
	const description = (paragraph ?? '')
		.replace(/\s+/g, ' ')
		.replace(/[`*_[\]]/g, '')
		.replace(/\(([^)]*)\)/g, '')
		.slice(0, 180);
	return { slug, title, description, markdown };
}

export const DOCS: DocPage[] = Object.entries(files)
	.map(([path, markdown]) => parse(slugFromPath(path), markdown))
	.sort((a, b) => a.slug.localeCompare(b.slug));

export function getDoc(slug: string): DocPage | undefined {
	return DOCS.find((doc) => doc.slug === slug);
}

export function docNavigation(): { title: string; docs: DocPage[] }[] {
	const listed = new Set(DOC_SECTIONS.flatMap((section) => section.slugs));
	const sections = DOC_SECTIONS.map((section) => ({
		title: section.title,
		docs: section.slugs.map(getDoc).filter((doc): doc is DocPage => Boolean(doc))
	}));
	const rest = DOCS.filter((doc) => !listed.has(doc.slug));
	if (rest.length > 0) sections.push({ title: 'More', docs: rest });
	return sections.filter((section) => section.docs.length > 0);
}

function headingId(text: string): string {
	return text
		.toLowerCase()
		.replace(/<[^>]+>/g, '')
		.replace(/[^a-z0-9\s-]/g, '')
		.trim()
		.replace(/\s+/g, '-');
}

export interface RenderedDoc {
	html: string;
	headings: { id: string; text: string }[];
}

export function renderDoc(markdown: string): RenderedDoc {
	const headings: { id: string; text: string }[] = [];
	const marked = new Marked({
		gfm: true,
		renderer: {
			heading({ tokens, depth }: Tokens.Heading) {
				const text = this.parser.parseInline(tokens);
				const id = headingId(text);
				if (depth === 2) headings.push({ id, text: text.replace(/<[^>]+>/g, '') });
				if (depth === 1) return '';
				return `<h${depth} id="${id}"><a href="#${id}" class="heading-anchor">${text}</a></h${depth}>`;
			},
			link({ href, title, tokens }: Tokens.Link) {
				const text = this.parser.parseInline(tokens);
				// Links between docs: ./api.md#section → /docs/api#section
				const internal = /^(?:\.\/)?([a-z0-9-]+)\.md(#.*)?$/.exec(href);
				const target = internal ? `/docs/${internal[1]}${internal[2] ?? ''}` : href;
				const external = /^https?:\/\//.test(target);
				const titleAttr = title ? ` title="${title}"` : '';
				return `<a href="${target}"${titleAttr}${external ? ' rel="external noopener" target="_blank"' : ''}>${text}</a>`;
			}
		}
	});
	// Code blocks scroll horizontally; tabindex lets keyboard users focus and scroll them (WCAG 2.1.1).
	const html = marked.parse(markdown, { async: false }).replaceAll('<pre>', '<pre tabindex="0">');
	return { html, headings };
}
