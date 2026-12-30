import "./mini.css";
import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Menu,
  X,
  Files,
  ScanLine,
  Braces,
  SquareCheckBig,
  FileOutput,
  PanelsTopLeft,
  LockKeyhole,
} from "lucide-react";
import { Logo } from "./common";
import { Reading, Mini } from "./reading";
import gsap from "gsap";
import "./site.css";

const stages = [
  [
    "Upload",
    "Collect your files",
    "Drop in a batch of invoices and receipts. Each original stays linked to its record.",
    "PDF, PNG and JPEG",
    "Duplicate detection",
    "Individual file status",
  ],
  [
    "OCR",
    "Read printed text",
    "DocSift checks for embedded PDF text first. Tesseract reads scanned pages and images locally.",
    "English printed text",
    "Page-by-page processing",
    "Raw text inspection",
  ],
  [
    "Extract",
    "Organize the details",
    "Capture labeled fields, from the invoice number to the final amount. Build reusable label lists for forms and reports.",
    "Invoice and receipt fields",
    "Labeled contract details",
    "Form and report templates",
  ],
  [
    "Review",
    "Verify against the source",
    "A date like 03/04/2025 has two valid readings. Inspect the source, correct the candidate and approve it yourself.",
    "Side-by-side preview",
    "Field evidence and flags",
    "Drafts, tags and notes",
  ],
  [
    "Export",
    "Send verified rows onward",
    "Choose a document type and fields, then download selected records or all reviewed documents.",
    "CSV for imports",
    "Excel workbooks",
    "Structured JSON",
  ],
];
const links = [
  [Files, "Upload & OCR", "Read PDFs and scans", 1],
  [Braces, "Structured extraction", "Capture labeled values", 2],
  [SquareCheckBig, "Document review", "Inspect source evidence", 3],
  [PanelsTopLeft, "Templates", "Reuse form and report labels", 2],
  [FileOutput, "Export", "Download reviewed rows", 4],
] as const;
const cells = [
  [
    "formats",
    "Three input formats",
    "Import PDFs, PNGs and JPEGs together. Identical files are flagged before processing.",
  ],
  [
    "ocr",
    "Local OCR",
    "Read printed English on scans with Tesseract. Digital PDFs use embedded text first.",
  ],
  [
    "extract",
    "Structured extraction",
    "Capture vendor, date, currency and amounts. Save label templates for forms and reports.",
  ],
  [
    "evidence",
    "Source evidence",
    "Trace a candidate back to the page and line where it was found.",
  ],
  [
    "validation",
    "Review checks",
    "Spot missing details, ambiguous dates and totals that fail to reconcile. You decide what to approve.",
  ],
  [
    "export",
    "Flexible exports",
    "Choose the columns and download reviewed records as CSV, XLSX or JSON.",
  ],
];
function Replay() {
  const [date, set] = useState("2025-04-03"),
    [done, confirm] = useState(false);
  return (
    <section className="replay section" id="sample">
      <div className="grid">
        <img
          loading="lazy"
          src="/receipt.png"
          alt="Atlas Works receipt 72032 dated 03/04/2025, CAD 3085.50"
        />
      </div>
      <div className="stack">
        <span className="mono">Synthetic sample replay / receipt-14.pdf</span>
        <h2>Which date is correct?</h2>
        <p>
          The scan reads <b>03/04/2025</b>. DocSift suggested April 3, but March
          4 is possible too. Confirm the candidate or enter a correction.
        </p>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            confirm(true);
          }}
        >
          <label>
            Receipt date
            <input
              type="date"
              required
              value={date}
              onChange={(e) => {
                set(e.target.value);
                confirm(false);
              }}
            />
          </label>
          <button className="primary">
            Confirm and preview row <ArrowRight />
          </button>
        </form>
        {done && (
          <output>
            <small>CSV preview</small>
            <br />
            receipt,vendor,date,currency,total
            <br />
            72032,Atlas Works,{date},CAD,3085.50
          </output>
        )}
      </div>
    </section>
  );
}
export function Public({ signed }: { signed: boolean }) {
  const [mobile, toggle] = useState(false),
    [open, show] = useState(false),
    [index, choose] = useState(0);
  const header = useRef<HTMLElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    timer = useRef<number>(0);
  const root = useRef<HTMLDivElement>(null);
  const go = signed ? "/dashboard" : "/register";
  const features = useLocation().pathname === "/features";
  const current = stages[index];
  function close() {
    show(false);
    toggle(false);
  }
  useEffect(() => {
    const outside = (e: Event) => {
      if (!header.current?.contains(e.target as Node)) close();
    };
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (open) {
          show(false);
          trigger.current?.focus();
        } else toggle(false);
      }
    }
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      root.current
        ?.querySelectorAll("section h2")
        .forEach((h) =>
          gsap.from(h, {
            scrollTrigger: { trigger: h, start: "top 96%", once: true },
            y: 12,
            opacity: 0,
            duration: 0.45,
          }),
        );
    });
    const observer = new IntersectionObserver((entries) =>
      entries.forEach((e) =>
        e.target.classList.toggle("visible", e.isIntersecting),
      ),
    );
    root.current
      ?.querySelectorAll(".cell,.stageArt")
      .forEach((el) => observer.observe(el));
    return () => {
      observer.disconnect();
      mm.revert();
    };
  }, []);
  return (
    <div ref={root} className="site">
      <header ref={header}>
        <div className="wrap bar">
          <Logo />
          <nav className={mobile ? "expanded" : ""}>
            <div
              className="product"
              onMouseEnter={() => {
                clearTimeout(timer.current);
                if (matchMedia("(hover:hover) and (min-width:801px)").matches)
                  show(true);
              }}
              onMouseLeave={() => {
                if (matchMedia("(hover:hover) and (min-width:801px)").matches)
                  timer.current = window.setTimeout(() => show(false), 220);
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) show(false);
              }}
            >
              <button
                ref={trigger}
                aria-expanded={open}
                aria-controls="products"
                onClick={(e) =>
                  show(
                    e.detail > 0 &&
                      matchMedia("(hover:hover) and (min-width:801px)").matches
                      ? true
                      : !open,
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    show(true);
                    requestAnimationFrame(() =>
                      document
                        .querySelector<HTMLElement>("#products a")
                        ?.focus(),
                    );
                  }
                }}
              >
                Product <ChevronDown />
              </button>
              <div id="products" className={"mega " + (open ? "shown" : "")}>
                {links.map(([Icon, label, desc, i]) => (
                  <a
                    key={label}
                    href="#workflow"
                    onClick={() => {
                      choose(i);
                      close();
                    }}
                  >
                    <Icon />
                    <div>
                      {label}
                      <small>{desc}</small>
                    </div>
                  </a>
                ))}
                <a href="#sample" onClick={close}>
                  <ScanLine />
                  <div>
                    Try a sample<small>Review a synthetic receipt</small>
                  </div>
                </a>
              </div>
            </div>
            <a href="#workflow" onClick={close}>
              How it works
            </a>
            <a href="#privacy" onClick={close}>
              Privacy
            </a>
          </nav>
          <span className="grow" />
          {!signed && <Link to="/login">Sign in</Link>}
          <Link className="primary btn" to={go}>
            Launch workspace <ArrowUpRight />
          </Link>
          <button
            className="plain mobile"
            aria-label="Menu"
            aria-expanded={mobile}
            onClick={() => toggle(!mobile)}
          >
            {mobile ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <span className="mono kicker">
            <i /> Document processing
          </span>
          <h1>
            {features ? "Every field has a " : "Document data you can "}
            <em>{features ? "source." : "verify."}</em>
          </h1>
          <p>
            Turn PDFs and scans into structured data. Check each field against
            the original, then export the records you approve.
          </p>
          <Link className="btn primary" to={go}>
            Launch workspace <ArrowRight />
          </Link>
        </div>
        <Reading />
        <section className="section" id="workflow">
          <span className="mono">01 / Workflow</span>
          <h2>How it works</h2>
          <div className="explorer">
            <div className="selector">
              {stages.map(([title, desc], i) => (
                <button
                  key={title}
                  aria-expanded={i === index}
                  onClick={() => choose(i)}
                  onKeyDown={(e) => {
                    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
                      e.preventDefault();
                      const n = (i + (e.key === "ArrowDown" ? 1 : 4)) % 5;
                      choose(n);
                      (
                        e.currentTarget.parentElement!.children[
                          n
                        ] as HTMLElement
                      ).focus();
                    }
                  }}
                >
                  <span className="mono">0{i + 1}</span>
                  {title}
                  <ChevronDown />
                  <div>
                    <small>{desc}</small>
                  </div>
                </button>
              ))}
            </div>
            <div className="grid stageArt">
              {stages.map(([stage], i) => (
                <div className={index === i ? "selected" : ""} key={stage}>
                  <Mini mode={stage.toLowerCase()} />
                </div>
              ))}
            </div>
            <article key={index} aria-live="polite">
              <h3>{current[1]}</h3>
              <p>{current[2]}</p>
              {current.slice(3).map((t) => (
                <div key={t}>{t}</div>
              ))}
            </article>
          </div>
        </section>
        <section className="section">
          <span className="mono">02 / Capabilities</span>
          <h2>Inside DocSift</h2>
          <div className="cells">
            {cells.map(([mode, title, desc]) => (
              <article className="cell" key={mode} tabIndex={0}>
                <Mini mode={mode} />
                <h3>{title}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>
        </section>
        <Replay />
        <section className="section privacy" id="privacy">
          <LockKeyhole />
          <h2>Private by default</h2>
          <p>
            DocSift processes documents on your server. Originals stay in
            private local storage unless you configure an S3 bucket. No external
            AI service receives your files.
          </p>
        </section>
      </main>
      <footer className="wrap bar">
        <Logo />
        <span className="grow" />
        <Link to="/features">Features</Link>
        <a href="#sample">Sample review</a>
      </footer>
    </div>
  );
}
