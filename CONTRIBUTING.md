# Contributing

Thanks for helping make Gmail Organizer better. All contributions are welcome, big or small.

## Easy ways to help

- **Star the repo** so more people can find it.
- **Add a well-known sender** (a big international bank, shop, airline, job site...) to `KNOWN_DOMAINS` in `src/Code.gs`, so analysis sorts it correctly for everyone. Only public company domains, never personal addresses.
- **Add a rule** to the [rules cookbook](docs/rules-cookbook.md). Useful, generic rules are the easiest first PR.
- **Report a bug** with the [bug template](.github/ISSUE_TEMPLATE/bug_report.md).
- **Improve the docs**, especially the setup guide for first-time Apps Script users.
- **Pick a roadmap item** from the README.

## Development

The whole tool is one file, [`src/Code.gs`](src/Code.gs), so it can be copy-pasted by non-coders. Please keep it that way.

1. Fork and clone the repo.
2. Make your change in `src/Code.gs`.
3. Run the tests (Node 18 or newer, no install needed):

   ```bash
   node tests/run-tests.js
   ```

4. Test it for real in a throwaway Google Sheet: paste the code, enable the Gmail API service, and run each menu item. Use **3. Preview rules (dry run)** before **4. Apply rules**.
5. Open a pull request describing what changed and how you tested it.

## Guidelines

- Keep it safe: no feature should delete email or open links without the user clicking.
- Keep it private: read headers only, never message bodies. No network calls outside Google services, except the optional Gemini step that the user turns on with their own key. No analytics.
- Pure helper functions (ending in `_`, no Google services) should get a test in `tests/run-tests.js`.
- Plain ES5-style Apps Script is fine; it runs on the V8 runtime.
- Never commit real email addresses or mailbox data. Use `example.com` in examples.

## Code of conduct

Be kind and assume good intent. Harassment of any kind is not tolerated.
