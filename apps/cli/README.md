# cli

The `ratingo` command for people who run Ratingo on their own computer (#549). They have Docker and nothing else, so this app is compiled into one program per platform. It hides Docker behind a few plain words; everything it does goes through the all-in-one image built from `apps/selfhost`.

```
ratingo start             start it (or install it if it is not there yet)
ratingo stop              stop it, the data stays
ratingo update            update to the new version
ratingo backup [folder]   save a copy of the data into this folder
ratingo restore <file>    bring the data back from a copy
ratingo status            is it running and where to open it
ratingo logs              what is going on inside
ratingo version           which version is installed
ratingo uninstall         remove Ratingo, the data stays
```

## Design

The rules come from [clig.dev](https://clig.dev): people first, say just enough, and always name the next step.

### Commands

One level of verbs, no subcommands, no aliases. Each command is safe to run twice: `start` on a running install reports where it is, `update` on the newest version says so. `backup` and `restore` need a Ratingo that is fully up, not one still starting or waiting on its setup page.

| Command     | Words after it | What it changes                                                                                                               |
| ----------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `start`     | none           | creates the container on the first run, starts a stopped one                                                                  |
| `stop`      | none           | stops the container                                                                                                           |
| `update`    | none           | pulls the image; replaces the container only when the image changed; then replaces the command itself when a newer one is out |
| `backup`    | `[folder]`     | adds one file to the folder (default: where you are): the database and the uploaded posters and backdrops                     |
| `restore`   | `<file>`       | replaces the data after a confirmation; leaves the old data as a file                                                         |
| `status`    | none           | nothing                                                                                                                       |
| `logs`      | none           | nothing                                                                                                                       |
| `version`   | none           | nothing                                                                                                                       |
| `uninstall` | none           | removes the container after a confirmation, never the data                                                                    |

### Options

Options work before or after the command. An unknown option or an extra word is an error, never a guess; `--help` and `--version` win over whatever else is on the line. `ratingo` alone and `ratingo help` print the help.

| Option          | Meaning                                                                                                              |
| --------------- | -------------------------------------------------------------------------------------------------------------------- |
| `-y`, `--yes`   | answer yes to the confirmation of `restore` and `uninstall`                                                          |
| `--no-input`    | never ask; a command that needs an answer fails with a hint                                                          |
| `-q`, `--quiet` | print the result only, no progress                                                                                   |
| `-h`, `--help`  | the help text                                                                                                        |
| `--version`     | same as `ratingo version`: the version of the installed image on stdout, the version of the command itself as a note |
| `--`            | everything after it is a word, even if it starts with a dash                                                         |

No option takes a secret. A TMDB key goes through the setup page. A key set in the environment of `ratingo start` is passed to Docker by name, so its value never appears in a process list.

### Output

- **stdout** carries the result: where Ratingo runs, the path of the backup, the version.
- **stderr** carries progress, questions and problems.
- Every problem says what happened and the next step, as one sentence a person can act on. Docker errors are translated when the cause is known (port in use, disk full, no permission); otherwise the line Docker gave as the reason is quoted.
- Ukrainian by default, English with `RATINGO_LANG=en`. Errors that come from inside the container are in English.

### Look

In a terminal the command looks like the site. The colors are the tokens of the HeroUI theme the storefront uses, converted from oklch: accent `#0485f7` (also the brand mark), success `#17c964`, warning `#f7b750`, danger `#db3b3e`, muted `#9f9fa9`.

- The main result is a card with rounded corners: the brand mark and name, a state badge (`працює`, `лишився один крок`), then labelled rows such as the address, the version or the setup code.
- Lines carry a mark that differs in shape, not only in color: `✔` done, `●` a step, `✖` a problem.
- `ratingo` and `ratingo help` open with the RATINGO wordmark in two blues, `CLI` and the version of the command under it, and one line on how Ratingo stands right now (`● працює · http://localhost:8080`, or what to run when it does not). The wordmark is revealed left to right in about a third of a second. The standing is read from Docker while the wordmark draws and is dropped if Docker takes longer than a second; it is never read when the output is not a terminal. The same wordmark greets the very first `ratingo start`, on stderr.
- Waiting shows an animated spinner on stderr; nothing is left behind when it ends.
- Links and commands to run next are in the accent color.

What the terminal can show is decided once, in `infrastructure/terminal-look.ts`; `terminal-style.ts` and `terminal-card.ts` only draw what that look allows:

| Situation                                                   | What changes                                |
| ----------------------------------------------------------- | ------------------------------------------- |
| output is not a terminal, or `TERM=dumb`                    | plain text, one line per result, no card    |
| `NO_COLOR` is set                                           | no colors; marks and cards stay             |
| `COLORTERM` is not `truecolor`/`24bit`                      | the nearest of the terminal's own 16 colors |
| Windows outside Windows Terminal and VS Code, or locale `C` | ASCII marks and box corners                 |
| the terminal is narrower than 58 columns                    | one title line instead of the wordmark      |
| `--quiet`                                                   | no steps, no spinner, no greeting           |

When stdout is not a terminal, `backup` prints the bare path and `version` the bare number, so `file=$(ratingo backup)` works.

### Exit codes

| Code | Meaning                                                              |
| ---- | -------------------------------------------------------------------- |
| 0    | done                                                                 |
| 1    | it did not work, or a confirmation was refused; the message says why |
| 2    | the command line was wrong, or a named file or folder is not there   |
| 3    | Ratingo is not installed                                             |
| 4    | Ratingo is installed but not ready (stopped, still starting, or an   |
|      | earlier update was cut short and `ratingo start` has to repair it)   |
| 130  | interrupted with Ctrl-C or SIGTERM                                   |

A pending setup page counts as ready for `start` and `status`, because the next step is the person's.

### Safety

- `restore` and `uninstall` ask first. Without a terminal, or with `--no-input`, they need `--yes`.
- `restore` leaves the data from before in a file in the current folder and prints the command that brings it back; if that copy cannot be made it says where the file stayed inside the container. It says "done" only when the launcher logged the restore as applied, in the log of this very run, and the site came back. If it is cut short after Ratingo accepted the file, it says the restore is still scheduled for the next start. Uploaded pictures are not in that file: a restore never deletes them, so they are still in the install.
- `update` follows the image the container was created from, and never removes the old container before the new one exists: it stops it, renames it to `<name>-previous`, creates the new one and only then removes the old. If Docker cannot create or start the new one (port taken, an image with nothing to run), the old one is renamed back and, if it was running, started. A stopped install comes out of `update` running.
- While `update` or the first `start` downloads the image, the spinner switches from "checking" to "downloading" and counts the image layers that are already here: `Downloading the new version · 7/18`. Docker prints no byte counts when its output is not a terminal, so layers are what can be counted.
- `update` says "already the newest" only after the registry answered. Offline it says so and exits 1, unless a newer image is already on the computer.
- `update` refuses to replace a container that has no `/data` mount, because its data would go with it.
- After Ratingo itself updated fine, `update` looks at `cli-version.txt` of the latest release. If it names a newer version than the one built into the command, it downloads the program for this platform next to the old one, runs it once with `--help` to see that it starts, and only then renames it over the old one. Anything that goes wrong leaves the old command in place and prints the install line to run by hand; it never changes the exit code. `RATINGO_CLI_UPDATE=off` switches this off.
- An update that was killed outright (power loss, `kill -9`) leaves `<name>-previous` behind. The next `start`, `stop`, `update`, `backup`, `restore` or `uninstall` repairs it first: it keeps the new container if that one is running, otherwise puts the previous one back. `status`, `logs` and `version` change nothing and say to run `ratingo start`.
- Once Docker has started the new container there is no automatic way back, even if Ratingo inside it then fails to come up: the database may already be migrated. `update` then exits 4 and `ratingo logs` shows why. The launcher's own backup before migrations (see `apps/selfhost`) is what covers that.
- `uninstall` removes the container and prints how to delete the data and the command itself; it deletes neither. The one exception is a container created by hand without a `/data` mount: its data lives inside it, so the question says the data goes too and suggests `ratingo backup` first.

### Interruption

Ctrl-C never undoes anything from inside a signal handler. The first one raises a flag and says the current step is being finished. Steps that only read or download (the pull, the health probes, the logs) are cut short at once. Steps that change the install (`docker stop`, `rename`, `run`, `rm`, `start`, `restart`, `cp`) run to their end in a process group of their own, so the terminal's Ctrl-C does not reach them, and the command then stops at its next safe point and rolls back in the one place that knows how. Ctrl-C at a confirmation counts as an interruption, not as "no". A second Ctrl-C leaves immediately.

On Windows the Docker commands share the console with `ratingo`, so Ctrl-C reaches them too; the repair on the next command covers that case.

### Settings

Read from the environment, in this order of precedence:

1. what the existing container already has (image, port, data location, keys) always wins: `update` and `start` keep it;
2. `RATINGO_PORT` and `RATINGO_VOLUME` apply when the container is created; `RATINGO_NAME` names the container every command looks for, so a non-default one has to be set each time; `RATINGO_IMAGE` also moves an existing install to another image on `update`;
3. defaults: port 8080, container and volume `ratingo`, image `ghcr.io/eurusik/ratingo:latest`.

Passed into a new container when set: `TMDB_API_KEY`, `TRAKT_CLIENT_ID`, `OMDB_API_KEY`, `MDBLIST_API_KEY`, `SITE_URL`, `RATINGO_NIGHTLY_BACKUPS`, `RATINGO_UPDATE_BACKUP`. `update` keeps those and `RATINGO_UID`/`RATINGO_GID`.

`RATINGO_WAIT_SECONDS` (600) is how long a command waits for Ratingo to answer, `RATINGO_POLL_SECONDS` (2) how often it looks, `RATINGO_LANG` the language.

`RATINGO_CLI_RELEASES` is where the command is downloaded from, by `install.sh` and by `ratingo update` alike (for a fork or a mirror); `RATINGO_CLI_UPDATE=off` keeps `ratingo update` from replacing the command. `install.sh` also reads `RATINGO_BIN_DIR` (where to put the command).

## Code

Layered like `apps/selfhost`; dependencies point inward.

```
src/domain           what a command line means (invocation), the states of an install,
                     the plan for a new or replaced container, settings read from the
                     environment, exit codes. Pure functions, no I/O.
src/application      one file per command (start, stop, update, backup, restore,
                     uninstall; inspect holds status, logs and version), the steps they
                     share (read-install, report-install, confirm, require-backups,
                     explain-failure, interrupted-update), the texts in both languages
                     (messages/) and the ports:
                     ContainerRuntime  the container's life: create, start, replace
                     RunningRatingo    what a running Ratingo can tell and do: its phase,
                                       the setup code, backups, a restore
                     Terminal          results, cards, steps, questions, waiting
                     HostFiles, InstalledCommand, CommandReleases, Clock, Interruptions
src/infrastructure   docker-process    spawns `docker`, cuts short only what is safe
                     docker-cli        ContainerRuntime over it
                     docker-ratingo    RunningRatingo over it
                     docker-arguments, docker-output, launcher-output, ratingo-image
                                       every string Docker, the launcher and the image
                                       exchange with us
                     downloaded-releases, build-info   the newer command and what this one is
                     interrupt-handling  the flag behind Interruptions
                     node-terminal, terminal-look, terminal-style, terminal-card,
                     terminal-banner
                     node-host, host-paths   files, clock, where the command lives
src/main.ts          wires them and maps the result to an exit code
src/test-support     the in-memory runtime, Ratingo and terminal, a scripted `docker`
```

The use cases know nothing of `docker exec`, of the launcher's log format or of colors. They are tested against an in-memory runtime and terminal, and the two Docker adapters against a scripted `docker`, so no test needs Docker.

The contract with the image lives in `infrastructure/ratingo-image.ts`, `docker-ratingo.ts` and `launcher-output.ts`: port 8080 and `/data/backups` inside the container, the `ratingo backup --quiet` and `ratingo restore <name>` commands inside the container, the `/api/health` and `/setup/status` probes, and the `setup_code`, `restore.applied`, `restore.failed` and `previous_data` fields of the launcher's log. Change them on both sides.

## Build

`npm run build:binaries --workspace=cli` compiles `src/main.ts` with Bun (`bun build --compile`, version pinned in `scripts/build-binaries.mjs`) into `dist/bin`:

| File                                                 | For                                                               |
| ---------------------------------------------------- | ----------------------------------------------------------------- |
| `ratingo-darwin-arm64`, `ratingo-darwin-x64`         | macOS                                                             |
| `ratingo-linux-arm64`, `ratingo-linux-x64`           | Linux with glibc; x64 runs on older CPUs                          |
| `ratingo-linux-arm64-musl`, `ratingo-linux-x64-musl` | Alpine and other musl systems; they need `libstdc++` and `libgcc` |
| `ratingo-windows-x64.exe`                            | Windows                                                           |

A release build bakes in its version and file name (`RATINGO_CLI_VERSION`, taken from the tag) and writes `cli-version.txt` next to the programs; a build without it does not know its version and never replaces itself. Each is 85 to 110 MB because it carries its own runtime. `.github/workflows/cli.yml` builds them and runs the Linux x64 one; on a release a second job, the only one allowed to write, attaches them and `install.sh` to it. On a pull request only the Linux x64 one is built. `install.sh` picks the file for the machine, puts it in `/usr/local/bin` (or `~/.local/bin`) and runs `ratingo start`. Its only texts are the four errors that can happen before the program can run: no build for the system, the two libraries missing on Alpine, no `curl` or `wget`, a failed download.

Not there yet: a check of the downloaded file against a published checksum, and an installer for Windows (download the `.exe` by hand).
