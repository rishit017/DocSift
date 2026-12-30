import { useRef, useLayoutEffect, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Pause, Play, Braces, Check, ScanLine } from "lucide-react";
gsap.registerPlugin(ScrollTrigger);
const pairs = [
  ["Vendor", "Atlas Works"],
  ["Invoice no.", "INV-2048"],
  ["Date", "2025-04-03"],
  ["Total", "CAD 3,085.50"],
];
export function Reading() {
  const root = useRef<HTMLDivElement>(null);
  const [paused, set] = useState(false);
  const motion = useRef<gsap.core.Timeline | null>(null);
  const manual = useRef(false);
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(
      "(prefers-reduced-motion: no-preference)",
      () => {
        const tl = gsap.timeline({
          repeat: -1,
          paused: true,
          defaults: { ease: "power2.inOut" },
        });
        motion.current = tl;
        tl.fromTo(
          ".beam",
          { top: "5%", opacity: 0 },
          { opacity: 1, duration: 0.35 },
          0,
        )
          .to(".beam", { top: "93%", duration: 3.3, ease: "none" }, 0.2)
          .to(".beam", { opacity: 0, duration: 0.35 }, 3.45)
          .from(
            ".origin",
            {
              backgroundColor: "transparent",
              outlineColor: "transparent",
              stagger: 0.59,
              duration: 0.32,
            },
            0.6,
          )
          .from(
            ".wire",
            { strokeDashoffset: 100, stagger: 0.59, duration: 0.6 },
            0.8,
          )
          .from(
            ".candidate",
            { opacity: 0, x: -7, stagger: 0.59, duration: 0.46 },
            1.1,
          )
          .to(".fields,.links", { opacity: 0, duration: 0.4 }, 4.6)
          .fromTo(
            ".json",
            { autoAlpha: 0, y: 8 },
            { autoAlpha: 1, y: 0, duration: 0.42 },
            5,
          )
          .from(
            ".json div",
            { opacity: 0, x: -5, stagger: 0.1, duration: 0.24 },
            5.1,
          )
          .to(".json", { autoAlpha: 0, duration: 0.35 }, 6.85)
          .to(".fields,.links", { opacity: 1, duration: 0.32 }, 7.2);
        ScrollTrigger.create({
          trigger: root.current,
          onToggle: (self) => tl.paused(!self.isActive || manual.current),
          onRefresh: (self) => tl.paused(!self.isActive || manual.current),
        });
        return () => {
          motion.current = null;
        };
      },
      root,
    );
    return () => mm.revert();
  }, []);
  return (
    <div
      ref={root}
      className="board grid"
      aria-label="Synthetic invoice extraction"
    >
      <div className="boardtop mono">
        <ScanLine /> Synthetic invoice <span className="grow" />{" "}
        <span className="fig">Fig. 01 &nbsp; / &nbsp; Field mapping</span>
        <button
          className="pause"
          aria-label={paused ? "Play animation" : "Pause animation"}
          onClick={() => {
            manual.current = !paused;
            motion.current?.paused(!paused);
            set(!paused);
          }}
        >
          {paused ? <Play /> : <Pause />}
        </button>
      </div>
      <div className="drawing">
        <div className="sheet back" />
        <div className="sheet under" />
        <div className="sheet invoice">
          <div className="wordmark">
            <svg viewBox="0 0 36 32" fill="currentColor">
              <path d="M0 30 15 2h7L7 30zm10 0L25 2l4 7-11 21zm12 0 8-15 6 15z" />
            </svg>
            <span className="origin">Atlas Works</span>
            <small>INVOICE</small>
          </div>
          <div className="paperline">
            Invoice number <span className="origin">INV-2048</span>
          </div>
          <div className="paperline">
            Issue date <span className="origin">03 Apr 2025</span>
          </div>
          <div className="paperline ruled">
            DESCRIPTION <span>AMOUNT</span>
          </div>
          <div className="paperline">
            Print production <span>2,805.00</span>
          </div>
          <div className="paperline">
            VAT (10%) <span>280.50</span>
          </div>
          <div className="paperline grand">
            Total <span className="origin">CAD 3,085.50</span>
          </div>
          <div className="beam" />
        </div>
        <svg className="links" viewBox="0 0 1000 400" fill="none" aria-hidden>
          {[65, 138, 172, 352].map((y, i) => {
            const x = i ? 430 : 273,
              end = 133 + 48 * i,
              m = 541 - i * 15;
            return (
              <g key={i} stroke="currentColor">
                <path
                  pathLength="100"
                  className="wire"
                  strokeDasharray="100"
                  d={
                    "M" +
                    x +
                    " " +
                    y +
                    (i === 0 ? " H300 V44" : "") +
                    " H" +
                    m +
                    " V" +
                    end +
                    " H592"
                  }
                />
                <circle cx={x} cy={y} r="4" fill="white" />
                <circle cx="592" cy={end} r="4" fill="currentColor" />
              </g>
            );
          })}
        </svg>
        <div className="result">
          <strong>
            <Braces />
            Structured data
          </strong>
          <div className="fields">
            {pairs.map(([k, v]) => (
              <div key={k}>
                {k}
                <b className="candidate">
                  {v}
                  <Check />
                </b>
              </div>
            ))}
          </div>
          <div className="json">
            {"{"}
            {pairs.map(([k, v], i) => (
              <div key={k}>
                "{k}": "{v}"{i < 3 ? "," : ""}
              </div>
            ))}
            {"}"}
          </div>
        </div>
      </div>
    </div>
  );
}
export function Mini({ mode }: { mode: string }) {
  const files = mode === "upload" || mode === "formats" || mode === "export";
  return (
    <div className={"mini " + mode} aria-hidden>
      {files ? (
        <div className="filegroup">
          {(mode === "export"
            ? ["CSV", "XLSX", "JSON"]
            : ["PDF", "PNG", "JPEG"]
          ).map((t) => (
            <div className="file" key={t}>
              <i />
              <i />
              <i />
              <b>{t}</b>
            </div>
          ))}
          {mode === "export" && (
            <span className="exportline">72032 · CAD · 3,085.50</span>
          )}
        </div>
      ) : mode === "ocr" ? (
        <div className="scanpaper">
          RECEIPT #72032
          <br />
          Atlas Works
          <br />
          VAT &nbsp; 280.50
          <br />
          Total 3,085.50
          <i />
        </div>
      ) : mode === "evidence" || mode === "review" ? (
        <div className="proof">
          <span>
            Date
            <br />
            <b>03/04/2025</b>
          </span>
          <i />
          <span>
            {mode === "review" ? "Check date" : "Date"}
            <br />
            2025-04-03
          </span>
        </div>
      ) : mode === "validation" ? (
        <div className="verify">
          Total &nbsp; 3,085.50<div>Check amount</div>
          <div>
            <Check />
            Verified
          </div>
        </div>
      ) : (
        <div className="extractlist">
          {["Vendor", "Date", "Tax", "Total"].map((k, i) => (
            <div key={k}>
              {k}
              <b>{["Atlas Works", "2025-04-03", "280.50", "3,085.50"][i]}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
