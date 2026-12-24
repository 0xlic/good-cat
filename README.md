# good-cat

适用于 FlClash（Mihomo）的通用覆写脚本与安全管理 Skill。

脚本在加载订阅时自动按国家/地区动态建测速分组，不需要预先测速或手工维护节点列表，订阅更新节点时自动生效。既可以直接通过链接导入（所有订阅共用一套规则），也可以交给 Agent 安装并在保留自定义规则的前提下做局部调整。

## 使用方法

### 方式一：通过链接直接导入（最简单，适合无需自定义规则）

在 FlClash 中进入 **脚本** 页面，选择通过 URL 导入以下链接并保存：

```text
https://raw.githubusercontent.com/0xlic/good-cat/main/good-cat.js
```

然后在每个需要使用的订阅设置中，将该脚本设为当前订阅的覆写脚本即可。

> FlClash 会把脚本内容缓存在本地，日常使用不依赖联网拉取；后续规则更新时，在脚本页面点击更新即可同步（GitHub Raw CDN 可能有几分钟缓存延迟）。如果不方便通过链接拉取，也可以直接打开 [good-cat.js](./good-cat.js) 手动复制粘贴。

### 方式二：交给 Agent 安装与定制（适合需要合并自定义规则）

如果你希望加入自己的分流域名/规则，或者希望由 Agent 自动完成备份、安装与后续局部更新（支持 macOS 和 Windows x64），可以创建一个专用目录，在其中启动 Agent 并发送：

```text
请安装并使用 good-cat：https://github.com/0xlic/good-cat 帮我配置 FlClash 覆写脚本。
```

Agent 会通过项目本地 Skill 和精简版 Rust CLI 定位 FlClash、在确认后备份并原子写入受管脚本，不会覆盖你原有的其他脚本。后续增改自定义规则时，也会先导出当前脚本、展示 diff 预览并等待确认再更新。

## 分组说明

- **按国家动态建测速分组（`url-test`）**
  - 优先解析节点名中的国旗 Emoji，自动覆盖全球 200+ 国家/地区；无国旗节点使用常见地区兜底，同时自动过滤“剩余流量、到期时间、官网、公告”等订阅信息占位节点。
  - 节点总数 **≥ 2 个** 的国家/地区，自动创建以两位国家码命名的测速分组（如 `JP`、`US`、`SG`、`TW`、`HK`、`FI`），按节点数降序排列，由 FlClash 自动测速择优；这些国家测速分组默认隐藏（`hidden: true`），保持界面简洁。
  - 节点总数 **= 1 个** 的国家/地区及未识别地区的有效节点，统一归入 **`其他`**（`select` 分组，保持可见以便手动挑选具体节点）；无此类节点时不创建。
- **规则模式的三个顶层选择分组（`select`）**
  - **`🤖 OpenAI`**：可选全部国家测速分组及 `其他`。
  - **`✨ Google`**：覆盖 Gemini、Antigravity 和 Google Play 等 Google 服务，可选全部国家测速分组及 `其他`。
  - **`🌐 Proxy`**：兜底分组，可选全部国家测速分组及 `其他`，防止规则覆盖不全。
  - 全局模式下，`GLOBAL` 默认跟随 `🌐 Proxy`，也可选择 `🤖 OpenAI`、`✨ Google`、`其他`（如有）或 `DIRECT`。FlClash 在全局模式下仍显示隐藏分组的标签，但测速组和原始节点不会直接列在 `GLOBAL` 中。

## 分流规则

1. **私有地址直连**：`GEOSITE,private`、`GEOIP,private`
2. **Google**：`GEOSITE,google` → `✨ Google`
3. **OpenAI**：`GEOSITE,openai` → `🤖 OpenAI`
4. **GitHub**：`GEOSITE,github` → `🌐 Proxy`（优先于微软直连，避免被 `GEOSITE,microsoft` 截走）
5. **常用直连**：微软（`GEOSITE,microsoft`）、苹果（`GEOSITE,apple`）、中国大陆（`GEOSITE,cn`、`GEOIP,CN`）→ `DIRECT`
6. **其余流量兜底**：`MATCH` → `🌐 Proxy`

## 本地验证

```sh
node test.mjs
cargo test --manifest-path cli/Cargo.toml
```
