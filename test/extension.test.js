import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
for (const runtime of ["chrome", "browser"]) {
  test(
    runtime + " popup only shares a draft with a selected HTTPS dashboard",
    async () => {
      const fields = {},
        opened = [],
        stored = [];
      const url = "https://example.com/a?b=1#part";
      const api = {
        tabs: {
          query: async () => [{ url }],
          create: async (opts) => opened.push(opts.url),
        },
        storage: {
          local: {
            get: async () => ({}),
            set: async (data) => stored.push(data.dashboard),
          },
        },
      };
      await runInNewContext(readFileSync("extension/popup.js", "utf8"), {
        URL,
        [runtime]: api,
        window: { close() {} },
        document: { querySelector: (key) => (fields[key] ??= {}) },
      });
      const submit = () => fields.form.onsubmit({ preventDefault() {} });
      fields.input.value = "http://manage.example.org";
      await submit();
      assert.deepEqual(opened, []);
      fields.input.value = "https://manage.example.org";
      await submit();
      assert.deepEqual(stored, [fields.input.value]);
      assert.deepEqual(opened, [
        fields.input.value + "/#url=" + encodeURIComponent(url),
      ]);
    },
  );
}
