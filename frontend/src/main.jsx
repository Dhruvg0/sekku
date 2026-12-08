import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { History as HistoryIcon, Sparkles, User } from "lucide-react";
import "./styles/base.css";
import "./styles/landing.css";
import "./styles/auth.css";
import "./styles/app.css";

import Mascot from "./components/Mascot.jsx";
import Brand from "./components/Brand.jsx";
import Landing from "./pages/Landing.jsx";
import Auth from "./pages/Auth.jsx";
import Review from "./pages/Review.jsx";
import History from "./pages/History.jsx";
import Account from "./pages/Account.jsx";
import { useRoute } from "./lib/router.js";
import { PENDING_REPO_KEY, TOKEN_KEY, apiFetch, checkHealth, normalizeGithubUrl } from "./lib/api.js";

function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function writeToken(value) {
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode: the session just won't survive a reload */
  }
}

function App() {
  const [path, go] = useRoute();
  const [token, setToken] = useState(readToken);
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(Boolean(readToken()));
  const [apiStatus, setApiStatus] = useState("checking");

  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const [repoUrl, setRepoUrl] = useState("");
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const runId = useRef(0);
  const leaving = useRef(false);

  const logout = useCallback(
    (message = "") => {
      leaving.current = true;
      writeToken("");
      setToken("");
      setUser(null);
      setReview(null);
      setHistory([]);
      setHistoryLoaded(false);
      setRepoUrl("");
      setError("");
      setAuthError(typeof message === "string" ? message : "");
      go(typeof message === "string" && message ? "/signin" : "/");
    },
    [go],
  );

  /** Authenticated call. A 401 means the session is gone, so sign out. */
  const authed = useCallback(
    (apiPath, options = {}) =>
      apiFetch(apiPath, { ...options, token }).catch((err) => {
        if (err.status === 401) logout("Your session expired. Sign in again.");
        throw err;
      }),
    [token, logout],
  );

  // API health, polled gently so the dock dot is honest.
  useEffect(() => {
    let live = true;
    const ping = () =>
      checkHealth()
        .then(() => live && setApiStatus("online"))
        .catch(() => live && setApiStatus("offline"));
    ping();
    const id = setInterval(ping, 30000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, []);

  // Restore the session: GET /auth/me.
  useEffect(() => {
    if (!token) {
      setBooting(false);
      return;
    }
    if (user) return;
    let live = true;
    apiFetch("/api/v1/auth/me", { token })
      .then((profile) => live && setUser(profile))
      .catch((err) => {
        if (!live) return;
        // Only drop the token when the server says it is invalid, not when the API is just down.
        if (err.status === 401) {
          writeToken("");
          setToken("");
        } else {
          setAuthError(err.message);
        }
      })
      .finally(() => live && setBooting(false));
    return () => {
      live = false;
    };
  }, [token, user]);

  // Carry the repo typed on the landing page into the app.
  useEffect(() => {
    if (!user) return;
    try {
      const pending = sessionStorage.getItem(PENDING_REPO_KEY);
      if (pending) {
        setRepoUrl(pending);
        sessionStorage.removeItem(PENDING_REPO_KEY);
      }
    } catch {
      /* ignore */
    }
  }, [user]);

  // GET /reviews/history whenever a review lands or the user changes.
  useEffect(() => {
    if (!user) return;
    let live = true;
    authed("/api/v1/reviews/history")
      .then((items) => live && setHistory(items))
      .catch(() => live && setHistory([]))
      .finally(() => live && setHistoryLoaded(true));
    return () => {
      live = false;
    };
  }, [user, review, authed]);

  async function handleAuth(event) {
    event.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    const endpoint = path === "/signup" ? "/api/v1/auth/signup" : "/api/v1/auth/login";
    try {
      const response = await apiFetch(endpoint, { method: "POST", body: payload });
      writeToken(response.access_token);
      setToken(response.access_token);
      setUser(response.user);
      go("/app");
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  }

  async function analyze(event, explicitUrl) {
    event?.preventDefault();
    const githubUrl = normalizeGithubUrl(explicitUrl || repoUrl);
    if (!/^https:\/\/github\.com\/[^/\s]+\/[^/\s]+/.test(githubUrl)) {
      setError("Enter a GitHub repo link like https://github.com/owner/repo.");
      return;
    }
    const id = ++runId.current;
    setError("");
    setLoading(true);
    setRepoUrl(githubUrl);
    go("/app");
    try {
      const result = await authed("/api/v1/reviews", { method: "POST", body: { github_url: githubUrl } });
      if (id === runId.current) setReview(result);
    } catch (err) {
      if (id === runId.current && err.status !== 401) setError(err.message);
    } finally {
      if (id === runId.current) setLoading(false);
    }
  }

  const route = useMemo(() => {
    if (path === "/signin" || path === "/signup") return path;
    if (path.startsWith("/app")) return path;
    return "/";
  }, [path]);

  // Route guards.
  useEffect(() => {
    if (booting) return;
    if (!route.startsWith("/app")) leaving.current = false;
    if (!user && route.startsWith("/app") && !leaving.current) go("/signin");
    if (user && (route === "/signin" || route === "/signup")) go("/app");
  }, [booting, user, route, go]);

  if (booting) {
    return (
      <main className="auth" aria-busy="true">
        <Mascot size={170} mood="reading" bob look={false} />
      </main>
    );
  }

  if (route === "/") return <Landing user={user} go={go} />;

  if (!user) {
    return (
      <Auth
        mode={route === "/signup" ? "signup" : "signin"}
        go={go}
        onSubmit={handleAuth}
        loading={authLoading}
        error={authError}
      />
    );
  }

  const tab = route === "/app/history" ? "history" : route === "/app/account" ? "account" : "review";

  return (
    <>
      <TopBar tab={tab} go={go} user={user} apiStatus={apiStatus} historyCount={history.length} />
      <div className="m-top">
        <Brand onClick={() => go("/")} />
        <span className={`api ${apiStatus}`}>
          <i />
          {apiStatus === "online" ? "api online" : apiStatus === "offline" ? "api offline" : "checking"}
        </span>
      </div>
      <main>
        {tab === "review" ? (
          <Review
            user={user}
            repoUrl={repoUrl}
            setRepoUrl={setRepoUrl}
            analyze={analyze}
            review={review}
            loading={loading}
            error={error}
            history={history}
          />
        ) : null}
        {tab === "history" ? (
          <History history={history} loaded={historyLoaded} loading={loading} onRerun={(url) => analyze(null, url)} go={go} />
        ) : null}
        {tab === "account" ? (
          <Account user={user} history={history} logout={() => logout()} apiStatus={apiStatus} />
        ) : null}
      </main>
      <nav className="m-tabs" aria-label="App">
        {NAV.map(([key, to, Icon, label]) => (
          <button key={key} type="button" aria-current={tab === key ? "page" : undefined} onClick={() => go(to)}>
            <Icon size={20} />
            {label}
          </button>
        ))}
      </nav>
    </>
  );
}

const NAV = [
  ["review", "/app", Sparkles, "review"],
  ["history", "/app/history", HistoryIcon, "history"],
  ["account", "/app/account", User, "account"],
];

function TopBar({ tab, go, user, apiStatus, historyCount }) {
  return (
    <header className="top">
      <div className="top-inner">
        <Brand onClick={() => go("/")} look />
        <nav className="top-nav" aria-label="App">
          {NAV.map(([key, to, , label]) => (
            <button key={key} type="button" className="tab" aria-current={tab === key ? "page" : undefined} onClick={() => go(to)}>
              {label}
              {key === "history" && historyCount ? <span className="count">{historyCount}</span> : null}
            </button>
          ))}
        </nav>
        <div className="top-end">
          <span className={`api ${apiStatus}`} title="Sekku API status">
            <i />
            {apiStatus === "online" ? "api online" : apiStatus === "offline" ? "api offline" : "checking"}
          </span>
          <button className="avatar" type="button" onClick={() => go("/app/account")} aria-label={`Account: ${user.name}`}>
            {user.name.slice(0, 1).toUpperCase()}
          </button>
        </div>
      </div>
    </header>
  );
}

createRoot(document.getElementById("root")).render(<App />);
