import { useState } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import Mascot from "../components/Mascot.jsx";
import Brand from "../components/Brand.jsx";
import Printout from "../components/Printout.jsx";
import { PENDING_REPO_KEY, normalizeGithubUrl } from "../lib/api.js";

const LENSES = [
  { tag: "sec", sev: "sev-critical", name: "Security", text: "Secrets in code, weak auth, unsafe input, and checks that never run.", example: "Signature compared with ==" },
  { tag: "perf", sev: "sev-warning", name: "Performance", text: "Loops that rescan, queries that repeat, and work that should be cached.", example: "Unbounded token scan in parser loop" },
  { tag: "arch", sev: "sev-info", name: "Architecture", text: "Tangled modules, hidden globals, and structure that makes the next change harder.", example: "Config read at import time" },
  { tag: "qual", sev: "sev-warning", name: "Quality", text: "Swallowed errors, dead code, and shortcuts that turn into bugs later.", example: "Broad except hides failures" },
];

const STEPS = [
  ["Paste a GitHub URL", "Any public repo with Python, JavaScript or TypeScript in it."],
  ["Sekku reads it", "It fetches the files, indexes them, and pulls the code related to each question before it reviews."],
  ["Fix what matters", "Every finding names the file and line, says how serious it is, and suggests the change."],
];

export default function Landing({ user, go }) {
  const [repo, setRepo] = useState("");

  function start(event) {
    event.preventDefault();
    const url = normalizeGithubUrl(repo);
    try {
      if (url) sessionStorage.setItem(PENDING_REPO_KEY, url);
    } catch {
      /* storage can be blocked; the repo field is only a convenience */
    }
    go(user ? "/app" : "/signup");
  }

  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <>
      <header className="l-nav">
        <div className="wrap l-nav-inner">
          <Brand onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} look />
          <nav className="l-links" aria-label="Sections">
            <button className="btn btn-quiet" type="button" onClick={() => scrollTo("lenses")}>what it checks</button>
            <button className="btn btn-quiet" type="button" onClick={() => scrollTo("how")}>how it works</button>
          </nav>
          <div className="l-actions">
            {user ? (
              <button className="btn btn-primary" type="button" onClick={() => go("/app")}>open app</button>
            ) : (
              <>
                <button className="btn btn-quiet" type="button" onClick={() => go("/signin")}>sign in</button>
                <button className="btn btn-primary" type="button" onClick={() => go("/signup")}>get started</button>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <div className="wrap hero">
          <h1 className="display hero-title">
            <span>Drop a repo.</span>
            <span>
              <span className="marked">Get the real review.</span>
            </span>
          </h1>
          <div className="hero-cols">
            <div>
              <p className="hero-lede">
                Sekku reads your whole GitHub repo, scores it, and marks up what to fix, with the file, the line and the
                change to make.
              </p>
              <form className="cmd hero-form" onSubmit={start}>
                <ChevronRight size={18} />
                <input
                  value={repo}
                  onChange={(event) => setRepo(event.target.value)}
                  placeholder="github.com/owner/repo"
                  aria-label="GitHub repository URL"
                  spellCheck="false"
                  autoComplete="off"
                />
                <button className="btn btn-primary" type="submit">
                  review my repo
                </button>
              </form>
              <div className="hero-note">
                <span className="tag">python</span>
                <span className="tag">javascript</span>
                <span className="tag">typescript</span>
                <span className="tag">saved to your history</span>
              </div>
            </div>
            <p className="hero-aside">
              Below is a sample listing. Sekku highlights the line, writes the note in the margin, and gives the whole
              repo a score.
            </p>
          </div>

          <Printout />
        </div>

        <section id="lenses" className="wrap section">
          <div className="section-head">
            <h2 className="display">Four passes over every repo</h2>
            <p>Each pass looks for one kind of problem, so a security hole can't hide behind a pile of style notes.</p>
          </div>
          <div className="lrows">
            {LENSES.map((lens) => (
              <article className={`lrow ${lens.sev}`} key={lens.name}>
                <span className="lens-tag">{lens.tag}</span>
                <h3>{lens.name}</h3>
                <p>{lens.text}</p>
                <code>
                  e.g. <span className="swatch">{lens.example}</span>
                </code>
              </article>
            ))}
          </div>
        </section>

        <section id="how" className="wrap section">
          <div className="section-head">
            <h2 className="display">From link to fix list in three steps</h2>
            <p>No setup, no config file, and nothing to install in your repo.</p>
          </div>
          <ol className="steps">
            {STEPS.map(([title, text], index) => (
              <li className="step" key={title}>
                <span className="step-n">{index + 1}</span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="wrap">
          <div className="cta paper">
            <div>
              <h2 className="display">Review your first repo.</h2>
              <p>Create an account, paste a link, and read the report. Past reviews stay in your history.</p>
              <button className="btn btn-primary btn-lg" type="button" onClick={() => go(user ? "/app" : "/signup")}>
                {user ? "open the app" : "create an account"}
                <ArrowRight size={18} />
              </button>
            </div>
            <Mascot size={180} mood="wow" />
          </div>
          <footer className="l-foot">
            <Brand onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} />
            <span>AI code review for GitHub repos. Built with Gemini, LangChain and ChromaDB.</span>
          </footer>
        </section>
      </main>
    </>
  );
}
