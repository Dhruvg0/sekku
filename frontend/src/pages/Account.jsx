import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import Mascot from "../components/Mascot.jsx";
import { checkDeepHealth } from "../lib/api.js";

const SERVICES = [
  ["chroma", "Code search (Chroma)"],
  ["gemini", "Review model (Gemini)"],
  ["supabase", "Database (Supabase)"],
];

export default function Account({ user, history, logout, apiStatus }) {
  const [deep, setDeep] = useState(null);

  useEffect(() => {
    let live = true;
    checkDeepHealth()
      .then((data) => live && setDeep(data.services || {}))
      .catch(() => live && setDeep(false));
    return () => {
      live = false;
    };
  }, []);

  const total = history.length;
  const average = total ? Math.round(history.reduce((sum, item) => sum + item.overall_score, 0) / total) : null;
  const flagged = history.reduce((sum, item) => sum + item.findings_count, 0);
  const joined = user.created_at ? new Date(user.created_at) : null;

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="display">Account</h1>
      </header>
      <div className="account">
        <section className="panel">
          <div className="who">
            <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <div>
              <h2 style={{ fontFamily: "var(--mono)", fontSize: 18, fontWeight: 650 }}>{user.name}</h2>
              <p>{user.email}</p>
              {joined && !Number.isNaN(joined.getTime()) ? (
                <p>Joined {joined.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
              ) : null}
            </div>
          </div>
          <div className="numbers">
            <div className="number "><b>{total}</b><span>reviews run</span></div>
            <div className="number "><b>{average ?? "-"}</b><span>average score</span></div>
            <div className="number "><b>{flagged}</b><span>findings flagged</span></div>
          </div>
          <button className="btn" type="button" onClick={logout} style={{ justifySelf: "start" }}>
            <LogOut size={16} />
            log out
          </button>
        </section>

        <section className="panel">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
            <h2>Backend</h2>
            <Mascot size={56} mood={apiStatus === "offline" ? "worried" : "happy"} look={false} />
          </div>
          <ul className="services">
            <li>
              Sekku API
              <span className={`status ${apiStatus === "online" ? "on" : apiStatus === "offline" ? "off" : ""}`}><i />
                {apiStatus === "online" ? "Online" : apiStatus === "offline" ? "Unreachable" : "Checking"}
              </span>
            </li>
            {SERVICES.map(([key, label]) => (
              <li key={key}>
                {label}
                <span className={`status ${deep === null ? "" : deep && deep[key] ? "on" : "off"}`}><i />
                  {deep === null ? "Checking" : deep && deep[key] ? "Ready" : "Not connected"}
                </span>
              </li>
            ))}
          </ul>
          <p className="muted">
            Reviews need the API, Chroma and Gemini. If one shows Not connected, check the backend environment variables.
          </p>
        </section>
      </div>
    </div>
  );
}
