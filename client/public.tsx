import { useState, useRef, useLayoutEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  CloudUpload,
  ScanLine,
  SquareCheckBig,
  FileOutput,
  Menu,
  X,
  ShieldCheck,
  Braces,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
} from "lucide-react";
import gsap from "gsap";
import { api, Theme, Logo } from "./common";

const steps = [
  [
    CloudUpload,
    "Upload",
    "Drop in a batch of PDFs, JPEGs or PNGs. Duplicate checks keep the queue clean.",
  ],
  [
    ScanLine,
    "Extract",
    "Read embedded PDF text or use local OCR to capture values from scans.",
  ],
  [
    SquareCheckBig,
    "Review",
    "Compare each field with its source, resolve flags and approve the record.",
  ],
  [
    FileOutput,
    "Export",
    "Select reviewed records and columns for CSV, Excel or structured JSON.",
  ],
] as const;
const samples = [
  [
    "Invoice",
    "Forma Studio",
    "INV-0842",
    "Mar 12, 2026",
    "Brand identity",
    "Design system",
    "1,800.00",
    "600.00",
    "2,400.00",
  ],
  [
    "Receipt",
    "North Press",
    "RC-1075",
    "Apr 08, 2026",
    "Print proofs",
    "Shipping",
    "120.00",
    "12.00",
    "132.00",
  ],
  [
    "Invoice",
    "Field Office",
    "INV-1037",
    "May 21, 2026",
    "Desk lamps",
    "Office chairs",
    "250.00",
    "980.00",
    "1,230.00",
  ],
];
function Demo() {
  const [index, setIndex] = useState(0);
  const [active, setActive] = useState(3);
  const [kind, vendor, number, date, a, b, x, y, total] = samples[index];
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const ctx = gsap.context(
        () =>
          gsap.from(".paper,.parsed", {
            opacity: 0,
            y: 9,
            duration: 0.35,
            stagger: 0.09,
            ease: "power2.out",
          }),
        el,
      );
      return () => ctx.revert();
    }
  }, [index]);
  const mark = (n: number, s: string) => (
    <span className={"mark " + (n === active ? "on" : "")}>{s}</span>
  );
  return (
    <div className="demo" ref={el} aria-label="Interactive synthetic document">
      <div className="gridpaper">
        <i />
        <i />
        <i />
        <i />
        <div className="paper">
          <div className="letter">
            <svg viewBox="0 0 32 32" width="32" height="32">
              <path
                fill="currentColor"
                d="M0 29 14 3h8L8 29zm11 0L25 3h7L18 29zm11 0 6-12 4 12z"
              />
            </svg>
            {mark(0, vendor)}
          </div>
          <div className="billtitle">{kind}</div>
          <div className="billrow">
            {kind} no. {mark(1, number)}
          </div>
          <div className="billrow">Issue date {mark(2, date)}</div>
          <div className="billrow tablehead">
            Description <span>Amount</span>
          </div>
          <div className="billrow">
            {a}
            <span>${x}</span>
          </div>
          <div className="billrow">
            {b}
            <span>${y}</span>
          </div>
          <div className="billrow sum">Total {mark(3, "$" + total)}</div>
          <div className="barcode" />
        </div>
        <div className="parsed">
          <strong>
            <Braces />
            Extracted fields
          </strong>
          {["Vendor", kind + " no.", "Date", "Total"].map((k, i) => (
            <button
              key={k}
              aria-pressed={active === i}
              onClick={() => setActive(i)}
              onFocus={() => setActive(i)}
            >
              <span>
                <small>{k}</small>
                {[vendor, number, date, "$" + total][i]}
              </span>
              <Check />
            </button>
          ))}
        </div>
      </div>
      <div className="samplebar">
        <FileText /> Synthetic sample <span> / 0{index + 1}</span>
        <div className="grow" />
        <button
          aria-label="Previous sample"
          onClick={() => setIndex((index + 2) % 3)}
        >
          <ChevronLeft />
        </button>
        <button
          aria-label="Next sample"
          onClick={() => setIndex((index + 1) % 3)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}
export function Public({ signed }: { signed: boolean }) {
  const [menu, set] = useState(false);
  const features = useLocation().pathname === "/features";
  const go = signed ? "/dashboard" : "/register";
  return (
    <div className="public">
      <header>
        <div className="wrap">
          <Logo />
          <nav className={menu ? "show" : ""} onClick={() => set(false)}>
            <Link to="/features">Features</Link>
            <a href="#workflow">How it works</a>
            <a href="#privacy">Privacy</a>
          </nav>
          <Theme />
          {!signed && (
            <Link className="signin" to="/login">
              Sign in
            </Link>
          )}
          <Link className="btn primary launch" to={go}>
            Launch workspace <ArrowUpRight />
          </Link>
          <button
            className="plain mobile"
            aria-label="Menu"
            onClick={() => set(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main>
        <section className="hero wrap">
          <div className="intro">
            <div className="eyebrow">
              <b />
              {features ? "Product features" : "Document processing"}
            </div>
            <h1>
              {features ? (
                <>
                  Every field,
                  <br />
                  <em>with its source.</em>
                </>
              ) : (
                <>
                  From documents
                  <br />
                  to <em>structured data.</em>
                </>
              )}
            </h1>
            <p>
              {features
                ? "Follow a field back to the original page. Review flagged dates, missing amounts and conflicting values before export."
                : "Turn PDFs and scanned images into reviewable, export-ready data. Extract fields, verify details, and export in one workspace."}
            </p>
            <div className="row">
              <Link className="btn primary" to={go}>
                Launch workspace <ArrowRight />
              </Link>
              <a className="textlink" href="#workflow">
                How it works <ArrowDown />
              </a>
            </div>
          </div>
          <Demo />
        </section>
        <section id="workflow" className="band">
          <div className="wrap">
            <div className="sectiontitle">
              <h2>How it works</h2>
              <span className="mono">01 — 04</span>
            </div>
            <div className="steps">
              {steps.map(([Icon, title, desc], i) => (
                <article key={title}>
                  <div>
                    <Icon />
                    <span className="mono">0{i + 1}</span>
                  </div>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section className="wrap pair">
          <div>
            <div className="eyebrow">Document types</div>
            <h2>Start with invoices.</h2>
            <p>
              Capture totals, tax and validated line items on invoices and
              receipts. Find labeled parties and dates in contracts, or build
              reusable field lists for forms and reports.
            </p>
            <Link className="textlink" to={go}>
              Open DocSift <ArrowRight />
            </Link>
          </div>
          <div id="privacy">
            <div className="eyebrow">
              <ShieldCheck /> Privacy
            </div>
            <h2>Keep processing local.</h2>
            <p>
              DocSift reads text and runs Tesseract OCR on your own server.
              Originals stay in private local storage by default. No external AI
              service receives your files.
            </p>
          </div>
        </section>
      </main>
      <footer>
        <div className="wrap">
          <Logo />
          <div className="grow" />
          <Link to="/features">Features</Link>
          <Link to={signed ? go : "/login"}>
            {signed ? "Dashboard" : "Sign in"}
          </Link>
        </div>
      </footer>
    </div>
  );
}
export function Auth() {
  const register = useLocation().pathname === "/register";
  const nav = useNavigate();
  const [error, set] = useState("");
  const [busy, wait] = useState(false);
  return (
    <main className="auth">
      <Logo />
      <form
        className="box stack"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          set("");
          try {
            await api(
              register ? "/register" : "/login",
              "POST",
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            nav("/dashboard", { replace: true });
          } catch (e: any) {
            set(e.message);
          } finally {
            wait(false);
          }
        }}
      >
        <h2>{register ? "Create a workspace" : "Welcome back"}</h2>
        {register && (
          <label>
            Name
            <input name="name" autoComplete="name" maxLength={80} required />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength={10}
            maxLength={200}
            name="password"
            required
          />
          {register && <small>Use at least 10 characters.</small>}
        </label>
        {error && <div role="alert">{error}</div>}
        <button disabled={busy} className="primary">
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}{" "}
          <ArrowRight />
        </button>
        <Link className="accent" to={register ? "/login" : "/register"}>
          {register ? "Already registered? Sign in" : "Create a new account"}
        </Link>
      </form>
      <Theme label />
    </main>
  );
}
