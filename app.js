// gunakan proxy agar Binance bisa diakses dari GitHub Pages
const BINANCE_API = "https://corsproxy.io/?https://api.binance.com/api/v3";

let scanInterval = null;
let chart = null;

// ambil top USDT pairs by volume
async function getTopUSDT(n) {
  const res = await fetch(`${BINANCE_API}/ticker/24hr`);
  const data = await res.json();
  return data
    .filter(d => d.symbol.endsWith("USDT"))
    .sort((a, b) => parseFloat(b.quoteVolume) - parseFloat(a.quoteVolume))
    .slice(0, n);
}

// ambil data kline
async function getKlines(symbol, interval, limit = 200) {
  const url = `${BINANCE_API}/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
  const res = await fetch(url);
  return await res.json();
}

// analisa simple: golden cross + RR 1:3
function analyzeKlines(klines, modal, riskPercent) {
  const closes = klines.map(k => parseFloat(k[4]));
  const price = closes[closes.length - 1];

  // moving averages
  const ma50 = closes.slice(-50).reduce((a, b) => a + b) / 50;
  const ma200 = closes.slice(-200).reduce((a, b) => a + b) / 200;

  let signal = "NEUTRAL";
  if (ma50 > ma200) signal = "LONG";
  else if (ma50 < ma200) signal = "SHORT";

  // risk management
  const risk = (modal * riskPercent) / 100;
  const sl = signal === "LONG" ? price * 0.98 : price * 1.02;
  const tp = signal === "LONG" ? price + (price - sl) * 3 : price - (sl - price) * 3;

  return { price, signal, sl, tp };
}

// render hasil
function renderTable(results) {
  const tbody = document.querySelector("#hasil tbody");
  tbody.innerHTML = "";
  results.forEach(r => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${r.symbol}</td>
      <td>${r.analysis.price.toFixed(4)}</td>
      <td>${r.analysis.signal}</td>
      <td>${r.analysis.sl.toFixed(4)}</td>
      <td>${r.analysis.tp.toFixed(4)}</td>
      <td><button onclick="showChart('${r.symbol}')">Chart</button></td>
    `;
    tbody.appendChild(tr);
  });
}

// tampilkan chart
async function showChart(symbol) {
  const tf = document.querySelector("#timeframe").value;
  const klines = await getKlines(symbol, tf, 100);

  const labels = klines.map(k => new Date(k[0]).toLocaleDateString());
  const closes = klines.map(k => parseFloat(k[4]));

  const ctx = document.getElementById("chart").getContext("2d");
  if (chart) chart.destroy();

  chart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [{
        label: symbol,
        data: closes,
        borderColor: "#00ff66",
        fill: false
      }]
    }
  });
}

// mulai scan
async function scan() {
  const tf = document.querySelector("#timeframe").value;
  const modal = parseFloat(document.querySelector("#modal").value);
  const risk = parseFloat(document.querySelector("#risk").value);
  const topN = parseInt(document.querySelector("#topN").value);

  const pairs = await getTopUSDT(topN);
  const results = [];

  for (let p of pairs) {
    try {
      const klines = await getKlines(p.symbol, tf, 200);
      const analysis = analyzeKlines(klines, modal, risk);
      results.push({ symbol: p.symbol, analysis });
    } catch (e) {
      console.error("Error:", e);
    }
  }

  renderTable(results);
  localStorage.setItem("history", JSON.stringify(results));
  document.getElementById("history").textContent = JSON.stringify(results, null, 2);
}

document.getElementById("startBtn").addEventListener("click", () => {
  scan();
  scanInterval = setInterval(scan, 300000); // auto refresh 5 menit
});

document.getElementById("stopBtn").addEventListener("click", () => {
  clearInterval(scanInterval);
});

document.getElementById("clearHistory").addEventListener("click", () => {
  localStorage.removeItem("history");
  document.getElementById("history").textContent = "";
});

document.getElementById("downloadHistory").addEventListener("click", () => {
  const history = localStorage.getItem("history") || "[]";
  const blob = new Blob([history], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "history.json";
  a.click();
});

// load history awal
document.addEventListener("DOMContentLoaded", () => {
  const history = localStorage.getItem("history");
  if (history) document.getElementById("history").textContent = history;
});
