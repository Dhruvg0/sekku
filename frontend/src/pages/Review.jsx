import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, ChevronRight, Copy, Loader2, RefreshCw, Search } from "lucide-react";
import Mascot from "../components/Mascot.jsx";
import { FindingDetail, FindingRow, Gauges, Hotspots, Stamp } from "../components/ReportParts.jsx";
import { countByLens, countSeverity, lensOf, repoLabel, titleCase } from "../lib/api.js";
import { useCopy, useMedia } from "../lib/hooks.js";

const EXAMPLES = ["tiangolo/fastapi", "pallets/flask", "vitejs/vite"];
const READ_STEPS = ["Fetching files from GitHub", "Indexing the code", "Pulling related context", "Writing the review"];

export default function Review({ user, repoUrl, setRepoUrl, analyze, review, loading, error, history }) {
  const recent = [...new Set(history.map((item) => `${item.repository?.owner}/${item.repository?.name}`))].slice(0, 3);
  const suggestions = recent.length ? recent : EXAMPLES;

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="display">{review || loading ? "Review a repo" : `${user.name.split(" ")[0]}, what should Sekku read?`}</h1>
        <p>Paste a public GitHub link. Sekku reads the Python, JavaScript and TypeScript files and sends back a scored report.</p>
      </header>

      <div className="cmd-row">
        <form className="cmd" onSubmit={(event) => analyze(event)}>
          <ChevronRight size={18} />
          <input
            value={repoUrl}
            onChange={(event) => setRepoUrl(event.target.value)}
            placeholder="https://github.com/owner/repo"
            aria-label="GitHub repository URL"
            spellCheck="false"
            autoComplete="off"
          />
          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? <Loader2 size={16} className="spin" /> : null}
            {loading ? "reading" : "review"}
          </button>
        </form>
        <div className="recent">
          <span>{recent.length ? "recent:" : "try one:"}</span>
          {suggestions.map((name) => (
            <button
              className="tag"
              type="button"
              key={name}
              disabled={loading}
              onClick={() => analyze(null, `https://github.com/${name}`)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="alert" role="alert">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <Reading repoUrl={repoUrl} />
      ) : review ? (
        <Report review={review} analyze={analyze} />
      ) : (
        <section className="starter">
          <Mascot size={116} mood="happy" />
          <div>
            <h2 className="display">No report yet</h2>
            <p>Your first report shows up here and is saved to History, so you can compare it later.</p>
            <ul>
              <li>Four passes: security, performance, architecture, quality</li>
              <li>Every finding has a file, a line and a suggested fix</li>
              <li>Open any finding straight on GitHub</li>
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}

function Reading({ repoUrl }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    // The API sends no progress events, so this paces the steps and parks on the last one.
    const timers = [3500, 9000, 16000].map((ms, i) => setTimeout(() => setStep(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, []);
  const label = repoUrl.replace(/^https?:\/\/github\.com\//, "") || "your repo";
  return (
    <section className="reading" role="status" aria-live="polite">
      <Mascot size={112} mood="reading" bob look={false} />
      <div>
        <h2>Reading {label}</h2>
        <p>Big repos take longer. You can leave this tab open.</p>
        <ul className="steps-list">
          {READ_STEPS.map((text, i) => (
            <li key={text} className={i < step ? "is-done" : i === step ? "is-now" : ""}>
              <span className="tick">
                {i < step ? <Check size={12} /> : i === step ? <Loader2 size={12} className="spin" /> : null}
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function toMarkdown(review) {
  const lines = [`# Sekku review: ${repoLabel(review.repository)}`, "", `Score ${review.overall_score}/100, ${review.findings.length} findings.`, "", review.summary, ""];
  for (const level of ["CRITICAL", "WARNING", "INFO"]) {
    const group = review.findings.filter((f) => f.severity === level);
    if (!group.length) continue;
    lines.push(`## ${titleCase(level.toLowerCase())}`, "");
    for (const f of group) {
      lines.push(`- **${f.title}** (\`${f.file}:${f.line}\`, ${titleCase(f.category || "general")})`, `  ${f.description}`, `  Fix: ${f.suggestion}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

function Report({ review, analyze }) {
  const findings = review.findings || [];
  const severity = countSeverity(findings);
  const counts = countByLens(findings);
  const narrow = useMedia("(max-width: 1100px)");
  const [copied, copy] = useCopy();

  const [sev, setSev] = useState("all");
  const [lens, setLens] = useState("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const searchRef = useRef(null);
  const benchRef = useRef(null);

  useEffect(() => {
    setSev("all");
    setLens("all");
    setQuery("");
    setSelected(0);
  }, [review]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return findings.filter((f) => {
      if (sev !== "all" && f.severity !== sev) return false;
      if (lens !== "all" && lensOf(f) !== lens) return false;
      if (!needle) return true;
      return `${f.title} ${f.description} ${f.file} ${f.category} ${f.severity}`.toLowerCase().includes(needle);
    });
  }, [findings, sev, lens, query]);

  useEffect(() => setSelected(0), [sev, lens, query]);

  // Keyboard: j/k move through findings, / jumps to search.
  useEffect(() => {
    function onKey(event) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = event.target.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (event.key === "/") {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === "j") {
        setSelected((i) => Math.min(visible.length - 1, Math.max(0, i) + 1));
      } else if (event.key === "k") {
        setSelected((i) => Math.max(0, i - 1));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible.length]);

  const scores = review.category_scores || {};
  const gauges = [
    ["security", "security"],
    ["performance", "performance"],
    ["architecture", "architecture"],
    ["code_quality", "quality"],
  ].map(([key, label]) => ({ label, score: scores[key]?.score ?? 100, count: scores[key]?.findings_count ?? 0 }));

  const base = (review.github_url || "").replace(/\/$/, "");
  const hrefFor = (f) => (base ? `${base}/blob/HEAD/${f.file.replace(/^\//, "")}#L${f.line}` : undefined);
  const current = visible[selected];

  // A hotspot pin may point at a finding the filters hide, so clear them first.
  function pick(finding) {
    const inView = visible.indexOf(finding);
    if (inView === -1) {
      setSev("all");
      setLens("all");
      setQuery("");
      setTimeout(() => setSelected(findings.indexOf(finding)), 0);
    } else {
      setSelected(inView);
    }
    benchRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="report">
      <section className="rhead">
        <Stamp score={review.overall_score} size={136} />
        <div className="rtitle">
          <h2>{repoLabel(review.repository)}</h2>
          <div className="rmeta">
            <span className="tag">{review.repository?.filtered_files || 0} files read</span>
            <span className="tag">{findings.length} findings</span>
            <span className="tag">{review.cache?.review_results_hit ? "from cache" : "fresh review"}</span>
          </div>
          <p className="rsummary paper">{review.summary}</p>
        </div>
        <div className="ractions">
          <button className="btn btn-sm" type="button" onClick={() => copy(toMarkdown(review))}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "copied" : "copy as markdown"}
          </button>
          <button className="btn btn-sm" type="button" onClick={() => analyze(null, review.github_url)}>
            <RefreshCw size={14} />
            review again
          </button>
        </div>
      </section>

      <Gauges items={gauges} />

      <Hotspots findings={findings} onPick={pick} active={current} />

      <div className="toolbar" ref={benchRef} style={{ scrollMarginTop: 84 }}>
        <div className="seg" role="group" aria-label="Filter by severity">
          {[["all", "all", findings.length], ["CRITICAL", "critical", severity.CRITICAL], ["WARNING", "warning", severity.WARNING], ["INFO", "info", severity.INFO]].map(([key, label, n]) => (
            <button key={key} type="button" aria-pressed={sev === key} onClick={() => setSev(key)}>
              {label}
              <em>{n}</em>
            </button>
          ))}
        </div>
        <select className="select" value={lens} onChange={(event) => setLens(event.target.value)} aria-label="Filter by pass">
          <option value="all">all passes ({counts.all})</option>
          <option value="security">security ({counts.security})</option>
          <option value="performance">performance ({counts.performance})</option>
          <option value="architecture">architecture ({counts.architecture})</option>
        </select>
        <label className="search">
          <Search size={15} />
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="search findings"
            aria-label="Search findings"
          />
          <kbd>/</kbd>
        </label>
      </div>

      {visible.length ? (
        <div className="bench">
          <ul className="flist" aria-label="Findings">
            {visible.map((finding, index) => (
              <FindingRow
                key={`${finding.file}-${finding.line}-${index}`}
                finding={finding}
                n={index + 1}
                selected={selected === index}
                onSelect={() => setSelected(narrow && selected === index ? -1 : index)}
              >
                {narrow && selected === index ? <FindingDetail finding={finding} href={hrefFor(finding)} inline /> : null}
              </FindingRow>
            ))}
          </ul>
          <div className="pane">
            {current ? (
              <FindingDetail
                finding={current}
                index={selected}
                total={visible.length}
                href={hrefFor(current)}
                onPrev={() => setSelected((i) => Math.max(0, i - 1))}
                onNext={() => setSelected((i) => Math.min(visible.length - 1, i + 1))}
              />
            ) : null}
          </div>
        </div>
      ) : (
        <div className="clean">
          <Mascot size={96} mood={findings.length ? "ok" : "happy"} />
          <h3>{findings.length ? "Nothing matches" : "Squeaky clean"}</h3>
          <p>{findings.length ? "Try another severity or pass, or clear the search." : "Sekku found nothing to flag in this repo."}</p>
        </div>
      )}
    </div>
  );
}
