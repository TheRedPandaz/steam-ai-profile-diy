---
name: steam-profile-diy
description: Use when a user wants to design, edit, preview, export (<=5MiB PNG/GIF), or apply a Steam profile theme/showcase using this repository, or wants to browse/add community themes in the built-in Theme Workshop.
---

# Steam Profile Theme DIY Skill

## Workflow
1. **Understand user intent**:
   - Which style/theme? Run `apps/api/.venv/bin/python scripts/steam_diy_cli.py themes list` to show available official & community themes.
   - Does the user have a Steam profile URL/ID? Run `import --query <url_or_id>` to pull their current avatar, level, background, and transparent theme state.
   - Does the user have a character image (`--fg`) or custom background (`--bg`)?
2. **Build & Verify (<= 5 MiB)**:
   - Run `apps/api/.venv/bin/python scripts/steam_diy_cli.py build --theme <id> --fg <path> --format <png|gif> --out ./output/<name>`.
   - Verify the JSON output has `"all_within_5mb": true` and exact dimensions (`630px` for featured, `506px + 100px` for dual artwork).
3. **Share or Add Community Themes**:
   - To add a theme shared by someone else, save/validate via `scripts/steam_diy_cli.py themes add --file <theme.json>` (must match `themes/SCHEMA.json`).
4. **Interactive Preview & Sync to Steam**:
   - Start `pnpm dev:api` and `pnpm dev:web` so the user can inspect the 1:1 preview at `http://127.0.0.1:5173`.
   - Guide the user to load `apps/extension` in Chrome/Edge (`chrome://extensions` -> Load unpacked) for zero-password long-image upload & bio sync.
