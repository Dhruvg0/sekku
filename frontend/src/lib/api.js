export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";
export const TOKEN_KEY = "sekku_access_token";
export const PENDING_REPO_KEY = "sekku_pending_repo";

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function describeDetail(payload) {
  const detail = payload?.detail ?? payload?.error?.message ?? payload?.message;
  if (typeof detail === "string") return detail;
  // FastAPI validation errors come back as a list of { loc, msg }.
  if (Array.isArray(detail) && detail.length) {
    return detail.map((item) => item.msg?.replace(/^Value error, /, "") || "Invalid value").join(" ");
  }
  return "Something went wrong. Try again.";
}

export async function apiFetch(path, { method = "GET", token, body, signal } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      signal,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new ApiError(`Can't reach the Sekku API at ${API_BASE_URL}. Check that the backend is running.`);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(describeDetail(payload), response.status);
  return payload;
}

/** Live API checks used by the status indicator. */
export const checkHealth = () => apiFetch("/health");
export const checkDeepHealth = () => apiFetch("/health/deep");

export function timeAgo(iso) {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";
  const seconds = Math.max(1, Math.round((Date.now() - then.getTime()) / 1000));
  const units = [
    ["year", 31536000],
    ["month", 2592000],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [name, size] of units) {
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      return `${n} ${name}${n > 1 ? "s" : ""} ago`;
    }
  }
  return "just now";
}

export function normalizeGithubUrl(value) {
  const trimmed = (value || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("github.com/")) return `https://${trimmed}`;
  return trimmed.replace(/\/$/, "");
}

export function repoLabel(repository = {}) {
  return `${repository.owner || "owner"}/${repository.name || "repository"}`;
}

export function countSeverity(findings) {
  return findings.reduce(
    (counts, finding) => {
      counts[finding.severity] = (counts[finding.severity] || 0) + 1;
      return counts;
    },
    { CRITICAL: 0, WARNING: 0, INFO: 0 },
  );
}

export function titleCase(value) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function scoreTone(score) {
  const value = Number(score);
  if (value >= 80) return "good";
  if (value >= 60) return "mid";
  return "bad";
}

export function moodForScore(score) {
  const tone = scoreTone(score);
  return tone === "good" ? "happy" : tone === "mid" ? "ok" : "worried";
}

export function severityTone(severity = "") {
  const value = severity.toUpperCase();
  if (value === "CRITICAL") return "critical";
  if (value === "WARNING") return "warning";
  return "info";
}

/** Which lens a finding belongs to. code_quality shows up under Architecture, as before. */
export function lensOf(finding) {
  const category = (finding.category || "").toLowerCase();
  if (category === "code_quality") return "architecture";
  return category;
}

export function countByLens(findings) {
  const counts = { all: findings.length, security: 0, performance: 0, architecture: 0 };
  for (const finding of findings) {
    const lens = lensOf(finding);
    if (lens in counts) counts[lens] += 1;
  }
  return counts;
}
