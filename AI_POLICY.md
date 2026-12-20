# AI policy

Short version: I write Ratingo with AI, a lot of it. I'm not hiding it, and below is how it actually works.

## How I work

It's just me. Most of the code is written by [Claude Code](https://claude.com/claude-code), which is why you see `Co-Authored-By: Claude` on most commits. I leave it there on purpose.

I started Ratingo for myself in November 2025. It's been more than a year, and I'm still on it every day.

The part AI doesn't do is deciding. Before anything bigger gets built, I sit down and think it through myself: what it's for, where it fits, what it shouldn't touch. Then I throw that design at two Claude models, Fable and Opus, one after another, and ask them to poke holes in it and look for a simpler way. After that I fix the design myself, and only then does any code get written. The bigger decisions end up as design docs: [AI agents (ADR-001)](apps/ai/ARCHITECTURE.md), [where to watch (ADR-002)](apps/api/src/modules/provider/README.md), [entity documents (ADR-003)](apps/api/src/modules/entity-docs/README.md) and the [API architecture](apps/api/src/ARCHITECTURE.md).

Every change goes through a pull request, an AI review and CI. Then I decide whether it goes in. If I can't explain a change, it doesn't.

Same with text. AI helps me draft interface text, release notes and replies in issues, but what they say is my call, and they should sound like me. If something reads like a robot wrote it, tell me.

## The interface

This is where I spend the most time. I've done frontend for most of my career, and for me the interface is the biggest part of how a product feels. A feature can work perfectly and still be annoying to use.

So features get redone, often several times, sometimes more than five. I use Ratingo every day, and when something is awkward, I notice it myself: this takes one tap too many, that should be where my thumb already is. Then I change it and live with it again.

The people who use Ratingo every day help a lot here. Some things that really weren't comfortable got reworked because of their feedback. If something feels off to you, tell me in [issues](https://github.com/eurusik/ratingo/issues) or [Discussions](https://github.com/eurusik/ratingo/discussions). I read all of it.

## How I know it works

Ratingo runs on Railway, with a dev environment and production. Changes go to dev first, and a release pull request takes them to production. The exception is an urgent fix, which goes straight to production and then back into dev. Before that CI has to pass, and over time I've added a lot of gates there: lint and types, unit, property-based and end-to-end tests, a smoke test in a real browser, dead code checks, a check for migrations that would hurt production, a check that the API contract still matches the code, a dependency audit, Docker builds. The self-host image is built and actually started in CI, because I'd rather catch a broken home install there than in your issue. `ci` is required on `development` and `main`, and red CI doesn't deploy.

I also have a load test setup: a separate Railway project that is a full clone of the hosted version, with a copy of the production database and a fake TMDB. It has no public address and stays turned off when I'm not using it. I turn it on, hit it with [k6](https://k6.io) and watch what breaks first. The first run, in December 2026, had zero errors. One site process handles about 25 page views a second comfortably, and what runs out first is server rendering in that process. The API and the database barely noticed, under a fifth of a core each, so more traffic just means more site replicas. I run it again after each fix. [The bench and the results are here](https://github.com/eurusik/ratingo/tree/claude/loadtest-k6/infra/loadtest).

Once something is live, I watch it. Metrics go to Grafana Cloud, logs go to Loki through [Alloy](infra/alloy), alerts come to my Telegram. Every morning [Veronica](apps/ai/veronica), a small bot I wrote, sends me one message about the whole system: the API, background jobs, the database, API keys, backups. The numbers come straight from the metrics, and the model only writes the sentences around them. I go through it looking for anything weird.

When something is off, I try to fix the reason, not the symptom. In December a scraper opened about 50,000 person pages, and one table grew almost four times, to 636 MB in a 1.8 GB database. Instead of just deleting rows, I moved that data into one compressed document per entity ([ADR-003](apps/api/src/modules/entity-docs/README.md)) and put a shield in front of bots. Slow queries, growing queues and memory creeping up get the same treatment.

And I use [ratingo.top](https://ratingo.top) myself every day, so I often hit bugs first.

Home installs don't send me anything. Telemetry is switched off in the self-host image.

## Where else AI is here

The rules the model works by are public: [CLAUDE.md](CLAUDE.md) and [.claude/rules](.claude/rules). You can read exactly what it's told.

There's also [Happy](apps/ai/happy), my own AI reviewer for pull requests. It reads the PR and leaves one neutral check with what it found. Its GitHub App can only read code and write checks, so it can't approve or merge anything, and it can't even leave a review.

## No AI art

Nothing here is drawn by AI: no images, no video, no audio. The icon is a few simple shapes, and the rest are real screenshots.

There were two exceptions. An early logo draft made in ChatGPT sat unused in `assets/`, and Happy's badge was AI-generated too. I deleted both in December 2026. They're still in the git history, so I'd rather tell you myself.

## If you want to contribute

Use AI if it helps, I do too. Just:

- write in the PR what you used and how much it did, like "Copilot autocomplete" or "Claude wrote the first version, I redid the tests";
- make sure you can explain your change without asking the model. I will ask, and "the AI did it" isn't an answer;
- keep issues and comments short and in your own words. Long generated text is hard to read, and the point gets lost;
- no AI images or other media.

If a PR looks generated and nobody answers my questions, I'll close it with a short note. Nothing personal, open a new one when it's ready.

## Why I wrote this

There are a lot of projects that someone generated over a weekend and dropped a month later. I get why people don't trust that. I can't ask you to trust me just because I said so, so here's how it's made. Look at the code, the tests and the history, and decide for yourself.

Questions? Ask in [Discussions](https://github.com/eurusik/ratingo/discussions).
