import { useState, useEffect } from "react";
import { Download, Trash2 } from "lucide-react";
import { api, dateTime, fmt, Theme } from "./common";
import { useDesk } from "./main";
import { kinds } from "../shared/schema";
export function SettingsPage() {
  const { me, refresh, notify } = useDesk();
  const [error, fail] = useState(""),
    [status, set] = useState<{
      online: boolean;
      mode: string;
      bytes: number;
      ocr: boolean;
    }>();
  useEffect(() => {
    api("/status")
      .then(set)
      .catch((e) => fail(e.message));
  }, []);
  return (
    <div className="stack">
      <h2>Settings</h2>
      <div className="columns">
        <form
          className="stack box"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            try {
              await api("/me", "PUT", {
                name: data.get("name"),
                settings: {
                  limit: Number(data.get("limit")),
                  ocr: data.has("ocr"),
                  currency: String(data.get("currency")).toUpperCase(),
                },
              });
              await refresh();
              notify("Settings saved");
              fail("");
            } catch (e: any) {
              fail(e.message);
            }
          }}
        >
          <h3>Account</h3>
          <small>{me.email}</small>
          <label>
            Name
            <input name="name" defaultValue={me.name} required maxLength={80} />
          </label>
          <label>
            File limit in MB
            <input
              type="number"
              min={1}
              max={10}
              name="limit"
              defaultValue={me.settings.limit}
              required
            />
          </label>
          <label>
            Default currency
            <input
              name="currency"
              pattern="[A-Za-z]{3}"
              required
              defaultValue={me.settings.currency}
            />
            <small>
              Suggested during review when the document has no currency.
            </small>
          </label>
          <label className="row">
            <input
              type="checkbox"
              name="ocr"
              defaultChecked={me.settings.ocr}
            />
            Use OCR for scans and images
          </label>
          {error && <div role="alert">{error}</div>}
          <button className="primary">Save settings</button>
        </form>
        <div className="stack box">
          <h3>Appearance</h3>
          <Theme label />
          <h3>Storage</h3>
          {status && (
            <>
              <strong>
                {status.mode === "local" ? "Local filesystem" : "S3-compatible"}{" "}
                · {fmt(status.bytes)}
              </strong>
              <p>
                Local files stay on the server. S3 stores originals in the
                configured private bucket.
              </p>
              <h3>Tesseract OCR</h3>
              <p>
                {!status.online
                  ? "Start the processor with npm run dev."
                  : status.ocr
                    ? "English OCR available."
                    : "Run npm run setup:ocr from the project root and restart."}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
export function Templates() {
  const { templates, refresh } = useDesk();
  const [error, fail] = useState("");
  return (
    <div className="stack">
      <h2>Templates</h2>
      <p>
        Match explicit labels such as “Order ID: 123”. Choose a saved template
        when uploading forms or reports.
      </p>
      <div className="columns">
        <form
          className="box stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              data = new FormData(form);
            try {
              await api("/templates", "POST", {
                ...Object.fromEntries(data),
                labels: String(data.get("labels"))
                  .split(",")
                  .map((k) => k.trim()),
              });
              form.reset();
              fail("");
              await refresh();
            } catch (e: any) {
              fail(e.message);
            }
          }}
        >
          <h3>New template</h3>
          <label>
            Template name
            <input name="name" required maxLength={70} />
          </label>
          <label>
            Document type
            <select name="type">
              <option>Form</option>
              <option>Report</option>
            </select>
          </label>
          <label>
            Field labels, comma separated
            <textarea
              rows={4}
              name="labels"
              required
              placeholder="Order ID, Customer, City"
            />
          </label>
          {error && <div role="alert">{error}</div>}
          <button className="primary">Save template</button>
        </form>
        <div className="stack">
          {!templates.length && <p>No saved templates.</p>}
          {templates.map((t) => (
            <div className="box" key={t.id}>
              <div className="row">
                <h3>{t.name}</h3>
                <small>{t.type}</small>
                <button
                  title="Delete template"
                  onClick={async () => {
                    if (confirm("Delete this template?"))
                      try {
                        await api("/templates/" + t.id, "DELETE");
                        await refresh();
                      } catch (e: any) {
                        fail(e.message);
                      }
                  }}
                >
                  <Trash2 />
                </button>
              </div>
              <p>{t.labels.join(", ")}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
const toggle = (v: string[], s: string) =>
  v.includes(s) ? v.filter((k) => k !== s) : [...v, s];
export function Exports() {
  const { docs, refresh } = useDesk();
  const [history, set] = useState<
    { id: string; name: string; created: string; count: number }[]
  >([]);
  const [kind, type] = useState(""),
    [format, change] = useState("csv"),
    [selected, pick] = useState<string[]>([]),
    [hidden, hide] = useState<string[]>([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  function load() {
    api("/exports")
      .then(set)
      .catch((e) => fail(e.message));
  }
  useEffect(load, []);
  const list = docs.filter(
    (d) => d.state === "REVIEWED" && (!kind || d.kind === kind),
  );
  const cols = [
    ...new Set(
      list
        .filter((d) => !selected.length || selected.includes(d.id))
        .flatMap((d) => Object.keys(d.draft!.values)),
    ),
  ];
  const columns = cols.filter((c) => !hidden.includes(c));
  return (
    <div className="stack">
      <h2>Exports</h2>
      <div className="columns">
        <div className="box stack">
          <h3>Reviewed documents</h3>
          <label>
            Document type
            <select
              value={kind}
              onChange={(e) => {
                pick([]);
                hide([]);
                type(e.target.value);
              }}
            >
              <option value="">All types</option>
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <div className="checks">
            {list.map((d) => (
              <label className="row" key={d.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(d.id)}
                  onChange={() => pick(toggle(selected, d.id))}
                />
                {d.name}
              </label>
            ))}
          </div>
          {!list.length ? (
            <p>Mark a document reviewed to include it here.</p>
          ) : (
            <small>
              {selected.length
                ? selected.length + " selected"
                : "No selection exports all " +
                  list.length +
                  " reviewed records in this list."}
            </small>
          )}
          <h3>Field columns</h3>
          <div className="row">
            {cols.map((k) => (
              <label key={k} className="row">
                <input
                  type="checkbox"
                  checked={!hidden.includes(k)}
                  onChange={() => hide(toggle(hidden, k))}
                />
                {k}
              </label>
            ))}
          </div>
          <small>
            File, type, tags, notes and validated line items are included.
          </small>
          <label>
            Format
            <select value={format} onChange={(e) => change(e.target.value)}>
              <option value="csv">CSV</option>
              <option value="xlsx">Excel (.xlsx)</option>
              <option value="json">JSON</option>
            </select>
          </label>
          {error && <div role="alert">{error}</div>}
          <button
            disabled={busy || !columns.length}
            className="primary"
            onClick={async () => {
              wait(true);
              fail("");
              try {
                await api(
                  "/exports",
                  "POST",
                  {
                    format,
                    kind: kind || undefined,
                    columns,
                    ids: selected.length ? selected : undefined,
                  },
                  true,
                );
                load();
                await refresh();
              } catch (e: any) {
                fail(e.message);
              } finally {
                wait(false);
              }
            }}
          >
            <Download />
            Export {selected.length ? "selected" : "all reviewed"} (
            {selected.length || list.length})
          </button>
        </div>
        <div className="box stack">
          <h3>Export history</h3>
          {!history.length && <p>No exports yet.</p>}
          {history.map((h) => (
            <div key={h.id}>
              {h.name}
              <br />
              <small>
                {dateTime(h.created)} · {h.count} records
              </small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
