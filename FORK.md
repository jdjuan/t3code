# Juan's fork of T3 Code

An unofficial, personal fork of [T3 Code](https://github.com/pingdotgg/t3code). It is not affiliated
with or endorsed by T3 Tools, Inc.

The official desktop app loads this fork's web build through **View → Use Custom Frontend…**, pointed
at `apps/web/dist`. The app, its server and T3 Connect stay official and update on their own.

## What it changes

- `Cmd+Option+S` folds every sidebar section (Active, Working, Snoozed, Settled). Pressing it again
  reopens the ones that were open. The open thread and pinned threads stay listed.
- Active has a header that folds on click, like the other sections.

The code is in `apps/web/src/components/sidebar/useSidebarSectionFolding.ts`, with small edits in
`Sidebar.tsx` and `sidebar/SidebarListMarkers.tsx`. `Sidebar.folding.browser.test.tsx` proves it works.

## Updating

Run `fork/update.sh` after the T3 Code app updates. It merges the release tag of the installed
version, tests, rebuilds and pushes. Work on `main`; never push to `upstream`.

- **Merge conflicts:** keep what "What it changes" describes and take upstream's version of everything
  else. Commit the merge and run the script again.
- **Shortcut taken:** if upstream's defaults in `packages/shared/src/keybindings.ts` start to use
  `mod+alt+s`, pick a free one and tell Juan.
- **Built in upstream:** if T3 Code gets its own way to fold every section, tell Juan. The fork may no
  longer be needed.
- **Something looks broken:** **View → Restore Bundled Frontend** returns to the official interface.
