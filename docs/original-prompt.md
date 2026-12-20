# The prompt I started with

This is the first prompt I gave Lovable to create ClassSync v1. Everything after it came from user feedback and my own product decisions.

> Build an app called ClassSync — a shared, open class repository for MBA students who miss lectures during placement season.
>
> Core flow: any user can create or open a 'session' (subject + date as the unique identifier, plus an optional topic/heading) and contribute a source of notes for it — either pasted text or an uploaded photo of handwritten notes. For photo uploads, extract the text using AI vision and display it in an editable text box so the user can review and correct it before submitting, since handwriting recognition isn't perfect.
>
> Synthesis logic: for each session, combine every source ever contributed by any user — not just the latest one — into a single consolidated, deduplicated list of points (concepts, examples/case references). Pull deadlines and announcements into their own separate section within the note, since they're easy to miss buried in prose. If a newly added source conflicts with something already in the consolidated note (e.g., two different deadline dates for the same thing), show both versions side by side with a visible 'conflict' flag — never silently overwrite or pick one.
>
> Repository home page: group sessions by subject (collapsible sections or tabs, one per subject) rather than one flat list, and include a search bar that filters sessions by their heading/topic as the user types.
>
> Add a separate 'Upcoming Deadlines' page that aggregates every deadline extracted across all sessions in the repository into one list — this is a page the user checks manually, not a push notification.
>
> Use realistic sample data: 2-3 MBA subjects (e.g., Finance, Marketing, Operations), with 2-3 sample sessions per subject, at least one session showing multiple contributors including one photo-sourced note with its OCR-extracted text visible, and at least one session showing a flagged conflict between two sources.
