# net2share.com

The website of Net2Share, made with [Starlight](https://starlight.astro.build).

The documentation is not here. Each project keeps its own in its repository, in `README.md` and `docs/`. The website shows the one of the latest release. To correct a page, use the link "Edit page" below it.

| Here | What it is |
| --- | --- |
| `src/content/docs/` | the start page and the guides that belong to no single project, in English and in one folder for each other language |
| `projects.json` | which projects are shown, and the order of their pages. A page that is not in the list comes after the others. |
| `scripts/sync.mjs` | collects the docs of the projects |
| `scripts/check.mjs` | checks the finished website: links, anchors, and that nothing is loaded from other hosts |

## When it is published

Each push to `main` publishes the website. It is also built every six hours, because a new release of a project changes nothing here. To publish one sooner, start the workflow "Website" by hand. If the variable `WEBSITE_ONLINE` of this repository is not `true`, nothing is published.

## Build it

You need Node.js 24.

```sh
npm ci
npm run sync      # or, for docs that are not released yet: npm run sync -- --from vaydns=../vaydns
npm run build
npm run preview
```

## Languages

- Translations of a project are in its repository, in `docs/<language>/`, with the file names of the English pages. The first line names the English version: `<!-- translated from: HASH -->`, from `git hash-object docs/PAGE.md`. If the English page has changed since, the website says so on the page.
- On GitHub, these files have `<a id="ENGLISH-NAME"></a>` before each heading, and the READMEs link to each other below the title. The website leaves both out, and sets its own.
- Translations of the pages in this repository are in `src/content/docs/<language>/`, with the same file names. They name the English version, too; in `.mdx` files as `{/* translated from: HASH */}`. Update them together with the English page, because the website gives no notice for these.
- The menu: `translations` in `astro.config.mjs`, and in `projects.json` for the title of a project.
- Pages that are not translated yet are shown in English.
- For a new language, add it to `languages` in `projects.json` and to `locales` in `astro.config.mjs`.
