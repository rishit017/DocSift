import { useState, useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  FileText,
  UploadCloud,
  X,
  Search,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { useDesk, type Workspace } from "./main";
import { api, dateTime, fmt } from "./common";
import { states, kinds, type Doc } from "../shared/schema";

type Entry = {
  file: File;
  progress: number;
  message: string;
  id?: string;
  existing?: string;
  error?: boolean;
};
export function Uploader({
  ctx,
  close,
}: {
  ctx: Workspace;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [entries, set] = useState<Entry[]>([]),
    [drag, over] = useState(false),
    [template, choose] = useState("");
  const busy = entries.some((e) => !e.error && !e.id);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const queue = useRef(Promise.resolve());
  function start(files: FileList | File[] | null) {
    for (const file of Array.from(files || [])) {
      const entry: Entry = { file, message: "Waiting", progress: 0 };
      set((all) => [...all, entry]);
      function update(change: Partial<Entry>) {
        Object.assign(entry, change);
        set((all) => [...all]);
      }
      queue.current = queue.current.then(
        () =>
          new Promise<void>((resolve) => {
            const finish = (change: Partial<Entry>) => {
              update(change);
              resolve();
            };
            if (
              !/\.(pdf|png|jpe?g)$/i.test(file.name) ||
              file.size > ctx.me.settings.limit * 1048576 ||
              !file.size
            )
              return finish({
                error: true,
                message: "Check format, size and file contents.",
              });
            const xhr = new XMLHttpRequest();
            xhr.open(
              "POST",
              "/api/documents?name=" +
                encodeURIComponent(file.name) +
                (template ? "&template=" + template : ""),
            );
            xhr.setRequestHeader("X-DocSift", "1");
            xhr.setRequestHeader("Content-Type", "application/octet-stream");
            xhr.upload.onprogress = (e) =>
              update({
                progress: e.loaded / e.total,
                message: e.loaded === e.total ? "Validating" : "Uploading",
              });
            xhr.responseType = "json";
            xhr.timeout = 60000;
            xhr.onload = () => {
              if (xhr.status === 201) {
                finish({ id: xhr.response.id, message: "Queued" });
                void ctx.refresh();
              } else
                finish({
                  error: true,
                  existing: xhr.response?.existing,
                  message: xhr.response?.error || "Upload failed. Try again.",
                });
            };
            xhr.ontimeout = xhr.onerror = () =>
              finish({
                error: true,
                message: "Connection lost. Retry upload.",
              });
            xhr.send(file);
          }),
      );
    }
  }
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => (busy ? e.preventDefault() : close())}
    >
      <div className="stack">
        <div className="row">
          <h3>Upload documents</h3>
          <div className="grow" />
          <button
            className="plain"
            aria-label="Close uploads"
            disabled={busy}
            onClick={close}
          >
            <X />
          </button>
        </div>
        <label>
          Extraction
          <select value={template} onChange={(e) => choose(e.target.value)}>
            <option value="">Automatic classification</option>
            {ctx.templates.map((t) => (
              <option value={t.id} key={t.id}>
                {t.type} · {t.name}
              </option>
            ))}
          </select>
        </label>
        <label
          className={"drop " + (drag ? "over" : "")}
          onDragOver={(e) => {
            e.preventDefault();
            over(true);
          }}
          onDragLeave={() => over(false)}
          onDrop={(e) => {
            e.preventDefault();
            over(false);
            start(e.dataTransfer.files);
          }}
        >
          <UploadCloud />
          Drop files here or click to browse
          <small>
            PDF, JPEG, PNG · {ctx.me.settings.limit} MB each · 12 pages · 16 MP
          </small>
          <input
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => {
              start(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        {entries.map((entry, i) => {
          const doc = ctx.docs.find((d) => d.id === entry.id),
            running = doc && ["QUEUED", "PROCESSING"].includes(doc.state);
          return (
            <div key={i} className="uploadrow">
              <strong>{entry.file.name}</strong>{" "}
              <small>{fmt(entry.file.size)}</small>
              <div className="row">
                <span className={entry.error ? "danger" : ""}>
                  {doc ? states[doc.state] : entry.message} {doc?.job.message}
                </span>
                {entry.existing || entry.id ? (
                  <Link
                    className="accent"
                    onClick={close}
                    to={"/documents/" + (entry.existing || entry.id)}
                  >
                    {entry.existing ? "Open existing" : "Open"}
                  </Link>
                ) : entry.error ? (
                  <button
                    onClick={() => {
                      set((all) => all.filter((v) => v !== entry));
                      start([entry.file]);
                    }}
                  >
                    Retry
                  </button>
                ) : null}
                {doc?.state === "FAILED" && (
                  <button
                    onClick={() =>
                      api("/documents/" + doc.id + "/retry", "POST", {})
                        .then(ctx.refresh)
                        .catch((e) => ctx.notify(e.message))
                    }
                  >
                    Retry processing
                  </button>
                )}
              </div>
              {!entry.error && (
                <progress
                  max="1"
                  value={running ? undefined : entry.progress}
                />
              )}
            </div>
          );
        })}
        <button disabled={busy} onClick={close}>
          {busy ? "Uploading…" : "Done"}
        </button>
      </div>
    </dialog>
  );
}
export function Status({ d }: { d: Doc }) {
  return <span className={"status " + d.state}>{states[d.state]}</span>;
}
const localDay = (s: Date) =>
  new Date(+s - s.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
function Summary({ docs }: { docs: Doc[] }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - 6 + i);
    return {
      date,
      n: docs.filter(
        (d) => d.method && localDay(new Date(d.created)) === localDay(date),
      ).length,
    };
  });
  const methods = [...new Set(docs.map((d) => d.method).filter(Boolean))];
  return (
    <div className="summary">
      <section className="box">
        <h3>Processed by upload day</h3>
        <div className="chart">
          {days.map(({ date, n }) => (
            <div key={+date} title={localDay(date)}>
              {n}
              <span
                style={{
                  height: Math.max(
                    2,
                    (n / Math.max(1, ...days.map((d) => d.n))) * 70,
                  ),
                }}
              />
              {date.toLocaleDateString(undefined, { weekday: "short" })}
            </div>
          ))}
        </div>
      </section>
      <section className="box">
        <h3>Extraction methods</h3>
        {methods.map((m) => (
          <div className="statline" key={m}>
            {m}
            <b>{docs.filter((d) => d.method === m).length}</b>
          </div>
        ))}
        {!methods.length && <p>No completed extractions.</p>}
      </section>
      <section className="box">
        <h3>Recent activity</h3>
        {[...docs]
          .sort((a, b) => b.updated.localeCompare(a.updated))
          .slice(0, 4)
          .map((d) => (
            <Link className="statline" to={"/documents/" + d.id} key={d.id}>
              <span>
                {d.name}
                <small>{states[d.state]}</small>
              </span>
              <small>{dateTime(d.updated)}</small>
            </Link>
          ))}
        {!docs.length && <p>Upload a file to start.</p>}
      </section>
    </div>
  );
}
export function Queue({ mode }: { mode: string }) {
  const { docs, openUpload } = useDesk();
  const [params] = useSearchParams();
  const [q, query] = useState(""),
    [status, filter] = useState(params.get("status") || ""),
    [kind, type] = useState(""),
    [sort, order] = useState("Newest"),
    [from, since] = useState(""),
    [to, until] = useState(""),
    [page, setPage] = useState(0);
  const dash = mode === "dashboard",
    review = mode === "review";
  const counts = [
    ["", "Uploaded", docs.length],
    [
      "PROCESSING",
      "Processing",
      docs.filter((d) => ["PROCESSING", "QUEUED"].includes(d.state)).length,
    ],
    ...["REVIEW", "REVIEWED", "FAILED"].map((k) => [
      k,
      states[k as keyof typeof states],
      docs.filter((d) => d.state === k).length,
    ]),
    ["exported", "Exported", docs.filter((d) => d.exported).length],
  ] as [string, string, number][];
  const results = docs
    .filter((d) => {
      const day = localDay(new Date(d.created));
      return (
        (review
          ? d.state === "REVIEW"
          : !status ||
            status === d.state ||
            (status === "exported" && d.exported) ||
            (status === "PROCESSING" && d.state === "QUEUED")) &&
        (!kind || d.kind === kind) &&
        (!from || day >= from) &&
        (!to || day <= to) &&
        [d.name, d.notes, ...d.tags, ...Object.values(d.draft?.values || {})]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase())
      );
    })
    .sort((a, b) =>
      sort === "Name"
        ? a.name.localeCompare(b.name)
        : sort === "Oldest"
          ? a.created.localeCompare(b.created)
          : b.created.localeCompare(a.created),
    );
  const current = Math.min(
    page,
    Math.max(0, Math.ceil(results.length / 10) - 1),
  );
  return (
    <div className="stack">
      <div className="row">
        <h2>{dash ? "Dashboard" : review ? "Review queue" : "Documents"}</h2>
        <div className="grow" />
        {review && results.length > 0 && (
          <Link to={"/documents/" + results[0].id} className="btn primary">
            Start review <ArrowUpRight />
          </Link>
        )}
      </div>
      {dash && (
        <>
          <div className="counts">
            {counts.map(([key, label, n]) => (
              <Link key={key} to={"/documents?status=" + key}>
                {label}
                <b>{n}</b>
              </Link>
            ))}
          </div>
          <Summary docs={docs} />
          <h3>Document queue</h3>
        </>
      )}
      <div className="tools" onChange={() => setPage(0)}>
        <div className="search">
          <Search />
          <input
            type="search"
            aria-label="Search"
            placeholder="Search documents, tags or fields"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
        </div>
        {!review && (
          <select
            value={status}
            aria-label="Status"
            onChange={(e) => filter(e.target.value)}
          >
            {counts.map(([key, label]) => (
              <option value={key} key={key}>
                {key ? label : "All statuses"}
              </option>
            ))}
          </select>
        )}
        <select aria-label="Type" onChange={(e) => type(e.target.value)}>
          <option value="">All types</option>
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select aria-label="Sort" onChange={(e) => order(e.target.value)}>
          {["Newest", "Oldest", "Name"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <label>
          From
          <input
            type="date"
            value={from}
            onChange={(e) => since(e.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={to}
            onChange={(e) => until(e.target.value)}
          />
        </label>
      </div>
      <div className="table">
        <div className="docrow head">
          <span>Document</span>
          <span>Type</span>
          <span>Extraction</span>
          <span>Uploaded</span>
          <span>Status</span>
        </div>
        {results.slice(current * 10, current * 10 + 10).map((d) => (
          <Link key={d.id} className="docrow" to={"/documents/" + d.id}>
            <strong>
              <FileText />
              <span>
                {d.name}
                <small>{d.tags.join(" · ") || fmt(d.size)}</small>
              </span>
            </strong>
            <span>{d.kind}</span>
            <span>{d.method || "—"}</span>
            <span>{dateTime(d.created)}</span>
            <Status d={d} />
            <ChevronRight />
          </Link>
        ))}
        {!results.length && (
          <div className="empty">
            <FileText />
            <h3>
              {docs.length
                ? "No matching documents"
                : "Your workspace is empty"}
            </h3>
            <p>
              {docs.length
                ? "Check your filters or import another file."
                : "Add a PDF or scan to begin reviewing fields."}
            </p>
            <button onClick={openUpload}>Upload documents</button>
          </div>
        )}
      </div>
      <div className="row">
        <small>{results.length} documents</small>
        <div className="grow" />
        <button
          aria-label="Previous page"
          disabled={!current}
          onClick={() => setPage(current - 1)}
        >
          <ChevronLeft />
        </button>
        {current + 1} / {Math.max(1, Math.ceil(results.length / 10))}
        <button
          aria-label="Next page"
          disabled={(current + 1) * 10 >= results.length}
          onClick={() => setPage(current + 1)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}
