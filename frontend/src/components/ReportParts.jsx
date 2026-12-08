import { ArrowDown, ArrowUp, Check, Copy, ExternalLink } from "lucide-react";
import { scoreTone, titleCase } from "../lib/api.js";
import { useCopy } from "../lib/hooks.js";

const LENS_TAG = { security: "sec", performance: "perf", architecture: "arch", code_quality: "qual", quality: "qual" };

export function lensTag(category = "") {
  return LENS_TAG[category.toLowerCase()] || "gen";
}

/** The score, stamped on the page. */
export function Stamp({ score, size = 128, label = "of 100" }) {
  const value = Math.max(0, Math.min(100, Number(score) || 0));
  return (
    <div className={`stamp tone-${scoreTone(value)}`} style={{ width: size, height: size }} role="img" aria-label={`Score ${value} out of 100`}>
      <span className="stamp-ring" />
      <b className="display" style={{ fontSize: size * 0.38 }}>{value}</b>
      <small>{label}</small>
    </div>
  );
}

/** One horizontal gauge per review lens. */
export function Gauges({ items }) {
  return (
    <div className="gauges">
      {items.map((item) => (
        <div className={`gauge tone-${scoreTone(item.score)}`} key={item.label}>
          <div className="gauge-top">
            <span>{item.label}</span>
            <b>{item.score}</b>
          </div>
          <div className="gauge-track" aria-hidden="true">
            <span style={{ width: `${item.score}%` }} />
          </div>
          <small>{item.count === 0 ? "clean" : `${item.count} finding${item.count > 1 ? "s" : ""}`}</small>
        </div>
      ))}
    </div>
  );
}

/**
 * Where it hurts: one ruler per file, a pin at every finding's line.
 * Built only from the report's own file and line numbers.
 */
export function Hotspots({ findings, onPick, active }) {
  const rank = { CRITICAL: 3, WARNING: 2, INFO: 1 };
  const byFile = new Map();
  for (const f of findings) {
    if (!byFile.has(f.file)) byFile.set(f.file, []);
    byFile.get(f.file).push(f);
  }
  const files = [...byFile.entries()]
    .map(([file, items]) => ({
      file,
      items,
      worst: Math.max(...items.map((i) => rank[i.severity] || 1)),
      span: Math.max(120, Math.ceil(Math.max(...items.map((i) => Number(i.line) || 1)) * 1.12)),
    }))
    .sort((a, b) => b.worst - a.worst || b.items.length - a.items.length)
    .slice(0, 6);

  if (!files.length) return null;
  return (
    <section className="hotspots" aria-label="Hotspots by file">
      <h2 className="spot-title">Hotspots</h2>
      <ul>
        {files.map(({ file, items, span }) => (
          <li key={file}>
            <span className="spot-file" title={file}>{file}</span>
            <div className="spot-ruler">
              {items.map((f, i) => (
                <button
                  key={`${f.line}-${i}`}
                  type="button"
                  className={`pin sev-${(f.severity || "INFO").toLowerCase()}${active === f ? " is-active" : ""}`}
                  style={{ left: `${Math.min(97, (Number(f.line) / span) * 100)}%` }}
                  onClick={() => onPick(f)}
                  aria-label={`${f.severity} at line ${f.line}: ${f.title}`}
                  title={`line ${f.line}: ${f.title}`}
                />
              ))}
            </div>
            <span className="spot-n">{items.length}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function FindingRow({ finding, n, selected, onSelect, children }) {
  const sev = (finding.severity || "INFO").toLowerCase();
  return (
    <li className={`frow-wrap${selected ? " is-selected" : ""}`}>
      <button
        type="button"
        className={`frow sev-${sev}`}
        aria-current={selected ? "true" : undefined}
        aria-expanded={children ? selected : undefined}
        onClick={onSelect}
      >
        <span className="frow-n">{String(n).padStart(2, "0")}</span>
        <i className="mark" aria-hidden="true" />
        <span className="frow-main">
          <span className="frow-title">{finding.title}</span>
          <span className="frow-file">
            {finding.file}:{finding.line}
          </span>
        </span>
        <span className="frow-lens">{lensTag(finding.category)}</span>
      </button>
      {children}
    </li>
  );
}

/** The selected finding, on a slip of listing paper. */
export function FindingDetail({ finding, index, total, href, onPrev, onNext, inline = false }) {
  const [copiedFix, copyFix] = useCopy();
  const [copiedPath, copyPath] = useCopy();
  const sev = (finding.severity || "INFO").toLowerCase();
  const location = `${finding.file}:${finding.line}`;
  return (
    <article className={`slip paper${inline ? " is-inline" : ""}`}>
      <div className="slip-top">
        <span className={`hi sev-${sev}`}>{sev}</span>
        <span className="slip-lens">{lensTag(finding.category)}</span>
        {total > 1 && !inline ? <span className="slip-count">{index + 1} / {total}</span> : null}
      </div>
      <h3 className="slip-title display">{finding.title}</h3>
      <p className="slip-text">{finding.description}</p>

      <div className="slip-loc">
        <span className="slip-path">{location}</span>
        <button className="slip-btn" type="button" onClick={() => copyPath(location)} aria-label="Copy file location" title="Copy location">
          {copiedPath ? <Check size={15} /> : <Copy size={15} />}
        </button>
        {href ? (
          <a className="slip-btn" href={href} target="_blank" rel="noreferrer noopener" aria-label="Open file on GitHub" title="Open on GitHub">
            <ExternalLink size={15} />
          </a>
        ) : null}
      </div>

      {finding.suggestion ? (
        <div className="slip-fix">
          <div className="slip-fix-head">
            <span>fix</span>
            <button className={`slip-copy${copiedFix ? " is-done" : ""}`} type="button" onClick={() => copyFix(finding.suggestion)}>
              {copiedFix ? <Check size={13} /> : <Copy size={13} />}
              {copiedFix ? "copied" : "copy"}
            </button>
          </div>
          <p>{finding.suggestion}</p>
        </div>
      ) : null}

      {!inline && total > 1 ? (
        <div className="slip-nav">
          <button type="button" onClick={onPrev} disabled={index === 0}>
            <ArrowUp size={14} /> prev <kbd>k</kbd>
          </button>
          <button type="button" onClick={onNext} disabled={index === total - 1}>
            <ArrowDown size={14} /> next <kbd>j</kbd>
          </button>
        </div>
      ) : null}
    </article>
  );
}
