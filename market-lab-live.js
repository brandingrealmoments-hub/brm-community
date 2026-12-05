(function () {
  "use strict";
  const client = window.brmSupabaseClient;
  const root = document.getElementById("marketlab");
  if (!client || !root) return;

  const $ = (id) => document.getElementById(id);
  const fmt = (n, digits = 0) => Number(n || 0).toLocaleString("en-US", {
    minimumFractionDigits: digits, maximumFractionDigits: digits
  });
  const state = { user: null, assets: [], positions: [], orders: [], history: [], balance: 0, feePercent: 10, enabled: false, busy: false };

  const message = $("brmLabMessage");
  const submit = $("brmLabBuy");
  const amountInput = $("brmLabAmount");
  const assetSelect = $("brmLabAsset");
  const statusPill = root.querySelector(".brm-market-status");
  const resetButton = $("brmLabReset");

  function selectedAsset() {
    return state.assets.find((asset) => asset.id === assetSelect.value) ||
      state.assets[0] || null;
  }

  function setMessage(text) {
    if (message) message.textContent = text;
  }

  function setLocked(text) {
    if (statusPill) statusPill.textContent = text;
    if (submit) {
      submit.disabled = true;
      submit.textContent = "Trading unavailable";
    }
  }

  function renderAssets() {
    const previous = assetSelect.value;
    assetSelect.replaceChildren();
    state.assets.forEach((asset) => {
      const option = document.createElement("option");
      option.value = asset.id;
      option.textContent = asset.name + " (" + asset.symbol + ")";
      assetSelect.appendChild(option);
    });
    if (state.assets.some((asset) => asset.id === previous)) assetSelect.value = previous;

    root.querySelectorAll("[data-brm-asset]").forEach((button) => {
      const asset = state.assets.find((item) =>
        item.name === button.dataset.brmAsset || item.id === button.dataset.brmAsset
      );
      if (!asset) return;
      button.dataset.brmAsset = asset.id;
      button.onclick = () => {
        assetSelect.value = asset.id;
        root.querySelectorAll("[data-brm-asset]").forEach((item) =>
          item.classList.toggle("selected", item === button)
        );
        renderQuote();
      };
      const price = button.querySelector(".brm-market-price");
      const change = button.querySelector(".brm-market-change");
      if (price) {
        price.replaceChildren(document.createTextNode(fmt(asset.price_brm, 2) + " BRM"));
        const small = document.createElement("small");
        small.textContent = "per internal unit";
        price.appendChild(small);
      }
      if (change) {
        change.className = "brm-market-change";
        change.textContent = fmt(asset.reserve_brm) + " BRM reserve";
      }
    });
    if (state.assets[0] && !assetSelect.value) assetSelect.value = state.assets[0].id;
  }

  function renderReserveChart() {
    const chart = $("brmLabReserveChart");
    if (!chart) return;
    const history = state.history.slice().sort((a, b) => new Date(a.recorded_at) - new Date(b.recorded_at));
    const symbols = ["BRMI", "CRAI", "LSKI"];
    const now = new Date();
    const weekStart = new Date(now);
    const day = (weekStart.getDay() + 6) % 7;
    weekStart.setDate(weekStart.getDate() - day);
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const x0 = 72, x1 = 610, y0 = 34, y1 = 210;
    const nowMs = now.getTime(), startMs = weekStart.getTime(), endMs = weekEnd.getTime();
    const x = (time) => x0 + Math.max(0, Math.min(1, (time - startMs) / (endMs - startMs))) * (x1 - x0);
    const series = symbols.map((symbol) => {
      const rows = history.filter((row) => row.symbol === symbol && Number.isFinite(Number(row.reserve_brm)));
      const prior = rows.filter((row) => new Date(row.recorded_at).getTime() < startMs).pop();
      const currentWeek = rows.filter((row) => {
        const t = new Date(row.recorded_at).getTime();
        return t >= startMs && t <= nowMs;
      });
      const points = [];
      if (prior) points.push({ time: startMs, value: Number(prior.reserve_brm) });
      currentWeek.forEach((row) => points.push({ time: new Date(row.recorded_at).getTime(), value: Number(row.reserve_brm) }));
      if (!points.length && rows.length) {
        const first = rows.find((row) => new Date(row.recorded_at).getTime() <= nowMs) || rows[0];
        points.push({ time: Math.max(startMs, new Date(first.recorded_at).getTime()), value: Number(first.reserve_brm) });
      }
      return { symbol, points };
    });
    const values = series.flatMap((item) => item.points.map((point) => point.value));
    const minValue = values.length ? Math.min(...values) : 0;
    const maxValue = values.length ? Math.max(...values) : 1;
    const padding = Math.max((maxValue - minValue) * 0.18, maxValue * 0.015, 1);
    const low = Math.max(0, minValue - padding), high = maxValue + padding;
    const y = (value) => y1 - (value - low) / (high - low || 1) * (y1 - y0);
    chart.querySelectorAll("#brmLabChartYAxis text").forEach((label, i) => {
      label.textContent = fmt(high - (high - low) * i / 4);
    });
    chart.querySelectorAll("[data-line-symbol]").forEach((path) => {
      const item = series.find((entry) => entry.symbol === path.dataset.lineSymbol);
      const pts = item ? item.points : [];
      let d = "";
      if (pts.length) {
        d = "M" + x(pts[0].time).toFixed(1) + "," + y(pts[0].value).toFixed(1);
        pts.slice(1).forEach((point) => {
          const px = x(point.time).toFixed(1);
          d += " H" + px + " V" + y(point.value).toFixed(1);
        });
        d += " H" + x(nowMs).toFixed(1);
      }
      path.setAttribute("d", d);
    });
    const pointsGroup = $("brmLabChartPoints");
    pointsGroup.replaceChildren();
    series.forEach((item) => {
      if (!item.points.length) return;
      const last = item.points[item.points.length - 1];
      const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      dot.setAttribute("cx", x(nowMs)); dot.setAttribute("cy", y(last.value)); dot.setAttribute("r", "4.5");
      dot.setAttribute("fill", item.symbol === "BRMI" ? "#d7b56d" : item.symbol === "CRAI" ? "#79b9d2" : "#b69bdc");
      pointsGroup.appendChild(dot);
    });
    const cursor = $("brmLabChartNow");
    if (cursor) {
      const cx = x(nowMs);
      cursor.setAttribute("x1", cx); cursor.setAttribute("x2", cx);
      cursor.setAttribute("y1", y0); cursor.setAttribute("y2", y1);
    }
    const labels = $("brmLabChartXAxis")?.querySelectorAll("text") || [];
    const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    labels.forEach((label, i) => {
      if (i >= 7) return;
      const tick = new Date(weekStart);
      tick.setDate(tick.getDate() + i);
      label.textContent = dayNames[i];
      label.setAttribute("x", x(tick.getTime()));
      label.setAttribute("text-anchor", i === 0 ? "start" : i === 6 ? "end" : "middle");
    });
    const note = $("brmLabChartNote");
    if (note) note.textContent = "Live weekly timeline · Monday through Sunday, 24/7. The clock advances continuously; each line holds its latest verified reserve balance and steps up or down only when a real reserve update is recorded.";
  }

  function renderPositions() {
    const box = $("brmLabHoldings");
    box.replaceChildren();
    const rows = state.positions.filter((position) => Number(position.units) > 0);
    if (!rows.length) {
      const empty = document.createElement("div");
      empty.className = "brm-empty-state";
      empty.textContent = "No market positions yet.";
      box.appendChild(empty);
      return;
    }
    rows.forEach((position) => {
      const asset = state.assets.find((item) => item.id === position.asset_id);
      const row = document.createElement("div");
      row.className = "activity";
      const name = document.createElement("span");
      name.textContent = (asset?.name || "Market asset") + " · " + (asset?.symbol || "");
      const value = document.createElement("strong");
      value.textContent = fmt(position.units, 8) + " units";
      row.append(name, value);
      box.appendChild(row);
    });
  }

  function renderOrders() {
    const box = $("brmLabHistory");
    box.replaceChildren();
    if (!state.orders.length) {
      const empty = document.createElement("div");
      empty.className = "brm-empty-state";
      empty.textContent = "Your completed market orders will appear here.";
      box.appendChild(empty);
      return;
    }
    state.orders.forEach((order) => {
      const asset = state.assets.find((item) => item.id === order.asset_id);
      const row = document.createElement("div");
      row.className = "activity";
      const label = document.createElement("span");
      label.textContent = order.side.toUpperCase() + " · " + (asset?.symbol || "BRM");
      const small = document.createElement("small");
      small.textContent = new Date(order.created_at).toLocaleString() +
        " · " + fmt(order.units, 8) + " units";
      label.appendChild(small);
      const value = document.createElement("strong");
      value.textContent = fmt(order.gross_brm) + " BRM gross";
      const fee = document.createElement("small");
      fee.textContent = fmt(order.owner_fee_brm) + " BRM Owner fee";
      value.appendChild(fee);
      row.append(label, value);
      box.appendChild(row);
    });
  }

  function renderQuote() {
    const asset = selectedAsset();
    const raw = Math.max(0, Number(amountInput.value) || 0);
    const side = $("brmLabBuyTab").classList.contains("active") ? "buy" : "sell";
    const amount = side === "buy" ? Math.floor(raw) : Math.round(raw * 1e8) / 1e8;
    const gross = side === "buy" ? amount : Math.floor(amount * Number(asset?.price_brm || 0));
    const fee = Math.ceil(gross * state.feePercent / 100);
    const net = Math.max(0, gross - fee);
    const units = side === "buy"
      ? (asset?.price_brm ? net / Number(asset.price_brm) : 0)
      : amount;

    $("brmLabGross").textContent = fmt(gross) + " BRM";
    $("brmLabFee").textContent = fmt(fee) + " BRM";
    $("brmLabNetLabel").textContent = side === "buy" ? "Units credited" : "BRM returned";
    $("brmLabNet").textContent = side === "buy"
      ? fmt(units, 8) + " units"
      : fmt(net) + " BRM";
    $("brmLabOrderTitle").textContent = (side === "buy" ? "Buy " : "Sell ") + (asset?.name || "market asset");
    $("brmLabBuy").textContent = side === "buy" ? "Place reserve buy order" : "Place reserve sell order";
    $("brmLabBuyTab").classList.toggle("active", side === "buy");
    $("brmLabSellTab").classList.toggle("active", side === "sell");
    amountInput.step = side === "buy" ? "1" : "0.00000001";
    amountInput.min = side === "buy" ? "2" : "0.00000001";
    const canSubmit = !!state.user && state.enabled && !!asset && !state.busy && gross >= 2;
    submit.disabled = !canSubmit;
    if (!state.user) submit.textContent = "Sign in to continue";
    else if (!state.enabled) submit.textContent = "Live trading is OFF";
    else if (state.busy) submit.textContent = "Processing order…";
    else submit.textContent = side === "buy" ? "Place reserve buy order" : "Place reserve sell order";
  }

  function render() {
    const pageIntro = root.querySelector(".brm-pro-topbar p");
    if (pageIntro) pageIntro.textContent = "View your live wallet, platform reserve markets, positions and completed orders.";
    const overline = root.querySelector(".brm-card-head .brm-overline");
    if (overline) overline.textContent = "YOUR LIVE BRM WALLET BALANCE";
    const positive = root.querySelector(".brm-positive");
    if (positive) positive.textContent = "Authenticated wallet · platform reserve markets";
    const marketHeading = root.querySelector(".brm-market-table")?.previousElementSibling?.querySelector("h3");
    if (marketHeading) marketHeading.textContent = "BRMMONEY reserve markets";
    const marketTag = root.querySelector(".brm-market-table")?.parentElement?.querySelector(".brm-muted-tag");
    if (marketTag) marketTag.textContent = "Internal BRM units";
    const marketDisclaimer = root.querySelector(".brm-market-disclaimer");
    if (marketDisclaimer) marketDisclaimer.textContent = "These are internal BRM-denominated market units, not cryptocurrencies or external exchange assets. Starting unit price is set by BRMMONEY."; 
    const orderOverline = root.querySelector(".brm-order-title .brm-overline");
    if (orderOverline) orderOverline.textContent = "RESERVE ORDER TICKET";
    const holdingsOverline = root.querySelector(".brm-holdings-card .brm-overline");
    if (holdingsOverline) holdingsOverline.textContent = "YOUR LIVE POSITIONS";
    const historyHeading = root.querySelector(".brm-order-history")?.previousElementSibling?.querySelector("h3");
    if (historyHeading) historyHeading.textContent = "Recent completed reserve orders";
    const historyOverline = root.querySelector(".brm-order-history")?.previousElementSibling?.querySelector(".brm-overline");
    if (historyOverline) historyOverline.textContent = "YOUR ACTIVITY";
    const amountLabel = root.querySelector("label[for=brmLabAmount]");
    if (amountLabel) {
      amountLabel.firstChild.textContent = $("brmLabBuyTab").classList.contains("active") ? "Buy amount " : "Units to sell ";
      const amountHint = amountLabel.querySelector("small");
      if (amountHint) amountHint.textContent = $("brmLabBuyTab").classList.contains("active") ? "(BRM)" : "(internal units)";
    }
    const feeTotalLabel = root.querySelector(".brm-fee-total span");
    if (feeTotalLabel) feeTotalLabel.textContent = "Owner fee rate";
    const safety = root.querySelector(".brm-market-safety");
    if (safety) safety.innerHTML = "<strong>Market rules:</strong> Internal BRM units only. All completed orders trade against the BRMMONEY platform reserve, never another member. No cash, bank cards, Square payments, external exchange or cash-out is used. Trading stays OFF until the Owner enables it."; 
    $("brmLabPortfolioValue").textContent = fmt(state.balance) + " BRM";
    $("brmLabBalance").textContent = fmt(state.balance) + " BRM available";
    $("brmLabFeeTotal").textContent = "10% per completed order";
    const feeRate = root.querySelector(".brm-fee-rate");
    if (feeRate) feeRate.innerHTML = fmt(state.feePercent) + "<span>%</span>";
    const feeCopy = root.querySelector(".brm-fee-card p");
    if (feeCopy) feeCopy.textContent = "BRM credited to the Owner Zone only when a reserve order completes.";
    const feeFoot = root.querySelector(".brm-fee-card > small");
    if (feeFoot) feeFoot.textContent = "No fee is collected while live trading is OFF.";
    if (statusPill) statusPill.textContent = state.enabled
      ? "LIVE BRM TRADING · PLATFORM RESERVE"
      : "LIVE TRADING OFF · RESERVE MARKETS";
    if (resetButton) resetButton.hidden = true;
    $("brmLabBuy").disabled = !state.user || !state.enabled || state.busy || !state.assets.length;
    renderReserveChart();
    renderPositions();
    renderOrders();
    renderQuote();
  }

  async function refresh() {
    if (state.busy) return;
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) {
      setLocked("MARKET STATUS UNAVAILABLE · ORDERS LOCKED");
      setMessage("We could not verify your sign-in. Refresh the page and try again.");
      return;
    }
    state.user = sessionData.session?.user || null;
    if (!state.user) {
      state.enabled = false;
      state.assets = [];
      state.positions = [];
      state.orders = [];
      state.balance = 0;
      render();
      setLocked("SIGN IN REQUIRED · TRADING OFF");
      setMessage("Sign in to view your BRM balance, market reserves, positions and order history. No orders can be placed while signed out.");
      return;
    }

    setMessage("Loading your BRM wallet and reserve markets…");
    const results = await Promise.all([
      client.from("brm_wallet_balances").select("brm_balance").eq("user_id", state.user.id).maybeSingle(),
      client.from("brm_market_assets").select("id,symbol,name,price_brm,reserve_brm,reserve_units,enabled").eq("enabled", true).order("symbol"),
      client.from("brm_market_positions").select("asset_id,units,updated_at").eq("user_id", state.user.id),
      client.from("brm_market_orders").select("asset_id,side,gross_brm,owner_fee_brm,net_brm,units,price_brm,created_at").eq("user_id", state.user.id).order("created_at", { ascending: false }).limit(10),
      client.from("brm_trade_settings").select("enabled,fee_percent").eq("id", 1).maybeSingle(),
      client.from("brm_market_reserve_history").select("symbol,reserve_brm,recorded_at").in("symbol", ["BRMI","CRAI","LSKI"]).order("recorded_at", { ascending: false }).limit(180)
    ]);
    const failed = results.find((result) => result.error);
    if (failed) {
      state.enabled = false;
      render();
      setLocked("MARKET DATA UNAVAILABLE · ORDERS LOCKED");
      setMessage("Market data could not load securely: " + failed.error.message);
      return;
    }
    state.balance = Number(results[0].data?.brm_balance || 0);
    state.assets = results[1].data || [];
    state.positions = results[2].data || [];
    state.orders = results[3].data || [];
    state.enabled = results[4].data?.enabled === true;
    state.feePercent = Number(results[4].data?.fee_percent ?? 10);
    state.history = (results[5].data || []).slice().reverse();
    renderAssets();
    render();
    setMessage(state.enabled
      ? "Live reserve trading is enabled. Orders execute only against the BRMMONEY platform reserve; no member-to-member trades or card payments."
      : "Connected to your live BRM wallet and reserve markets. Trading is still OFF, so this ticket cannot move tokens.");
  }

  async function placeOrder() {
    if (!state.user || !state.enabled || state.busy) {
      setMessage("Trading is OFF or your sign-in has expired. No BRM was moved.");
      return;
    }
    const asset = selectedAsset();
    const side = $("brmLabBuyTab").classList.contains("active") ? "buy" : "sell";
    const amount = Number(amountInput.value);
    if (!asset || !Number.isFinite(amount) || amount <= 0 || (side === "buy" && (!Number.isInteger(amount) || amount < 2))) {
      setMessage(side === "buy" ? "Enter a whole-number buy amount of at least 2 BRM." : "Enter a valid unit quantity to sell.");
      return;
    }
    const quoteGross = side === "buy" ? Math.floor(amount) : Math.floor(amount * Number(asset.price_brm));
    const quoteFee = Math.ceil(quoteGross * state.feePercent / 100);
    const quoteNet = quoteGross - quoteFee;
    const confirmText = side === "buy"
      ? "Confirm reserve buy: " + fmt(quoteGross) + " BRM total, including " + fmt(quoteFee) + " BRM Owner fee. You receive approximately " + fmt(quoteNet / Number(asset.price_brm), 8) + " " + asset.symbol + " units."
      : "Confirm reserve sale: " + fmt(amount, 8) + " " + asset.symbol + " units. Estimated gross " + fmt(quoteGross) + " BRM, Owner fee " + fmt(quoteFee) + " BRM, net to your wallet " + fmt(quoteNet) + " BRM.";
    if (!window.confirm(confirmText + "\n\nThe counterparty is BRMMONEY's platform reserve, never another member.")) return;

    state.busy = true;
    render();
    setMessage("Submitting your reserve order securely…");
    try {
      const { data, error } = await client.rpc("brm_execute_reserve_trade", {
        p_asset_id: asset.id,
        p_side: side,
        p_amount: amount,
        p_idempotency_key: "market-" + window.crypto.randomUUID()
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "The reserve order was not completed.");
      state.busy = false;
      await refresh();
      setMessage("Order completed. " + fmt(data.gross_brm) + " BRM gross · " +
        fmt(data.owner_fee_brm) + " BRM Owner fee · " + fmt(data.net_brm) +
        " BRM net. Counterparty: BRMMONEY reserve.");
    } catch (error) {
      state.busy = false;
      render();
      setMessage(error?.message || "Order failed. No successful order was reported.");
    }
  }

  $("brmLabAmount").addEventListener("input", renderQuote);
  $("brmLabAsset").addEventListener("change", renderQuote);
  $("brmLabBuyTab").addEventListener("click", renderQuote);
  $("brmLabSellTab").addEventListener("click", renderQuote);
  $("brmLabBuy").addEventListener("click", placeOrder);
  if (resetButton) resetButton.hidden = true;
  root.querySelectorAll(".brm-chart-range button").forEach((button) => button.disabled = true);

  // Keep the weekly time cursor moving and refresh verified reserve snapshots.
  window.setInterval(() => {
    renderReserveChart();
  }, 30000);
  window.setInterval(async () => {
    if (!state.user) return;
    const { data, error } = await client.from("brm_market_reserve_history")
      .select("symbol,reserve_brm,recorded_at")
      .in("symbol", ["BRMI", "CRAI", "LSKI"])
      .order("recorded_at", { ascending: false })
      .limit(180);
    if (!error) {
      state.history = (data || []).slice().reverse();
      renderReserveChart();
    }
  }, 60000);

  client.auth.onAuthStateChange(() => {
    Promise.resolve().then(refresh);
  });
  refresh().catch((error) => {
    setLocked("MARKET DATA UNAVAILABLE · ORDERS LOCKED");
    setMessage(error?.message || "Market data could not load. Orders remain locked.");
  });
})();