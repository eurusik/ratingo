<div align="center">

<h1><img src="apps/storefront/public/icons/icon-192.png" width="40" height="40" align="absmiddle" alt="" />&nbsp;Ratingo</h1>

<p>
  <a href="https://github.com/eurusik/ratingo/releases/latest"><img src="https://img.shields.io/github/v/release/eurusik/ratingo?label=version&color=2563eb" alt="Latest version" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/eurusik/ratingo?label=license&color=2563eb" alt="MIT license" /></a>
  <a href="https://github.com/eurusik/ratingo/stargazers"><img src="https://img.shields.io/github/stars/eurusik/ratingo?style=flat&label=stars&color=2563eb" alt="Stars" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Next.js-4B5563?logo=nextdotjs&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/NestJS-E0234E?logo=nestjs&logoColor=white" alt="NestJS" />
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=white" alt="Redis" />
  <img src="https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white" alt="Docker" />
</p>

<p><b>English</b> · <a href="README.uk.md">Українська</a></p>

An open source TV and movie tracker that won't disappear with your watch history.<br />
Free, made in Ukraine, and you can run it yourself with one command.

<br />

<a href="https://ratingo.top"><img src="assets/readme/home.jpg" width="800" height="444" alt="Ratingo home page: what came out this week" /></a>

**[Try it at ratingo.top →](https://ratingo.top)**

</div>

## Yes, another tracker. Not really

I know, there are hundreds. I tried them one after another: got used to one, kept my lists, ticked off every episode. And then they went away. Some got tired of maintaining their project, some got sold. TV Time, used by millions of people, simply shut down one day, and years of people's watch history went with it.

So Ratingo has been open from day one. Even if one day I can't keep it running, it will live on, because anyone can run it at home: on a Raspberry Pi, a $5 server or an old laptop gathering dust. And it will always be free. Not because I promise so, but because the code is already open: if I ever change my mind, you just run it yourself.

But open code isn't enough. Most trackers are a list you write things into and rarely come back to. Ratingo started from something else: I wanted a place I open every day and immediately see what to watch. What's out, what's in cinemas, what's trending and what's coming soon.

And no junk. A built-in filter drops what only clutters the feed: endless soap operas and the stream of shows almost nobody in Ukraine watches. There is no Russian or Belarusian content at all. What's left gets a simple answer: worth watching or not.

Ratingo is made for Ukrainian viewers first. The interface is in Ukrainian and English.

## What's inside

- **What's out today.** New episodes, cinema and streaming premieres, trends.
- **Is it worth watching.** Ratingo Score next to TMDB, Trakt, IMDb and Metacritic ratings.
- **Release calendar.** With reminders for the episodes and movies you're waiting for.
- **Your shows.** Progress, history and stats: what you watched and how much.
- **Episode descriptions.** Without spoilers.
- **Import your history.** From IMDb, TMDB, Kinobaza or Kinorium.
- **Works like an app.** Install the site on your phone.

Free and without ads.

## Your history stays with you

Once a month Ratingo will email you a file with everything you've marked: shows, episodes, ratings and lists. Even if the site disappears one day, your history stays in your inbox and can be moved anywhere. I'm working on it in [#550](https://github.com/eurusik/ratingo/issues/550).

And if you run Ratingo yourself, your data lives only on your server.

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

That's it. In a few minutes the catalog fills itself.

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

## Under the hood

```
apps/api          NestJS, Fastify, Drizzle, PostgreSQL, BullMQ
apps/storefront   Next.js 16, React 19, TanStack Query
```

Ratingo Score gives a classic with 200,000 votes and a show that came out on Friday one number you can compare honestly. How it's calculated is right there in the code. Every data source has its own queue, so when Trakt slows down, TMDB keeps syncing.

## Who I am

Hi, I'm Eugene Rusakov. I started out at Electronic Arts, building Battlelog for Battlefield 3: servers, friends, stats and launching the game right from the browser, back in 2011. I left after we shipped the last Battlelog update for Battlefield 4, which is still the best Battlefield if you ask me.

Then Mastercard, then e-commerce: I was the frontend tech lead at Rozetka and Silpo, two of the biggest retailers in Ukraine. Now I work on market by mono at monobank.

I started Ratingo for myself in November 2025. A year later people use it every day. Not many yet, but they come back and keep sending feedback, and that feedback is what makes it better.

---

If you like Ratingo, give it a star. It's nice to know I'm not the only one 💙💛

<p align="center">Made in Ukraine 🇺🇦</p>
