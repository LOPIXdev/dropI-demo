# Working on the DropI demo

- Keep this repository an independent, static React/Vite portfolio demo. Preserve the imported SX.1 interface, including capture motion and the original Inbox interactions.
- Keep thoughts, edits and session metadata in the demo’s own browser storage. Never connect the demo to the production DropI API, credentials, storage identifiers or service worker. Use disposable content in tests and screenshots.
- Treat the original DropI checkout as read-only. Bring in only explicitly selected files from a verified commit and record the provenance. Keep credentials, captures, local databases, build artifacts and screenshots out of Git.
- Run the relevant build and tests and report their actual results. The user handles Git staging, commits, pushes and deployment manually.
