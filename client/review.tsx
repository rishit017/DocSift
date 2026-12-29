import { useState, useEffect, useRef } from "react";
import { Link, useParams, useNavigate, useBlocker } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  MoveHorizontal,
  Trash2,
  Check,
  Save,
} from "lucide-react";
import { api, Loading } from "./common";
import { useDesk } from "./main";
import { Status } from "./queue";
import { issues, type Detail, type Draft, financial } from "../shared/schema";
const fieldOrder = [
  "Vendor",
  "Invoice number",
  "Receipt number",
  "Date",
  "Currency",
  "Subtotal",
  "Tax",
  "Total",
  "Title",
  "Reference",
  "Party A",
  "Party B",
  "Effective date",
  "End date",
];

function Viewer({
  doc,
  page,
  turn,
}: {
  doc: Detail;
  page: number;
  turn: (v: number) => void;
}) {
  const [zoom, set] = useState(100),
    [raw, toggle] = useState(false),
    [loaded, ready] = useState(0),
    [error, fail] = useState(0),
    [version, retry] = useState(0);
  const text = doc.extraction?.texts[page - 1];
  return (
    <section className="viewer">
      <div className="row">
        <button
          title="Previous page"
          disabled={page === 1}
          onClick={() => turn(page - 1)}
        >
          <ChevronLeft />
        </button>
        <small>
          {page} / {doc.pages}
        </small>
        <button
          title="Next page"
          disabled={page === doc.pages}
          onClick={() => turn(page + 1)}
        >
          <ChevronRight />
        </button>
        <div className="grow" />
        {!raw && (
          <>
            <button
              title="Zoom out"
              disabled={zoom <= 50}
              onClick={() => set(zoom - 25)}
            >
              <ZoomOut />
            </button>
            <small>{zoom}%</small>
            <button
              title="Zoom in"
              disabled={zoom >= 250}
              onClick={() => set(zoom + 25)}
            >
              <ZoomIn />
            </button>
            <button title="Fit width" onClick={() => set(100)}>
              <MoveHorizontal />
            </button>
          </>
        )}
        <button disabled={!doc.extraction} onClick={() => toggle(!raw)}>
          {raw ? "Original" : "Raw text"}
        </button>
      </div>
      <div className="canvas" key={page}>
        {raw ? (
          <pre>{text || "No extracted text."}</pre>
        ) : error === page ? (
          <button
            onClick={() => {
              fail(0);
              retry(version + 1);
            }}
          >
            Preview unavailable · Retry
          </button>
        ) : (
          <>
            {loaded !== page && <Loading />}
            <img
              key={version}
              style={{ width: zoom + "%" }}
              onLoad={() => ready(page)}
              onError={() => fail(page)}
              alt={"Original page " + page}
              src={
                "/api/documents/" +
                doc.id +
                "/preview?page=" +
                page +
                "&v=" +
                version
              }
            />
          </>
        )}
      </div>
    </section>
  );
}
export function Review() {
  const { docs, me, notify, refresh } = useDesk();
  const { id } = useParams(),
    go = useNavigate();
  const path = "/documents/" + id;
  const [doc, set] = useState<Detail>(),
    [draft, edit] = useState<Draft>(),
    [name, rename] = useState(""),
    [tags, tag] = useState(""),
    [notes, note] = useState("");
  const [page, turn] = useState(1),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const dirty = useRef(false);
  const blocker = useBlocker(() => dirty.current);
  useEffect(() => {
    if (blocker.state === "blocked") {
      if (confirm("Discard unsaved changes?")) blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  function fill(d: Detail) {
    set(d);
    edit(d.draft || undefined);
    rename(d.name);
    tag(d.tags.join(", "));
    note(d.notes);
    dirty.current = false;
  }
  const state = docs.find((d) => d.id === id)?.state;
  useEffect(() => {
    let current = true;
    if (!dirty.current)
      api(path)
        .then((d) => {
          if (current && !dirty.current) fill(d);
        })
        .catch((e) => fail(e.message));
    return () => {
      current = false;
    };
  }, [path, state]);
  const reviewed = doc?.state === "REVIEWED";
  async function save(approve: boolean) {
    wait(true);
    fail("");
    try {
      const result = await api(path + "/review", "PUT", {
        name,
        notes,
        tags: tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        draft,
        reviewed: approve,
        updated: doc?.updated,
      });
      fill(result);
      notify(
        approve
          ? "Marked reviewed"
          : reviewed
            ? "Reopened for review"
            : "Draft saved",
      );
      await refresh();
    } catch (e: any) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.ctrlKey && e.key === "s" && draft && !reviewed && !busy) {
        e.preventDefault();
        void save(false);
      }
      if (e.altKey && e.key === "ArrowRight" && doc)
        turn((p) => Math.min(doc.pages, p + 1));
      if (e.altKey && e.key === "ArrowLeft") turn((p) => Math.max(1, p - 1));
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  if (!doc)
    return error ? (
      <div role="alert">
        {error} <Link to="/documents">Back to documents</Link>
      </div>
    ) : (
      <Loading />
    );
  const next = docs.filter((d) => d.state === "REVIEW" && d.id !== doc.id)[0];
  const idx = docs.findIndex((d) => d.id === id);
  const ex = doc.extraction;
  const errors = draft ? issues(doc.kind, draft) : {};
  function update(key: string, value: string) {
    dirty.current = true;
    edit({ ...draft!, values: { ...draft!.values, [key]: value } });
  }
  return (
    <div className="stack">
      <div className="reviewtitle row">
        <Link to="/documents" aria-label="Documents">
          <ArrowLeft />
        </Link>
        <h3>{doc.name}</h3>
        <Status d={doc} />
        <div className="grow" />
        {idx > 0 && (
          <Link className="btn" to={"/documents/" + docs[idx - 1].id}>
            Previous
          </Link>
        )}
        {(next || docs[idx + 1]) && (
          <Link className="btn" to={"/documents/" + (next || docs[idx + 1]).id}>
            {next ? "Next pending" : "Next"} <ArrowRight />
          </Link>
        )}
        <button
          title="Delete document"
          className="danger"
          disabled={busy}
          onClick={async () => {
            if (
              !confirm(
                "Permanently delete " + doc.name + " and its stored original?",
              )
            )
              return;
            try {
              await api(path, "DELETE");
              dirty.current = false;
              go("/documents");
            } catch (e: any) {
              fail(e.message);
            }
          }}
        >
          <Trash2 />
        </button>
      </div>
      <div className="split">
        <Viewer doc={doc} page={page} turn={turn} />
        <section className="editor">
          {ex && draft ? (
            <>
              <div className="scroll stack">
                <div>
                  <h3>{doc.kind} fields</h3>
                  <small>
                    {doc.method} · {ex.reason}
                  </small>
                </div>
                {ex.warnings.map((w) => (
                  <div className="warning" key={w}>
                    {w}
                  </div>
                ))}
                <fieldset
                  className="stack"
                  disabled={reviewed || busy}
                  onChange={() => (dirty.current = true)}
                >
                  {Object.entries(draft.values)
                    .sort(
                      ([a], [b]) =>
                        fieldOrder.indexOf(a) - fieldOrder.indexOf(b),
                    )
                    .map(([k, v]) => {
                      const flag =
                        !reviewed &&
                        (errors[k] || (ex.values[k] === v && ex.flags[k]));
                      return (
                        <div key={k}>
                          <label className={flag ? "flag" : ""}>
                            {k}
                            <input
                              value={v}
                              maxLength={500}
                              onChange={(e) => update(k, e.target.value)}
                            />
                          </label>
                          {flag && <div className="warning">{flag}</div>}
                          {financial(doc.kind) && k === "Currency" && !v && (
                            <button
                              onClick={() => update(k, me.settings.currency)}
                            >
                              Use default {me.settings.currency}
                            </button>
                          )}
                          {ex.evidence[k]?.map((s, i) => (
                            <button
                              type="button"
                              className="evidence"
                              key={i}
                              onClick={() => turn(s.page)}
                            >
                              p. {s.page} · {s.line}
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  {draft.items.length > 0 && <h3>Line items</h3>}
                  {draft.items.map((r, i) => (
                    <div key={i}>
                      <div className="item">
                        {(
                          ["description", "qty", "price", "amount"] as const
                        ).map((k) => (
                          <label key={k}>
                            {k}
                            <input
                              value={r[k]}
                              onChange={(e) =>
                                edit({
                                  ...draft,
                                  items: draft.items.map((x, j) =>
                                    i === j ? { ...x, [k]: e.target.value } : x,
                                  ),
                                })
                              }
                            />
                          </label>
                        ))}
                      </div>
                      <small>
                        p. {r.page} · {r.line}
                      </small>
                    </div>
                  ))}
                  {errors.items && (
                    <div className="warning">{errors.items}</div>
                  )}
                  <h3>Details</h3>
                  <label>
                    Document name
                    <input
                      value={name}
                      maxLength={160}
                      onChange={(e) => rename(e.target.value)}
                    />
                  </label>
                  <label>
                    Tags, comma separated
                    <input value={tags} onChange={(e) => tag(e.target.value)} />
                  </label>
                  <label>
                    Notes
                    <textarea
                      aria-label="Notes"
                      rows={3}
                      maxLength={5000}
                      value={notes}
                      onChange={(e) => note(e.target.value)}
                    />
                  </label>
                </fieldset>
              </div>
              <div className="actions">
                {error && <div role="alert">{error}</div>}
                {reviewed ? (
                  <button disabled={busy} onClick={() => save(false)}>
                    Reopen for review
                  </button>
                ) : (
                  <>
                    <small>
                      Mark reviewed only after verifying every field against the
                      original.
                    </small>
                    <div className="row">
                      <button disabled={busy} onClick={() => save(false)}>
                        <Save />
                        Save draft
                      </button>
                      <button
                        className="primary"
                        disabled={busy || !!Object.keys(errors).length}
                        onClick={() => save(true)}
                      >
                        <Check />
                        Mark reviewed
                      </button>
                    </div>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="stack box">
              <Status d={doc} />
              <p>{doc.job.message}</p>
              {error && <div role="alert">{error}</div>}
              {doc.state === "FAILED" ? (
                <button
                  onClick={async () => {
                    try {
                      await api(path + "/retry", "POST", {});
                      await refresh();
                    } catch (e: any) {
                      fail(e.message);
                    }
                  }}
                >
                  Retry processing
                </button>
              ) : (
                <progress />
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
