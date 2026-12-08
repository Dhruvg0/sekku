import { useState } from "react";
import { AlertTriangle, ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import Mascot from "../components/Mascot.jsx";

export default function Auth({ mode, go, onSubmit, loading, error }) {
  const isSignup = mode === "signup";
  const [showPw, setShowPw] = useState(false);
  const [pwFocus, setPwFocus] = useState(false);

  const mood = error ? "worried" : loading ? "reading" : "happy";

  return (
    <main className="auth">
      <div className="auth-top">
        <button className="btn btn-sm btn-quiet" type="button" onClick={() => go("/")}>
          <ArrowLeft size={15} />
          home
        </button>
      </div>

      <div className="auth-stack">
        <div className="auth-mascot">
          <Mascot size={150} mood={mood} hide={pwFocus && !showPw} />
        </div>
        <section className="auth-card paper">
          <div className="auth-seg" role="tablist" aria-label="Account">
            <button type="button" role="tab" aria-selected={!isSignup} onClick={() => go("/signin")}>
              sign in
            </button>
            <button type="button" role="tab" aria-selected={isSignup} onClick={() => go("/signup")}>
              create account
            </button>
          </div>

          <h1 className="display">{isSignup ? "Make an account" : "Welcome back"}</h1>
          <p className="sub">
            {isSignup ? "Run reviews and keep every report in your history." : "Pick up where you left off."}
          </p>

          <form className="auth-form" onSubmit={onSubmit} key={mode}>
            {isSignup ? (
              <div className="field">
                <label htmlFor="name">Name</label>
                <input
                  className="input"
                  id="name"
                  name="name"
                  placeholder="Your name"
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                  required
                />
              </div>
            ) : null}
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                className="input"
                id="email"
                name="email"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <div className="pw">
                <input
                  className="input"
                  id="password"
                  name="password"
                  type={showPw ? "text" : "password"}
                  placeholder={isSignup ? "At least 8 characters" : "Your password"}
                  minLength={isSignup ? 8 : 1}
                  maxLength={128}
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  onFocus={() => setPwFocus(true)}
                  onBlur={() => setPwFocus(false)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPw((value) => !value)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  aria-pressed={showPw}
                >
                  {showPw ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>

            {error ? (
              <div className="form-error" role="alert">
                <AlertTriangle size={18} />
                {error}
              </div>
            ) : null}

            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? <Loader2 size={18} className="spin" /> : null}
              {loading ? "One sec" : isSignup ? "Create account" : "Sign in"}
            </button>
          </form>

          <p className="auth-fine">
            {isSignup ? "Already have an account? " : "New to Sekku? "}
            <button className="link" type="button" onClick={() => go(isSignup ? "/signin" : "/signup")}>
              {isSignup ? "Sign in" : "Create one"}
            </button>
          </p>
        </section>
      </div>
    </main>
  );
}
