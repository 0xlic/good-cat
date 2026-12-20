// good-cat — FlClash 覆写脚本，入口 main(config)。
// 运行时按节点名称动态归类国家/地区（分组名为两位国家码，如 US、JP、SG）：
// - 优先解析节点名中的国旗 Emoji，自动覆盖全球 200+ 国家/地区；无国旗时使用高频地区兜底
// - 节点总数 >= 2 的国家自动创建独立测速分组（url-test）
// - 节点总数 = 1 的国家及未识别地区节点归入「其他」（select）
// - ChatGPT、Gemini、Proxy 均为 select 分组，直接选择国家分组（或「其他」）

const MIN_COUNTRY_GROUP_NODES = 2;

// 订阅信息占位节点过滤（剩余流量、到期时间、官网公告等），避免混入国家分组。
const INFO_NODE_PATTERN = new RegExp(
  "剩余流量|剩餘流量|已用流量|流量重置|距离下次重置|距離下次重置|到期时间|到期時間|过期时间|過期時間|套餐到期|有效日期|官网|官網|网址|網址|最新地址|客服|公告|群组|群組|通知|订阅|訂閱|邀请|邀請|返利|重置剩余|重置剩餘|\\b(?:Traffic|Expire|Expired|Remaining)\\b",
  "i"
);

// ChatGPT 和 Gemini 默认排除的地区代码；Proxy 兜底分组不受此限制。
const AI_EXCLUDED_CODES = {
  HK: true,
  MO: true
};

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

function extractFlagCode(text) {
  let first = -1;
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i);
    i += cp > 0xffff ? 2 : 1;
    if (cp >= 0x1f1e6 && cp <= 0x1f1ff) {
      if (first === -1) {
        first = cp - 0x1f1e6;
      } else {
        return String.fromCharCode(65 + first, 65 + (cp - 0x1f1e6));
      }
    } else {
      first = -1;
    }
  }
  return null;
}

function matchCountryCode(nodeName) {
  const fromFlag = extractFlagCode(nodeName);
  if (fromFlag) {
    return fromFlag;
  }
  for (let i = 0; i < FALLBACK_PATTERNS.length; i++) {
    if (FALLBACK_PATTERNS[i][1].test(nodeName)) {
      return FALLBACK_PATTERNS[i][0];
    }
  }
  return null;
}

function main(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("good-cat: 配置必须是对象");
  }

  const chatgptGroupName = "🤖 ChatGPT";
  const geminiGroupName = "✨ Gemini";
  const proxyGroupName = "🌐 Proxy";
  const otherGroupName = "其他";
  const fallbackAutoGroupName = "自动测速";

  const rawProxies = Array.isArray(config.proxies) ? config.proxies : [];
  const buckets = Object.create(null);
  const otherNodes = [];
  const seenNames = Object.create(null);

  for (let i = 0; i < rawProxies.length; i++) {
    const proxy = rawProxies[i];
    if (!proxy || typeof proxy !== "object" || typeof proxy.name !== "string") {
      continue;
    }
    const name = proxy.name.trim();
    if (!name || seenNames[name] || INFO_NODE_PATTERN.test(name)) {
      continue;
    }
    seenNames[name] = true;

    const code = matchCountryCode(name);
    if (!code) {
      otherNodes.push(name);
      continue;
    }
    if (!buckets[code]) {
      buckets[code] = { code: code, nodes: [] };
    }
    buckets[code].nodes.push(name);
  }

  const countryBuckets = [];
  const codes = Object.keys(buckets);
  for (let i = 0; i < codes.length; i++) {
    const bucket = buckets[codes[i]];
    if (bucket.nodes.length >= MIN_COUNTRY_GROUP_NODES) {
      countryBuckets.push(bucket);
    } else {
      for (let j = 0; j < bucket.nodes.length; j++) {
        otherNodes.push(bucket.nodes[j]);
      }
    }
  }

  // 节点数量多的国家排在前面，数量相同按国家码字母顺序排列。
  countryBuckets.sort(function (a, b) {
    if (b.nodes.length !== a.nodes.length) {
      return b.nodes.length - a.nodes.length;
    }
    return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
  });

  const countryGroups = countryBuckets.map(function (bucket) {
    return {
      name: bucket.code,
      type: "url-test",
      proxies: bucket.nodes,
      url: "https://www.gstatic.com/generate_204",
      interval: 300,
      tolerance: 50,
      lazy: true,
      hidden: true
    };
  });

  const allCountryGroupNames = countryBuckets.map(function (b) {
    return b.code;
  });
  const aiCountryGroupNames = countryBuckets
    .filter(function (b) {
      return !AI_EXCLUDED_CODES[b.code];
    })
    .map(function (b) {
      return b.code;
    });

  const extraGroups = [];
  const hasOther = otherNodes.length > 0;
  if (hasOther) {
    extraGroups.push({
      name: otherGroupName,
      type: "select",
      proxies: otherNodes
    });
  }

  const proxyChoices = allCountryGroupNames.concat(hasOther ? [otherGroupName] : []);
  let aiChoices = aiCountryGroupNames.concat(hasOther ? [otherGroupName] : []);

  // 如果订阅使用 proxy-providers 导致 config.proxies 为空，提供一个自动测速兜底分组。
  const hasProviders =
    config["proxy-providers"] &&
    typeof config["proxy-providers"] === "object" &&
    !Array.isArray(config["proxy-providers"]) &&
    Object.keys(config["proxy-providers"]).length > 0;

  if (proxyChoices.length === 0) {
    if (hasProviders) {
      extraGroups.push({
        name: fallbackAutoGroupName,
        type: "url-test",
        "include-all": true,
        url: "https://www.gstatic.com/generate_204",
        interval: 300,
        tolerance: 50,
        lazy: true,
        hidden: true
      });
      proxyChoices.push(fallbackAutoGroupName);
    } else {
      proxyChoices.push("DIRECT");
    }
  }
  if (aiChoices.length === 0) {
    aiChoices = proxyChoices.slice();
  }

  config["proxy-groups"] = [
    { name: chatgptGroupName, type: "select", proxies: aiChoices.slice() },
    { name: geminiGroupName, type: "select", proxies: aiChoices.slice() },
    { name: proxyGroupName, type: "select", proxies: proxyChoices.slice() }
  ].concat(countryGroups, extraGroups);

  const privateRules = [
    "GEOSITE,private,DIRECT",
    "GEOIP,private,DIRECT,no-resolve"
  ];
  const chatgptRules = [
    `GEOSITE,openai,${chatgptGroupName}`
  ];
  // Gemini 与 Antigravity 官网、账号认证和模型后端共用同一分组；不接管整个 Google 域名集。
  const geminiRules = [
    `GEOSITE,google-gemini,${geminiGroupName}`,
    `DOMAIN-SUFFIX,gemini.google.com,${geminiGroupName}`,
    `DOMAIN-SUFFIX,aistudio.google.com,${geminiGroupName}`,
    `DOMAIN-SUFFIX,makersuite.google.com,${geminiGroupName}`,
    `DOMAIN-SUFFIX,deepmind.com,${geminiGroupName}`,
    `DOMAIN-SUFFIX,deepmind.google,${geminiGroupName}`,
    `DOMAIN-SUFFIX,bard.google.com,${geminiGroupName}`,
    `DOMAIN,proactivebackend-pa.googleapis.com,${geminiGroupName}`,
    `DOMAIN,alkalimakersuite-pa.googleapis.com,${geminiGroupName}`,
    `DOMAIN-SUFFIX,antigravity.google,${geminiGroupName}`,
    `DOMAIN-SUFFIX,antigravity.google.com,${geminiGroupName}`,
    `DOMAIN,accounts.google.com,${geminiGroupName}`,
    `DOMAIN,auth.cloud.google,${geminiGroupName}`,
    `DOMAIN,oauth2.googleapis.com,${geminiGroupName}`,
    `DOMAIN,cloudcode-pa.googleapis.com,${geminiGroupName}`,
    `DOMAIN,daily-cloudcode-pa.googleapis.com,${geminiGroupName}`,
    `DOMAIN,generativelanguage.googleapis.com,${geminiGroupName}`
  ];
  // GitHub 同时属于 microsoft 分类，必须先匹配代理，避免被微软直连规则截走。
  const githubRules = [
    `GEOSITE,github,${proxyGroupName}`
  ];
  const directRules = [
    "GEOSITE,microsoft,DIRECT",
    "GEOSITE,apple,DIRECT"
  ];
  const chinaRules = [
    "GEOSITE,cn,DIRECT",
    "GEOIP,CN,DIRECT,no-resolve"
  ];

  config.rules = [].concat(
    privateRules,
    geminiRules,
    chatgptRules,
    githubRules,
    directRules,
    chinaRules,
    [`MATCH,${proxyGroupName}`]
  );
  delete config["rule-providers"];
  delete config["sub-rules"];
  config.mode = "rule";
  return config;
}
