<div align="center">

<h1><img src="apps/storefront/public/icons/icon-192.png" width="40" height="40" align="absmiddle" alt="" />&nbsp;Ratingo</h1>

<p>
  <a href="https://github.com/eurusik/ratingo/releases/latest"><img src="https://img.shields.io/github/v/release/eurusik/ratingo?label=version&color=2563eb" alt="Latest version" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/eurusik/ratingo?label=license&color=2563eb" alt="MIT license" /></a>
  <a href="https://github.com/eurusik/ratingo/stargazers"><img src="https://img.shields.io/github/stars/eurusik/ratingo?style=flat&label=stars&color=2563eb" alt="Stars" /></a>
</p>

<p><b>English</b> · <a href="README.uk.md">Українська</a></p>

<h3>Ratingo keeps an eye on movies and shows for you</h3>

While you're away, it keeps trends, ratings and new episodes up to date.<br />
So every time you come back, something has changed.

<br />

<a href="https://ratingo.top"><img src="assets/readme/home.jpg" width="800" height="444" alt="Ratingo home page: what came out this week" /></a>

**[Try it at ratingo.top →](https://ratingo.top)** · **[Run it at home in one command ↓](#run-it-yourself)**

</div>

## What it does while you're away

Ratingo runs on a schedule, even when nobody opens it. Every 4 hours it checks what's trending. Twice a day it looks for new episodes of the shows you follow. At night it refreshes ratings, and in the morning it picks up new releases, cinema premieres and what just landed on streaming.

So the home page doesn't stand still. One thing is on top today, another one a week later, and new dates keep showing up in your calendar.

## What you see when you open it

- new episodes of your shows, and the one you stopped at;
- a calendar for the week with everything you follow and want to watch, with reminders;
- what people are watching now: the top, new releases, the premieres everyone is waiting for;
- a short answer on whether it's worth watching.

You don't have to scroll through hundreds of posters. Search and the full list are there, but only when you open them yourself.

## How it decides what to show

Ratingo has its own score, Ratingo Score. It blends IMDb, Trakt, Metacritic and Rotten Tomatoes into one number and takes into account how popular and fresh a title is and how many people voted for it. So a classic with 200,000 votes and a show that came out on Friday can be compared honestly.

Before anything reaches the home page, a filter drops what only clutters the feed: endless soap operas and the flood of shows almost nobody watches. By default it also removes Russian and Belarusian content.

## Phone first

People decide what to watch on the couch, not at a desk. So every screen is designed for the phone first and reworked until it's comfortable to use with one hand.

Install it like an app on your phone or computer. When it runs on your own server, your phone needs an HTTPS address for that.

## Your data stays with you

Use it at [ratingo.top](https://ratingo.top), or run the same app at home with one command. At home it backs up its database every night, and once more before every update. You can bring your history from IMDb, TMDB, Kinorium or Kinobaza. I'm working on exporting everything you've marked in [#550](https://github.com/eurusik/ratingo/issues/550).

Ratingo is free, has no ads and is MIT licensed. Even if I stop one day, anyone can keep running it.

## Why I built it

I tried trackers one after another, kept lists, ticked off every episode. And then they shut down. TV Time, used by millions of people, simply went away one day, along with years of people's watch history.

So Ratingo has been open from day one, and it runs even on a Raspberry Pi or an old laptop. But just writing down what I watched wasn't enough for me. I wanted to open it every day because there's something new there.

The interface is in Ukrainian and English for now.

## Run it yourself

**1. Install Docker** if you don't have it yet: [docs.docker.com/get-docker](https://docs.docker.com/get-docker/). Start it.

**2. Paste one command into your terminal:**

```bash
curl -fsSL https://github.com/eurusik/ratingo/releases/latest/download/install.sh | sh
```

It downloads Ratingo and starts it. At the end it prints an address and a code:

<p align="center">
  <img src=".github/assets/ratingo-terminal.png" width="460" alt="Terminal: ratingo start prints the address http://localhost:8080 and a sign-in code" />
</p>

**3. Open `http://localhost:8080`** and enter the code. Ratingo asks for a free TMDB key and shows where to get one.

That's it. In a few minutes it starts pulling in movies and shows by itself. Add free Trakt, OMDb and MDBList keys and it sees more: who's watching what, IMDb and Rotten Tomatoes ratings.

### Ratingo CLI

Ratingo has its own CLI. Type `ratingo` in the terminal, then what you want to do.

Update to a new version:

```bash
ratingo update
```

Save a copy of everything you've marked:

```bash
ratingo backup
```

Your shows and ratings stay in place when you update, and Ratingo backs up its database every night.

The CLI isn't tested on Windows yet. There, instead of step 2:

```bash
docker run -d --name ratingo -p 8080:8080 -v ratingo:/data ghcr.io/eurusik/ratingo
```

Want to dig into the code? See [CONTRIBUTING.md](CONTRIBUTING.md).

## Make it yours

Fork it, change it, run your own version for another country or language. It's MIT, no need to ask.

And if you want to make Ratingo better for everyone:

- **Found a bug or have an idea?** [Open an issue](https://github.com/eurusik/ratingo/issues/new/choose), I reply. English is fine.
- **Want to code?** Look at the [Roadmap](https://github.com/eurusik/ratingo/issues/412), pick a task and say in it that you're taking it. I'll help you get it done. Details in [CONTRIBUTING.md](CONTRIBUTING.md).
- **Just want to talk?** [Discussions](https://github.com/eurusik/ratingo/discussions).

## How it works

```
apps/api          NestJS, Fastify, Drizzle, PostgreSQL, BullMQ
apps/storefront   Next.js 16, React 19, TanStack Query
```

Five data sources (TMDB, Trakt, TVMaze, OMDb, MDBList), a dozen schedules and a separate queue for each source. When Trakt slows down, TMDB keeps syncing. Ratingo Score and the filter are right there in the code.

## How it's made

I write Ratingo with Claude Code, and most commits say so. I decide what gets built and what gets merged, and tests run on every pull request that touches the code. There are no AI-generated images here. The details, and the rules for contributors who use AI, are in [AI_POLICY.md](AI_POLICY.md).

## Who I am

Hi, I'm Eugene Rusakov. I started out at Electronic Arts, building Battlelog for Battlefield 3: servers, friends, stats and launching the game right from the browser, back in 2011. I left after we shipped the last Battlelog update for Battlefield 4, which is still the best Battlefield if you ask me.

Then Mastercard, then e-commerce: I was the frontend tech lead at Rozetka and Silpo, two of the biggest retailers in Ukraine. Now I work on market by mono at monobank.

I started Ratingo for myself in November 2025. A year later people use it every day. Not many yet, but they come back and keep sending feedback, and that feedback is what makes it better.

---

If you like Ratingo, give it a star. It's nice to know I'm not the only one 💙💛

<p align="center">Made in Ukraine 🇺🇦</p>
