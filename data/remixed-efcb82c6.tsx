import { useState, useEffect } from "react";
import { Trophy, Plus, Swords, X, Crown, Beer, Undo2, Users, Info, Archive, Copy, Check, Upload } from "lucide-react";

// === Elo config ===
const STARTING_RATING = 1000;
const K_FACTOR = 24;
const STORAGE_KEY = "bpl-v1";

// === Tier system ===
const TIERS = [
  { id: "tin",      name: "Tin",      color: "#8b6f47", min: 0,    max: 899  },
  { id: "bronze",   name: "Bronze",   color: "#cd7f32", min: 900,  max: 974  },
  { id: "silver",   name: "Silver",   color: "#c8cdd1", min: 975,  max: 1049 },
  { id: "gold",     name: "Gold",     color: "#f4c430", min: 1050, max: 1124 },
  { id: "platinum", name: "Platinum", color: "#b8d4d4", min: 1125, max: 1199 },
  { id: "diamond",  name: "Diamond",  color: "#67e8f9", min: 1200, max: 1299 },
  { id: "legend",   name: "Legend",   color: "#e8b4f0", min: 1300, max: Infinity },
];
function getTier(rating) {
  return TIERS.find((t) => rating >= t.min && rating <= t.max) || TIERS[0];
}

function Star({ x, y, r, fill }) {
  const points = [];
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const radius = i % 2 === 0 ? r : r * 0.42;
    points.push(`${x + Math.cos(angle) * radius},${y + Math.sin(angle) * radius}`);
  }
  return <polygon points={points.join(" ")} fill={fill} />;
}

function TierEmblem({ tier, size = 28 }) {
  const dark = "#0e0c0a";
  const symbol = {
    tin: (
      <g fill="none" stroke={dark} strokeWidth="1.6" strokeLinejoin="round">
        <path d="M 11 12 L 12.5 21 L 19.5 21 L 21 12 Z" />
        <path d="M 11 12 L 21 12" />
      </g>
    ),
    bronze: <Star x={16} y={16} r={6} fill={dark} />,
    silver: (
      <g fill={dark}>
        <Star x={12} y={16} r={4.5} />
        <Star x={20} y={16} r={4.5} />
      </g>
    ),
    gold: (
      <g fill={dark}>
        <Star x={11} y={17.5} r={4} />
        <Star x={16} y={11} r={4} />
        <Star x={21} y={17.5} r={4} />
      </g>
    ),
    platinum: (
      <g fill={dark}>
        <path d="M 9 12 L 11 19 L 21 19 L 23 12 L 19.5 15 L 16 10 L 12.5 15 Z" />
        <circle cx="9" cy="12" r="1.2" />
        <circle cx="16" cy="10" r="1.2" />
        <circle cx="23" cy="12" r="1.2" />
        <rect x="11" y="20" width="10" height="1.5" />
      </g>
    ),
    diamond: (
      <g fill={dark}>
        <path d="M 11 13 L 16 8 L 21 13 L 16 24 Z" />
        <path d="M 11 13 L 21 13" stroke={tier.color} strokeWidth="0.8" fill="none" />
        <path d="M 13.5 13 L 16 24 L 18.5 13" stroke={tier.color} strokeWidth="0.5" fill="none" />
      </g>
    ),
    legend: (
      <g fill={dark}>
        <g stroke={dark} strokeWidth="1.2" fill="none" strokeLinecap="round">
          <path d="M 8 16 Q 9 13 11 11" />
          <path d="M 9 18 Q 10 15 12 13" />
          <path d="M 9 14 Q 10 12 12 11" />
          <path d="M 24 16 Q 23 13 21 11" />
          <path d="M 23 18 Q 22 15 20 13" />
          <path d="M 23 14 Q 22 12 20 11" />
        </g>
        <Star x={16} y={17} r={4.5} fill={dark} />
      </g>
    ),
  }[tier.id];

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" style={{ flexShrink: 0 }}>
      <defs>
        <radialGradient id={`g-${tier.id}`} cx="0.35" cy="0.3">
          <stop offset="0" stopColor={tier.color} stopOpacity="1" />
          <stop offset="1" stopColor={tier.color} stopOpacity="0.75" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill={`url(#g-${tier.id})`} stroke={dark} strokeWidth="1" />
      <circle cx="16" cy="16" r="13" fill="none" stroke={dark} strokeWidth="0.4" opacity="0.4" />
      {symbol}
    </svg>
  );
}

const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..700;1,9..144,300..700&family=JetBrains+Mono:wght@400;500;600&display=swap');
  .bpl-display { font-family: 'Fraunces', Georgia, serif; }
  .bpl-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }
  .bpl-body { font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, sans-serif; }
  .bpl-grain {
    position: fixed; inset: 0; pointer-events: none; z-index: 100; opacity: 0.05; mix-blend-mode: overlay;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E");
  }
  .bpl-fade-in { animation: bplFade 0.35s ease-out; }
  @keyframes bplFade { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
  input, select, button { font-family: inherit; }
  select {
    -webkit-appearance: none; -moz-appearance: none; appearance: none;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='%23c9a55c'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E");
    background-repeat: no-repeat; background-position: right 12px center; background-size: 14px; padding-right: 32px;
  }
  input[type=range] { accent-color: #c9a55c; }
`;

function calcChange(rA, rB, aWon, k = K_FACTOR) {
  const expA = 1 / (1 + Math.pow(10, (rB - rA) / 400));
  const actA = aWon ? 1 : 0;
  return Math.round(k * (actA - expA));
}
function teamAvg(ids, players) {
  if (!ids.length) return STARTING_RATING;
  const rs = ids.map((id) => players.find((p) => p.id === id)?.rating ?? STARTING_RATING);
  return rs.reduce((s, r) => s + r, 0) / rs.length;
}
function formatDate(iso) {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  if (diff < 60000) return "just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
  return d.toLocaleDateString();
}

export default function BeerpongLeague() {
  const [data, setData] = useState({ players: [], matches: [] });
  const [tab, setTab] = useState("table");
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [showRanks, setShowRanks] = useState(false);
  const [showBackup, setShowBackup] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await window.storage.get(STORAGE_KEY, true);
        if (r?.value) setData(JSON.parse(r.value));
      } catch (e) {}
      setLoading(false);
    })();
  }, []);

  async function save(next) {
    setData(next);
    try {
      await window.storage.set(STORAGE_KEY, JSON.stringify(next), true);
    } catch (e) {
      console.error("save failed", e);
    }
  }

  function addPlayer(name) {
    const t = name.trim();
    if (!t) return false;
    if (data.players.some((p) => p.name.toLowerCase() === t.toLowerCase())) return false;
    const np = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      name: t, rating: STARTING_RATING, wins: 0, losses: 0, peak: STARTING_RATING,
    };
    save({ ...data, players: [...data.players, np] });
    return true;
  }

  function removePlayer(id) {
    save({ ...data, players: data.players.filter((p) => p.id !== id) });
    setConfirmDelete(null);
  }

  function recordMatch({ team1, team2, winner, cupsRemaining }) {
    const r1 = teamAvg(team1, data.players);
    const r2 = teamAvg(team2, data.players);
    const t1Won = winner === 1;
    const base = calcChange(r1, r2, t1Won);
    const mult = cupsRemaining != null ? 1 + cupsRemaining / 20 : 1;
    const t1Delta = Math.round(base * mult);
    const t2Delta = -t1Delta;
    const changes = {};
    const newPlayers = data.players.map((p) => {
      const u = { ...p };
      if (team1.includes(p.id)) {
        u.rating += t1Delta; changes[p.id] = t1Delta;
        if (t1Won) u.wins++; else u.losses++;
      } else if (team2.includes(p.id)) {
        u.rating += t2Delta; changes[p.id] = t2Delta;
        if (!t1Won) u.wins++; else u.losses++;
      }
      if (u.rating > (u.peak || STARTING_RATING)) u.peak = u.rating;
      return u;
    });
    const match = {
      id: Date.now().toString(), date: new Date().toISOString(),
      mode: team1.length === 1 ? "1v1" : "2v2",
      team1, team2, winner, cupsRemaining, changes,
    };
    save({ players: newPlayers, matches: [match, ...data.matches] });
    setTab("table");
  }

  function undoLastMatch() {
    if (!data.matches.length) return;
    const last = data.matches[0];
    const t1Won = last.winner === 1;
    const newPlayers = data.players.map((p) => {
      const u = { ...p };
      if (last.changes[p.id] != null) {
        u.rating -= last.changes[p.id];
        if (last.team1.includes(p.id)) {
          if (t1Won) u.wins--; else u.losses--;
        } else if (last.team2.includes(p.id)) {
          if (!t1Won) u.wins--; else u.losses--;
        }
      }
      return u;
    });
    save({ players: newPlayers, matches: data.matches.slice(1) });
    setConfirmUndo(false);
  }

  if (loading) {
    return (
      <div className="bpl-display flex items-center justify-center" style={{ minHeight: "100vh", background: "#0e0c0a", color: "#c9a55c" }}>
        <style>{STYLES}</style>
        <div className="text-2xl italic">loading the league…</div>
      </div>
    );
  }

  const sorted = [...data.players].sort((a, b) => b.rating - a.rating);

  return (
    <div className="bpl-body" style={{ minHeight: "100vh", background: "#0e0c0a", color: "#f5ead8" }}>
      <style>{STYLES}</style>
      <div className="bpl-grain" />

      <div className="mx-auto max-w-2xl pt-8 pb-32" style={{ paddingLeft: 20, paddingRight: 20 }}>
        <header className="mb-8">
          <div style={{ borderBottom: "1px solid #2a2520", paddingBottom: 24 }}>
            <div className="flex items-baseline justify-between mb-1">
              <span className="bpl-mono uppercase" style={{ color: "#c9a55c", fontSize: 10, letterSpacing: "0.3em" }}>
                Est. MMXXVI
              </span>
              <span className="bpl-mono uppercase" style={{ color: "#6b6356", fontSize: 10, letterSpacing: "0.25em" }}>
                № {data.matches.length.toString().padStart(3, "0")}
              </span>
            </div>
            <h1 className="bpl-display" style={{ fontSize: "clamp(40px, 11vw, 64px)", lineHeight: 1, letterSpacing: "-0.02em", fontWeight: 300 }}>
              <span className="italic" style={{ color: "#c9a55c" }}>The </span>
              <span style={{ fontWeight: 600 }}>Beerpong</span>
              <br />
              <span style={{ fontWeight: 600 }}>League</span>
            </h1>
            <div className="flex items-center justify-between" style={{ marginTop: 12 }}>
              <p className="bpl-mono uppercase" style={{ color: "#8a8175", fontSize: 10, letterSpacing: "0.25em" }}>
                {data.players.length} contender{data.players.length === 1 ? "" : "s"} · {data.matches.length} match{data.matches.length === 1 ? "" : "es"}
              </p>
              <div className="flex items-center" style={{ gap: 16 }}>
                <button
                  onClick={() => setShowBackup(true)}
                  className="bpl-mono uppercase flex items-center gap-1.5"
                  style={{ fontSize: 10, letterSpacing: "0.25em", color: "#c9a55c", background: "transparent", border: "none", cursor: "pointer", padding: 0 }}
                >
                  <Archive size={11} />
                  Backup
                </button>
                <button
                  onClick={() => setShowRanks(true)}
                  className="bpl-mono uppercase flex items-center gap-1.5"
                  style={{ fontSize: 10, letterSpacing: "0.25em", color: "#c9a55c", background: "transparent", border: "none", cursor: "pointer", padding: 0 }}
                >
                  <Info size={11} />
                  Ranks
                </button>
              </div>
            </div>
          </div>
        </header>

        <nav className="flex" style={{ borderBottom: "1px solid #2a2520", marginBottom: 32, gap: 4 }}>
          {[{ id: "table", label: "Table" }, { id: "match", label: "New Match" }, { id: "history", label: "History" }].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className="bpl-mono uppercase"
              style={{
                fontSize: 11, letterSpacing: "0.2em", padding: "12px 16px",
                color: tab === t.id ? "#f5ead8" : "#6b6356",
                borderBottom: tab === t.id ? "2px solid #c9a55c" : "2px solid transparent",
                marginBottom: -1, transition: "color 0.15s",
              }}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <main className="bpl-fade-in" key={tab}>
          {tab === "table" && (
            <Leaderboard
              players={sorted}
              addPlayer={addPlayer}
              confirmDelete={confirmDelete}
              setConfirmDelete={setConfirmDelete}
              removePlayer={removePlayer}
            />
          )}
          {tab === "match" && <MatchForm players={data.players} onSubmit={recordMatch} />}
          {tab === "history" && <HistoryView data={data} onUndo={() => setConfirmUndo(true)} />}
        </main>

        <footer style={{ marginTop: 64, paddingTop: 24, borderTop: "1px solid #2a2520" }}>
          <p className="bpl-mono uppercase" style={{ color: "#3a342d", fontSize: 9, letterSpacing: "0.25em", textAlign: "center" }}>
            Elo K={K_FACTOR} · Base {STARTING_RATING} · Shared league data
          </p>
        </footer>
      </div>

      {showBackup && (
        <BackupModal data={data} onClose={() => setShowBackup(false)} onImport={(d) => save(d)} />
      )}

      {showRanks && (
        <Modal onClose={() => setShowRanks(false)}>
          <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
            <p className="bpl-display italic" style={{ fontSize: 24 }}>Ranks</p>
            <button onClick={() => setShowRanks(false)} style={{ color: "#6b6356", background: "transparent", border: "none", cursor: "pointer" }}>
              <X size={18} />
            </button>
          </div>
          <div style={{ borderTop: "1px solid #2a2520" }}>
            {[...TIERS].reverse().map((t) => (
              <div key={t.id} className="flex items-center" style={{ padding: "10px 0", borderBottom: "1px solid #2a2520", gap: 12 }}>
                <TierEmblem tier={t} size={32} />
                <div className="flex-1">
                  <div className="bpl-display" style={{ fontSize: 18, color: t.color }}>{t.name}</div>
                  <div className="bpl-mono uppercase" style={{ fontSize: 9, letterSpacing: "0.2em", color: "#8a8175", marginTop: 2 }}>
                    {t.max === Infinity ? `${t.min}+` : `${t.min}–${t.max}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="bpl-mono uppercase" style={{ fontSize: 9, letterSpacing: "0.2em", color: "#6b6356", marginTop: 16, textAlign: "center" }}>
            Everyone starts at {STARTING_RATING} · Silver
          </p>
        </Modal>
      )}

      {confirmUndo && (
        <Modal onClose={() => setConfirmUndo(false)}>
          <p className="bpl-display" style={{ fontSize: 22, marginBottom: 8 }}>Undo last match?</p>
          <p className="bpl-mono uppercase" style={{ color: "#8a8175", fontSize: 11, letterSpacing: "0.2em", marginBottom: 24 }}>
            Reverses ratings & W/L
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setConfirmUndo(false)}
              className="bpl-mono uppercase"
              style={{ flex: 1, padding: "12px 0", fontSize: 11, letterSpacing: "0.2em", border: "1px solid #2a2520", color: "#8a8175", background: "transparent" }}
            >
              Cancel
            </button>
            <button
              onClick={undoLastMatch}
              className="bpl-mono uppercase"
              style={{ flex: 1, padding: "12px 0", fontSize: 11, letterSpacing: "0.2em", background: "#bd5050", color: "#f5ead8", border: "1px solid #bd5050", fontWeight: 600 }}
            >
              Undo
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function BackupModal({ data, onClose, onImport }) {
  const [mode, setMode] = useState("export");
  const [importText, setImportText] = useState("");
  const [copied, setCopied] = useState(false);
  const [importError, setImportError] = useState("");
  const [confirmingImport, setConfirmingImport] = useState(false);

  const exportText = JSON.stringify(data, null, 2);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(exportText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      // fallback: select the textarea text
      const ta = document.getElementById("bpl-export-ta");
      if (ta) { ta.select(); document.execCommand("copy"); setCopied(true); setTimeout(() => setCopied(false), 1500); }
    }
  }

  function handleImport() {
    setImportError("");
    try {
      const parsed = JSON.parse(importText);
      if (!parsed || !Array.isArray(parsed.players) || !Array.isArray(parsed.matches)) {
        setImportError("Invalid format");
        return;
      }
      onImport(parsed);
      onClose();
    } catch (e) {
      setImportError("Couldn't parse JSON");
    }
  }

  return (
    <Modal onClose={onClose}>
      <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
        <p className="bpl-display italic" style={{ fontSize: 24 }}>Backup</p>
        <button onClick={onClose} style={{ color: "#6b6356", background: "transparent", border: "none", cursor: "pointer" }}>
          <X size={18} />
        </button>
      </div>
      <div className="flex" style={{ gap: 4, marginBottom: 16, borderBottom: "1px solid #2a2520" }}>
        {[{ id: "export", label: "Export" }, { id: "import", label: "Import" }].map((m) => (
          <button
            key={m.id}
            onClick={() => { setMode(m.id); setImportError(""); setConfirmingImport(false); }}
            className="bpl-mono uppercase"
            style={{
              fontSize: 10, letterSpacing: "0.2em", padding: "10px 14px",
              color: mode === m.id ? "#f5ead8" : "#6b6356",
              borderBottom: mode === m.id ? "2px solid #c9a55c" : "2px solid transparent",
              marginBottom: -1, background: "transparent", border: "none", cursor: "pointer",
            }}
          >
            {m.label}
          </button>
        ))}
      </div>

      {mode === "export" ? (
        <div>
          <p className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.2em", color: "#8a8175", marginBottom: 10 }}>
            Copy this and save it somewhere safe
          </p>
          <textarea
            id="bpl-export-ta"
            readOnly
            value={exportText}
            className="bpl-mono"
            style={{ width: "100%", height: 140, fontSize: 10, padding: 10, background: "#0e0c0a", border: "1px solid #2a2520", color: "#8a8175", outline: "none", resize: "none" }}
          />
          <button
            onClick={handleCopy}
            className="bpl-mono uppercase flex items-center justify-center gap-2"
            style={{
              width: "100%", padding: "12px 0", marginTop: 12, fontSize: 11, letterSpacing: "0.25em",
              background: copied ? "#7a9b6e" : "#c9a55c", color: "#0e0c0a", border: "none", fontWeight: 600, cursor: "pointer",
            }}
          >
            {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy to clipboard</>}
          </button>
          <p className="bpl-mono uppercase" style={{ fontSize: 9, letterSpacing: "0.2em", color: "#6b6356", marginTop: 12, textAlign: "center" }}>
            {data.players.length} players · {data.matches.length} matches
          </p>
        </div>
      ) : (
        <div>
          <p className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.2em", color: "#8a8175", marginBottom: 10 }}>
            Paste a previous backup
          </p>
          <textarea
            value={importText}
            onChange={(e) => { setImportText(e.target.value); setImportError(""); }}
            placeholder="Paste JSON here…"
            className="bpl-mono"
            style={{ width: "100%", height: 140, fontSize: 10, padding: 10, background: "#0e0c0a", border: "1px solid " + (importError ? "#bd5050" : "#2a2520"), color: "#f5ead8", outline: "none", resize: "none" }}
          />
          {importError && (
            <p className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.2em", color: "#bd5050", marginTop: 8 }}>
              {importError}
            </p>
          )}
          {!confirmingImport ? (
            <button
              onClick={() => importText.trim() && setConfirmingImport(true)}
              disabled={!importText.trim()}
              className="bpl-mono uppercase flex items-center justify-center gap-2"
              style={{
                width: "100%", padding: "12px 0", marginTop: 12, fontSize: 11, letterSpacing: "0.25em",
                background: importText.trim() ? "#c9a55c" : "#1a1612",
                color: importText.trim() ? "#0e0c0a" : "#6b6356",
                border: "none", fontWeight: 600, cursor: importText.trim() ? "pointer" : "not-allowed",
              }}
            >
              <Upload size={13} /> Import
            </button>
          ) : (
            <div style={{ marginTop: 12 }}>
              <p className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.2em", color: "#bd5050", textAlign: "center", marginBottom: 10 }}>
                This replaces all current data
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmingImport(false)}
                  className="bpl-mono uppercase"
                  style={{ flex: 1, padding: "12px 0", fontSize: 11, letterSpacing: "0.2em", border: "1px solid #2a2520", color: "#8a8175", background: "transparent" }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleImport}
                  className="bpl-mono uppercase"
                  style={{ flex: 1, padding: "12px 0", fontSize: 11, letterSpacing: "0.2em", background: "#bd5050", color: "#f5ead8", border: "1px solid #bd5050", fontWeight: 600 }}
                >
                  Replace
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function Modal({ children, onClose }) {
  return (
    <div onClick={onClose} className="fixed flex items-end justify-center" style={{ inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 200, padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} className="w-full" style={{ maxWidth: 380, background: "#1a1612", border: "1px solid #2a2520", padding: 24, marginBottom: "10vh", maxHeight: "80vh", overflowY: "auto" }}>
        {children}
      </div>
    </div>
  );
}

function Leaderboard({ players, addPlayer, confirmDelete, setConfirmDelete, removePlayer }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  function handleAdd() {
    if (!name.trim()) return;
    if (!addPlayer(name)) {
      setError("Name already exists");
      setTimeout(() => setError(""), 2000);
    } else {
      setName("");
    }
  }

  return (
    <div>
      {players.length === 0 ? (
        <div className="text-center" style={{ padding: "48px 0", color: "#6b6356" }}>
          <Users size={32} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
          <p className="bpl-display italic" style={{ fontSize: 20, color: "#8a8175", marginBottom: 4 }}>The arena awaits.</p>
          <p className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.25em" }}>Add your first contender</p>
        </div>
      ) : (
        <div style={{ borderTop: "1px solid #2a2520" }}>
          {players.map((p, i) => {
            const games = p.wins + p.losses;
            const wr = games ? Math.round((p.wins / games) * 100) : 0;
            const isFirst = i === 0;
            const tier = getTier(p.rating);
            return (
              <div key={p.id} className="flex items-center" style={{ padding: "16px 0", borderBottom: "1px solid #2a2520", gap: 12 }}>
                <div className="bpl-mono text-right" style={{ width: 28, fontSize: 18, color: isFirst ? "#f4c430" : "#6b6356", fontWeight: isFirst ? 600 : 400, flexShrink: 0 }}>
                  {isFirst ? <Crown size={18} style={{ color: "#f4c430", display: "inline" }} /> : (i + 1).toString().padStart(2, "0")}
                </div>
                <TierEmblem tier={tier} size={36} />
                <div className="flex-1" style={{ minWidth: 0 }}>
                  <div className="bpl-display truncate" style={{ fontSize: 19, fontWeight: isFirst ? 600 : 400 }}>
                    {p.name}
                  </div>
                  <div className="bpl-mono uppercase" style={{ fontSize: 9, letterSpacing: "0.18em", marginTop: 2 }}>
                    <span style={{ color: tier.color }}>{tier.name}</span>
                    <span style={{ color: "#8a8175" }}> · {p.wins}W·{p.losses}L{games ? ` · ${wr}%` : ""}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="bpl-mono" style={{ fontSize: 22, color: isFirst ? "#f4c430" : "#f5ead8", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
                    {p.rating}
                  </div>
                  {p.peak && p.peak > p.rating && (
                    <div className="bpl-mono uppercase" style={{ fontSize: 9, letterSpacing: "0.15em", color: "#6b6356" }}>
                      peak {p.peak}
                    </div>
                  )}
                </div>
                <button onClick={() => setConfirmDelete(p.id)} style={{ color: "#3a342d", padding: 4, background: "transparent", border: "none", cursor: "pointer" }}>
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ marginTop: 32 }}>
        <div className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.3em", color: "#8a8175", marginBottom: 8 }}>
          Add Contender
        </div>
        <div className="flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAdd()}
            placeholder="Name"
            className="bpl-display"
            style={{ flex: 1, padding: "12px 16px", fontSize: 18, background: "#1a1612", border: "1px solid #2a2520", color: "#f5ead8", outline: "none" }}
          />
          <button
            onClick={handleAdd}
            className="bpl-mono uppercase"
            style={{ padding: "0 20px", background: "#c9a55c", color: "#0e0c0a", fontWeight: 600, border: "none", cursor: "pointer" }}
          >
            <Plus size={16} style={{ display: "inline", marginBottom: 2 }} />
          </button>
        </div>
        {error && (
          <div className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.2em", color: "#bd5050", marginTop: 8 }}>
            {error}
          </div>
        )}
      </div>

      {confirmDelete && (() => {
        const p = players.find((x) => x.id === confirmDelete);
        if (!p) return null;
        return (
          <Modal onClose={() => setConfirmDelete(null)}>
            <p className="bpl-display" style={{ fontSize: 22, marginBottom: 8 }}>Remove {p.name}?</p>
            <p className="bpl-mono uppercase" style={{ color: "#8a8175", fontSize: 11, letterSpacing: "0.2em", marginBottom: 24 }}>
              Past matches stay on record
            </p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(null)} className="bpl-mono uppercase" style={{ flex: 1, padding: "12px 0", fontSize: 11, letterSpacing: "0.2em", border: "1px solid #2a2520", color: "#8a8175", background: "transparent" }}>
                Cancel
              </button>
              <button onClick={() => removePlayer(p.id)} className="bpl-mono uppercase" style={{ flex: 1, padding: "12px 0", fontSize: 11, letterSpacing: "0.2em", background: "#bd5050", color: "#f5ead8", border: "1px solid #bd5050", fontWeight: 600 }}>
                Remove
              </button>
            </div>
          </Modal>
        );
      })()}
    </div>
  );
}

function MatchForm({ players, onSubmit }) {
  const [mode, setMode] = useState("1v1");
  const [t1, setT1] = useState(["", ""]);
  const [t2, setT2] = useState(["", ""]);
  const [winner, setWinner] = useState(null);
  const [includeCups, setIncludeCups] = useState(false);
  const [cupsRemaining, setCupsRemaining] = useState(0);

  const slots = mode === "1v1" ? 1 : 2;
  const team1 = t1.slice(0, slots).filter(Boolean);
  const team2 = t2.slice(0, slots).filter(Boolean);
  const allPicked = team1.length === slots && team2.length === slots;
  const noOverlap = !team1.some((id) => team2.includes(id));
  const ready = allPicked && noOverlap && winner != null;
  const usedIds = new Set([...t1, ...t2].filter(Boolean));

  function setSlot(team, idx, val) {
    if (team === 1) {
      const next = [...t1]; next[idx] = val; setT1(next);
    } else {
      const next = [...t2]; next[idx] = val; setT2(next);
    }
  }

  function availableFor(team, idx) {
    const ownVal = team === 1 ? t1[idx] : t2[idx];
    return players.filter((p) => !usedIds.has(p.id) || p.id === ownVal);
  }

  function handleSubmit() {
    if (!ready) return;
    onSubmit({ team1, team2, winner, cupsRemaining: includeCups ? cupsRemaining : null });
    setT1(["", ""]); setT2(["", ""]); setWinner(null);
    setCupsRemaining(0); setIncludeCups(false);
  }

  if (players.length < 2) {
    return (
      <div className="text-center" style={{ padding: "48px 0", color: "#6b6356" }}>
        <Swords size={32} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
        <p className="bpl-display italic" style={{ fontSize: 20, color: "#8a8175" }}>You need at least 2 players.</p>
        <p className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.25em", marginTop: 8 }}>Add them in the Table tab</p>
      </div>
    );
  }

  const can2v2 = players.length >= 4;

  return (
    <div className="space-y-8">
      <div>
        <div className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.3em", color: "#8a8175", marginBottom: 8 }}>Format</div>
        <div className="flex gap-2">
          {["1v1", "2v2"].map((m) => {
            const disabled = m === "2v2" && !can2v2;
            return (
              <button
                key={m}
                onClick={() => {
                  if (disabled) return;
                  setMode(m); setT1(["", ""]); setT2(["", ""]); setWinner(null);
                }}
                className="bpl-mono uppercase"
                style={{
                  flex: 1, padding: "12px 0", fontSize: 12, letterSpacing: "0.2em",
                  background: mode === m ? "#c9a55c" : "transparent",
                  color: mode === m ? "#0e0c0a" : disabled ? "#3a342d" : "#8a8175",
                  border: "1px solid " + (mode === m ? "#c9a55c" : "#2a2520"),
                  fontWeight: mode === m ? 600 : 400,
                  cursor: disabled ? "not-allowed" : "pointer",
                }}
              >
                {m}{disabled ? " (need 4)" : ""}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4" style={{ gridTemplateColumns: "1fr 1fr" }}>
        {[1, 2].map((teamNum) => {
          const teamArr = teamNum === 1 ? t1 : t2;
          const isWinner = winner === teamNum;
          const teamFilled = (teamNum === 1 ? team1 : team2).length === slots;
          return (
            <div
              key={teamNum}
              style={{
                padding: 14,
                border: "1px solid " + (isWinner ? "#c9a55c" : "#2a2520"),
                background: isWinner ? "rgba(201,165,92,0.06)" : "transparent",
                transition: "all 0.2s",
              }}
            >
              <div className="flex items-center justify-between" style={{ marginBottom: 12 }}>
                <div className="bpl-display italic" style={{ fontSize: 22, color: isWinner ? "#c9a55c" : "#f5ead8" }}>
                  Team {teamNum === 1 ? "A" : "B"}
                </div>
                {isWinner && <Trophy size={16} style={{ color: "#c9a55c" }} />}
              </div>
              <div className="space-y-2" style={{ marginBottom: 12 }}>
                {Array.from({ length: slots }).map((_, idx) => (
                  <select
                    key={idx}
                    value={teamArr[idx] || ""}
                    onChange={(e) => setSlot(teamNum, idx, e.target.value)}
                    className="bpl-body"
                    style={{ width: "100%", padding: "10px 12px", fontSize: 14, background: "#1a1612", border: "1px solid #2a2520", color: "#f5ead8", outline: "none" }}
                  >
                    <option value="">— pick player —</option>
                    {availableFor(teamNum, idx).map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.rating})</option>
                    ))}
                  </select>
                ))}
              </div>
              <button
                onClick={() => setWinner(teamNum)}
                disabled={!teamFilled}
                className="bpl-mono uppercase"
                style={{
                  width: "100%", padding: "10px 0", fontSize: 10, letterSpacing: "0.2em",
                  background: isWinner ? "#c9a55c" : "transparent",
                  color: isWinner ? "#0e0c0a" : "#8a8175",
                  border: "1px solid " + (isWinner ? "#c9a55c" : "#2a2520"),
                  fontWeight: isWinner ? 600 : 400,
                  opacity: teamFilled ? 1 : 0.4,
                  cursor: teamFilled ? "pointer" : "not-allowed",
                }}
              >
                {isWinner ? "Winner ✓" : "Mark Winner"}
              </button>
            </div>
          );
        })}
      </div>

      <div>
        <button
          onClick={() => setIncludeCups(!includeCups)}
          className="bpl-mono uppercase flex items-center gap-2"
          style={{ fontSize: 10, letterSpacing: "0.3em", color: includeCups ? "#c9a55c" : "#8a8175", background: "transparent", border: "none", cursor: "pointer", padding: 0 }}
        >
          <Beer size={12} />
          {includeCups ? "Cups bonus on" : "Add cups bonus"}
        </button>
        {includeCups && (
          <div style={{ marginTop: 12 }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
              <span className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.2em", color: "#8a8175" }}>Winner's cups left</span>
              <span className="bpl-mono" style={{ fontSize: 18, color: "#c9a55c" }}>{cupsRemaining}</span>
            </div>
            <input type="range" min="0" max="9" value={cupsRemaining} onChange={(e) => setCupsRemaining(parseInt(e.target.value))} style={{ width: "100%" }} />
            <div className="bpl-mono uppercase" style={{ fontSize: 9, letterSpacing: "0.2em", color: "#6b6356", marginTop: 4 }}>
              Multiplier: {(1 + cupsRemaining / 20).toFixed(2)}×
            </div>
          </div>
        )}
      </div>

      <button
        onClick={handleSubmit}
        disabled={!ready}
        className="bpl-mono uppercase"
        style={{
          width: "100%", padding: "16px 0", fontSize: 12, letterSpacing: "0.3em",
          background: ready ? "#c9a55c" : "#1a1612",
          color: ready ? "#0e0c0a" : "#6b6356",
          border: "1px solid " + (ready ? "#c9a55c" : "#2a2520"),
          fontWeight: 600,
          cursor: ready ? "pointer" : "not-allowed",
          transition: "all 0.15s",
        }}
      >
        Record Match
      </button>
    </div>
  );
}

function HistoryView({ data, onUndo }) {
  if (!data.matches.length) {
    return (
      <div className="text-center" style={{ padding: "48px 0", color: "#6b6356" }}>
        <p className="bpl-display italic" style={{ fontSize: 20, color: "#8a8175" }}>No matches yet.</p>
        <p className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.25em", marginTop: 8 }}>The page is blank</p>
      </div>
    );
  }
  const nameById = (id) => data.players.find((p) => p.id === id)?.name || "—";
  return (
    <div>
      <div className="flex justify-end" style={{ marginBottom: 16 }}>
        <button
          onClick={onUndo}
          className="bpl-mono uppercase flex items-center gap-2"
          style={{ fontSize: 10, letterSpacing: "0.2em", color: "#8a8175", border: "1px solid #2a2520", background: "transparent", padding: "8px 12px", cursor: "pointer" }}
        >
          <Undo2 size={11} />
          Undo last
        </button>
      </div>
      <div style={{ borderTop: "1px solid #2a2520" }}>
        {data.matches.map((m) => {
          const t1Names = m.team1.map(nameById);
          const t2Names = m.team2.map(nameById);
          const t1Won = m.winner === 1;
          const sample = Math.abs(m.changes[m.team1[0]] || 0);
          return (
            <div key={m.id} style={{ padding: "16px 0", borderBottom: "1px solid #2a2520" }}>
              <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
                <div className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.2em", color: "#8a8175" }}>
                  {m.mode} · {formatDate(m.date)}
                </div>
                <div className="bpl-mono" style={{ fontSize: 11, color: "#c9a55c" }}>±{sample}</div>
              </div>
              <div className="flex items-center" style={{ gap: 12 }}>
                <div className="flex-1" style={{ opacity: t1Won ? 1 : 0.45 }}>
                  <div className="bpl-display" style={{ fontSize: 17, fontWeight: t1Won ? 600 : 400 }}>
                    {t1Names.join(" & ")}
                  </div>
                </div>
                <div className="bpl-mono uppercase" style={{ fontSize: 10, letterSpacing: "0.25em", color: "#6b6356" }}>vs</div>
                <div className="flex-1 text-right" style={{ opacity: !t1Won ? 1 : 0.45 }}>
                  <div className="bpl-display" style={{ fontSize: 17, fontWeight: !t1Won ? 600 : 400 }}>
                    {t2Names.join(" & ")}
                  </div>
                </div>
              </div>
              {m.cupsRemaining != null && m.cupsRemaining > 0 && (
                <div className="bpl-mono uppercase" style={{ fontSize: 9, letterSpacing: "0.2em", color: "#6b6356", marginTop: 6 }}>
                  +{m.cupsRemaining} cups bonus
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
