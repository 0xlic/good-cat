# good-cat

适用于 FlClash（Mihomo/Concord）的通用覆写脚本与安全管理 Skill。

## 核心特性

- **动态按国家/地区分组**：优先解析节点名中的国旗 Emoji，无国旗节点使用常见地区兜底，自动过滤流量、到期、套餐、官网等订阅信息节点；订阅更新自动生效，无需维护节点列表。
- **自动测速 + 手动固定**：节点数 ≥ 2 的国家生成可见 `select` 分组（如 `HK`、`JP`、`US`）和隐藏 `url-test` 子组（如 `HK-Auto`），默认自动择优，手动选定节点后不会因测速跳转；单节点及未识别节点归入 `Other`。
- **按地区固定端口监听（`listeners`）**：为每个国家分组和 `Other` 绑定独立的本地 `mixed`（HTTP/SOCKS5 + UDP）端口，用于给指纹浏览器等工具设置固定代理，**脱离 Clash 分流规则直接使用指定地区节点**，切换机场订阅端口不变。
- **开箱分流与兼容清理**：顶层提供 `🤖 OpenAI`、`✨ Google`、`🌐 Proxy`（全局模式 `GLOBAL` 仅列出地区分组与 `Other`），内置常用直连与代理规则，并自动清理 FlClash 0.96+ 触发警告的 `tun.inet4-address` / `tun.inet6-address`。

## 使用方法

### 方式一：URL 直接导入

在 FlClash **脚本** 页面通过 URL 导入以下地址，并在订阅设置中设为覆写脚本：

```text
https://raw.githubusercontent.com/0xlic/good-cat/main/good-cat.js
```

> 也可直接打开 [good-cat.js](./good-cat.js) 手动复制；所有可维护参数集中在文件顶部常量区。

### 方式二：交给 Agent 安装与定制（macOS / Windows x64）

需要合并自定义分流规则时，在专用目录启动 Agent 并发送：

```text
请安装并使用 good-cat：https://github.com/0xlic/good-cat 帮我配置 FlClash 覆写脚本。
```

## 固定端口规则

监听地址为 `127.0.0.1`，国家分组端口按两位国家码 26 进制计算：**`28000 + (首字母序号 × 26 + 次字母序号)`**（`A=0..Z=25`，范围 `28000–28675`），`Other` 固定为 **`28999`**（仅对当前订阅实际生成的分组开启监听）：

| 分组 | 监听端口 | 分组 | 监听端口 |
| --- | --- | --- | --- |
| 🇦🇺 `AU` | `28020` | 🇰🇷 `KR` | `28277` |
| 🇩🇪 `DE` | `28082` | 🇸🇬 `SG` | `28474` |
| 🇬🇧 `GB` | `28157` | 🇹🇼 `TW` | `28516` |
| 🇭🇰 `HK` | `28192` | 🇺🇸 `US` | `28538` |
| 🇯🇵 `JP` | `28249` | `Other` | `28999` |

## 分流规则

1. **私有地址**：`GEOSITE,private`、`GEOIP,private` → `DIRECT`
2. **Google**：`GEOSITE,google` → `✨ Google`
3. **OpenAI**：`GEOSITE,openai` → `🤖 OpenAI`
4. **GitHub**：`GEOSITE,github` → `🌐 Proxy`（先于微软直连）
5. **常用直连**：`microsoft`、`apple`、`cn`、`GEOIP,CN` → `DIRECT`
6. **兜底**：`MATCH` → `🌐 Proxy`

## 本地验证

```sh
node test.mjs
cargo test --manifest-path cli/Cargo.toml
```
