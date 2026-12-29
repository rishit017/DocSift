import { Link } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
import { useState, useEffect } from "react";
export class Failure extends Error {
  constructor(
    message: string,
    public status = 0,
    public existing?: string,
  ) {
    super(message);
  }
}
export async function api<T = any>(
  path: string,
  method = "GET",
  data?: unknown,
  download = false,
): Promise<T> {
  const r = await fetch("/api" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-DocSift": "1" },
    body: JSON.stringify(data),
  }).catch(() => {
    throw new Failure("Workspace unavailable. Check the local server.");
  });
  if (!r.ok)
    throw new Failure(
      (await r.json().catch(() => ({}))).error || "Request failed. Try again.",
      r.status,
    );
  if (download) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await r.blob());
    a.download =
      r.headers.get("Content-Disposition")?.split('"')[1] || "docsift";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return undefined as T;
  }
  return r.json();
}
export function Logo() {
  return (
    <Link className="logo" to="/">
      <svg
        width="34"
        height="36"
        viewBox="0 0 36 36"
        fill="currentColor"
        aria-hidden
      >
        <path d="M2 9 19 1l15 7-17 8zM2 18l6-3 9 4 11-5 6 3-17 8zM2 27l6-3 9 4 11-5 6 3-17 8z" />
      </svg>
      DocSift
    </Link>
  );
}
export function Theme({ label = false }) {
  const [dark, set] = useState(localStorage.theme === "dark");
  useEffect(() => {
    const sync = () => set(localStorage.theme === "dark");
    window.addEventListener("docsift-theme", sync);
    return () => window.removeEventListener("docsift-theme", sync);
  }, []);
  const name = dark ? "Light mode" : "Dark mode";
  return (
    <button
      className="plain"
      title={name}
      aria-label={name}
      onClick={() => {
        document.documentElement.dataset.theme = localStorage.theme = dark
          ? "light"
          : "dark";
        window.dispatchEvent(new Event("docsift-theme"));
      }}
    >
      {dark ? <Sun /> : <Moon />}
      {label && name}
    </button>
  );
}
export const dateTime = (s: string) =>
  new Date(s).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const fmt = (n: number) =>
  n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KB"
      : (n / 1048576).toFixed(2) + " MB";
export const Loading = () => (
  <div role="status" aria-label="Loading" className="skeleton" />
);
