# AI policy

Ratingo is built with a lot of help from AI, and I'd rather say so up front than have you find it in the commit log.

## How I build Ratingo

I'm one person, and most of the code here is written with [Claude Code](https://claude.com/claude-code). You'll see `Co-Authored-By: Claude` on most commits. That's on purpose, and I won't remove it.

Every bigger change starts with the design, not the code:

1. I think the architecture through myself first: what the change is for, how it fits the system, what it shouldn't do.
2. I check that design against Claude Fable, then against Claude Opus. Each one looks for holes and for a simpler way.
3. I get the final design back and make my own corrections.
4. Only then does it go into work.

What stays with me:

- **Deciding what Ratingo is.** What gets built, what doesn't, and why. Bigger decisions are written down as design docs: [AI agents (ADR-001)](apps/ai/ARCHITECTURE.md), [where to watch (ADR-002)](apps/api/src/modules/provider/README.md), [entity documents (ADR-003)](apps/api/src/modules/entity-docs/README.md) and the [API architecture](apps/api/src/ARCHITECTURE.md).
- **Deciding what gets merged.** Every change goes through a pull request and a review pass before it merges. If I can't explain a change, it doesn't go in.
- **Checking it works.** Unit, property-based and end-to-end tests run in CI on every pull request that touches the code. The `ci` check is required on `development` and `main`, and a commit with red CI doesn't deploy. I use [ratingo.top](https://ratingo.top) every day, so I'm usually the first to hit a bug.
- **Watching it run.** Shipping a change isn't the end of it. The hosted version sends its metrics and logs to Grafana Cloud through [Alloy](infra/alloy), and alerts land in my Telegram. Every morning [Veronica](apps/ai/veronica), a small bot of mine, sends me one digest of the whole system: the API, background jobs, the database, external API keys, backups. I read it looking for anything off. When something drifts, I change the design, not just the symptom. In December a scraper opened about 50,000 people pages, and one table grew almost four times, to 636 MB of a 1.8 GB database. So I moved that display data into one compressed document per entity ([ADR-003](apps/api/src/modules/entity-docs/README.md)) and put a shield in front of bots. The same goes for slow queries, queues piling up and memory creeping up. Home installs send me nothing: telemetry is switched off in the self-host image.
- **The words you read.** AI helps me draft interface text, release notes and replies in issues. I decide what they say, and they say it in my voice.

The rules the model follows are public: [CLAUDE.md](CLAUDE.md) and [.claude/rules](.claude/rules). Anyone can read what the model is told.

Ratingo also has its own AI reviewer, [Happy](apps/ai/happy). It reads pull requests and publishes one neutral check with what it found. Its GitHub App can only read code and write checks, so it can't comment as a review, approve or merge anything.

## What AI doesn't make here

No AI-generated images, illustrations, video or audio: not in the app, not in the README, not in the logo. The icon is a few plain shapes, and every other picture is a real screenshot. An early logo draft made with ChatGPT sat unused in `assets/` until December 2026, when I removed it. It's still in the git history, and I'd rather tell you than have you find it. People who make art deserve better than to be replaced by a generator, and you can usually tell anyway.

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
