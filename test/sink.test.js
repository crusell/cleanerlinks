import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
test("Sink conversion preserves case, quotes and expiry and refuses unsafe batches", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "cleanerlinks-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "in.json"),
    out = join(dir, "out.sql.local");
  function run(data) {
    writeFileSync(file, JSON.stringify(data));
    return spawnSync(process.execPath, ["scripts/sink.js", file, "1", out])
      .status;
  }
  const link = {
    url: "https://example.com",
    slug: "Case",
    expiration: 12345,
    comment: "Owner's guide",
  };
  for (const data of [
    [link, link],
    [{ ...link, password: "masked" }],
    { links: [link], list_complete: false },
    [{ ...link, unsafe: true }],
  ]) {
    assert.notEqual(run(data), 0);
  }
  assert.equal(run({ links: [link], count: 1 }), 0);
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("migrations/0001.sql", "utf8"));
  db.exec("INSERT INTO users(id) VALUES(1)");
  db.exec(readFileSync(out, "utf8"));
  const row = db.prepare("SELECT * FROM links").get();
  assert.equal(row.slug, link.slug);
  assert.equal(row.description, link.comment);
  assert.equal(row.expires, link.expiration);
});
