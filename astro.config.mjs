import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { satteri } from '@astrojs/markdown-satteri';
import { readFileSync } from 'node:fs';

// Written by scripts/sync.mjs.
const projects = JSON.parse(readFileSync(new URL('./src/generated/projects.json', import.meta.url), 'utf8'));

/** The part of the menu for a project: a group, or only a link if it has a single page. */
function entry(project) {
	const badge = project.version ? { text: project.version, variant: 'default' } : undefined;
	const page = (slug) => `${project.name}/${slug}`;
	const { title: label, translations } = project;
	if (!project.slugs.length) return { slug: project.name, label, translations, badge };
	return {
		label,
		translations,
		badge,
		collapsed: true,
		items: [
			{ slug: project.name, label: 'Overview', translations: { fa: 'معرفی' } },
			...project.slugs.map(page),
			...(project.developers.length ? [{ label: 'For developers', translations: { fa: 'برای برنامه‌نویس‌ها' }, items: project.developers.map(page) }] : []),
		],
	};
}

/** Marks code in a line of text for site.css: flags and short words stay in one line, long ones may break anywhere. Commands break between words, not at the hyphens in them. */
const codeInText = {
	name: 'code-in-text',
	element: {
		filter: ['code'],
		visit(node, ctx) {
			if (ctx.parent(node)?.tagName === 'pre') return;
			const text = ctx.textContent(node);
			if (text.startsWith('-') ? text.length <= 28 : text.length <= 20 && !text.includes(' ')) ctx.setProperty(node, 'className', ['short']);
			else if (!text.includes(' ')) ctx.setProperty(node, 'className', text.length <= 34 ? ['long', 'word'] : ['long']);
			else if (node.children.length === 1 && text.includes('-')) {
				const word = (value) => (value.length > 1 && value.length <= 34 ? { type: 'element', tagName: 'span', properties: { className: ['word'] }, children: [{ type: 'text', value }] } : { type: 'text', value });
				ctx.replaceNode(node, { type: 'element', tagName: 'code', properties: node.properties ?? {}, children: text.split(/( +)/).map(word) });
			}
		},
	},
};

export default defineConfig({
	site: 'https://net2share.com',
	trailingSlash: 'always',
	markdown: { processor: satteri({ hastPlugins: [codeInText] }) },
	integrations: [
		starlight({
			title: 'Net2Share',
			logo: { dark: './src/assets/lockup-on-dark.svg', light: './src/assets/lockup-on-light.svg', replacesTitle: true },
			favicon: '/favicon.svg',
			head: [
				{ tag: 'link', attrs: { rel: 'icon', href: '/favicon.ico', sizes: '32x32' } },
				{ tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' } },
				{ tag: 'meta', attrs: { property: 'og:image', content: 'https://net2share.com/og.png' } },
			],
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/net2share' }],
			defaultLocale: 'root',
			locales: {
				root: { label: 'English', lang: 'en' },
				fa: { label: 'فارسی', lang: 'fa', dir: 'rtl' },
			},
			editLink: { baseUrl: 'https://github.com/net2share/net2share.github.io/edit/main/' },
			customCss: ['./src/styles/site.css'],
			expressiveCode: { defaultProps: { frame: 'none' }, styleOverrides: { borderRadius: '4px' } },
			sidebar: [
				{
					label: 'Start',
					translations: { fa: 'شروع' },
					items: [
						{ slug: 'index', label: 'Which tool do I need?', translations: { fa: 'کدام ابزار؟' } },
						'guides/connect',
						'guides/how-it-works',
						'guides/projects',
					],
				},
				...projects.filter((project) => !['contributing', 'dnst-url-spec'].includes(project.name)).map(entry),
				{
					label: 'Contributing',
					translations: { fa: 'مشارکت' },
					collapsed: true,
					items: [{ slug: 'contributing', label: 'How to help', translations: { fa: 'چطور کمک کنم؟' } }, 'contributing/staying-anonymous'],
				},
				...projects.filter((project) => project.name === 'dnst-url-spec').map(entry),
			],
		}),
	],
});
