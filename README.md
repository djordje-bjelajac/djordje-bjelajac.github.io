# djordje-bjelajac.github.io

My personal website: one blocky room, drawn with three.js, with a screen on the
wall and a row of buttons under it. A button prints its page on the screen.

It's static, with no build step. three.js is vendored, so the site loads nothing
from other servers.

## Files

- `index.html`: the text of the site. Each `<section>` is a page, and its
  `data-button` is the label on its button. A paragraph is a block of text, and
  a list item with a link is a line you can click.
- `main.js`: the room. It reads the sections from the page, builds the scene and
  handles the pointer and the keyboard.
- `style.css`: the plain page, which shows when WebGL or JavaScript is missing,
  and the rules that hand the window to the room.
- `404.html`: the page GitHub Pages shows for an unknown address.
- `vendor/`: three.js, with its license and version.
- `.nojekyll`: tells GitHub Pages to serve the files as they are.

## Changing the text

Edit `index.html`. To add a page, add a `<section data-button="Label">` with an
`<h2>` and its paragraphs or links. The room picks it up and adds a button.

## Controls

- Click or tap a button to print its page. Its address is the label, such as
  `#links`.
- Click the screen to finish the typing. Click a link on the screen to open it.
- Scroll with the arrow buttons, the mouse wheel, a drag on the screen, or the
  arrow and page keys.
- The number keys pick a page.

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
