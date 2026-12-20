# ClassSync Notes

**Live app:** [class-sync-jyestha.lovable.app](https://class-sync-jyestha.lovable.app) (open to use, no login)

A shared, open class-notes repository for MBA students. One place where everyone's notes for a lecture are combined, so a student who missed a class (for example during placement season) can catch up without chasing five different people.

I built ClassSync as a solo product: I interviewed classmates, defined the problem, wrote the requirements, shipped v1 and kept improving it from their feedback. This repository is the code behind it.

## The problem

I missed classes and could not consolidate everyone's notes. Classmates were keeping notes in different formats and apps, nothing was in one place, and deadlines announced in class were easy to miss.

## What it does

- **Sessions:** a session is a subject plus a date. Anyone can open or create one and contribute notes as pasted text or a photo of handwritten notes.
- **Review before saving:** for photos, AI extracts the text and shows it in an editable box, so the contributor can fix mistakes before it is saved.
- **Consolidated notes:** every source for a session is combined into one deduplicated list of points, with deadlines and announcements pulled into their own section.
- **Conflict flags:** if two sources disagree (for example two different deadline dates), both versions are shown side by side with a visible flag. Nothing is silently overwritten.
- **Home and search:** sessions are grouped by subject, with search by topic.
- **Upcoming deadlines:** one page that gathers every deadline across all sessions.

## Product decisions

- **Trust in AI output:** AI-generated content is labelled so students can tell what came from class and what came from the model, and uncertain extractions are flagged for review.
- **Open and login-free:** the app is deliberately easy to join, so a classmate can contribute in seconds. Usage activity and feedback are kept name-free, and only aggregated insights are shown.
- **Feedback loop:** the app includes an in-app way to send suggestions, and the roadmap comes from what classmates asked for.

## Outcome so far

A solo v1 with 5 features, used by 30 MBA classmates across 10 courses. I do not have retention data yet; the next step is to measure it.

## Tech

React, TanStack Start (Router and Query), TypeScript, Tailwind CSS, Radix UI components, Supabase (database and server functions), and PDF.js for in-browser PDF reading. Built with [Lovable](https://lovable.dev) and edited in code.

## Run it locally

```sh
git clone https://github.com/jyesthasingh/class-sync-jyestha
cd class-sync-jyestha
npm i
npm run dev
```

The app needs its own Supabase project. Copy your project's URL and publishable key into a local `.env`; server-side keys must never be committed.

## Roadmap

See [roadmap.md](roadmap.md). The prompt that started the project is in [docs/original-prompt.md](docs/original-prompt.md).

## Author

Jyestha Singh, MBA (Product Management minor), Alliance University, Bengaluru. [LinkedIn](https://www.linkedin.com/in/jyestha-singh-898bb5337/)
