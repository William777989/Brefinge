const fs = require("node:fs");
const path = require("node:path");

const dataDir = path.join(__dirname, "..", "data");
const dataPath = path.join(dataDir, "signups.json");

function ensureStore() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  if (!fs.existsSync(dataPath)) {
    fs.writeFileSync(dataPath, JSON.stringify({}, null, 2), "utf8");
  }
}

function readStore() {
  ensureStore();
  const raw = fs.readFileSync(dataPath, "utf8");
  return JSON.parse(raw || "{}");
}

function writeStore(data) {
  ensureStore();
  fs.writeFileSync(dataPath, JSON.stringify(data, null, 2), "utf8");
}

module.exports = {
  readStore,
  writeStore,
};
