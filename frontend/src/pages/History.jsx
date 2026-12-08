import { RefreshCw, Sparkles } from "lucide-react";
import Mascot from "../components/Mascot.jsx";
import { repoLabel, scoreTone, timeAgo } from "../lib/api.js";

export default function History({ history, loading, onRerun, go, loaded }) {
  return (
    <div className="page">
      <header className="page-head">
        <h1 className="display">History</h1>
        <p>
          {history.length
            ? `${history.length} saved ${history.length === 1 ? "review" : "reviews"}. Review again to get the latest report.`
            : "Every review you run is saved here."}
        </p>
      </header>

      {!loaded ? null : history.length ? (
        <div className="table" role="table" aria-label="Saved reviews">
          <div className="trow thead" role="row">
            <span role="columnheader">score</span>
            <span role="columnheader">repository</span>
            <span role="columnheader">findings</span>
            <span role="columnheader">when</span>
            <span role="columnheader" className="sr-only">Actions</span>
          </div>
          {history.map((item) => (
            <div className="trow" role="row" key={item.id}>
              <span className={`tscore tone-${scoreTone(item.overall_score)}`} role="cell">{item.overall_score}</span>
              <div className="trepo" role="cell">
                <strong>{repoLabel(item.repository)}</strong>
                <span>{item.github_url.replace(/^https?:\/\//, "")}</span>
              </div>
              <span className="tcell" role="cell">{item.findings_count} {item.findings_count === 1 ? "finding" : "findings"}</span>
              <span className="tcell" role="cell">{item.created_at ? timeAgo(item.created_at) : ""}</span>
              <button className="btn btn-sm" type="button" disabled={loading} onClick={() => onRerun(item.github_url)} role="cell">
                <RefreshCw size={14} />
                review again
              </button>
            </div>
          ))}
        </div>
      ) : (
        <section className="empty">
          <Mascot size={110} mood="sleep" />
          <h2 className="display">Nothing here yet</h2>
          <p>Run your first review and it will be saved to this page.</p>
          <button className="btn btn-primary" type="button" onClick={() => go("/app")}>
            <Sparkles size={16} />
            start a review
          </button>
        </section>
      )}
    </div>
  );
}
