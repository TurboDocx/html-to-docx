# Contributing

Pull requests are welcome. For major changes, please open an issue first to discuss what you would like to change.

Please make sure to branch new branches off of develop for contribution.

Before you open a pull request, run `npm run lint:ci` and `npm run prettier:check`; CI runs both, and `npm run lint` checks staged files on commit. Linting is [Oxlint](https://oxc.rs/docs/guide/usage/linter) with every rule category on, configured in `.oxlintrc.json`. Code that predates a rule is counted per rule and file in `.oxlint-baseline-counts.json` (and listed in `.prettier-baseline` for formatting), and new code gets every rule: the checks fail when a count goes up or a new file is unformatted. After you fix old violations or format a listed file, run `npm run lint:baseline` to lock that in; it refuses to grow the lists, and a file renamed with `git mv` keeps its allowance. A pull request that turns a rule on or off, or changes the lint scripts, needs the `lint-baseline-growth` label.

## The Blood port

Every change here is also ported to [html-to-docx for Blood](https://github.com/TurboDocx/html-to-docx-blood), which writes the same documents, and fixes made there come back here. You do not have to write any Blood: we port your change after it is merged.

What we port from is the tests. So a pull request that changes the output needs a test in `tests/` that shows the change. Once it is on `main`, the port's checks fail until the same test passes there.
