import React, { useState, useEffect, useCallback } from "react";
import { createRoot } from "react-dom/client";
import {
  createBrowserRouter,
  RouterProvider,
  Link,
  NavLink,
  useLocation,
  useNavigate,
  useParams,
  Outlet,
  useOutletContext,
} from "react-router-dom";
import {
  LayoutDashboard,
  Files,
  ScanLine,
  FileOutput,
  PanelsTopLeft,
  Settings,
  Menu,
  LogOut,
  X,
  Upload,
  ChevronRight,
} from "lucide-react";
import { Logo, Theme, api, Loading } from "./common";
import { Public, Auth } from "./public";
import { Queue, Uploader } from "./queue";
import { Review } from "./review";
import { SettingsPage, Templates, Exports } from "./manage";
import type { Profile, Doc, Template } from "../shared/schema";
import "./base.css";
import "./workspace.css";

const nav = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["documents", "Documents", Files],
  ["review", "Review queue", ScanLine],
  ["exports", "Exports", FileOutput],
  ["templates", "Templates", PanelsTopLeft],
  ["settings", "Settings", Settings],
] as const;
export type Workspace = {
  docs: Doc[];
  me: Profile;
  templates: Template[];
  refresh: () => Promise<void>;
  openUpload: () => void;
  notify: (s: string) => void;
};
export const useDesk = () => useOutletContext<Workspace>();
function Home() {
  const [signed, set] = useState(false);
  useEffect(() => {
    api("/session")
      .then((session) => set(session.signed))
      .catch(() => {});
  }, []);
  return <Public signed={signed} />;
}
function Shell() {
  const [data, set] = useState<Pick<Workspace, "docs" | "me" | "templates">>();
  const [menu, toggle] = useState(false),
    [upload, show] = useState(false),
    [error, fail] = useState(""),
    [message, notify] = useState("");
  const { pathname } = useLocation(),
    go = useNavigate(),
    { id } = useParams();
  const refresh = useCallback(async () => {
    try {
      const [me, docs, templates] = await Promise.all([
        api("/me"),
        api("/documents"),
        api("/templates"),
      ]);
      set({ me, docs, templates });
      fail("");
    } catch (e: any) {
      if (e.status === 401) go("/login", { replace: true });
      else fail(e.message);
    }
  }, [go]);
  useEffect(() => {
    toggle(false);
    void refresh();
  }, [pathname, refresh]);
  useEffect(() => {
    if (!data?.docs.some((d) => ["QUEUED", "PROCESSING"].includes(d.state)))
      return;
    const t = setInterval(refresh, 1600);
    return () => clearInterval(t);
  }, [data, refresh]);
  useEffect(() => {
    const t = setTimeout(() => notify(""), 3500);
    return () => clearTimeout(t);
  }, [message]);
  if (!data)
    return error ? (
      <div role="alert">
        {error} <button onClick={refresh}>Retry</button>
      </div>
    ) : (
      <Loading />
    );
  const ctx = { ...data, refresh, openUpload: () => show(true), notify };
  return (
    <div className="shell">
      {menu && (
        <button
          className="shade"
          aria-label="Close navigation"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={menu ? "open" : ""}>
        <div className="row">
          <Logo />
          <button
            aria-label="Close"
            className="plain mobile"
            onClick={() => toggle(false)}
          >
            <X />
          </button>
        </div>
        <span className="mono">Workspace</span>
        {nav.map(([path, label, Icon]) => (
          <NavLink key={path} to={"/" + path}>
            <Icon />
            {label}
            {path === "review" && (
              <small>
                {data.docs.filter((d) => d.state === "REVIEW").length}
              </small>
            )}
          </NavLink>
        ))}
        <div className="grow" />
        <div className="account">
          <span>{data.me.name.slice(0, 1).toUpperCase()}</span>
          <div>
            {data.me.name}
            <small>{data.me.email}</small>
          </div>
        </div>
        <button
          className="plain"
          onClick={async () => {
            try {
              await api("/logout", "POST", {});
              location.assign("/login");
            } catch (e: any) {
              fail(e.message);
            }
          }}
        >
          <LogOut /> Sign out
        </button>
      </aside>
      <div className="work">
        <header>
          <button
            className="plain mobile"
            aria-label="Menu"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <Link to="/dashboard" className="crumb">
            Workspace
          </Link>
          <ChevronRight className="crumb" />
          {id
            ? "Document review"
            : nav.find(([k]) => pathname === "/" + k)?.[1]}
          <div className="grow" />
          <Theme />
          {!id && (
            <button className="primary" onClick={ctx.openUpload}>
              <Upload />
              Upload
            </button>
          )}
        </header>
        {error && (
          <div role="alert">
            {error} <button onClick={refresh}>Retry</button>
          </div>
        )}
        <main key={pathname}>
          <Outlet context={ctx} />
        </main>
      </div>
      {upload && <Uploader ctx={ctx} close={() => show(false)} />}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </div>
  );
}
const router = createBrowserRouter([
  { path: "/", element: <Home /> },
  { path: "/features", element: <Home /> },
  ...["login", "register"].map((k) => ({
    path: "/" + k,
    element: <Auth key={k} />,
  })),
  {
    element: <Shell />,
    children: [
      { path: "/dashboard", element: <Queue mode="dashboard" /> },
      { path: "/documents", element: <Queue mode="documents" /> },
      { path: "/review", element: <Queue mode="review" /> },
      { path: "/documents/:id", element: <Review /> },
      { path: "/exports", element: <Exports /> },
      { path: "/templates", element: <Templates /> },
      { path: "/settings", element: <SettingsPage /> },
    ],
  },
  {
    path: "*",
    element: (
      <div className="auth">
        <h2>Page not found</h2>
        <Link to="/">Return home</Link>
      </div>
    ),
  },
]);
createRoot(document.getElementById("root")!).render(
  <RouterProvider router={router} />,
);
