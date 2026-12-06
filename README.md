# PropLab MCP Server

Model Context Protocol server for [PropLab](https://nbaproplab.com): NBA and WNBA **player-prop
analytics**. You get the daily board the model publishes before tip-off, its public record graded
against the official box score, defense vs position, usage, referees and player research.

There are two ways to use it:

- **Remote server: nothing to install.** `https://nbaproplab.com/mcp`. All ten tools work without
  a key. A [free key](https://nbaproplab.com/mcp-key) is optional for clients that can send a
  header, such as Claude Code and Codex.
- **Local stdio package**, built from this repository. It adds backtests and on-demand pick
  evaluation, which need an API key. It is not yet published on npm.

The data is informational sports analysis, not betting advice. PropLab does not take wagers,
link to sportsbooks or guarantee outcomes, and past results do not predict future ones.

## Remote server (recommended)

Streamable HTTP and stateless. Every tool is read-only and returns the same public data shown on
nbaproplab.com.

### Sign-in and keys

`nba_today`, `games` and `search_players` never need an account. The other tools can ask for a
free PropLab account (an email you verify, no card). There are two ways to give it:

- **Sign in (OAuth).** For clients that cannot send a header, such as claude.ai. Add the connector
  with the plain URL. When a tool needs your account, Claude shows a button to connect: you sign in
  to PropLab, press Allow, and go back to the chat. PropLab supports the MCP authorization spec:
  protected-resource metadata, dynamic client registration and PKCE. You can see and disconnect your
  apps at [nbaproplab.com/mcp-key](https://nbaproplab.com/mcp-key).
- **Key.** For clients that send a header, such as Claude Code or Codex.

To get a key:

1. Create an account at [nbaproplab.com](https://nbaproplab.com) and verify your email. No card.
2. Open [nbaproplab.com/mcp-key](https://nbaproplab.com/mcp-key) and press the button. The page
   shows the key once, with the Claude Code command ready to copy.

Send it as `Authorization: Bearer YOUR_KEY` or as `X-API-Key: YOUR_KEY`. There is one key per
account. Asking for a new one replaces the old one, so do that if a key leaks. A key only works on
the MCP server: the rest of the nbaproplab.com API does not accept it.

A claude.ai custom connector cannot send a key: it does not forward a query string such as
`?key=` and has no field for a header. It signs in instead.

### Connect

**Claude (claude.ai, desktop, mobile):** Settings → Connectors → Add custom connector. Name:
`PropLab`. URL: `https://nbaproplab.com/mcp`. Leave the OAuth fields empty: Claude registers
itself. When a tool asks for your account, connect and sign in.

**Claude Code:**

```bash
claude mcp add --transport http proplab https://nbaproplab.com/mcp \
  --header "Authorization: Bearer YOUR_KEY"
```

**Codex**, in `~/.codex/config.toml`, with the key in an environment variable:

```toml
[mcp_servers.proplab]
url = "https://nbaproplab.com/mcp"
bearer_token_env_var = "PROPLAB_MCP_KEY"
```

Leave out the header or `bearer_token_env_var` to connect without a key. Any other client that
supports streamable HTTP can point at the same URL.

### Tools

| Tool | Parameters | Returns |
|------|------------|---------|
| `daily_board` | `league` (`nba` or `wnba`) | The published player-prop board for the next slate (player, stat, line, direction, tier, model score) and how the previous board settled |
| `track_record` | `league?`, `tier?` (`Premium` or `Standard`), `from?`, `to?` | Settled record by tier and stat. The published record is the Premium tier (`premiumHitRate`, `goodPicks`) and Standard (`marginalPicks`); `overall*` fields also count internal ratings that are never published. Dates before 2026-04-03 are a backtest |
| `defense_vs_position` | `league` | Points, rebounds and assists each team allows to guards, forwards and centers relative to the league average, with defensive rating, pace and ranks |
| `usage_leaders` | `league` | Players ranked by usage rate this season, with last-10-games usage, minutes and points |
| `nba_today` | — | Today's NBA games with tip-off times, yesterday's scores and the standings |
| `games` | `date?` (`yyyy-MM-dd`) | NBA and WNBA games on a date (default: today, US Eastern) |
| `referee_assignments_today` | — | The crew of each NBA game today, once the league publishes it the morning of game day |
| `referees` | — | NBA referees this season with games worked and fouls per game against the league average |
| `search_players` | `query` | NBA and WNBA players by name, accents optional ("Jokic" finds Jokić) |
| `player_research` | `playerId` | Recent game logs, current prop lines across books with hit rates, injury status, next-game context and the model's picks on that player |

Example prompts:

- "Which NBA teams allow the most rebounds to centers, and do any of them play today?"
- "How has PropLab's published Premium tier done in the WNBA since April, by stat?"
- "Search for Jokic and show his last 10 games and injury status."

Invalid arguments, for example `league: "nfl"`, return a tool error that explains the valid values.

## Local stdio package

Not yet published on npm, so build it from this repository:

```bash
git clone https://github.com/Khavel/proplab-mcp.git
cd proplab-mcp
npm install
npm run build      # compiles src/index.ts → dist/index.js
```

Then register it in your MCP client with the absolute path to the build:

```json
{
  "mcpServers": {
    "proplab": {
      "command": "node",
      "args": ["/absolute/path/to/proplab-mcp/dist/index.js"],
      "env": {
        "PROPLAB_API_KEY": "…",
        "PROPLAB_DATA_API_KEY": "…"
      }
    }
  }
}
```

`PROPLAB_API_KEY` is optional: without it the public tools still work. For local development
with hot reload, run `npm run dev`.

### Environment variables

| Variable | Required for | Description |
|----------|--------------|-------------|
| `PROPLAB_API_URL` | No | API base URL (default: `https://nbaproplab.com`) |
| `PROPLAB_API_KEY` | Backtest, pick and research tools | Existing bearer credential |
| `PROPLAB_DATA_API_KEY` | Optional data freshness in `proplab_system_status` | Data API key with `data:read`, sent in `X-API-Key` |

Create the data key at **nbaproplab.com → Account → API keys**. It is shown once and can be
revoked from the same screen. Without it, the system-status tool returns public health and
reports `freshness.status = "not_configured"`. If an authorized freshness request fails, the
tool includes its error alongside the independent health result.

### Tools

Public, no key:

| Tool | Endpoint | Key params |
|------|----------|------------|
| `proplab_track_record` | `GET /api/v1/track-record` | `league?`, `tier?`, `statType?`, `from?`, `to?` |
| `proplab_dashboard` | `GET /api/v1/dashboard/today` | `date?`, `league?` |
| `proplab_games` | `GET /api/v1/games` | `date?` |
| `proplab_search_players` | `GET /api/v1/players/search` | `q` |
| `proplab_system_status` | `GET /api/v1/health` | — |

With `PROPLAB_API_KEY`:

| Tool | Endpoint | Key params |
|------|----------|------------|
| `proplab_backtest_summary` | `GET /api/v1/backtest/summary` | `from?`, `to?`, `league?` |
| `proplab_backtest_daily` | `GET /api/v1/backtest/daily` | `from?`, `to?`, `league?` |
| `proplab_backtest_by_rating` | `GET /api/v1/backtest/by-rating` | `from?`, `to?`, `league?` |
| `proplab_backtest_by_stat` | `GET /api/v1/backtest/by-stat` | `from?`, `to?`, `league?` |
| `proplab_pick_details` | `GET /api/v1/picks/{id}` | `id` |
| `proplab_evaluate_pick` | `POST /api/v1/picks/evaluate` | `playerName`, `statType`, `line`, `direction`, `opponentTeam?` |
| `proplab_player_research` | `GET /api/v1/research/player/{playerId}` | `playerId` |

### Verify locally

```bash
npx @modelcontextprotocol/inspector node dist/index.js
```

Then call `proplab_system_status`, which needs no key and should return the live system status.

## Data and privacy

- **Remote server:** it keeps no session state and stores nothing from your conversations. It
  only receives the arguments of each tool call (a league, a date, a player name or id), and the
  web server keeps its standard access logs.
- **Key and sign-in:** PropLab stores only hashes of the key and of the sign-in tokens, tied to
  your account, with the app's name, the domain it returns to and when it was last used (at most
  once a minute). It also keeps daily counts of calls per tool and client app; those counts are
  not tied to an account. Treat the key like a password and replace it at
  [nbaproplab.com/mcp-key](https://nbaproplab.com/mcp-key) if it leaks; disconnect a signed-in app
  on the same page. Deleting your account deletes both.
- **Local package:** it calls the public nbaproplab.com API over HTTPS and reads the key only from
  the environment, never logging it. No tool reads database credentials or app settings, or opens
  a shell.
- Inputs are validated with zod and responses are truncated at 40,000 characters. Every tool is
  read-only except `proplab_evaluate_pick`, which scores a hypothetical pick and stores nothing.
- Privacy policy: [nbaproplab.com/legal/privacy](https://nbaproplab.com/legal/privacy).
  Responsible gambling: [nbaproplab.com/responsible-gambling](https://nbaproplab.com/responsible-gambling).

## Support

Open an issue at [github.com/Khavel/proplab-mcp/issues](https://github.com/Khavel/proplab-mcp/issues).
