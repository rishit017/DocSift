import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Excel from "exceljs";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
const origin = "http://127.0.0.1:5173";
const url = origin + "/api";
function session() {
  let cookie = "";
  const call = async (
    path: string,
    method = "GET",
    data?: unknown,
    status = 200,
  ) => {
    const file = Buffer.isBuffer(data);
    const r = await fetch(url + path, {
      method,
      headers: {
        cookie,
        origin,
        "X-DocSift": "1",
        "Content-Type": file ? "application/octet-stream" : "application/json",
      },
      body: file ? new Uint8Array(data) : JSON.stringify(data),
    });
    if (r.status !== status)
      assert.fail(path + " " + r.status + " " + (await r.text()).slice(0, 300));
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie")!.split(";")[0];
    if (
      r.headers.has("content-disposition") ||
      (path.includes("preview") && status === 200)
    )
      return r;
    return r.json();
  };
  return call;
}
test("private imports, OCR, review, retry, export and persistence", async () => {
  const a = session(),
    b = session();
  const user = {
    name: "Test",
    email: randomUUID() + "@example.org",
    password: randomUUID(),
  };
  const file = (name: string) => readFileSync("fixtures/" + name);
  const upload = (name: string, status = 201) =>
    a("/documents?name=" + name, "POST", file(name), status);
  const poll = async (id: string, state = "REVIEW") => {
    for (let i = 0; i < 120; i++) {
      const d = await a("/documents/" + id);
      if (["FAILED", "REVIEW"].includes(d.state)) {
        assert.equal(d.state, state, JSON.stringify(d.job));
        return d;
      }
      await wait(500);
    }
    assert.fail("Job did not finish");
  };
  await a("/documents", "GET", undefined, 401);
  assert.equal(
    (await fetch(url + "/register", { method: "POST" })).status,
    403,
  );
  await a("/register", "POST", user, 200);
  await b(
    "/register",
    "POST",
    { ...user, email: randomUUID() + "@example.org" },
    200,
  );
  await a("/documents?name=bad.pdf", "POST", Buffer.from("%PDF-broken"), 422);
  const { id } = await upload("invoice-00.pdf");
  const path = "/documents/" + id;
  assert.equal((await upload("invoice-00.pdf", 409)).existing, id);
  await upload("invoice-01.pdf");
  const d = await poll(id);
  assert.equal(d.draft.items.length, 1);
  for (const suffix of ["", "/preview", "/extraction", "/job"])
    await b(path + suffix, "GET", undefined, 404);
  await b(path, "DELETE", {}, 404);
  assert.equal(
    (await a(path + "/preview")).headers.get("content-type"),
    "image/png",
  );
  const save = (doc: any, reviewed: boolean) =>
    a(path + "/review", "PUT", { ...doc, reviewed });
  d.draft.values.Vendor = "=1+1";
  d.tags = ["ap"];
  d.notes = "@review";
  const draft = await save(d, false);
  await a("/logout", "POST", {});
  await a("/login", "POST", user);
  assert.equal((await a(path)).notes, "@review");
  await b(path + "/review", "PUT", { ...draft, reviewed: true }, 404);
  await a(
    path + "/review",
    "PUT",
    {
      ...draft,
      reviewed: true,
      draft: {
        ...draft.draft,
        values: { ...draft.draft.values, Total: "0.01" },
      },
    },
    422,
  );
  await save(draft, true);
  await b("/exports", "POST", { ids: [id], format: "json" }, 409);
  const out = async (format: string) =>
    a("/exports", "POST", { ids: [id], format, columns: ["Vendor", "Total"] });
  assert.match(await (await out("csv")).text(), /'=1\+1/);
  const book = new Excel.Workbook();
  await book.xlsx.load(await (await out("xlsx")).arrayBuffer());
  assert.equal(book.worksheets[0].getCell("C2").value, "'=1+1");
  assert.equal(book.worksheets[0].getCell("D2").value, 93.5);
  assert.equal((await (await out("json")).json())[0].values.Vendor, "=1+1");
  assert.equal((await a("/exports")).length, 3);
  const all = await a("/exports", "POST", { format: "json" });
  assert.equal((await all.json()).length, 1);
  await save(await a(path), false);
  await a("/exports", "POST", { format: "json" }, 409);
  const settings = { currency: "EUR", ocr: false, limit: 10 };
  await a("/me", "PUT", { name: "Test", settings });
  const scan = await upload("receipt-15.pdf");
  await poll(scan.id, "FAILED");
  await b("/documents/" + scan.id + "/retry", "POST", {}, 404);
  await a("/me", "PUT", { name: "Test", settings: { ...settings, ocr: true } });
  await a("/documents/" + scan.id + "/retry", "POST", {});
  assert.equal((await poll(scan.id)).method, "OCR");
  const t = await a(
    "/templates",
    "POST",
    { name: "Orders", labels: ["Customer", "City"], type: "Form" },
    201,
  );
  const form = await a(
    "/documents?name=form.pdf&template=" + t.id,
    "POST",
    file("form.pdf"),
    201,
  );
  assert.equal((await poll(form.id)).draft.values.City, "Chennai");
  for (const doc of await a("/documents"))
    await a("/documents/" + doc.id, "DELETE", {});
  assert.equal((await a("/documents")).length, 0);
});
