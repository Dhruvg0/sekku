import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  Code2,
  Command,
  DatabaseZap,
  Eye,
  Gauge,
  GitBranch,
  History,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Zap,
} from "lucide-react";
import "./styles.css";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";
const TOKEN_KEY = "sekku_access_token";

function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || "");
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [repoUrl, setRepoUrl] = useState("");
  const [review, setReview] = useState(null);
  const [history, setHistory] = useState([]);
  const [activeView, setActiveView] = useState("overview");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    apiFetch("/api/v1/auth/me", { token })
      .then(setUser)
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setToken("");
      });
  }, [token]);

  useEffect(() => {
    if (!token || !user) return;
    apiFetch("/api/v1/reviews/history", { token })
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [token, user, review]);

  const findings = useMemo(() => {
    const items = review?.findings || [];
    if (!query.trim()) return items;
    const needle = query.toLowerCase();
    return items.filter((finding) =>
      `${finding.title} ${finding.description} ${finding.file} ${finding.category} ${finding.severity}`
        .toLowerCase()
        .includes(needle),
    );
  }, [query, review]);

  async function handleAuth(event) {
    event.preventDefault();
    setError("");
    setAuthLoading(true);
    const formData = new FormData(event.currentTarget);
    const payload = Object.fromEntries(formData.entries());
    const path = authMode === "login" ? "/api/v1/auth/login" : "/api/v1/auth/signup";

    try {
      const response = await apiFetch(path, { method: "POST", body: payload });
      localStorage.setItem(TOKEN_KEY, response.access_token);
      setToken(response.access_token);
      setUser(response.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setAuthLoading(false);
    }
  }

  async function analyzeRepository(event, explicitUrl) {
    event?.preventDefault();
    const githubUrl = normalizeGithubUrl(explicitUrl || repoUrl);
    if (!githubUrl.startsWith("https://github.com/")) {
      setError("Enter a GitHub repository URL that starts with https://github.com/.");
      return;
    }

    setError("");
    setLoading(true);
    setActiveView("overview");
    try {
      const result = await apiFetch("/api/v1/reviews", {
        method: "POST",
        token,
        body: { github_url: githubUrl },
      });
      setReview(result);
      setRepoUrl(githubUrl);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setUser(null);
    setReview(null);
    setHistory([]);
  }

  if (!user) {
    return (
      <AuthShell
        mode={authMode}
        setMode={setAuthMode}
        onSubmit={handleAuth}
        loading={authLoading}
        error={error}
      />
    );
  }

  return (
    <div className="app-shell">
      <Sidebar activeView={activeView} setActiveView={setActiveView} user={user} logout={logout} />
      <main className="workspace">
        <TopBar user={user} />
        <section className="hero-panel">
          <div className="hero-copy-block">
            <div className="hero-orbit">
              <span><BrainCircuit size={16} /> Gemini</span>
              <span><DatabaseZap size={16} /> Chroma</span>
              <span><Eye size={16} /> RAG</span>
            </div>
            <p className="eyebrow">AI code intelligence</p>
            <h1>Review GitHub repositories with calm, precise signal.</h1>
            <p className="hero-copy">
              Sekku combines semantic repo context, structured Gemini review chains, and saved history
              so teams can move from risk to action quickly.
            </p>
          </div>
          <form className="repo-form" onSubmit={analyzeRepository}>
            <GitBranch size={18} />
            <input
              value={repoUrl}
              onChange={(event) => setRepoUrl(event.target.value)}
              placeholder="https://github.com/owner/repo"
              aria-label="GitHub repository URL"
            />
            <button type="submit" disabled={loading}>
              {loading ? "Analyzing" : "Analyze"}
              <ArrowRight size={16} />
            </button>
          </form>
        </section>

        {error ? <div className="notice error"><AlertTriangle size={18} />{error}</div> : null}
        {loading ? <LoadingReview /> : null}

        <div className="content-grid">
          <section className="primary-stack">
            {review ? (
              <>
                <ScoreOverview review={review} />
                <ViewTabs activeView={activeView} setActiveView={setActiveView} />
                <FindingsPanel
                  review={review}
                  findings={findings}
                  query={query}
                  setQuery={setQuery}
                  activeView={activeView}
                />
              </>
            ) : (
              <EmptyState onExample={(url) => analyzeRepository(null, url)} />
            )}
          </section>
          <aside className="right-rail">
            <HistoryPanel history={history} onSelect={(url) => analyzeRepository(null, url)} />
            <SystemPanel review={review} />
          </aside>
        </div>
      </main>
    </div>
  );
}

function AuthShell({ mode, setMode, onSubmit, loading, error }) {
  const isSignup = mode === "signup";
  return (
    <main className="auth-page">
      <section className="auth-brand">
        <nav className="auth-nav">
          <div className="auth-logo">
            <div className="brand-mark">S</div>
            <div>
              <strong>Sekku</strong>
              <span>AI Review Workspace</span>
            </div>
          </div>
          <span className="auth-nav-pill"><Command size={14} /> Production review OS</span>
        </nav>
        <div className="auth-hero-copy">
          <p className="eyebrow">AI code intelligence</p>
          <h1>Ship code with a second senior reviewer in the room.</h1>
          <p>
            Sekku turns a GitHub repository into a structured engineering review with semantic
            context, category scores, saved history, and fixes your team can act on.
          </p>
        </div>
        <div className="auth-proof">
          <span><ShieldCheck size={16} /> Structured AI review</span>
          <span><Zap size={16} /> Semantic repo context</span>
          <span><History size={16} /> Saved reports</span>
        </div>
        <div className="landing-showcase">
          <div className="showcase-card score-preview">
            <div>
              <span className="mini-label">Repository score</span>
              <strong>87</strong>
            </div>
            <div className="mini-ring" />
          </div>
          <div className="showcase-card finding-preview">
            <span className="mini-label">Top finding</span>
            <strong>Unbounded token scan</strong>
            <p>Performance risk detected in parser loop with suggested bounded traversal.</p>
          </div>
          <div className="showcase-card pipeline-preview">
            {["GitHub", "Chroma", "Gemini"].map((item) => (
              <span key={item}><CheckCircle2 size={14} /> {item}</span>
            ))}
          </div>
        </div>
        <div className="landing-metrics">
          <div><strong>4</strong><span>review lenses</span></div>
          <div><strong>RAG</strong><span>repo context</span></div>
          <div><strong>JSON</strong><span>typed output</span></div>
        </div>
      </section>
      <aside className="auth-side">
        <section className="auth-card">
          <div className="auth-card-header">
            <p className="eyebrow">Workspace access</p>
            <h2>{isSignup ? "Create account" : "Welcome back"}</h2>
            <p>{isSignup ? "Start your first repository review." : "Continue your review workspace."}</p>
          </div>
          <form onSubmit={onSubmit} className="auth-form">
            {isSignup ? <input name="name" placeholder="Full name" minLength="2" required /> : null}
            <input name="email" type="email" placeholder="Email address" required />
            <input name="password" type="password" placeholder="Password" minLength={isSignup ? 8 : 1} required />
            {error ? <div className="notice error small"><AlertTriangle size={16} />{error}</div> : null}
            <button type="submit" disabled={loading}>
              {isSignup ? <UserPlus size={17} /> : <LockKeyhole size={17} />}
              {loading ? "Working" : isSignup ? "Create account" : "Sign in"}
            </button>
          </form>
          <button className="text-button" type="button" onClick={() => setMode(isSignup ? "login" : "signup")}>
            {isSignup ? "Already have an account? Sign in" : "New here? Create an account"}
          </button>
        </section>
        <section className="auth-insight-card">
          <div className="insight-header">
            <Sparkles size={18} />
            <span>Latest AI review</span>
          </div>
          <div className="insight-row">
            <strong>Security</strong>
            <span>100</span>
          </div>
          <div className="insight-row">
            <strong>Performance</strong>
            <span>82</span>
          </div>
          <div className="insight-bar"><span /></div>
          <p>Prioritized findings with file, line, severity, and concrete remediation guidance.</p>
        </section>
      </aside>
    </main>
  );
}

function Sidebar({ activeView, setActiveView, user, logout }) {
  const items = [
    ["overview", LayoutDashboard, "Overview"],
    ["security", ShieldCheck, "Security"],
    ["performance", Zap, "Performance"],
    ["architecture", Code2, "Architecture"],
    ["history", History, "History"],
  ];
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-mark small">S</div>
        <div>
          <strong>Sekku</strong>
          <span>Review OS</span>
        </div>
      </div>
      <nav>
        {items.map(([key, Icon, label]) => (
          <button
            key={key}
            className={activeView === key ? "active" : ""}
            onClick={() => setActiveView(key)}
            type="button"
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      </nav>
      <div className="sidebar-user">
        <div className="avatar">{user.name.slice(0, 1).toUpperCase()}</div>
        <div>
          <strong>{user.name}</strong>
          <span>{user.email}</span>
        </div>
      </div>
      <button className="logout-button" type="button" onClick={logout}>
        <LogOut size={17} />
        Log out
      </button>
    </aside>
  );
}

function TopBar({ user }) {
  return (
    <header className="topbar">
      <div>
        <p className="eyebrow">Workspace</p>
        <h2>Good to see you, {user.name.split(" ")[0]}.</h2>
      </div>
      <div className="topbar-actions">
        <button type="button" aria-label="Notifications"><Bell size={18} /></button>
        <button type="button" aria-label="Search"><Search size={18} /></button>
      </div>
    </header>
  );
}

function ScoreOverview({ review }) {
  const scores = review.category_scores || {};
  const severityCounts = countSeverity(review.findings || []);
  const cards = [
    ["Security", scores.security, ShieldCheck],
    ["Performance", scores.performance, Zap],
    ["Architecture", scores.architecture, Code2],
    ["Quality", scores.code_quality, CheckCircle2],
  ];
  return (
    <section className="score-section">
      <div className="score-hero">
        <div className="score-ring" style={{ "--score": review.overall_score }}>
          <span>{review.overall_score}</span>
          <small>score</small>
        </div>
        <div>
          <p className="eyebrow">Latest report</p>
          <h2>{repoLabel(review.repository)}</h2>
          <p>{review.summary}</p>
          <div className="meta-row">
            <span>{review.repository?.filtered_files || 0} files analyzed</span>
            <span>{review.findings?.length || 0} findings</span>
            <span>{review.cache?.review_results_hit ? "Cache hit" : "Fresh AI review"}</span>
          </div>
        </div>
      </div>
      <div className="severity-strip">
        <div className="severity-tile critical">
          <span>{severityCounts.CRITICAL}</span>
          <strong>Critical</strong>
        </div>
        <div className="severity-tile warning">
          <span>{severityCounts.WARNING}</span>
          <strong>Warnings</strong>
        </div>
        <div className="severity-tile info">
          <span>{severityCounts.INFO}</span>
          <strong>Info</strong>
        </div>
      </div>
      <div className="metric-grid">
        {cards.map(([label, score, Icon]) => (
          <div className="metric-card" key={label}>
            <Icon size={18} />
            <span>{label}</span>
            <strong>{score?.score ?? 100}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function ViewTabs({ activeView, setActiveView }) {
  return (
    <div className="tabs">
      {["overview", "security", "performance", "architecture"].map((tab) => (
        <button
          key={tab}
          className={activeView === tab ? "active" : ""}
          onClick={() => setActiveView(tab)}
          type="button"
        >
          {titleCase(tab)}
        </button>
      ))}
    </div>
  );
}

function FindingsPanel({ review, findings, query, setQuery, activeView }) {
  const scopedFindings = activeView === "overview" || activeView === "history"
    ? findings
    : findings.filter((finding) => {
        if (activeView === "architecture") {
          return ["architecture", "code_quality"].includes((finding.category || "").toLowerCase());
        }
        return (finding.category || "").toLowerCase() === activeView;
      });

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Findings</p>
          <h2>{activeView === "overview" ? "Action queue" : `${titleCase(activeView)} review`}</h2>
        </div>
        <label className="search-box">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter findings" />
        </label>
      </div>
      <div className="finding-list">
        {scopedFindings.length ? (
          scopedFindings.map((finding, index) => <FindingCard finding={finding} key={`${finding.file}-${finding.line}-${index}`} />)
        ) : (
          <div className="empty-inline">
            <CheckCircle2 size={20} />
            No findings in this view.
          </div>
        )}
      </div>
    </section>
  );
}

function FindingCard({ finding }) {
  return (
    <article className="finding-card">
      <div className={`severity-dot ${finding.severity.toLowerCase()}`} />
      <div>
        <div className="finding-title">
          <span className={`pill ${finding.severity.toLowerCase()}`}>{finding.severity}</span>
          <span className="pill neutral">{finding.category}</span>
          <strong>{finding.title}</strong>
        </div>
        <p>{finding.description}</p>
        <div className="code-ref">
          {finding.file}:{finding.line}
          <ChevronRight size={14} />
          {finding.suggestion}
        </div>
      </div>
    </article>
  );
}

function HistoryPanel({ history, onSelect }) {
  return (
    <section className="panel compact">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Saved</p>
          <h2>Review history</h2>
        </div>
      </div>
      <div className="history-list">
        {history.length ? (
          history.map((item) => (
            <button type="button" key={item.id} onClick={() => onSelect(item.github_url)}>
              <span>{repoLabel(item.repository)}</span>
              <strong>{item.overall_score}</strong>
              <small>{item.findings_count} findings</small>
            </button>
          ))
        ) : (
          <p className="muted">Saved reports will appear here after your first authenticated review.</p>
        )}
      </div>
    </section>
  );
}

function SystemPanel({ review }) {
  return (
    <section className="panel compact">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Pipeline</p>
          <h2>Runtime status</h2>
        </div>
      </div>
      <div className="pipeline-list">
        {[
          ["GitHub fetch", GitBranch],
          ["Chroma index", DatabaseZap],
          ["Semantic context", BrainCircuit],
          ["Gemini review", Sparkles],
        ].map(([label, Icon], index) => (
          <div key={label}>
            <span className={review ? "done" : ""}>{review ? <CheckCircle2 size={14} /> : index + 1}</span>
            <Icon size={16} />
            {label}
          </div>
        ))}
      </div>
    </section>
  );
}

function EmptyState({ onExample }) {
  return (
    <section className="empty-state">
      <Sparkles size={28} />
      <h2>Start with a repository URL.</h2>
      <p>Run a review to see scores, prioritized findings, and cached history here.</p>
      <button type="button" onClick={() => onExample("https://github.com/tiangolo/fastapi")}>
        Try FastAPI
        <ArrowRight size={16} />
      </button>
    </section>
  );
}

function LoadingReview() {
  return (
    <div className="notice">
      <Gauge size={18} className="spin" />
      Fetching source, building semantic context, and running review chains.
    </div>
  );
}

async function apiFetch(path, { method = "GET", token, body } = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = payload.detail || payload.error?.message || payload.message || "Request failed.";
    throw new Error(detail);
  }
  return payload;
}

function normalizeGithubUrl(value) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("github.com/")) return `https://${trimmed}`;
  return trimmed.replace(/\/$/, "");
}

function repoLabel(repository = {}) {
  return `${repository.owner || "owner"}/${repository.name || "repository"}`;
}

function countSeverity(findings) {
  return findings.reduce(
    (counts, finding) => {
      counts[finding.severity] = (counts[finding.severity] || 0) + 1;
      return counts;
    },
    { CRITICAL: 0, WARNING: 0, INFO: 0 },
  );
}

function titleCase(value) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

createRoot(document.getElementById("root")).render(<App />);
