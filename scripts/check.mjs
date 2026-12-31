// Checks the finished website in dist/: every link and anchor inside it, every image, and that no
// page loads anything from another host.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';

const dist = resolve(import.meta.dirname, '../dist');
const pages = new Map();
for (const file of readdirSync(dist, { recursive: true })) {
	if (file.endsWith('.html')) pages.set(`/${file.replace(/(^|\/)index\.html$/, '$1')}`, readFileSync(join(dist, file), 'utf8'));
}
const ids = new Map([...pages].map(([url, html]) => [url, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));
const problems = new Set();
let links = 0;
for (const [url, html] of pages) {
	const text = html.replace(/<(pre|script|style)\b[\s\S]*?<\/\1>/g, (block, tag) => (tag === 'script' ? block.slice(0, block.indexOf('>') + 1) : ''));
	for (const [, tag, attributes] of text.matchAll(/<(\w+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*\/?>/g)) {
		for (const [, name, value] of attributes.matchAll(/\s(href|src|srcset)="([^"]*)"/g)) {
			if (/^(mailto:|data:|#$)/.test(value) || value === '') continue;
			if (/^(https?:)?\/\//.test(value)) {
				if (name !== 'href' || (tag === 'link' && /rel="(stylesheet|preload|icon|modulepreload)"/.test(attributes))) problems.add(`${url} loads ${value}`);
				continue;
			}
			links++;
			const [path, anchor] = value.split('#');
			const target = decodeURI(path ? posix.resolve(posix.dirname(`${url}x`), path) + (path.endsWith('/') && path !== '/' ? '/' : '') : url).replace(/\/+/g, '/');
			if (pages.has(target)) {
				if (anchor && !ids.get(target).has(decodeURIComponent(anchor))) problems.add(`${url}: no place #${anchor} on ${target}`);
			} else if (!existsSync(join(dist, target)) || statSync(join(dist, target)).isDirectory()) problems.add(`${url}: nothing at ${value}`);
		}
	}
}
for (const problem of problems) console.error(`check: ${problem}`);
console.log(`check: ${pages.size} pages, ${links} links, ${problems.size} problems`);
process.exit(problems.size ? 1 : 0);
