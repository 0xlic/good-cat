// good-cat — FlClash 覆写脚本，入口 main(config)。
// 按节点名动态归类国家/地区：>=2 节点建可见 select + 隐藏 url-test，其余进 Other；
// 同时为每个国家分组及 Other 绑定固定 mixed 端口（两位国家码 26 进制映射 28000..28675，Other 固定 28999）。

// ==================== 可维护配置常量 ====================

const MIN_COUNTRY_GROUP_NODES = 2;

const GROUPS = {
  openai: "🤖 OpenAI",
  google: "✨ Google",
  proxy: "🌐 Proxy",
  other: "Other",
  fallbackAuto: "自动测速",
  autoSuffix: "-Auto"
};

const URL_TEST = {
  url: "https://www.gstatic.com/generate_204",
  interval: 300,
  tolerance: 50,
  lazy: true
};

const LISTENER = {
  type: "mixed",
  listen: "127.0.0.1",
  udp: true,
  portBase: 28000,
  otherPort: 28999,
  nameSuffix: "-in"
};

// 移除 FlClash 0.96+ 已忽略并触发警告的 TUN 地址字段，使用内核默认值。
const DEPRECATED_TUN_KEYS = ["inet4-address", "inet6-address"];

// 订阅信息占位节点过滤关键字，避免混入国家分组。
const INFO_NODE_PATTERN = new RegExp(
  "剩余流量|剩餘流量|已用流量|流量重置|距离下次重置|距離下次重置|到期时间|到期時間|过期时间|過期時間|套餐|有效日期|官网|官網|网址|網址|最新地址|客服|公告|群组|群組|通知|订阅|訂閱|邀请|邀請|返利|重置剩余|重置剩餘|\\b(?:Traffic|Expire|Expired|Remaining)\\b",
  "i"
);

// 无国旗节点的高频地区兜底表；带国旗的节点会自动解析，无需写在这里。
const FALLBACK_PATTERNS = [
  ["HK", /香港|\b(?:HK|HKG|Hong\s*Kong)\b/i],
  ["MO", /澳门|澳門|\b(?:MO|MAC|Macau|Macao)\b/i],
  ["TW", /台湾|台灣|臺灣|台北|臺北|\b(?:TW|TWN|Taiwan|Taipei)\b/i],
  ["SG", /新加坡|狮城|獅城|\b(?:SG|SGP|Singapore)\b/i],
  ["JP", /日本|东京|東京|大阪|\b(?:JP|JPN|Japan|Tokyo|Osaka)\b/i],
  ["KR", /韩国|韓國|首尔|首爾|\b(?:KR|KOR|Korea|Seoul)\b/i],
  ["US", /美国|美國|洛杉矶|洛杉磯|圣何塞|聖何塞|西雅图|西雅圖|纽约|紐約|硅谷|矽谷|\b(?:US|USA|United\s*States)\b/i],
  ["CA", /加拿大|多伦多|温哥华|\b(?:CA|CAN|Canada)\b/i],
  ["GB", /英国|英國|伦敦|倫敦|\b(?:GB|UK|GBR|Britain|United\s*Kingdom|London)\b/i],
  ["DE", /德国|德國|法兰克福|法蘭克福|\b(?:DE|DEU|Germany|Frankfurt)\b/i],
  ["AU", /澳大利亚|澳大利亞|澳洲|悉尼|雪梨|\b(?:AU|AUS|Australia|Sydney)\b/i]
];

// 分流规则（GitHub 同时属于 microsoft 分类，必须先于微软直连匹配代理）。
const RULES = [
  "GEOSITE,private,DIRECT",
  "GEOIP,private,DIRECT,no-resolve",
  `GEOSITE,google,${GROUPS.google}`,
  `GEOSITE,openai,${GROUPS.openai}`,
  `GEOSITE,github,${GROUPS.proxy}`,
  "GEOSITE,microsoft,DIRECT",
  "GEOSITE,apple,DIRECT",
  "GEOSITE,cn,DIRECT",
  "GEOIP,CN,DIRECT,no-resolve",
  `MATCH,${GROUPS.proxy}`
];

// ==================== 核心覆写逻辑 ====================

// 判断是否为非空普通对象（排除 null 和数组）。
const isPlainObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);

// 提取节点所属两位国家码：优先解析国旗 Emoji，无国旗时按兜底正则匹配。
const matchCountryCode = (name) => {
  let first = -1;
  for (const ch of name) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x1f1e6 && cp <= 0x1f1ff) {
      if (first < 0) first = cp - 0x1f1e6;
      else return String.fromCharCode(65 + first, 65 + cp - 0x1f1e6);
    } else first = -1;
  }
  const hit = FALLBACK_PATTERNS.find(([, re]) => re.test(name));
  return hit ? hit[0] : null;
};

// 将两位大写国家码按 26 进制映射为固定监听端口（28000..28675）。
const countryCodeToPort = (code) =>
  typeof code === "string" && /^[A-Z]{2}$/.test(code)
    ? LISTENER.portBase + (code.charCodeAt(0) - 65) * 26 + (code.charCodeAt(1) - 65)
    : null;

// FlClash 覆写入口：动态分组、绑定独立端口监听、重写分流规则并清理废弃字段。
function main(config) {
  if (!isPlainObject(config)) throw new Error("good-cat: 配置必须是对象");

  // 1. 过滤信息节点并按国家码分桶，未识别节点归入 Other。
  const buckets = Object.create(null);
  const seen = Object.create(null);
  const otherNodes = [];
  for (const p of Array.isArray(config.proxies) ? config.proxies : []) {
    const name = p && typeof p.name === "string" ? p.name.trim() : "";
    if (!name || seen[name] || INFO_NODE_PATTERN.test(name)) continue;
    seen[name] = true;
    const code = matchCountryCode(name);
    if (!code) otherNodes.push(name);
    else (buckets[code] || (buckets[code] = { code, nodes: [] })).nodes.push(name);
  }

  // 2. 节点数达标的国家按数量降序独立成组，不足阈值的并入 Other。
  const countryBuckets = [];
  for (const b of Object.values(buckets)) {
    if (b.nodes.length >= MIN_COUNTRY_GROUP_NODES) countryBuckets.push(b);
    else otherNodes.push(...b.nodes);
  }
  countryBuckets.sort((a, b) => b.nodes.length - a.nodes.length || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));

  // 3. 为每个国家生成可见 select 分组与隐藏 url-test 测速子组（置于 select 首项）。
  const countrySelects = countryBuckets.map(({ code, nodes }) => ({
    name: code, type: "select", proxies: [`${code}${GROUPS.autoSuffix}`, ...nodes]
  }));
  const countryAutos = countryBuckets.map(({ code, nodes }) => ({
    name: `${code}${GROUPS.autoSuffix}`, type: "url-test", proxies: [...nodes], ...URL_TEST, hidden: true
  }));

  // 4. 组装 Other、仅含 proxy-providers 时的兜底测速组，以及顶层策略组。
  const extraGroups = otherNodes.length ? [{ name: GROUPS.other, type: "select", proxies: otherNodes }] : [];
  const choices = countryBuckets.map((b) => b.code).concat(otherNodes.length ? [GROUPS.other] : []);
  if (!choices.length) {
    if (isPlainObject(config["proxy-providers"]) && Object.keys(config["proxy-providers"]).length) {
      extraGroups.push({ name: GROUPS.fallbackAuto, type: "url-test", "include-all": true, ...URL_TEST });
      choices.push(GROUPS.fallbackAuto);
    } else choices.push("DIRECT");
  }
  config["proxy-groups"] = [
    { name: "GLOBAL", type: "select", proxies: [...choices], hidden: true },
    ...[GROUPS.openai, GROUPS.google, GROUPS.proxy].map((name) => ({ name, type: "select", proxies: [...choices] })),
    ...countrySelects, ...extraGroups, ...countryAutos
  ];

  // 5. 为每个国家分组与 Other 生成固定端口 mixed 监听，直连对应策略组。
  const makeListener = (proxy, port) => ({
    name: `${proxy}${LISTENER.nameSuffix}`, type: LISTENER.type, port, listen: LISTENER.listen, proxy, udp: LISTENER.udp
  });
  const listeners = countryBuckets.reduce((acc, { code }) => {
    const port = countryCodeToPort(code);
    if (port !== null) acc.push(makeListener(code, port));
    return acc;
  }, []);
  if (otherNodes.length) listeners.push(makeListener(GROUPS.other, LISTENER.otherPort));
  if (listeners.length) config.listeners = listeners;
  else delete config.listeners;

  // 6. 覆写分流规则并清理旧规则源与废弃 TUN 字段。
  config.rules = [...RULES];
  delete config["rule-providers"];
  delete config["sub-rules"];
  if (isPlainObject(config.tun)) {
    for (const key of DEPRECATED_TUN_KEYS) delete config.tun[key];
  }
  config.mode = "rule";
  return config;
}
