# CLAUDE.md

请阅读根目录 [AGENTS.md](./AGENTS.md) 获取完整项目架构、Steam 2026-12 硬规则与一键命令。

## Claude Code 快速执行提示
- 帮用户快速制作 Steam 个人资料展柜时，优先直接运行无头 CLI：`apps/api/.venv/bin/python scripts/steam_diy_cli.py build --theme <id> --fg <path> --format <png|gif> --out <dir>`。
- 查看或添加社区创意工坊主题：`scripts/steam_diy_cli.py themes list` / `themes add --file <json>`。
- 如需让用户在浏览器 1:1 实时微调预览，请并行启动 `pnpm dev:api` 与 `pnpm dev:web`，并引导用户加载 `apps/extension` MV3 同步插件。
- 严禁向用户索要 Steam 密码或复制 Cookie。
