# djordje-bjelajac.github.io

My personal website: a small voxel garden in a glass case, drawn with three.js.
My name is written on the glass, and the things in the garden open the pages:
the desk opens About, the bookshelf Writing and the signpost Links.

It's static, with no build step. three.js is vendored, so the site loads nothing
from other servers.

## Files

- `index.html`: the text of the site. The `<h1>` and the tagline go on the
  glass. Each `<section>` is a page, and its `data-button` is its label.
- `main.js`: the garden. It reads the page, builds the scene from boxes and
  handles the pointer, the keyboard and the panel a page opens in.
- `webmcp.js`: the tools the page gives AI agents (see WebMCP below).
- `style.css`: the plain page, which shows when WebGL or JavaScript is missing,
  then the buttons and the panel that go over the garden.
- `404.html`: the page GitHub Pages shows for an unknown address.
- `vendor/`: three.js, with its license and version.
- `.nojekyll`: tells GitHub Pages to serve the files as they are.

## Changing the text

Edit `index.html`. To add a page, add a `<section data-button="Label">` with an
`<h2>` and its content. The garden adds a button for it. To give it a prop as
well, write a builder in `main.js` and add it to `PROPS` under the label's slug
(`Label` becomes `label`).

## Controls

- Point at a prop to see its label, and click or tap it to open its page. The
  buttons at the bottom and the number keys open the pages too. A page's address
  is its slug, such as `#links`.
- Escape, the close button or a click outside the panel closes it.
- Drag, or press the left and right arrow keys, to turn the garden.

## WebMCP

In a browser with [WebMCP](https://github.com/webmachinelearning/webmcp), the
page registers tools for an AI agent to call. It uses `window.toolManager`, from
the draft of 14 December 2026, and falls back to the earlier
`document.modelContext`:

- `list_pages`: the name, the tagline and each page's slug, title and address.
- `read_page`: one page as Markdown, by its slug.
- `rotate_garden`: turns the garden around its vertical axis, by some degrees or
  to an angle with `absolute: true`. Positive is clockwise, seen from above.

Without WebGL, the read tools are still registered. Browsers without WebMCP skip
all of it.

## Preview

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Opening `index.html` as a file doesn't work,
because browsers only load modules over HTTP.

## Publish

GitHub Pages serves the `main` branch at <https://djordje-bjelajac.github.io>. A
push to `main` publishes the site.

## Formatting

Prettier formats the HTML, JavaScript, CSS, Markdown and JSON, and no line may
be longer than 80 columns. After cloning, run `npm install` to install Prettier,
then `npm run prepare` to point git at the hooks in `.githooks/` (`npm install`
does this itself unless npm's `ignore-scripts` is on).

- `pre-commit` formats the staged files, stages the result and checks the line
  length. It stops if a staged file also has unstaged changes, since restaging
  it would commit those too.
- `pre-push` checks every file and stops the push if one isn't formatted.

`npm run format` formats everything, and `npm run check` only checks. Prettier
leaves long strings and URLs alone, so `scripts/check-line-length.sh` catches
those; break them by hand.

## Updating three.js

Replace `vendor/three.module.min.js` and `vendor/three.core.js` with the files
from the new release's `build/` folder (the module imports `./three.core.js` by
that name), and update `vendor/three.VERSION`.
