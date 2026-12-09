# Contributing to frikit

Bug reports, tool requests and pull requests are welcome.

## Start with an issue

For a new tool or a large change, [open an issue](https://github.com/aecca/frikit/issues/new) first so we can agree on the scope. Small fixes can go straight to a pull request.

## AI is welcome

You can write your contribution with Claude, Codex, Copilot, Cursor or any other tool. You are still its author:

- Read every line before you send it, and be ready to explain it.
- Run it yourself: the checks below, and the tool in a real browser.
- Keep each pull request about one thing.

## No AI co-authors

Commits and pull requests credit people only. Don't add `Co-Authored-By:` trailers, "Generated with" lines or similar credits for agents, models or tools. If your tool adds them, turn that option off or delete the lines before you push. Pull requests that include them will be asked to remove them.

## Before you open a pull request

All three must pass:

```bash
pnpm typecheck
pnpm test
pnpm build
```

Then try the change in the browser, on desktop and at phone width, in light and dark mode.

## Rules of the product

- **Files stay on the device.** Tools run in the browser. Never send a person's files, or anything read from them, to a server. The one exception: when the person asks to check a document with the authority that issued it, send only the fields that authority needs, and store nothing.
- **Three languages.** Every text people see goes in Spanish, Portuguese and English: `app/i18n/es.ts`, `pt.ts` and `en.ts`.
- **Dependencies only when a tool needs them.** Prefer WebAssembly builds for heavy work.
- **Reuse before adding.** Use the components in `app/components` before writing new ones.

## Country data

Holidays, tax rates and the other legal values the tools use live in `data/`, one folder per country. To fix one:

1. Change the value and its `source`: an `https` link to the law, decree or official page that sets it.
2. Set `checked` to the day you read that source. A new value that starts later goes in a new entry after the old one, with its `from` date.
3. Run `pnpm test`. If a tool's results change, `app/lib/__snapshots__/country-outputs/` shows how. Update the snapshots with `pnpm test app/lib/country-outputs.test.ts -u` and check that only what you meant changed.

[`data/README.md`](data/README.md) explains every field.

## License

By contributing, you agree that your work is licensed under [AGPL-3.0-only](LICENSE).
