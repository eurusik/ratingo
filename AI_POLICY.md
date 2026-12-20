# AI policy

Ratingo is built with a lot of help from AI, and I'd rather say so up front than have you find it in the commit log.

## How I build Ratingo

I'm one person, and most of the code here is written with [Claude Code](https://claude.com/claude-code). You'll see `Co-Authored-By: Claude` on most commits. That's on purpose, and I won't remove it. I started Ratingo in November 2025. More than a year later, I still work on it every day.

Every bigger change starts with the design, and the design starts and ends with me:

1. I think it through myself: what the change is for, how it fits the system, what it must not do.
2. I argue it with two Claude models, Fable and Opus, one after the other. Their job is to find holes and a simpler way.
3. I keep what holds up, fix the rest myself, and only then does it go into work.

What stays with me:

- **Deciding what Ratingo is.** What gets built, what doesn't, and why. Bigger decisions are written down as design docs: [AI agents (ADR-001)](apps/ai/ARCHITECTURE.md), [where to watch (ADR-002)](apps/api/src/modules/provider/README.md), [entity documents (ADR-003)](apps/api/src/modules/entity-docs/README.md) and the [API architecture](apps/api/src/ARCHITECTURE.md).
- **Deciding what gets merged.** Every change goes through a pull request, an AI review pass and the required CI. After that it's my call. If I can't explain a change, it doesn't go in.
- **The words you read.** AI helps me draft interface text, release notes and replies in issues. I decide what they say, and they say it in my voice.

## How I know it works

- **Tested before it ships.** The hosted version runs on Railway in two environments, dev and production. Changes land on `development` and run on dev first; only a release pull request takes them to production. On the way, CI runs the quality gates I've built up: lint and type checks, unit, property-based and end-to-end tests, a browser smoke test of the built site, dead code checks, a lint for database migrations that are unsafe on production, a check that the API contract still matches the code, a dependency audit, and building the Docker images. The `ci` check is required on `development` and `main`, and a commit with red CI doesn't deploy. The self-host image is built and actually started, so a broken home install shows up before a release, not after.
- **Load testing.** I keep a separate Railway project that clones the whole hosted setup: the site, the API, Redis, a copy of the production database and a stub in place of TMDB. It has no public address and stays switched off between runs. I bring it up, run [k6](https://k6.io) against it and look for what breaks first. The first baseline, in December 2026, had zero errors at every load. One site process is comfortable at about 25 page views a second, and the limit is server rendering in that one process. The API and the database stayed under a fifth of a core, so more traffic means more site replicas while the rest has room to spare. I run it again after each bottleneck fix. [Bench and results](https://github.com/eurusik/ratingo/tree/claude/loadtest-k6/infra/loadtest).
- **Watching it run.** The hosted version sends its metrics to Grafana Cloud and its logs to Loki through [Alloy](infra/alloy), and alerts go to my Telegram. Every morning [Veronica](apps/ai/veronica), a small bot of mine, sends me one digest of the whole system: the API, background jobs, the database, external API keys, backups. The numbers come straight from the metrics, and the model only writes the sentences around them. Home installs send me nothing: telemetry is off in the self-host image.
- **Fixing the cause.** When something drifts, I change the design, not the symptom. In December a scraper opened about 50,000 person pages, and one table grew almost four times, to 636 MB of a 1.8 GB database. I moved that data into one compressed document per entity ([ADR-003](apps/api/src/modules/entity-docs/README.md)) and put a shield in front of bots. The same goes for slow queries, queues piling up and memory creeping up.
- **Using it.** I use [ratingo.top](https://ratingo.top) every day, so I'm usually the first to hit a bug.

## Where else AI shows up

The rules the model follows are public: [CLAUDE.md](CLAUDE.md) and [.claude/rules](.claude/rules). Anyone can read what the model is told.

Ratingo also has its own AI reviewer, [Happy](apps/ai/happy). It reads pull requests and publishes one neutral check with what it found. Its GitHub App can only read code and write checks, so it can't comment as a review, approve or merge anything.

## What AI doesn't make here

No AI-generated images, video or audio: not in the app, not in the README, not in the logo. The icon is a few plain shapes, and every other picture is a real screenshot. An early logo draft made with ChatGPT sat unused in `assets/` until December 2026, when I removed it. It's still in the git history, and I'd rather tell you than have you find it.

## If you contribute

AI tools are welcome. A few rules, so that I can review your work properly:

- **Say what you used.** In the pull request, name the tool and roughly how much it did ("Copilot autocomplete", "Claude Code wrote the first draft, I reworked the tests").
- **Understand your change.** You should be able to explain what it does and how it fits the rest of the code without asking the AI. I'll ask questions, and "the model did it" isn't an answer.
- **Keep issues and comments short and yours.** AI can help you write, but cut the filler before you post. Long generated text costs me time to read and usually hides the point.
- **No AI-generated media**, same as above.

Pull requests that look generated and unread, with no answers to review questions, get closed with a short note. No hard feelings: open a new one when it's ready.

## Why this file exists

There are a lot of projects that were generated over a weekend and abandoned a month later. I get why people are wary. I can't ask you to trust Ratingo blindly, so I'd rather show how it's made and let you judge the code, the tests and the history yourself.

Questions or concerns? Ask in [Discussions](https://github.com/eurusik/ratingo/discussions).
