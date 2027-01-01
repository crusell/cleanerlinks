const $ = (s) => document.querySelector(s);
const modal = $("dialog"),
  content = $("article"),
  statusLine = $("[role=status]");
function add(parent, tag, text = "", cls = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  parent.append(el);
  return el;
}
function report(err) {
  (modal.open ? $("[role=alert]") : statusLine).textContent = err.message;
}
function button(parent, label, fn, cls = "quiet") {
  const b = add(parent, "button", label, cls);
  b.type = "button";
  b.onclick = async () => {
    try {
      await fn();
    } catch (err) {
      report(err);
    }
  };
}
function show(title) {
  $("h2").textContent = title;
  content.replaceChildren();
  $("[role=alert]").textContent = "";
  modal.showModal();
}
$("#close").onclick = () => modal.close();
async function api(path, method = "GET", data) {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const value = await res.json().catch(() => null);
  if (!res.ok) throw Error(value?.error || "Request failed");
  return value;
}
const { me, domains, providers } = await api("me");
let page = 0,
  request = 0;
function edit(link = {}) {
  show(link.id ? "Edit link" : "New link");
  const form = add(content, "form");
  function input(label, value = "", type = "text") {
    const el = add(add(form, "label", label), "input");
    el.type = type;
    el.value = value;
    return el;
  }
  const url = input("Destination", link.url, "url");
  url.required = true;
  url.placeholder = "https://";
  const domain = add(add(form, "label", "Short domain"), "select");
  for (const name of domains) add(domain, "option", name);
  domain.value = link.domain || domains[0];
  const slug = input("Short path", link.slug);
  slug.placeholder = "Generate automatically";
  slug.required = !!link.id;
  const description = input("Description", link.description);
  const date = input("Expires · local time", "", "datetime-local");
  if (link.expires != null) {
    const d = new Date(link.expires * 1000);
    date.value = new Date(+d - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 19);
  }
  date.step = "1";
  const pw = input(
    link.protected
      ? "New password · blank keeps existing"
      : "Password · optional",
    "",
    "password",
  );
  pw.minLength = 10;
  pw.autocomplete = "new-password";
  const remove = link.protected && input("Remove password", "", "checkbox");
  const pause = input("Pause redirects", "", "checkbox");
  pause.checked = link.active === 0;
  const save = add(form, "button", link.id ? "Save changes" : "Create link");
  if (link.id)
    button(form, "Delete", async () => {
      if (!confirm("Permanently delete /" + link.slug + "?")) return;
      await api("links/" + link.id, "DELETE");
      modal.close();
      await list();
    });
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    save.disabled = true;
    try {
      const data = {
        url: url.value,
        domain: domain.value,
        slug: slug.value,
        description: description.value,
        expires: date.value ? Date.parse(date.value) / 1000 : null,
        active: !pause.checked,
        password: remove?.checked ? null : pw.value || undefined,
      };
      const { short } = await api(
        link.id ? "links/" + link.id : "links",
        link.id ? "PUT" : "POST",
        data,
      );
      modal.close();
      statusLine.textContent = short;
      page = 0;
      $("#search").value = "";
      await list();
    } catch (err) {
      report(err);
    } finally {
      save.disabled = false;
    }
  };
}
async function stats(l) {
  const data = await api("links/" + l.id + "/stats");
  show("/" + l.slug);
  add(content, "small", "Estimated redirects · last 30 days");
  add(
    content,
    "h1",
    String(data.reduce((sum, row) => sum + Number(row.hits), 0)),
  );
  for (const row of data) {
    const line = add(content, "div", "", "line");
    add(line, "p", row.day);
    add(line, "b", row.hits);
  }
}
async function list() {
  const n = ++request;
  const links = await api(
    "links?page=" + page + "&q=" + encodeURIComponent($("#search").value),
  );
  if (request !== n) return;
  const container = $("#list"),
    foot = $("footer");
  container.replaceChildren();
  foot.replaceChildren();
  if (!links.length)
    add(
      container,
      "div",
      page || $("#search").value
        ? "No more matches."
        : "Create your first short link.",
      "row",
    );
  for (const l of links) {
    const row = add(container, "div", "", "row line"),
      info = add(row, "div"),
      actions = add(row, "div");
    const short = l.domain + "/" + l.slug;
    add(info, "b", short);
    if (!l.active) add(info, "mark", "Paused");
    if (l.protected) add(info, "mark", "Protected");
    if (l.expires != null)
      add(
        info,
        "mark",
        l.expires * 1000 < Date.now()
          ? "Expired"
          : "Until " + new Date(l.expires * 1000).toLocaleDateString(),
      );
    add(info, "p", l.description ? l.description + " · " + l.url : l.url);
    button(actions, "Copy", async () => {
      await navigator.clipboard.writeText("https://" + short);
      statusLine.textContent = "Copied " + short;
    });
    button(actions, "Stats", () => stats(l));
    button(actions, "Edit", () => edit(l));
  }
  if (page)
    button(foot, "← Previous", () => {
      page--;
      return list();
    });
  if (links.length === 50)
    button(foot, "Next →", () => {
      page++;
      return list();
    });
}
async function users() {
  const accounts = await api("users");
  show("People");
  for (const a of accounts) {
    add(content, "b", a.name + " · " + a.role);
    add(content, "p", a.issuer + " / " + a.subject);
    if (a.id !== me.id)
      for (const role of ["member", "admin", "blocked"])
        if (a.role !== role)
          button(content, "Set " + role, async () => {
            if (confirm("Change account #" + a.id + " to " + role + "?")) {
              await api("users", "POST", { id: a.id, role });
              await users();
            }
          });
    add(content, "hr");
  }
}
function keys() {
  show("API access");
  add(
    content,
    "p",
    "One personal key for your links. Expires after 90 days. Creating a key replaces your previous one.",
  );
  button(
    content,
    "Create key",
    async () => {
      if (!confirm("Replace any existing key?")) return;
      const { key } = await api("key", "POST");
      content.replaceChildren();
      add(content, "p", "Save this key now. It is shown only once.");
      add(content, "code", key);
    },
    "",
  );
  button(content, "Revoke", async () => {
    await api("key", "DELETE");
    modal.close();
  });
}
const incoming = new URLSearchParams(location.hash.slice(1)).get("url");
if (incoming) {
  history.replaceState(null, "", "/");
  sessionStorage.setItem("draft", incoming);
}
if (!me) {
  const panel = $("#login");
  panel.hidden = false;
  if (!providers.length) add(panel, "p", "No identity provider configured.");
  for (const name of providers)
    add(panel, "a", "Continue with " + name, "sign").href =
      "/login?provider=" + encodeURIComponent(name);
} else {
  $("#home").hidden = false;
  $("#domain").textContent = domains[0];
  const nav = $("#nav");
  if (me.role === "admin") button(nav, "People", users);
  button(nav, "API", keys);
  button(nav, "Sign out", async () => {
    await api("logout", "POST");
    location.replace("/");
  });
  $("#new").onclick = () => edit();
  let timer;
  $("#search").oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      page = 0;
      list().catch(report);
    }, 200);
  };
  const draft = sessionStorage.getItem("draft");
  if (draft) {
    sessionStorage.removeItem("draft");
    edit({ url: draft });
  }
  await list().catch(report);
}
