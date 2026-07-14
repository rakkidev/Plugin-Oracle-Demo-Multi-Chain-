import React, { useState, useEffect, useMemo, useCallback } from "react";
import { ethers } from "ethers";
import { Search, X, ChevronDown, ChevronsUpDown, Copy, RefreshCw } from "lucide-react";
import "./oracle-dashboard.css";
import pluginLogo from "./plugin-logo.png";

// ---- Your live Flux Aggregator deployments ----
const CONTRACTS = [
  {
    pair: "BNB/USDT",
    asset: "BNB",
    network: "XDC Apothem",
    address: "0x0AC0f93370139e5D9cB7e4748B167DB63425a246",
    rpc: "https://lb.drpc.live/xdc-testnet/AoLbhak5g0f2sdr0_1k6-W5F0nmudskR8as3VjewFaCJ",
    dot: "#2E9B6B",
  },
  {
    pair: "BNB/USDT",
    asset: "BNB",
    network: "BSC Testnet",
    address: "0xaEdF82cB17DFC67ff344Be78Ea41A8774816aCd0",
    rpc: "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
    dot: "#F0B429",
  },
  {
    pair: "BNB/USDT",
    asset: "BNB",
    network: "Sepolia",
    address: "0x9189a2ea02fC475FD72068B315A6BB320B7E9d4f",
    rpc: "https://ethereum-sepolia-rpc.publicnode.com",
    dot: "#8A8FD8",
  },
];

const AGGREGATOR_ABI = [
  "function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)",
  "function decimals() view returns (uint8)",
];

const NETWORKS = ["All Networks", "XDC Apothem", "BSC Testnet", "Sepolia"];
const POLL_MS = 15000;

function truncateAddr(addr) {
  if (!addr) return "—";
  return `${addr.slice(0, 8)}...${addr.slice(-6)}`;
}

function timeAgo(unixSeconds) {
  if (!unixSeconds) return "—";
  const diff = Math.floor(Date.now() / 1000) - unixSeconds;
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

function StatusPill({ status }) {
  if (status === "error") {
    return <span className="od-pill od-pill-pending">NO DATA</span>;
  }
  if (status === "loading") {
    return <span className="od-pill od-pill-pending">LOADING…</span>;
  }
  return (
    <span className="od-pill od-pill-live">
      <span className="od-pill-dot" />
      LIVE
    </span>
  );
}

// fetch one feed's latest round data + decimals directly from the chain
async function fetchFeed(contractDef) {
  try {
    const provider = new ethers.JsonRpcProvider(contractDef.rpc);
    const contract = new ethers.Contract(contractDef.address, AGGREGATOR_ABI, provider);
    const [decimals, round] = await Promise.all([
      contract.decimals(),
      contract.latestRoundData(),
    ]);
    const dec = Number(decimals);
    const answer = Number(round.answer) / 10 ** dec;
    return {
      ...contractDef,
      answer,
      updatedAt: Number(round.updatedAt),
      roundId: Number(round.roundId),
      decimals: dec,
      status: "live",
    };
  } catch (err) {
    return {
      ...contractDef,
      answer: null,
      updatedAt: null,
      roundId: null,
      status: "error",
      error: err?.reason || err?.message || "call failed",
    };
  }
}

export default function OracleFeedDashboard() {
  const [query, setQuery] = useState("");
  const [network, setNetwork] = useState("All Networks");
  const [copiedAddr, setCopiedAddr] = useState(null);
  const [feeds, setFeeds] = useState(
    CONTRACTS.map((c) => ({ ...c, answer: null, updatedAt: null, status: "loading" }))
  );
  const [lastSync, setLastSync] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadFeeds = useCallback(async () => {
    setIsRefreshing(true);
    const results = await Promise.all(CONTRACTS.map(fetchFeed));
    setFeeds(results);
    setLastSync(new Date());
    setIsRefreshing(false);
  }, []);

  useEffect(() => {
    loadFeeds();
    const id = setInterval(loadFeeds, POLL_MS);
    return () => clearInterval(id);
  }, [loadFeeds]);

  const filtered = useMemo(() => {
    return feeds.filter((f) => {
      const matchesQuery =
        query.trim() === "" ||
        f.asset.toLowerCase().includes(query.toLowerCase()) ||
        f.pair.toLowerCase().includes(query.toLowerCase());
      const matchesNetwork = network === "All Networks" || f.network === network;
      return matchesQuery && matchesNetwork;
    });
  }, [feeds, query, network]);

  const liveCount = feeds.filter((f) => f.status === "live").length;

  const copyAddr = (addr) => {
    navigator.clipboard?.writeText(addr);
    setCopiedAddr(addr);
    setTimeout(() => setCopiedAddr(null), 1200);
  };

  return (
    <div className="od-root">
      {/* Header */}
      <div className="od-header">
        <div className="od-brand">
          <img src={pluginLogo} alt="Plugin" className="od-logo" />
          <div className="od-brand-text">
            <div className="od-brand-title">Plugin Oracle Console</div>
            <div className="od-brand-sub">flux monitor · live on-chain reads</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="od-status-summary">
            <strong>{liveCount}</strong> / {feeds.length} feeds reporting
          </div>
          <button
            className="od-reset-btn"
            onClick={loadFeeds}
            disabled={isRefreshing}
            title="Refresh now"
          >
            <RefreshCw size={13} className={isRefreshing ? "od-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="od-controls">
        <div className="od-search">
          <Search size={15} className="od-search-icon" />
          <input
            className="od-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search asset or pair (e.g. BNB)"
          />
          {query && (
            <X size={14} className="od-search-clear" onClick={() => setQuery("")} />
          )}
        </div>

        <div className="od-select-wrap">
          <select
            className="od-select"
            value={network}
            onChange={(e) => setNetwork(e.target.value)}
          >
            {NETWORKS.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          <ChevronDown size={14} className="od-select-chevron" />
        </div>

        {(query || network !== "All Networks") && (
          <button
            className="od-reset-btn"
            onClick={() => { setQuery(""); setNetwork("All Networks"); }}
          >
            <X size={13} /> Reset
          </button>
        )}
      </div>

      {/* Table */}
      <div className="od-table-wrap">
        <div className="od-scroll">
          <table className="od-table">
            <thead>
              <tr className="od-thead-row">
                {["Pair", "Network", "Address", "Answer", "Round", "Updated", "Status"].map((h) => (
                  <th key={h} className="od-th">
                    <span className="od-th-inner">
                      {h}
                      {(h === "Pair" || h === "Answer") && <ChevronsUpDown size={11} />}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((f, idx) => (
                <tr key={idx} className="od-row">
                  <td className="od-td">
                    <div className="od-pair-name">{f.pair}</div>
                    <div className="od-pair-asset">{f.asset}</div>
                  </td>
                  <td className="od-td">
                    <div className="od-network">
                      <span className="od-network-dot" style={{ background: f.dot }} />
                      {f.network}
                    </div>
                  </td>
                  <td className="od-td">
                    <div
                      className="od-addr"
                      onClick={() => copyAddr(f.address)}
                      title={f.address}
                    >
                      {truncateAddr(f.address)}
                      <Copy size={11} />
                      {copiedAddr === f.address && <span className="od-addr-copied">copied</span>}
                    </div>
                  </td>
                  <td className="od-td">
                    <span className="od-answer">
                      {f.status === "live"
                        ? `$${f.answer.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
                        : "—"}
                    </span>
                  </td>
                  <td className="od-td">
                    <span className="od-heartbeat">{f.roundId ?? "—"}</span>
                  </td>
                  <td className="od-td">
                    <span className="od-heartbeat">{timeAgo(f.updatedAt)}</span>
                  </td>
                  <td className="od-td">
                    <StatusPill status={f.status} />
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="od-empty">No feeds match this search.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="od-footer">
        {lastSync ? `last synced: ${lastSync.toLocaleTimeString()}` : "syncing…"} · auto-refresh every {POLL_MS / 1000}s
      </div>
    </div>
  );
}