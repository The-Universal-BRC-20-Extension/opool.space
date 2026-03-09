const fs = require("fs");

let PROXY_CONFIG;
let configContent;

const CONFIG_FILE_NAME = "mempool-frontend-config.json";

try {
  const rawConfig = fs.readFileSync(CONFIG_FILE_NAME);
  configContent = JSON.parse(rawConfig);
  console.log(`${CONFIG_FILE_NAME} file found, using provided config`);
} catch (e) {
  console.log(e);
  if (e.code !== "ENOENT") {
    throw new Error(e);
  } else {
    console.log(`${CONFIG_FILE_NAME} file not found, using default config`);
  }
}

// OP_RETURN API - must be before generic /api/** to route to local backend (F-008)
const OP_RETURN_API_PORT = process.env.OP_RETURN_API_PORT || 3000;
PROXY_CONFIG = [
  {
    context: ["/api/v1/op-return/**"],
    target: `http://localhost:${OP_RETURN_API_PORT}`,
    secure: false,
    changeOrigin: true,
    proxyTimeout: 60000, // 60s - DB queries on large datasets can be slow
  },
  {
    context: [
      "*",
      "/api/**",
      "!/api/v1/ws",
      "!/liquid",
      "!/liquid/**",
      "!/liquid/",
      "!/liquidtestnet",
      "!/liquidtestnet/**",
      "!/liquidtestnet/",
      "/testnet/api/**",
      "/signet/api/**",
      "/testnet4/api/**",
    ],
    target: "https://mempool.space",
    ws: true,
    secure: false,
    changeOrigin: true,
  },
  {
    context: ["/api/v1/ws"],
    target: "https://mempool.space",
    ws: true,
    secure: false,
    changeOrigin: true,
  },
  {
    context: ["/api/liquid**", "/liquid/api/**"],
    target: "https://liquid.network",
    pathRewrite: {
      "^/api/liquid/": "/liquid/api",
    },
    ws: true,
    secure: false,
    changeOrigin: true,
  },
  {
    context: ["/api/liquidtestnet**", "/liquidtestnet/api/**"],
    target: "https://liquid.network",
    ws: true,
    secure: false,
    changeOrigin: true,
  },
  {
    context: ["/resources/mining-pools/**"],
    target: "https://mempool.space",
    secure: false,
    changeOrigin: true,
  },
];

if (configContent && configContent.BASE_MODULE == "liquid") {
  PROXY_CONFIG.push({
    context: [
      "/resources/assets.json",
      "/resources/assets.minimal.json",
      "/resources/assets-testnet.json",
      "/resources/assets-testnet.minimal.json",
    ],
    target: "https://liquid.network",
    secure: false,
    changeOrigin: true,
  });
} else {
  PROXY_CONFIG.push({
    context: [
      "/resources/assets.json",
      "/resources/assets.minimal.json",
      "/resources/worldmap.json",
    ],
    target: "https://mempool.space",
    secure: false,
    changeOrigin: true,
  });
}

// Add local dev proxy for whitenode API to avoid browser CORS
PROXY_CONFIG.push({
  context: ["/whitenode/**"],
  target: "https://www.whitenode.co",
  secure: false,
  changeOrigin: true,
  pathRewrite: { "^/whitenode": "" },
});

module.exports = PROXY_CONFIG;
