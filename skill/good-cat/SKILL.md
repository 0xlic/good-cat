---
name: good-cat
description: 调用精简版 Rust CLI 安全安装与更新 FlClash 覆写脚本：按国家动态生成可见选择组（select）与隐藏测速子组（url-test），顶层保留 OpenAI、Google、Proxy 选择组及 Other 分组，并支持保留或合并用户的自定义分流规则。
compatibility: macOS arm64/amd64 或 Windows x64；用户只需提供仓库链接，由 Agent 安装并运行，无需 Python、Node.js、Rust 或独立 Mihomo 核心。
metadata:
  repository: https://github.com/0xlic/good-cat
---

# good-cat

## 入口和边界

- **禁止全局安装。** Skill 必须放在当前 Agent 目录内的项目本地技能目录，例如 `.agents/skills/good-cat`；不得写入 `~/.agents/skills`、全局 npm 目录或其他用户级位置。CLI、缓存、工作区、临时文件、备份和状态全部放在当前 Agent 目录的 `.good-cat/` 下。
- Skill 不包含平台二进制。按下文从用户指定的 GitHub 来源仓库安装 CLI；不向 Skill 目录写二进制，不自动安装编译环境，不回退到 Python。
- 新安装以来源仓库根目录的 `good-cat.js`（若在仓库内工作则读取 `./good-cat.js`，否则从 `https://raw.githubusercontent.com/<OWNER>/<REPO>/main/good-cat.js` 拉取）为模板写入本次工作区的 `good-cat.generated.js`；若用户提出自定义规则、额外直连/代理域名、自定义分组或地区别名，只修改该工作区副本，不得修改仓库原脚本。已有受管脚本更新必须先导出当前脚本，由 Agent 按用户请求做最小范围修改，完整保留用户既有的自定义内容。
- 所有命令都在 `<AGENT_DIR>` 执行。`<CLI>` 使用安装器返回的 `executable_relative`（或 `executable`），位于 `./.good-cat/bin/`；不要加入全局 PATH。`<WORKSPACE>` 使用 `workspace create` 返回的相对 `workspace` 路径。
- 命令输出为 JSON，诊断/断网提示写 stderr；检查退出码和 `status`，不能把计划当作已执行。不要解析人类格式的终端表格。
- 本方案采用运行时动态分组，**无需开启 FlClash External Controller，也不需要预先测速评价**。订阅更新节点后，脚本在运行时自动重新按国家分组。

## 分组与规则说明

仓库根目录的 `good-cat.js` 在 FlClash 加载订阅时动态执行 `main(config)`：

1. **按国家动态建分组（可见 `select` + 隐藏 `url-test`）**：
   - 自动过滤“剩余流量、到期时间、官网、公告”等订阅信息占位节点。
   - 优先解析节点名中的国旗 Emoji，自动覆盖全球 200+ 国家/地区；无国旗节点使用常见地区兜底。
   - 节点总数 **≥ 2 个** 的国家/地区，按节点数降序自动创建可见的 `select` 分组（以两位国家码命名，如 `JP`、`US`、`SG`、`TW`、`HK`、`FI`）与隐藏的 `url-test` 测速子组（如 `JP-Auto`、`US-Auto`，`hidden: true`），测速子组作为对应国家 `select` 分组的首项选项，默认自动测速择优，手动选择具体节点后不会再因测速跳转。
   - 节点总数 **= 1 个** 的国家/地区及未识别地区的有效节点，统一归入 **`Other`**（单独的 `select` 分组，不额外创建测速子组，方便手动挑选具体节点）；无此类节点时不创建。
2. **规则模式的三个顶层选择分组（`select`）**：
   - `🤖 OpenAI`：可选全部国家分组及 `Other`。
   - `✨ Google`：覆盖 Gemini、Antigravity 和 Google Play 等 Google 服务，可选全部国家分组及 `Other`。
   - `🌐 Proxy`：兜底分组，可选全部国家分组及 `Other`，防止规则覆盖不全。
   - 全局模式下，`GLOBAL` 直接列出所有国家/地区分组，末尾列出 `Other`（如有）。原始节点和三个固定策略组不在候选列表中。
3. **独立端口监听（`listeners`）**：
   - 自动为每个生成的国家 `select` 分组和 `Other` 创建 `mixed`（HTTP/SOCKS5 + UDP）本地监听（`127.0.0.1`），直接绑定对应策略组（`proxy`）。
   - 端口采用两位字母 26 进制固定公式 `28000 + (首字母序号 × 26 + 次字母序号)`（范围 `28000–28675`，如 `HK` → `28192`、`JP` → `28249`、`US` → `28538`），`Other` 固定为 `28999`，切换订阅不变。
4. **直连与兜底规则**：
   - 私有地址（`GEOSITE,private` / `GEOIP,private`）、GitHub（`GEOSITE,github` → `🌐 Proxy`，优先于微软直连）、微软（`GEOSITE,microsoft`）、苹果（`GEOSITE,apple`）和中国大陆（`GEOSITE,cn` / `GEOIP,CN`）直连。
   - 其余流量统一 `MATCH,🌐 Proxy`。

## 首次运行：识别平台并从 Release 安装 CLI

1. 用户只需提供仓库链接，安装由 Agent 完成，不要求用户执行安装命令。正式来源是 `https://github.com/0xlic/good-cat`，默认使用 `0xlic/good-cat`。读取该来源的 `skill/good-cat/SKILL.md`，把同一版本的 `scripts/` 和说明安装到当前项目本地的 `.agents/skills/good-cat`；若 Agent 直接从仓库工作，也可使用仓库内的 `skill/good-cat`。不得全局安装。再运行项目本地安装脚本下载 CLI。若用户明确指定 fork 或其他可信安装来源，则使用对应 `OWNER/REPO`，不要猜测同名第三方项目。
2. 确认本机系统、原生架构。macOS 运行下方 Bash 安装器；Windows 运行 PowerShell 安装器。只支持 macOS arm64/amd64、Windows x64，不静默选择其他架构模拟运行。

macOS（从 `<AGENT_DIR>` 运行）：

```sh
bash ".agents/skills/good-cat/scripts/install.sh" --repo 0xlic/good-cat
```

Windows（从 `<AGENT_DIR>` 运行）：

```powershell
powershell.exe -NoProfile -File ".agents\skills\good-cat\scripts\install.ps1" -Repo 0xlic/good-cat
```

3. 安装器把指定 Release 和 `SHA256SUMS` 下载到 `./.good-cat/bin/`，固定同一 tag、校验后原子写入。读取 JSON 中的 `executable_relative`、`executable`、`version`、`target`、`sha256`，优先把 `executable_relative` 作为下文 `<CLI>`；调用 `<CLI> --version` 核对。同一流程复用路径，不每个子命令都重装。
4. 不使用 `curl | sh`、不修改全局 PATH，不擅自关闭 Gatekeeper 或更改全局执行策略。

整个安装和运行流程由 Agent 串联，用户只需查看方案并在涉及断网或配置变更时确认；不向用户暴露平台下载、缓存路径或内部命令细节。

## 确认 FlClash 安装位置

不要假设 FlClash 安装在 `/Applications`、`Program Files` 等固定目录，也不要自行全盘搜索或执行来源不明的程序。

1. 执行 `<CLI> inspect --json`，读取 `app`：`path` 是唯一确认的安装路径，`candidates` 是系统发现的候选，`ambiguous` 表示发现多个安装。
2. `path` 唯一时，在方案中明确展示该路径，后续所有可能停止/启动应用的命令都显式传全局 `--app "<path>"`。
3. `path` 为 `null`、`not_found` 或 `ambiguous` 时，先让用户确认实际使用的 FlClash 位置：macOS 提供 `.app` 路径，Windows 提供 `FlClash.exe` 路径。可以用 `candidates` 让用户选择，但不能替用户猜测；确认后再传 `--app`。

## 0. 创建本次流程的本地工作区

```sh
<CLI> workspace create --json
```

保存输出中的相对 `workspace` 和 `script`（`good-cat.generated.js`）。每次完整流程创建一个独立工作区，之后跨命令、跨用户确认都使用同一个 `--workspace "<WORKSPACE>"`。

工具自有文件全部在 `<AGENT_DIR>/.good-cat/`：

```text
.good-cat/bin/           CLI 可执行文件
.good-cat/workspaces/    生成的脚本与差异预览
.good-cat/tmp/           进程临时文件
.good-cat/backups/       安装/更新恢复备份
.good-cat/state/         锁和未完成事务日志
```

## 分支：首次安装还是更新已有方案

根据 `inspect --json` 返回的 `current_script.managed` 判断：

- `false` 或没有受管脚本：按首次安装处理。将来源仓库根目录的 `good-cat.js`（仓库内直接复制 `./good-cat.js`，独立目录则从 `https://raw.githubusercontent.com/<OWNER>/<REPO>/main/good-cat.js` 拉取）写入 `<WORKSPACE>/good-cat.generated.js`。若用户明确提供了自己原有的自定义规则/分流需求，先合并到工作区副本中并向用户展示变更摘要；原用户的非受管脚本会被完整保留不被覆盖，新建独立的 `good-cat-<订阅简称>` 脚本。预览后请用户回复“继续”再应用。
- `true`：这是已有 `good-cat-<订阅简称>` 方案。走“更新当前受管脚本”，先导出当前脚本，在保留用户所有已有自定义规则的前提下，只修改用户明确要求的范围（例如升级国家分组逻辑、增补域名规则或自定义分组），预览 diff 并确认后再应用。

仅名称为 `good-cat-<订阅简称>` 的当前绑定脚本可更新：后缀 1–80 个字符，以文字或数字开头，只允许文字、数字及 `._-`，支持中文。旧的裸名 `good-cat` 和其他用户脚本受保护，不读取或导出其源码，不自动改名接管。

## 1. 首次安装前预览并确认

将来源仓库根目录的 `good-cat.js` 写入 `<WORKSPACE>/good-cat.generated.js`（按需合并用户要求的自定义规则），执行预览：

```sh
<CLI> --workspace "<WORKSPACE>" --app "<FLCLASH_APP>" install --name "<Agent选定的good-cat-订阅简称>" --json
```

命名由 Agent 自行决定，不单独询问用户。读取 `inspect` 返回的 `current_profile_label`，用易识别的订阅简称命名为 `good-cat-<订阅简称>`，通过 `--name` 显式传入。长名称保留品牌或关键词，去掉套餐、节点数量、日期、网址或凭据等冗余/敏感信息，简称建议不超过 20 个字符；支持中文，例如 `good-cat-良心云`、`good-cat-guga`。若新建时重名，添加简短序号（如 `-2`）。

向用户说明：
- 新建脚本名称、目标订阅、FlClash 路径；
- 分组结构：按国家动态生成可见的 `select` 分组（≥2 节点，两位国家码）并内嵌隐藏的 `url-test` 测速子组（`<国家码>-Auto`，`hidden: true`）、单节点及未识别节点进 `Other`（`select`），顶层 `🤖 OpenAI`、`✨ Google`、`🌐 Proxy` 为 `select` 选国家分组；以及已合并的自定义规则（如有）；
- 应用时会短暂退出并重启 FlClash，可能造成数秒断网。

请用户回复“继续”后应用：

```sh
<CLI> --workspace "<WORKSPACE>" --app "<FLCLASH_APP>" install --name "<预览返回的name>" --apply --json
```

默认注册后在同一事务中把当前订阅关联到该脚本并启用 script 模式；用户只要求注册不启用时使用 `--register-only`，指定其他订阅时使用 `--activate-profile <ID>`。

不得自己拼 SQL、修改 plist、强杀进程或单独发出停止命令。程序负责事务、备份、日志和恢复启动。

## 2. 更新当前受管脚本（局部修改与自定义规则维护）

1. 创建独立工作区后，先导出当前绑定脚本：

```sh
<CLI> --workspace "<WORKSPACE>" current-script --json
```

只读取返回的 `source_path`（`current-good-cat.js`），保留 `.good-cat-current-script.json` 基线。导出拒绝非受管名称、裸名 `good-cat`、共享引用或无有效绑定时，停止，不绕过保护。

2. 只有在用户明确提出调整或升级时才修改候选。将改动写入 `<WORKSPACE>/good-cat.generated.js`，不要编辑导出原件或应用内文件；确保保留用户原有的自定义规则与分组。

3. 先预览并读取返回的 `diff_path`（工作区 `update.diff`），核实只有授权范围的变化：

```sh
<CLI> --workspace "<WORKSPACE>" update --json
```

向用户展示变更摘要、目标标签和短暂断网影响，取得确认后应用：

```sh
<CLI> --workspace "<WORKSPACE>" --app "<FLCLASH_APP>" update --apply --json
```

预览会锁定本次候选的哈希；候选或导出基线发生变化后必须重新预览并再次确认。

## 恢复与异常

- 有未完成的安装：`recover --apply` 恢复数据库和脚本。日志和 `SQLite`/脚本备份都在 `.good-cat/state/`、`.good-cat/backups/`，不在 FlClash 应用数据目录。先向用户说明可能断网并获得确认。
- 发现未完成事务时，不自动绕过、删除日志或重启不一致配置。
- 自动发现失败可使用 `--support-dir`、`--app`；`--preferences` 仅用于明确文件格式的高级/测试场景，macOS 正常使用原生 CFPreferences。
- 不展示订阅链接、节点凭据、数据库内容或 Secret；备份不上传、不提交版本库。
- 所有参数通过 `<CLI> --help` 和相应子命令的 `--help` 查询。
