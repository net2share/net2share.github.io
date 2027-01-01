// Collects the docs of the projects in projects.json for the website.
//
//   node scripts/sync.mjs                          the latest release of each project, from GitHub,
//                                                 or main if it has no release yet
//   node scripts/sync.mjs --from vaydns=../vaydns  this project from a folder, for a preview
//
// A project keeps its docs in its own repository: README.md, docs/*.md, and translations in
// docs/<language>/*.md. Nothing that this script writes belongs into git.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const content = join(root, 'src/content/docs');
const { languages, projects } = JSON.parse(readFileSync(join(root, 'projects.json'), 'utf8'));
const outdated = {
	en: 'This translation is older than the English page.',
	fa: 'صفحهٔ انگلیسی از این ترجمه جدیدتر است.',
};
const written = new Set();
const ownPages = new Set(['contributing/index.md']); // beside the pages of a project, but from this repository
const stop = (message) => { console.error(`sync: ${message}`); process.exit(1); };

const from = new Map();
for (let i = 2; i < process.argv.length; i += 2) {
	const [name, folder] = (process.argv[i + 1] ?? '').split('=');
	if (process.argv[i] !== '--from' || !folder || !projects.some((p) => p.name === name)) stop('usage: sync.mjs [--from PROJECT=FOLDER]...');
	from.set(name, resolve(folder));
}

async function github(url, type, missing) {
	const headers = { 'user-agent': 'website-build', accept: 'application/vnd.github+json' };
	if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
	const answer = await fetch(url, { headers });
	if (answer.status === 404 && missing) return missing;
	if (!answer.ok) stop(`${url}: ${answer.status} ${answer.statusText}`);
	return type === 'json' ? answer.json() : Buffer.from(await answer.arrayBuffer());
}

/** Returns the folder with the docs of a project, and the version that they are from. */
async function source(project) {
	if (from.has(project.name)) return { folder: from.get(project.name), version: 'preview', ref: 'main' };
	const { tag_name: tag } = await github(`https://api.github.com/repos/${project.repo}/releases/latest`, 'json', {});
	const archive = await github(`https://api.github.com/repos/${project.repo}/tarball/${tag ? `refs/tags/${encodeURIComponent(tag)}` : 'refs/heads/main'}`);
	const folder = join(root, '.sources', `${project.name}-${tag ?? 'main'}`);
	mkdirSync(folder, { recursive: true });
	execFileSync('tar', ['-xz', '-C', folder, '--strip-components=1'], { input: archive });
	return { folder, version: tag ?? '', ref: tag ?? 'main' };
}

function write(path, text) {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, text);
	written.add(path);
}

/** Applies change to the text outside of code blocks. */
const outsideCode = (text, change) => text.split(/^(\s*```[\s\S]*?^\s*```\s*$)/m).map((part, i) => (i % 2 ? part : change(part))).join('');

/** The anchors of the headings of a page, as GitHub and Starlight make them. */
function anchors(text) {
	const seen = new Map();
	return [...text.replace(/^\s*```[\s\S]*?^\s*```\s*$/gm, '').matchAll(/^#{2,6} (.+)$/gm)].map(([, heading]) => {
		const name = heading.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-');
		const n = seen.get(name) ?? 0;
		seen.set(name, n + 1);
		return n ? `${name}-${n}` : name;
	});
}

const blobHash = (text) => createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0${text}`).digest('hex');

function description(text) {
	const paragraph = text.split(/\n\s*\n/).map((p) => p.trim()).find((p) => /^[\p{L}`*[]/u.test(p) && !p.startsWith('**') && !p.includes('\n|'));
	if (!paragraph) return '';
	const plain = paragraph.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '').replace(/\s+/g, ' ');
	return plain.length <= 160 ? plain : `${plain.slice(0, 157).replace(/\s+\S*$/, '')} …`;
}

/** Finds the pages of a project, and where each of them goes. */
async function collect(project) {
	const { folder, version, ref } = await source(project);
	const rename = project.rename ?? {};

	// Where each file goes: path in the repository -> { slug, language, english }
	const pages = new Map();
	if (project.readme !== false) pages.set('README.md', { slug: '', language: '', english: 'README.md' });
	for (const [file, slug] of Object.entries(project.files ?? {})) {
		if (existsSync(join(folder, file))) pages.set(file, { slug, language: '', english: file });
	}
	const list = (dir, language) => {
		if (!existsSync(join(folder, dir))) return;
		for (const file of readdirSync(join(folder, dir)).filter((f) => f.endsWith('.md')).sort()) {
			const name = file.slice(0, -3);
			// The translated README is docs/<language>/README.md.
			const slug = name === 'README' ? '' : (rename[name] ?? name).toLowerCase().replaceAll('.', '-'); // Astro drops dots from addresses
			pages.set(posix.join(dir, file), { slug, language, english: name === 'README' ? 'README.md' : project.files?.[file] ? file : `docs/${file}` });
		}
	};
	list('docs', '');
	for (const language of languages) list(`docs/${language}`, language);

	return { project, folder, version, ref, pages };
}

function publish({ project, folder, version, ref, pages }, all) {
	for (const [path, page] of pages) {
		let text = readFileSync(join(folder, path), 'utf8').replace(/\r\n/g, '\n');
		let notice = '';
		if (page.language) {
			const [comment, hash] = text.match(/^<!-- translated from: (\w{7,40}) -->\n/) ?? ['', ''];
			text = text.slice(comment.length);
			const english = existsSync(join(folder, page.english)) ? blobHash(readFileSync(join(folder, page.english), 'utf8')) : '';
			if (!hash || !english.startsWith(hash)) {
				console.warn(`sync: ${project.name}/${path} is older than ${page.english}`);
				notice = `:::caution\n${outdated[page.language] ?? outdated.en}\n:::\n\n`;
			}
			// Pages that are not translated yet link to the English names of the headings, so these work as well.
			const names = existsSync(join(folder, page.english)) ? anchors(readFileSync(join(folder, page.english), 'utf8')) : [];
			if (names.length === anchors(text).length) {
				// The translations have them in the text for GitHub already.
				text = outsideCode(text, (part) => part.replace(/^<a id="[^"]*"><\/a>\n+(?=#{2,6} )/gm, ''));
				let i = 0;
				text = outsideCode(text, (part) => part.replace(/^#{2,6} .+$/gm, (heading) => `<a id="${names[i++]}"></a>\n\n${heading}`));
			} else console.warn(`sync: ${project.name}/${path} does not have the same headings as ${page.english}`);
		}
		const heading = text.match(/^\s*# (.+)\n/) ?? stop(`${project.name}/${path} does not begin with a title`);
		text = text.slice(heading[0].length);
		// The links to the other languages are for GitHub: the website has a menu for that.
		text = text.replace(/^\s*(?:\[[^\]]+\]\((?:docs\/[\w-]+|\.\.\/\.\.|\.\.\/[\w-]+)\/README\.md\)[ ·|]*)+\n/, '');
		const title = page.slug === '' ? project.title : heading[1].replace(/`/g, '');

		// Mermaid needs a large script in the browser, or a browser during the build. A project that wants its
		// drawing on the website keeps it as an SVG image.
		text = text.replace(/^```mermaid\n[\s\S]*?^```$/gm, () => {
			console.warn(`sync: ${project.name}/${path}: a Mermaid drawing is replaced by a link`);
			return `[See the drawing on GitHub.](https://github.com/${project.repo}/blob/${ref}/${path})`;
		});

		// Drawings made of characters need lines without gaps between them, see .characters in site.css.
		text = text.replace(/^```\w*\n(?:(?!^```)[^\n]*\n)*?(?:(?!^```)[^\n]*[│├└┌][^\n]*\n)(?:(?!^```)[^\n]*\n)*^```$/gm, (block) => `<div class="characters">\n\n${block}\n\n</div>`);

		const here = page.slug === '' ? '.' : '..';
		const image = (target) => {
			const file = posix.normalize(posix.join(posix.dirname(path), target));
			if (file.startsWith('..') || !existsSync(join(folder, file))) stop(`${project.name}/${path}: no image ${target}`);
			const to = join('_images', project.name, file.replace(/^docs\//, '').replace(/\//g, '-'));
			mkdirSync(dirname(join(root, 'public', to)), { recursive: true });
			copyFileSync(join(folder, file), join(root, 'public', to));
			return `/${to}`;
		};
		const link = (target) => {
			// To the docs of another project, which are on the website as well.
			const [, repo, elsewhere = 'README.md', place = ''] = target.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\/blob\/[^/]+\/([^#]+))?(#.+)?$/) ?? [];
			const other = all.find((o) => o.project.repo === repo);
			if (other?.pages.has(elsewhere) && (place || target.includes('/blob/'))) {
				const { slug } = other.pages.get(elsewhere);
				return `${here}/../${other.project.name}/${slug ? `${slug}/` : ''}${place === '#readme' ? '' : place}`; // GitHub's name for the README
			}
			// The READMEs link to the website itself, because their own docs/ can be ahead of the release.
			const [, language = '', name, slug = '', spot = ''] = target.match(/^https:\/\/net2share\.com\/(?:([a-z]{2})\/)?([\w.-]+)\/(?:([\w-]+)\/)?(#.+)?$/) ?? [];
			const own = all.find((o) => o.project.name === name);
			if (own && language === page.language) {
				if ([...own.pages.values()].some((p) => p.slug === slug)) return `${here}/../${name}/${slug ? `${slug}/` : ''}${spot}`;
				console.warn(`sync: ${project.name}/${path}: ${target} is not on the website yet`);
			}
			if (/^([a-z]+:|\/\/|#)/i.test(target)) return target;
			const [file, anchor] = target.split('#');
			const full = posix.normalize(posix.join(posix.dirname(path), file));
			const to = pages.get(full);
			const hash = anchor ? `#${anchor}` : '';
			// Relative, so that a page that is shown in place of a missing translation leads to pages in that language.
			if (to) return `${here}/${to.slug ? `${to.slug}/` : ''}${hash}`;
			if (full.startsWith('..')) stop(`${project.name}/${path}: ${target} leaves the repository`);
			if (!existsSync(join(folder, full))) stop(`${project.name}/${path}: no file ${target}`);
			const kind = statSync(join(folder, full)).isDirectory() ? 'tree' : 'blob';
			return `https://github.com/${project.repo}/${kind}/${ref}/${full}${hash}`;
		};
		text = outsideCode(text, (part) => part
			// Two images instead of <picture>, because the theme of the website can differ from that of the system.
			.replace(/<picture>\s*<source media="\(prefers-color-scheme: dark\)" srcset="([^"]+)">\s*<img src="([^"]+)" alt="([^"]*)">\s*<\/picture>/g,
				(_, dark, light, alt) => `<div class="drawing" tabindex="0"><img class="light:sl-hidden" src="${image(dark)}" alt="${alt}"><img class="dark:sl-hidden" src="${image(light)}" alt="${alt}"></div>`)
			.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (all, alt, target) => (/^https?:/.test(target) ? all : `![${alt}](${image(target)})`))
			.replace(/(?<!!)\]\(([^)\s]+)\)/g, (all, target) => (target.startsWith('/_images/') ? all : `](${link(target)})`))
			.replace(/^> \[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\n((?:>.*\n?)*)/gm, (_, kind, body) => {
				const name = { NOTE: 'note', TIP: 'tip', IMPORTANT: 'note', WARNING: 'caution', CAUTION: 'danger' }[kind];
				return `:::${name}\n${body.replace(/^> ?/gm, '').trim()}\n:::\n`;
			}));

		const front = { title, description: description(text), editUrl: `https://github.com/${project.repo}/edit/main/${path}` };
		const yaml = Object.entries(front).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n');
		write(join(content, page.language, project.name, `${page.slug || 'index'}.md`), `---\n${yaml}\n---\n\n${notice}${text.trim()}\n`);
	}

	// The order in projects.json, and then the pages that it does not know yet.
	const slugs = [...pages.values()].filter((p) => !p.language && p.slug).map((p) => p.slug);
	const developers = (project.developers ?? []).filter((s) => slugs.includes(s));
	const known = [...(project.order ?? []), ...developers];
	const order = [...(project.order ?? []).filter((s) => slugs.includes(s)), ...slugs.filter((s) => !known.includes(s))];
	console.log(`sync: ${project.title} ${version}: ${pages.size} pages`);
	return { name: project.name, title: project.title, translations: project.translations, repo: project.repo, version, slugs: order, developers };
}

const all = [];
for (const project of projects) all.push(await collect(project));
const site = all.map((one) => publish(one, all));
write(join(root, 'src/generated/projects.json'), `${JSON.stringify(site, null, '\t')}\n`);

// A page that a project has removed must not stay on the website.
for (const language of ['', ...languages]) {
	for (const { name } of projects) {
		const dir = join(content, language, name);
		for (const file of existsSync(dir) ? readdirSync(dir) : []) {
			if (!written.has(join(dir, file)) && !ownPages.has(`${name}/${file}`)) stop(`${join(dir, file)} is from an earlier run. Delete it, or start in a fresh clone.`);
		}
	}
}
