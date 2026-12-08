const assert = require("node:assert/strict");
const { filterCoins, fmt } = require("./app.js");
const coins = [{ id: "bitcoin", name: "Bitcoin", symbol: "btc" }, { id: "ethereum", name: "Ethereum", symbol: "eth" }];
assert.deepEqual(filterCoins(coins, "ETH", [], "all").map(c => c.id), ["ethereum"]);
assert.deepEqual(filterCoins(coins, "", ["bitcoin"], "watch").map(c => c.id), ["bitcoin"]);
assert.match(fmt(1234.5, "USD"), /^\$/);
console.log("Crypto helpers self-check passed.");
