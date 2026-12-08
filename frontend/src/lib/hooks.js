import { useCallback, useEffect, useRef, useState } from "react";

export function useMedia(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

/** copy(text) -> flips `copied` true for ~1.6s. Clipboard can be blocked, so failures stay quiet. */
export function useCopy() {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  const copy = useCallback(async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [copied, copy];
}
