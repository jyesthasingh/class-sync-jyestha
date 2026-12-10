# ClassSync usage and answer-quality feedback

## Goal
Add 30-day usage counts, answer-quality votes, and a private owner review page without changing the existing public, name-entry experience or note workflows.

## Build
- Record counted bundle opens and show the five most-used sessions from the last 30 days on the home page, with course, count, and a link to each session. Suppress repeat opens from the same anonymous browser for 10 minutes.
- Add Correct / Needs fixing voting to each consolidated note, allow a voter to change their vote, collect an optional one-line comment for Needs fixing, and display vote totals on the note.
- Add a private review page listing notes by needs-fixing count and their comments.
- Keep all writes and private reads in server functions; keep public insights aggregated and usage/feedback records free of names and email addresses.

## Data and access changes to review
- Add a `session_views` table for counted opens, keyed by session and a random browser-only identifier. This supports 10-minute suppression and 30-day counts without storing names.
- Add a `session_feedback_votes` table with one editable vote per session and browser identifier, plus an optional comment.
- Add a protected `user_roles` table entry for the owner. Google sign-in will be required only for the private review page; all other ClassSync pages remain public and name-entry based.
- The browser identifier is device/browser scoped, not a verified cross-device identity. Clearing browser storage or switching devices creates a new identifier.

## Validation
Test the 10-minute suppression boundary, the 30-day ranking window, and vote replacement; then exercise opening a note, voting/changing a vote, and the owner review flow in the browser. Preserve current OCR, sequencing, synthesis, and Additional Context behavior.

## Existing preview issue
Before browser verification, make the smallest type-only correction for the existing PDF upload error (`PDFDocumentProxy.createElement`) so the preview can build; do not alter PDF behavior.

## Needs from the owner
The Google account email to grant owner access is still needed before the private page can be activated.
