# good-cat

适用于 FlClash（Mihomo）的通用覆写脚本，所有订阅共用一套规则。

脚本在加载订阅时自动按国家/地区动态建测速分组，不需要预先测速或手工维护节点列表，订阅更新节点时自动生效。

## 使用方法

### 方式一：通过链接导入（推荐）

在 FlClash 中进入 **脚本** 页面，选择通过 URL 导入以下链接并保存：

```text
https://raw.githubusercontent.com/0xlic/good-cat/main/good-cat.js
```

然后在每个需要使用的订阅设置中，将该脚本设为当前订阅的覆写脚本即可。

> FlClash 会把脚本内容缓存在本地，日常使用不依赖联网拉取；后续规则更新时，在脚本页面点击更新即可同步（GitHub Raw CDN 可能有几分钟缓存延迟）。

### 方式二：手动复制粘贴

如果不方便通过链接拉取，也可以直接打开 [good-cat.js](./good-cat.js) 复制全部内容，在 FlClash **脚本** 页面新建脚本粘贴保存，再关联到对应订阅。

## 分组说明

- **按国家动态建测速分组（`url-test`）**
  - 优先解析节点名中的国旗 Emoji，自动覆盖全球 200+ 国家/地区；无国旗节点使用常见地区兜底，同时自动过滤“剩余流量、到期时间、官网、公告”等订阅信息占位节点。
  - 节点总数 **≥ 2 个** 的国家/地区，自动创建以两位国家码命名的测速分组（如 `JP`、`US`、`SG`、`TW`、`HK`、`FI`），按节点数降序排列，由 FlClash 自动测速择优；这些国家测速分组默认隐藏（`hidden: true`），保持界面简洁。
  - 节点总数 **= 1 个** 的国家/地区及未识别地区的有效节点，统一归入 **`其他`**（`select` 分组，保持可见以便手动挑选具体节点）；无此类节点时不创建。
- **三个顶层选择分组（`select`）**
  - **`🤖 ChatGPT`**：只选择国家测速分组及 `其他`（默认排除 `HK`、`MO`）。
  - **`✨ Gemini`**：同时兼容 Gemini 与 Antigravity 规则，只选择国家测速分组及 `其他`（默认排除 `HK`、`MO`）。
  - **`🌐 Proxy`**：兜底分组，可选全部国家分组（含 `HK`、`MO`）及 `其他`，防止规则覆盖不全。

## 分流规则

1. **私有地址直连**：`GEOSITE,private`、`GEOIP,private`
2. **Gemini / Antigravity**：`GEOSITE,google-gemini`、Gemini 网页与 API 域名、Antigravity 官网、Google 登录与模型 API → `✨ Gemini`
3. **ChatGPT**：`GEOSITE,openai` → `🤖 ChatGPT`
4. **常用直连**：微软（`GEOSITE,microsoft`）、苹果（`GEOSITE,apple`）、中国大陆（`GEOSITE,cn`、`GEOIP,CN`）→ `DIRECT`
5. **其余流量兜底**：`MATCH` → `🌐 Proxy`

## 本地验证

修改 `good-cat.js` 后可用 Node.js 运行测试：

```sh
node test.mjs
```
