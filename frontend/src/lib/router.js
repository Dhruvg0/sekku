import { useCallback, useEffect, useState } from "react";

function read() {
  const raw = window.location.hash.replace(/^#/, "") || "/";
  return raw.startsWith("/") ? raw : `/${raw}`;
}

export function navigate(path) {
  if (window.location.hash === `#${path}`) {
    window.scrollTo({ top: 0 });
    return;
  }
  window.location.hash = path;
}

export function useRoute() {
  const [path, setPath] = useState(read);
  useEffect(() => {
    const onChange = () => {
      setPath(read());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return [path, useCallback(navigate, [])];
}
