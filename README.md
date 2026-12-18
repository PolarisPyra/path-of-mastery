# Path of Mastery

A local build workspace for **Path of Exile 2**. Import a character or a Path of Building 2 build, look over its gear, skills and passive tree, and ask an AI assistant about it. The AI runs through a CLI you already have installed, so you don't need an API key.

Path of Mastery is a fork of **[Path of Assistant](https://github.com/ariftahab/path-of-assistant)** by **[Arif Taha Bülbül (ariftahab)](https://github.com/ariftahab)**. The backend, the PoE 2 tools, the PoB2 integration and the overlay come from that project. This fork redesigns the interface and adds character creation, account import and a Linux overlay.

![Workspace](assets/screenshots/workspace.png)

## Features

### Characters
- **Character select:** pick a class and an optional ascendancy, using the in-game class sigils and ascendancy portraits, to start a new character.
- **Characters sidebar:** each character is listed with its portrait, class and ascendancy, and its chats sit underneath it.
- **Account import:** sign in with your Path of Exile account (OAuth, loopback only) and import a character directly. You can also load a PoB2 XML file.
- **Build import:** paste a PoB2 share code, a `pobb.in` link or a Mobalytics build URL.

### Gear
- **Equipment paperdoll:** the full PoE 2 gear layout with real item art.
- **Item cards:** hover a slot to see its name in rarity colour, base type, physical DPS, damage, attack speed, crit, implicits, modifiers and socketed runes.
- **Pinning:** click the pin on any slot to keep its card open, so you can compare several items side by side.

![Pinned gear](assets/screenshots/pinned-gear.png)

### Skills and passives
- **Skills grid:** your active skills with their support gems.
- **Passive tree:** the full PoE 2 passive tree with pan, zoom and your allocated nodes highlighted.

| Skills | Passive tree |
| --- | --- |
| ![Skills](assets/screenshots/skills.png) | ![Passive tree](assets/screenshots/passive-tree.png) |

### AI chat
- Uses whichever CLI you set as `CLI_PROVIDER`: `agy`, `gemini`, `codex`, `claude`, `opencode`, `cursor`, `copilot`, `qwen`, `amp` or `goose`.
- Drag an item, skill, gem or passive node into the chat to ask about it.
- Paste an item copied with `Ctrl+C` in game to get its DPS and resistances and a comparison with what you have equipped.
- Build Memory keeps notes about each character, and chat history is saved locally in SQLite.
- The AI is given your PoB2 stats (DPS, life, ES, resistances), so it works from your real numbers.

### Tools
- **Passive tree pathing:** shortest path and point cost to any node, with the stats along the route.
- **Item parser:** pDPS, eDPS, total DPS, crit and resistances from `Ctrl+C` item text.
- **Wiki lookups:** item and skill data from poe2wiki.net.
- **Trade:** `pathofexile.com/trade2` search links with filters filled in, plus a price check that stays under GGG's rate limit.
- **MCP server:** `backend/mcp_server.py` exposes the same tools to Claude Desktop, Claude Code, Cursor, Codex, Gemini CLI and other MCP clients. See [`mcp-setup.md`](mcp-setup.md).

### In-game overlay
- An always-on-top HUD over PoE 2. Copy an item with `Ctrl+C` to see how it changes your character DPS (calculated by your installed Path of Building 2), then ask "Should I equip this?".
- **Windows:** WebView2 window (`launch_overlay.vbs`). PoE 2 has to be in Windowed or Windowed Fullscreen mode.
- **Linux (Wayland):** a GTK4 layer-shell window, built with `backend/build-wayland.sh`.
- It only reads the item text you copy and the game's `Client.txt` log. It never touches game memory or game files.

![Character select](assets/screenshots/character-select.png)

## Setup

Requirements: Python 3.11+ with [uv](https://docs.astral.sh/uv/), Node.js 20+, and at least one of the AI CLIs listed above, installed and logged in.

```bash
git clone https://github.com/PolarisPyra/path-of-mastery.git
cd path-of-mastery

# Backend config
cp backend/.env.example backend/.env
# Edit backend/.env and set CLI_PROVIDER to the CLI you use

# Frontend (static build, served by the backend)
cd frontend
npm install
NEXT_PUBLIC_API_URL="" npm run build
cd ..

# Backend
cd backend
uv sync
uv run uvicorn app.main:app --host 127.0.0.1 --port 8765
```

Then open http://127.0.0.1:8765.

You can also open the repo in an AI coding agent and ask it to follow [`SETUP.md`](SETUP.md).

**Optional settings in `backend/.env`:**
- `POE_OAUTH_CLIENT_ID` / `POE_OAUTH_CONTACT`: turn on Path of Exile account import.
- `POB2_INSTALL_DIR`: your Path of Building 2 folder, used for exact item-swap DPS. Auto-detected when left blank.
- `POE2_CLIENT_TXT`: the game's `logs/Client.txt`, used by the overlay for zone and level. Auto-detected when left blank.

**Linux overlay:** install `gtk4-layer-shell` and `webkitgtk-6.0`, then run `backend/build-wayland.sh`. It produces `backend/overlay-wayland`.

## How to use it

1. **Create or import a character.** Click **New character** in the sidebar to pick a class and ascendancy, or import a build from PoB2, pobb.in, Mobalytics or your PoE account.
2. **Look over the build.** Open the workspace panel to see gear, skills and the passive tree. Hover a gear slot for its stats and pin the ones you want to keep open.
3. **Ask questions.** Type in the chat, or drag an item, gem or passive node into it. Paste a `Ctrl+C` item to compare it with your gear.
4. **Keep notes.** Add Build Memory to a character so the assistant remembers your goals and choices in every chat.
5. **Use the overlay while playing** to check items without leaving the game.

## Project structure

```text
path-of-mastery/
├── backend/
│   ├── app/              # FastAPI server, CLI agent, PoB2/Mobalytics parsers, item tools, sessions, account import
│   ├── data/             # Passive tree and item text data
│   ├── mcp_server.py     # Standalone MCP server
│   ├── overlay_app.py    # Windows overlay
│   ├── overlay_wayland.c # Linux Wayland overlay
│   └── tests/
├── frontend/             # Next.js + Tailwind workspace UI
├── assets/screenshots/
├── SETUP.md
└── mcp-setup.md
```

## Credits

- **[Path of Assistant](https://github.com/ariftahab/path-of-assistant)** by [Arif Taha Bülbül](https://github.com/ariftahab): the original project this fork is built on.
- **[Path of Building Community (PoE 2)](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2):** passive tree data, build import and the calc engine.
- **[poe2wiki.net](https://www.poe2wiki.net)** and **[poe2db.tw](https://poe2db.tw):** item, skill and class data and artwork.
- **[pobb.in](https://pobb.in)** and **[Mobalytics](https://mobalytics.gg/poe-2):** build link sources.

This is a fan-made project. It is not affiliated with or endorsed by Grinding Gear Games. Path of Exile 2 is a trademark of Grinding Gear Games.

## License

[MIT](LICENSE). The original copyright of Arif Taha Bülbül is kept in the license file.
