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
          .to(".beam", { opacity: 0, duration: 0.35 }, 3.45);
        // Match each animation to the vertical position of its line on the invoice.
        const scope = gsap.utils.selector(root);
        [0.31, 1.07, 1.46, 3.27].forEach((at, i) => {
          tl.from(
            scope(".origin")[i],
            {
              backgroundColor: "transparent",
              outlineColor: "transparent",
              duration: 0.25,
            },
            at,
          )
            .from(
              scope(".wire")[i],
              { strokeDashoffset: 100, duration: 0.4 },
              at + 0.1,
            )
            .from(
              scope(".candidate")[i],
              { opacity: 0, x: -6, duration: 0.32 },
              at + 0.32,
            );
        });
        tl.to(".fields,.links", { opacity: 0, duration: 0.4 }, 4.6)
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

// All stage artwork uses a shared 400-unit drawing surface.
function Paper({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g transform={"translate(" + x + " " + y + ")"}>
      <rect width={w} height={h} rx="4" className="page" />
      <path
        d={"M16 20h" + w * 0.38 + " M16 30h" + w * 0.62}
        stroke="#b2c4bb"
        strokeWidth="4"
      />
    </g>
  );
}
function FilesArt({
  out = false,
  compact = false,
}: {
  out?: boolean;
  compact: boolean;
}) {
  return (
    <>
      {out && (
        <g className="ledger">
          <Paper x={66} y={9} w={268} h={107} />
          <text x="82" y="69">
            ✓ 72032 CAD 3,085.50
          </text>
          <path d="M82 84h230" stroke="currentColor" strokeDasharray="3 3" />
        </g>
      )}
      {(out ? ["CSV", "XLSX", "JSON"] : ["PDF", "PNG", "JPEG"]).map((f, i) => (
        <g
          key={f}
          transform={
            "translate(" +
            (out || compact ? 20 + i * 124 : 49 + i * 95) +
            " " +
            (out ? 128 : compact ? 48 : 42 - Math.abs(i - 1) * 12) +
            ") rotate(" +
            (out || compact ? 0 : (i - 1) * 8) +
            " 54 126)"
          }
        >
          <g
            className={out ? "generated" : compact ? "format" : "incoming"}
            style={{ animationDelay: i * 0.46 + "s" }}
          >
            <Paper x={0} y={0} w={112} h={out ? 124 : 158} />
            <path
              d={
                i === 0
                  ? "M16 52h77M16 64h63M16 76h73"
                  : i === 1
                    ? "M16 81V48h78v33zM16 80l25-21 21 16 13-9 19 14"
                    : "M16 52h80v27H16zM16 65h80M42 52v27M68 52v27"
              }
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <text x="56" y="108" textAnchor="middle" className="fileLabel">
              {f}
            </text>
          </g>
        </g>
      ))}
      {!out && !compact && (
        <>
          <path
            d="M21 165h102l21 20h112l21-20h102l-16 75H37z"
            fill="#e3ede7"
            stroke="currentColor"
          />
          <text x="200" y="218" textAnchor="middle">
            ↓ Import queue
          </text>
        </>
      )}
    </>
  );
}
function ScanArt({ compact }: { compact: boolean }) {
  return (
    <>
      <Paper x={56} y={12} w={288} h={247} />
      {[
        "RECEIPT #72032",
        "Atlas Works",
        "Date  03/04/2025",
        "VAT       280.50",
        "Total   3,085.50",
      ].map((v, i) => (
        <g key={v} transform={"translate(78 " + (72 + i * 38) + ")"}>
          <text className="ghost">{v}</text>
          <g className="recognized" style={{ animationDelay: i * 0.56 + "s" }}>
            <rect
              x="-5"
              y="-20"
              width={v.length * 11 + 12}
              height="28"
              fill="#e1efe8"
              stroke="currentColor"
            />
            <text>{v}</text>
          </g>
        </g>
      ))}
      {compact ? (
        <g className="lens">
          <circle
            cx="260"
            cy="130"
            r="46"
            stroke="currentColor"
            strokeWidth="3"
            fill="#f7fcfa"
          />
          <path d="M294 163l41 41" stroke="currentColor" strokeWidth="9" />
          <text x="232" y="139" style={{ fontSize: 30 }}>
            OCR
          </text>
        </g>
      ) : (
        <path
          className="ray"
          d="M35 51h330v12H35z"
          fill="#66b69f55"
          stroke="currentColor"
        />
      )}
    </>
  );
}
function Mapping({ compact }: { compact: boolean }) {
  return compact ? (
    <>
      <Paper x={48} y={16} w={304} h={232} />
      {["Vendor", "Date", "Tax", "Total"].map((v, i) => (
        <g key={v} transform={"translate(68 " + (93 + 41 * i) + ")"}>
          <rect
            x="-6"
            y="-23"
            width="276"
            height="32"
            className="stripe"
            style={{ animationDelay: i * 0.65 + "s" }}
          />
          <text>{v}</text>
          <text x="258" textAnchor="end">
            {["Atlas Works", "2025-04-03", "280.50", "3,085.50"][i]}
          </text>
        </g>
      ))}
    </>
  ) : (
    <>
      <Paper x={10} y={22} w={158} h={214} />
      <Paper x={217} y={47} w={173} h={214} />
      {["Atlas Works", "03 Apr 25", "3,085.50"].map((v, i) => (
        <g key={v} transform={"translate(21 " + (95 + 54 * i) + ")"}>
          <rect x="-2" y="-20" width="136" height="27" fill="#e0efe7" />
          <text>{v}</text>
          <path
            pathLength="1"
            className="tracer"
            d="M134 -6h36v25h34"
            stroke="currentColor"
            fill="none"
          />
          <text x="209" y="7" className="caption">
            {["VENDOR", "DATE", "TOTAL"][i]}
          </text>
          <text
            x="209"
            y="29"
            className="recognized"
            style={{ animationDelay: i * 0.55 + "s" }}
          >
            {[v, "2025-04-03", "3085.50"][i]}
          </text>
        </g>
      ))}
    </>
  );
}
function ReviewArt({ mode }: { mode: string }) {
  if (mode === "validation")
    return (
      <>
        <Paper x={46} y={23} w={308} h={226} />
        {[
          "Subtotal     2,805.00",
          "VAT            280.50",
          "Total        3,085.50",
        ].map((line, i) => (
          <g key={line}>
            <text x="65" y={98 + i * 38}>
              {line}
            </text>
            <path
              className="tracer"
              pathLength="1"
              d={"M303 " + (92 + i * 38) + "l7 7 13-15"}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            />
          </g>
        ))}
        <path d="M65 148h266" stroke="#b8c8bf" />
        <text x="65" y="223" className="step step0">
          Check amounts
        </text>
        <text x="65" y="223" className="step step1">
          Totals match
        </text>
        <text x="65" y="223" className="step step2">
          ✓ Verified
        </text>
      </>
    );
  const proof = mode === "evidence";
  return (
    <>
      <Paper x={26} y={15} w={303} h={160} />
      <text x="44" y="82">
        Receipt #72032
      </text>
      <rect
        x="104"
        y="99"
        width="130"
        height="28"
        fill={proof ? "#daeae3" : "#fff0d2"}
      />
      <text x="44" y="120">
        Date: 03/04/2025
      </text>
      <path
        className="tracer"
        pathLength="1"
        d="M234 113h117v45h-21v29"
        stroke="currentColor"
        fill="none"
        strokeWidth="2"
      />
      <rect x="68" y="181" width="306" height="75" rx="4" className="page" />
      {proof ? (
        <text x="84" y="225">
          Page 1 / Line 4
        </text>
      ) : (
        [
          "! Check date: 03/04/25",
          "Corrected: 2025-03-04",
          "✓ Verified: 2025-03-04",
        ].map((t, i) => (
          <text key={t} x="84" y="225" className={"step step" + i}>
            {t}
          </text>
        ))
      )}
    </>
  );
}
export function Mini({ mode }: { mode: string }) {
  const compact =
    mode === "formats" || mode === "validation" || mode === "evidence";
  return (
    <div className={"mini " + mode} aria-hidden>
      <svg viewBox="0 0 400 274">
        {mode === "ocr" || mode === "extract" ? (
          <>
            <g className="bigDrawing">
              {mode === "ocr" ? (
                <ScanArt compact={false} />
              ) : (
                <Mapping compact={false} />
              )}
            </g>
            <g className="smallDrawing">
              {mode === "ocr" ? <ScanArt compact /> : <Mapping compact />}
            </g>
          </>
        ) : mode === "upload" || mode === "formats" || mode === "export" ? (
          <FilesArt compact={compact} out={mode === "export"} />
        ) : (
          <ReviewArt mode={mode} />
        )}
      </svg>
    </div>
  );
}
