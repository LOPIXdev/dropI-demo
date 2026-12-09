# DropI — Interactive Demo

DropI is a cross-device thought capture tool by LOPIX. This standalone portfolio demo opens directly to the SX.1 capture surface and Inbox. Try **Drop it**, edit or inspect a drop’s original text, copy one drop or the whole Inbox, expand long text, or delete a drop.

The demo imports the approved SX.1 web interface and prepared brand assets from [the original DropI repository](https://github.com/LOPIXdev/dropI), commit [`9bbc3d1564cbc8226524e3caef4fc109eea2b06f`](https://github.com/LOPIXdev/dropI/commit/9bbc3d1564cbc8226524e3caef4fc109eea2b06f). That snapshot has no project-level license file or license grant. DropI and LOPIX credits are preserved, and the production build includes bundled dependency notices.

## Sample Inbox

Every new session starts with these five synthetic drops. Device and input labels illustrate how the original product presents different sources.

| Text | Source | Input | Archive |
| --- | --- | --- | --- |
| Demo dropped idea: Don't forget to check the visa appointment tonight. | Wear OS | Voice | Recent |
| Demo dropped idea: Fix DayMote's mobile notebook animation this weekend. | Web | Text | Same ten-minute group |
| Demo dropped idea: Try recording a short demo video showing how ideas travel between devices. | Android | Voice | Previous day |
| Demo dropped idea: Explore a quieter layout for the portfolio's project pages. | iOS Shortcut | Voice | Eight days earlier |
| Demo dropped idea: What if capturing an idea took less effort than opening a notes app? | Web | Text | Sixteen days earlier |

Sample IDs and timestamps persist across reloads for the current session. The archive uses Istanbul time.

## Temporary browser session

The demo saves to IndexedDB for this site and browser profile. Tabs on the same origin share the session. A fixed 60-minute timer starts when the session is created. Reloads and activity leave the deadline intact. Expiration and **Reset demo** replace the session with five fresh samples and clear drafts, edits and dialogs.

Expiration is checked while the app runs and on reopening, using the browser’s clock. A closed browser can retain expired data until the demo opens again. Browser settings, private browsing and clearing site data can also affect storage. Anyone with access to the same browser profile can see the stored drops until reset or expiration. Clipboard copies remain under your device’s control. The timer and storage are entirely browser-local.

The production product’s sign-in, voice and device capture, server inbox, cross-device sync, and installable offline app are outside this demo. The demo sends no captures to a server.

## Run and test

Use Node.js 22.12 or newer with npm.

```sh
npm ci
npm run dev
npm test
npm run build
npx playwright-core install chromium
npm run test:browser
```

Vite normally serves the dev app at `http://127.0.0.1:5173/` and prints the port it selected. The browser suite serves the production build on a free port. Set `DROPI_TEST_BROWSER` to the executable path to use an existing Chromium-based browser. Set `DROPI_TEST_SCREENSHOTS=1` to write disposable review screenshots into the Git-ignored `verification/` directory.

## Static hosting

Set the project root to this repository, the build command to `npm run build`, and the output directory to `dist`. Use a Node.js version that meets the minimum above and install from the lockfile with `npm ci` if the host requires an explicit install command. For a manual upload, upload the contents of `dist`. Serve over HTTPS for Clipboard API support and use a demo-specific origin to keep browser storage isolated from production.
