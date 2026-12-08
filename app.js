(() => {
  const fmt = (value, currency = "USD", digits = 2) => new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: digits, notation: value >= 1e9 ? "compact" : "standard" }).format(value || 0);
  const filterCoins = (coins, query, watchlist, filter) => coins.filter(c => (filter !== "watch" || watchlist.includes(c.id)) && (!query || `${c.name} ${c.symbol}`.toLowerCase().includes(query.toLowerCase())));
  const save = (key, value) => localStorage.setItem(`northstar.${key}`, JSON.stringify(value));
  const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(`northstar.${key}`)) ?? fallback; } catch { return fallback; } };
  const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" })[char]);
  const safeImage = value => { try { const url = new URL(value); return url.protocol === "https:" && url.hostname.endsWith(".coingecko.com") ? url.href : ""; } catch { return ""; } };
  const currencyNames = { usd: "USD", eur: "EUR", gbp: "GBP", jpy: "JPY", cad: "CAD" };
  if (typeof module !== "undefined") module.exports = { filterCoins, fmt };
  if (typeof document === "undefined") return;
  const $ = s => document.querySelector(s);
  const els = { body: $("#coins"), search: $("#search"), marketMessage: $("#market-message"), currency: $("#currency"), chart: $("#chart"), chartState: $("#chart-state"), holdingCoin: $("#holding-coin"), alertCoin: $("#alert-coin") };
  let coins = [], watchlist = load("watchlist", []), holdings = load("holdings", {}), alerts = load("alerts", []), chartId = "bitcoin", chartDays = 1, filter = "all", displayCurrency = load("currency", "usd"), cached = load("market-cache", null), lastFetch = 0;
  els.currency.value = displayCurrency;
  const currencyCode = () => currencyNames[displayCurrency] || "USD";
  const refreshSelectors = () => [els.holdingCoin, els.alertCoin].forEach(select => { const selected = select.value; select.innerHTML = coins.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${escapeHtml(c.symbol.toUpperCase())})</option>`).join(""); if (coins.some(c => c.id === selected)) select.value = selected; });
  const render = () => {
    const found = filterCoins(coins, els.search.value.trim(), watchlist, filter);
    $("#asset-count").textContent = coins.length || "—";
    $("#watch-count").textContent = `${watchlist.length} asset${watchlist.length === 1 ? "" : "s"}`;
    $("#watch-filter-count").textContent = watchlist.length;
    const btc = coins.find(c => c.id === "bitcoin");
    $("#btc-price").textContent = btc ? fmt(btc.current_price, currencyCode()) : "—";
    $("#btc-change").textContent = btc ? `${btc.price_change_percentage_24h >= 0 ? "+" : ""}${(btc.price_change_percentage_24h || 0).toFixed(2)}% today` : "Waiting for market data";
    $("#btc-change").className = `stat-foot ${btc?.price_change_percentage_24h >= 0 ? "positive" : "negative"}`;
    els.body.innerHTML = found.length ? found.map(c => `<tr><td><div class="coin-cell"><img src="${escapeHtml(safeImage(c.image))}" alt="" loading="lazy"><span><button class="coin-select" data-select="${escapeHtml(c.id)}" aria-label="Show ${escapeHtml(c.name)} price chart"><span class="coin-name">${escapeHtml(c.name)}</span><span class="coin-symbol">${escapeHtml(c.symbol.toUpperCase())}</span></button></span></div></td><td>${fmt(c.current_price, currencyCode())}</td><td><span class="change-pill ${c.price_change_percentage_24h < 0 ? "down" : ""}">${c.price_change_percentage_24h >= 0 ? "+" : ""}${(c.price_change_percentage_24h || 0).toFixed(2)}%</span></td><td>${fmt(c.market_cap, currencyCode(), 0)}</td><td><button class="star ${watchlist.includes(c.id) ? "saved" : ""}" data-watch="${escapeHtml(c.id)}" aria-label="${watchlist.includes(c.id) ? "Remove from" : "Add to"} watchlist" aria-pressed="${watchlist.includes(c.id)}">★</button></td></tr>`).join("") : `<tr><td colspan="5" class="empty">${coins.length ? "No assets match your search." : "Market data is unavailable. Try refreshing."}</td></tr>`;
    els.body.querySelectorAll("[data-select]").forEach(button => button.onclick = () => { chartId = button.dataset.select; render(); drawChart(); });
    els.body.querySelectorAll("[data-watch]").forEach(button => button.onclick = () => { const id = button.dataset.watch; watchlist = watchlist.includes(id) ? watchlist.filter(x => x !== id) : [...watchlist, id]; save("watchlist", watchlist); render(); });
    renderHoldings(); renderAlerts();
    const selected = coins.find(c => c.id === chartId) || coins[0];
    if (selected && selected.id !== chartId && !coins.some(c => c.id === chartId)) chartId = selected.id;
    if (selected) { $("#detail-title").textContent = selected.name; $("#detail-symbol").textContent = selected.symbol.toUpperCase(); $("#detail-price").textContent = fmt(selected.current_price, currencyCode()); $("#detail-change").textContent = `${selected.price_change_percentage_24h >= 0 ? "+" : ""}${(selected.price_change_percentage_24h || 0).toFixed(2)}% in 24h`; $("#detail-change").className = `detail-change ${selected.price_change_percentage_24h >= 0 ? "positive" : "negative"}`; }
  };
  const renderHoldings = () => {
    const entries = Object.entries(holdings).filter(([id, amount]) => amount > 0 && coins.some(c => c.id === id));
    $("#holdings").innerHTML = entries.length ? entries.map(([id, amount]) => { const c = coins.find(x => x.id === id); return `<li><span>${escapeHtml(c.name)} · ${escapeHtml(amount)}</span><span>${fmt(c.current_price * amount, currencyCode())}</span></li>`; }).join("") : '<li class="muted">Add an asset to track its value.</li>';
    $("#portfolio-total strong").textContent = fmt(entries.reduce((sum, [id, amount]) => sum + coins.find(c => c.id === id).current_price * amount, 0), currencyCode());
  };
  const renderAlerts = () => { $("#alerts").innerHTML = alerts.map((a, i) => { const currency = currencyNames[String(a.currency || "usd").toLowerCase()] || "USD"; return `<li><span>${escapeHtml(coins.find(c => c.id === a.id)?.name || a.id)} target ${fmt(a.price, currency)}</span><button class="star" data-remove-alert="${i}" aria-label="Remove price alert">×</button></li>`; }).join(""); $("#alerts").querySelectorAll("[data-remove-alert]").forEach(b => b.onclick = () => { alerts.splice(+b.dataset.removeAlert, 1); save("alerts", alerts); renderAlerts(); }); };
  const checkAlerts = () => { alerts = alerts.filter(alert => { const coin = coins.find(c => c.id === alert.id), currency = currencyNames[String(alert.currency || "usd").toLowerCase()] || "USD"; if (coin && currency === currencyCode() && coin.current_price >= alert.price) { if ("Notification" in window && Notification.permission === "granted") new Notification(`${coin.name} reached your target`, { body: `Now ${fmt(coin.current_price, currency)} (target ${fmt(alert.price, currency)})` }); return false; } return true; }); save("alerts", alerts); };
  async function fetchCoins(force = false) {
    $("#market-status").textContent = "Updating market…";
    if (cached?.currency === displayCurrency && cached.at && Date.now() - cached.at < 60000 && !force) { coins = cached.data; lastFetch = cached.at; render(); $("#market-status").textContent = "Market open"; $("#updated-at").textContent = `Updated ${new Date(lastFetch).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}`; return; }
    try {
      const response = await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=${displayCurrency}&order=market_cap_desc&per_page=50&page=1&sparkline=false&price_change_percentage=24h`);
      if (!response.ok) throw Error(response.status === 429 ? "Rate limit reached. Showing the last saved prices where available." : `Market request failed (${response.status}).`);
      coins = await response.json(); if (!Array.isArray(coins)) throw Error("Unexpected market response.");
      cached = { at: Date.now(), data: coins, currency: displayCurrency }; save("market-cache", cached); lastFetch = cached.at; refreshSelectors(); render(); checkAlerts();
      $("#market-status").textContent = "Market open"; $("#updated-at").textContent = `Updated ${new Date(lastFetch).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}`; els.marketMessage.textContent = "";
    } catch (error) { coins = cached?.currency === displayCurrency ? cached.data : []; refreshSelectors(); render(); $("#market-status").textContent = coins.length ? "Showing saved prices" : "Market unavailable"; els.marketMessage.textContent = `${error.message}${coins.length ? " Cached data is shown." : " Check your connection and try again."}`; }
  }
  async function drawChart() {
    const canvas = els.chart, box = canvas.getBoundingClientRect(), ratio = window.devicePixelRatio || 1;
    canvas.width = box.width * ratio; canvas.height = box.height * ratio;
    const ctx = canvas.getContext("2d"); ctx.scale(ratio, ratio);
    if (!box.width || !coins.length) return;
    els.chartState.textContent = "Loading price history…"; els.chartState.hidden = false;
    try {
      const response = await fetch(`https://api.coingecko.com/api/v3/coins/${chartId}/market_chart?vs_currency=${displayCurrency}&days=${chartDays}`);
      if (!response.ok) throw Error("Price history is temporarily unavailable.");
      const data = await response.json(), prices = data.prices?.map(p => p[1]);
      if (!prices?.length) throw Error("No chart data for this range.");
      const min = Math.min(...prices), max = Math.max(...prices), pad = 8, w = box.width, h = box.height;
      ctx.clearRect(0, 0, w, h); ctx.strokeStyle = "#263a39"; ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, h * i / 4); ctx.lineTo(w, h * i / 4); ctx.stroke(); }
      const grad = ctx.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, "#79e0b055"); grad.addColorStop(1, "#79e0b000");
      ctx.beginPath(); prices.forEach((price, i) => { const x = pad + i / (prices.length - 1) * (w - pad * 2), y = h - pad - (price - min) / (max - min || 1) * (h - pad * 2); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.lineTo(w - pad, h); ctx.lineTo(pad, h); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
      ctx.beginPath(); prices.forEach((price, i) => { const x = pad + i / (prices.length - 1) * (w - pad * 2), y = h - pad - (price - min) / (max - min || 1) * (h - pad * 2); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.strokeStyle = "#83e5b7"; ctx.lineWidth = 2; ctx.stroke();
      els.chartState.hidden = true;
    } catch (error) { els.chartState.textContent = error.message; els.chartState.hidden = false; }
  }
  els.search.oninput = render;
  els.currency.onchange = () => { displayCurrency = els.currency.value; save("currency", displayCurrency); fetchCoins(true); drawChart(); };
  $("#refresh").onclick = () => fetchCoins(true);
  document.querySelectorAll(".filter").forEach(b => b.onclick = () => { filter = b.dataset.filter; document.querySelectorAll(".filter").forEach(x => x.classList.toggle("active", x === b)); render(); });
  document.querySelectorAll(".range").forEach(b => b.onclick = () => { chartDays = +b.dataset.days; document.querySelectorAll(".range").forEach(x => x.classList.toggle("active", x === b)); drawChart(); });
  $("#holding-form").onsubmit = e => { e.preventDefault(); holdings[els.holdingCoin.value] = (holdings[els.holdingCoin.value] || 0) + +$("#holding-amount").value; save("holdings", holdings); $("#holding-amount").value = ""; renderHoldings(); };
  $("#alert-form").onsubmit = async e => { e.preventDefault(); if (!("Notification" in window)) { els.marketMessage.textContent = "This browser does not support notifications."; return; } const permission = await Notification.requestPermission(); if (permission !== "granted") { els.marketMessage.textContent = "Allow browser notifications to receive price alerts."; return; } alerts.push({ id: els.alertCoin.value, price: +$("#alert-price").value, currency: currencyCode() }); save("alerts", alerts); $("#alert-price").value = ""; renderAlerts(); };
  document.querySelectorAll(".filter").forEach(b => b.onclick = () => { filter = b.dataset.filter; document.querySelectorAll(".filter").forEach(x => x.classList.toggle("active", x === b)); render(); });
  window.addEventListener("resize", drawChart);
  $("#market-date").textContent = new Intl.DateTimeFormat(undefined, { weekday:"short", month:"short", day:"numeric" }).format(new Date());
  fetchCoins(); setInterval(() => fetchCoins(true), 60000); setInterval(drawChart, 60000);
  setTimeout(drawChart, 1000);
})();
