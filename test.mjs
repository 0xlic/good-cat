import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("./good-cat.js", import.meta.url), "utf8");

function run(config) {
  const context = vm.createContext({});
  vm.runInContext(source, context);
  context.config = config;
  return vm.runInContext("main(config)", context);
}

// 1. 标准订阅：国旗自动解析（含冷门国 FI）+ 无国旗文本兜底，>=2 建可见 select + 隐藏 url-test，单节点与未知进 Other，三组均可选全部国家。
{
  const config = {
    proxies: [
      { name: "剩余流量：120 GB" },
      { name: "套餐到期：2026-12-31" },
      { name: "当前套餐：标准版" },
      { name: "官网：https://example.invalid" },
      { name: "香港 01" },
      { name: "香港 02" },
      { name: "香港 03" },
      { name: "🇫🇮 芬兰 01" },
      { name: "🇫🇮 芬兰 02" },
      { name: "日本 东京 01" },
      { name: "日本 大阪 02" },
      { name: "🇺🇸 洛杉矶 01" },
      { name: "美国 圣何塞 02" },
      { name: "🇸🇬 新加坡 01" },
      { name: "神秘线路 01" }
    ],
    "proxy-providers": { sub: { type: "file", path: "nodes.yaml" } },
    "rule-providers": { old: {} },
    "sub-rules": { old: [] },
    rules: ["old"]
  };
  const result = run(config);
  assert.equal(result, config);

  const groups = JSON.parse(JSON.stringify(result["proxy-groups"]));
  assert.deepEqual(
    groups.map((g) => g.name),
    [
      "GLOBAL",
      "🤖 OpenAI",
      "✨ Google",
      "🌐 Proxy",
      "HK",
      "FI",
      "JP",
      "US",
      "Other",
      "HK-Auto",
      "FI-Auto",
      "JP-Auto",
      "US-Auto"
    ]
  );

  const byName = Object.fromEntries(groups.map((g) => [g.name, g]));
  assert.deepEqual(byName.GLOBAL, {
    name: "GLOBAL",
    type: "select",
    proxies: ["HK", "FI", "JP", "US", "Other"],
    hidden: true
  });
  assert.deepEqual(byName["🤖 OpenAI"], {
    name: "🤖 OpenAI",
    type: "select",
    proxies: ["HK", "FI", "JP", "US", "Other"]
  });
  assert.deepEqual(byName["✨ Google"], {
    name: "✨ Google",
    type: "select",
    proxies: ["HK", "FI", "JP", "US", "Other"]
  });
  assert.deepEqual(byName["🌐 Proxy"], {
    name: "🌐 Proxy",
    type: "select",
    proxies: ["HK", "FI", "JP", "US", "Other"]
  });
  assert.deepEqual(byName["HK"], {
    name: "HK",
    type: "select",
    proxies: ["HK-Auto", "香港 01", "香港 02", "香港 03"]
  });
  assert.deepEqual(byName["HK-Auto"], {
    name: "HK-Auto",
    type: "url-test",
    proxies: ["香港 01", "香港 02", "香港 03"],
    url: "https://www.gstatic.com/generate_204",
    interval: 300,
    tolerance: 50,
    lazy: true,
    hidden: true
  });
  assert.equal(byName["HK"].hidden, undefined);
  assert.equal(byName["FI"].hidden, undefined);
  assert.equal(byName["JP"].hidden, undefined);
  assert.equal(byName["US"].hidden, undefined);
  assert.equal(byName["Other"].hidden, undefined);
  assert.equal(byName["FI-Auto"].hidden, true);
  assert.equal(byName["JP-Auto"].hidden, true);
  assert.equal(byName["US-Auto"].hidden, true);
  assert.equal(byName["Other-Auto"], undefined);
  assert.deepEqual(byName["FI"], {
    name: "FI",
    type: "select",
    proxies: ["FI-Auto", "🇫🇮 芬兰 01", "🇫🇮 芬兰 02"]
  });
  assert.deepEqual(byName["FI-Auto"].proxies, ["🇫🇮 芬兰 01", "🇫🇮 芬兰 02"]);
  assert.deepEqual(byName["JP"], {
    name: "JP",
    type: "select",
    proxies: ["JP-Auto", "日本 东京 01", "日本 大阪 02"]
  });
  assert.deepEqual(byName["JP-Auto"].proxies, ["日本 东京 01", "日本 大阪 02"]);
  assert.deepEqual(byName["US"], {
    name: "US",
    type: "select",
    proxies: ["US-Auto", "🇺🇸 洛杉矶 01", "美国 圣何塞 02"]
  });
  assert.deepEqual(byName["US-Auto"].proxies, ["🇺🇸 洛杉矶 01", "美国 圣何塞 02"]);
  assert.deepEqual(byName["Other"], {
    name: "Other",
    type: "select",
    proxies: ["神秘线路 01", "🇸🇬 新加坡 01"]
  });

  const listeners = JSON.parse(JSON.stringify(result.listeners));
  assert.deepEqual(listeners, [
    { name: "HK-in", type: "mixed", port: 28192, listen: "127.0.0.1", proxy: "HK", udp: true },
    { name: "FI-in", type: "mixed", port: 28138, listen: "127.0.0.1", proxy: "FI", udp: true },
    { name: "JP-in", type: "mixed", port: 28249, listen: "127.0.0.1", proxy: "JP", udp: true },
    { name: "US-in", type: "mixed", port: 28538, listen: "127.0.0.1", proxy: "US", udp: true },
    { name: "Other-in", type: "mixed", port: 28999, listen: "127.0.0.1", proxy: "Other", udp: true }
  ]);

  const rules = Array.from(result.rules);
  assert.ok(rules.includes("GEOSITE,private,DIRECT"));
  assert.ok(rules.includes("GEOIP,private,DIRECT,no-resolve"));
  assert.deepEqual(
    rules.filter(rule => rule.endsWith(",✨ Google")),
    ["GEOSITE,google,✨ Google"]
  );
  assert.ok(rules.indexOf("GEOSITE,google,✨ Google") < rules.indexOf("GEOSITE,cn,DIRECT"));
  assert.ok(rules.includes("GEOSITE,openai,🤖 OpenAI"));
  assert.ok(rules.includes("GEOSITE,github,🌐 Proxy"));
  assert.ok(
    rules.indexOf("GEOSITE,github,🌐 Proxy") < rules.indexOf("GEOSITE,microsoft,DIRECT"),
    "github rule must precede microsoft direct rule"
  );
  assert.ok(rules.includes("GEOSITE,microsoft,DIRECT"));
  assert.ok(rules.includes("GEOSITE,apple,DIRECT"));
  assert.ok(rules.includes("GEOSITE,cn,DIRECT"));
  assert.ok(rules.includes("GEOIP,CN,DIRECT,no-resolve"));
  assert.equal(rules[rules.length - 1], "MATCH,🌐 Proxy");

  assert.equal(result["rule-providers"], undefined);
  assert.equal(result["sub-rules"], undefined);
  assert.equal(result.mode, "rule");
}

// 2. 没有单节点或未知节点时，不创建 Other 分组。
{
  const result = run({
    proxies: [
      { name: "🇯🇵 1" },
      { name: "🇯🇵 2" },
      { name: "🇺🇸 1" },
      { name: "🇺🇸 2" }
    ]
  });
  const groups = JSON.parse(JSON.stringify(result["proxy-groups"]));
  assert.deepEqual(
    groups.map((g) => g.name),
    ["GLOBAL", "🤖 OpenAI", "✨ Google", "🌐 Proxy", "JP", "US", "JP-Auto", "US-Auto"]
  );
  assert.deepEqual(groups[0].proxies, ["JP", "US"]);
  assert.deepEqual(JSON.parse(JSON.stringify(result.listeners)), [
    { name: "JP-in", type: "mixed", port: 28249, listen: "127.0.0.1", proxy: "JP", udp: true },
    { name: "US-in", type: "mixed", port: 28538, listen: "127.0.0.1", proxy: "US", udp: true }
  ]);
}

// 3. 仅有港澳节点时，AI 分组回退为全部国家分组，不产生空 proxies。
{
  const result = run({
    proxies: [{ name: "🇭🇰 1" }, { name: "🇭🇰 2" }]
  });
  const groups = JSON.parse(JSON.stringify(result["proxy-groups"]));
  const byName = Object.fromEntries(groups.map((g) => [g.name, g]));
  assert.deepEqual(byName["🤖 OpenAI"].proxies, ["HK"]);
  assert.deepEqual(byName["✨ Google"].proxies, ["HK"]);
}

// 4. 仅使用 proxy-providers（无内联 proxies）时，提供自动测速兜底分组。
{
  const result = run({
    proxies: [],
    "proxy-providers": { sub: { type: "http", url: "https://example.invalid" } }
  });
  const groups = JSON.parse(JSON.stringify(result["proxy-groups"]));
  const byName = Object.fromEntries(groups.map((g) => [g.name, g]));
  assert.deepEqual(byName.GLOBAL.proxies, ["自动测速"]);
  assert.deepEqual(byName["🌐 Proxy"].proxies, ["自动测速"]);
  assert.equal(byName["自动测速"].type, "url-test");
  assert.equal(byName["自动测速"]["include-all"], true);
  assert.equal(byName["自动测速"].hidden, undefined);
  assert.equal(result.listeners, undefined);
}

// 5. 两位字母 26 进制映射覆盖所有双字母地区旗帜（包括 AU=28020 及非 ISO 地区旗帜 EU=28124）。
{
  const result = run({
    proxies: [
      { name: "🇦🇺 悉尼 01" },
      { name: "🇦🇺 墨尔本 02" },
      { name: "🇪🇺 欧洲 01" },
      { name: "🇪🇺 欧洲 02" }
    ]
  });
  const listeners = JSON.parse(JSON.stringify(result.listeners));
  assert.deepEqual(listeners, [
    { name: "AU-in", type: "mixed", port: 28020, listen: "127.0.0.1", proxy: "AU", udp: true },
    { name: "EU-in", type: "mixed", port: 28124, listen: "127.0.0.1", proxy: "EU", udp: true }
  ]);
}

// 6. 移除 FlClash 0.96+ 会触发兼容性警告的 tun.inet4-address / tun.inet6-address，保留其他 tun 配置。
{
  const result = run({
    proxies: [{ name: "🇯🇵 1" }, { name: "🇯🇵 2" }],
    tun: {
      enable: true,
      stack: "mixed",
      "inet4-address": ["198.18.0.1/30"],
      "inet6-address": ["fdfe:dcba:9876::1/126"]
    }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(result.tun)), {
    enable: true,
    stack: "mixed"
  });
}

// 7. 非法配置抛出错误。
assert.throws(() => run(null), /good-cat:/);
assert.throws(() => run([]), /good-cat:/);

console.log("All good-cat.js tests passed.");
