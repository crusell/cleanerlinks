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
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(svg.namespaceURI, "use");
  use.setAttribute("href", "#" + name);
  svg.append(use);
  svg.setAttribute("aria-hidden", "true");
  return svg;
}
let timerId;
function notify(message) {
  statusLine.textContent = message;
  clearTimeout(timerId);
  timerId = setTimeout(() => (statusLine.textContent = ""), 2500);
}
function report(err) {
  (modal.open ? $("[role=alert]") : statusLine).textContent = err.message;
}
function button(parent, label, fn, cls = "quiet") {
  const b = add(parent, "button", label, cls);
  b.type = "button";
  const symbol = {
    People: "people",
    API: "api",
    "Sign out": "exit",
    Copy: "copy",
    Stats: "stats",
    Edit: "edit",
  }[label];
  if (symbol) b.prepend(icon(symbol));
  if (label === "Delete") b.classList.add("danger");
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
const { me, domains, providers, pending, setup } = await api("me");
let page = 0,
  request = 0;
function edit(link = {}) {
  show(link.id ? "Edit link" : "New link");
  const form = add(content, "form");
  let group = form;
  function input(label, value = "", type = "text") {
    const el = add(add(group, "label", label), "input");
    el.type = type;
    el.value = value;
    return el;
  }
  const url = input("Destination", link.url, "url");
  url.required = true;
  url.placeholder = "https://";
  group = add(form, "div", "", "pair");
  const domain = add(add(group, "label", "Short domain"), "select");
  for (const name of domains) add(domain, "option", name);
  domain.value = link.domain || domains[0];
  const slug = input("Short path", link.slug);
  slug.placeholder = "Generate automatically";
  slug.required = !!link.id;
  group = form;
  const description = input("Description", link.description);
  description.placeholder = "Private note (optional)";
  description.maxLength = 500;
  const options = add(form, "details");
  add(options, "summary", "Expiration and access");
  options.open = Boolean(link.expires || link.protected || link.active === 0);
  group = options;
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
  const controls = add(form, "div", "", "controls");
  const save = add(
    controls,
    "button",
    link.id ? "Save changes" : "Create link",
  );
  if (link.id)
    button(controls, "Delete", async () => {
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
      await api(
        link.id ? "links/" + link.id : "links",
        link.id ? "PUT" : "POST",
        data,
      );
      modal.close();
      notify(link.id ? "Changes saved" : "Link created");
      $("#filter").value = "";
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
  if (!data.length) add(content, "p", "No redirects recorded in this period.");
  const max = Math.max(1, ...data.map((row) => Number(row.hits)));
  for (const row of data) {
    const line = add(content, "div", "", "day");
    add(line, "time", row.day.slice(0, 10));
    const bar = add(line, "progress");
    bar.max = max;
    bar.value = Number(row.hits);
    bar.setAttribute("aria-label", "Redirects for " + row.day);
    add(line, "b", Number(row.hits).toLocaleString());
  }
}
async function list() {
  const n = ++request;
  const links = await api(
    "links?status=" +
      $("#filter").value +
      "&page=" +
      page +
      "&q=" +
      encodeURIComponent($("#search").value),
  );
  if (request !== n) return;
  const container = $("#list"),
    foot = $("footer");
  container.replaceChildren();
  foot.replaceChildren();
  if (!links.length) {
    const filtered = page || $("#search").value || $("#filter").value;
    const empty = add(container, "div", "", "empty");
    empty.append(icon(filtered ? "find" : "link"));
    add(
      empty,
      "h2",
      filtered ? "No matching links" : "Your first link starts here",
    );
    add(
      empty,
      "p",
      filtered
        ? "Try another search or clear the filters."
        : "Create a short address for a page you want to share.",
    );
    if (filtered)
      button(empty, "Clear filters", () => {
        $("#search").value = "";
        $("#filter").value = "";
        page = 0;
        return list();
      });
    else button(empty, "Create a link", () => edit(), "outline");
  } else {
    const head = add(container, "div", "", "row columns");
    for (const title of [
      "Short link & destination",
      "Status",
      "Created",
      "Actions",
    ])
      add(head, "span", title);
  }
  for (const l of links) {
    const row = add(container, "div", "", "row");
    const info = add(row, "div", "", "info");
    const short = l.domain + "/" + l.slug;
    const link = add(info, "a", short);
    link.href = "https://" + short;
    link.rel = "noopener noreferrer";
    link.target = "_blank";
    const destination = add(
      info,
      "p",
      l.description ? l.description + " · " + l.url : l.url,
    );
    destination.title = l.url;
    const state = add(row, "div", "", "state");
    const expired = l.expires != null && l.expires * 1000 <= Date.now();
    const badge = add(
      state,
      "mark",
      expired ? "Expired" : !l.active ? "Paused" : "Active",
      expired ? "expired" : !l.active ? "paused" : "active",
    );
    if (l.expires)
      badge.title = "Expires " + new Date(l.expires * 1000).toLocaleString();
    if (l.protected) add(state, "span", "Protected");
    add(
      row,
      "time",
      new Date(l.created * 1000).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    );
    const actions = add(row, "div", "", "actions");
    button(actions, "Copy", async () => {
      await navigator.clipboard.writeText("https://" + short);
      notify("Link copied");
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
    add(content, "b", "#" + a.id + " · " + a.name + " · " + a.role);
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
  add(content, "hr");
  add(content, "b", "Safari extension");
  add(
    content,
    "p",
    "Pair one Safari installation to create short links. Pairing again disconnects the previous installation.",
  );
  button(
    content,
    "Pair Safari",
    async () => {
      if (!confirm("Replace any previous Safari pairing?")) return;
      const { code } = await api("safari", "POST");
      show("Pair Safari");
      add(
        content,
        "p",
        "Paste this one-time code into the CleanerLinks extension within five minutes. Keep it private.",
      );
      const field = add(content, "input");
      field.type = "password";
      field.readOnly = true;
      field.value = code;
      field.setAttribute("aria-label", "Pairing code");
      field.onclick = () => field.select();
      button(
        content,
        "Copy pairing code",
        async () => {
          await navigator.clipboard.writeText(code);
          field.remove();
          modal.close();
          notify("Pairing code copied");
        },
        "",
      );
      modal.addEventListener("close", () => content.replaceChildren(), {
        once: true,
      });
    },
    "",
  );
  button(content, "Disconnect Safari", async () => {
    if (!confirm("Disconnect Safari and invalidate any unused pairing code?"))
      return;
    await api("safari", "DELETE");
    modal.close();
    notify("Safari disconnected");
  });
}
function snippet(panel, text) {
  add(panel, "code", text);
  button(panel, "Copy", async () => {
    await navigator.clipboard.writeText(text);
    notify("Copied to clipboard");
  });
}
function guide(panel) {
  panel.replaceChildren();
  if (!pending) {
    add(panel, "small", "Installation · 1 of 3");
    add(panel, "h1", "Connect sign-in");
    add(
      panel,
      "p",
      "Create a confidential web client in Pocket ID, Microsoft Entra or your OpenID Connect provider. Register this exact callback URL and enable PKCE with S256.",
    );
    snippet(panel, location.origin + "/callback");
    add(
      panel,
      "p",
      "In Cloudflare, open your Worker’s Settings → Variables and Secrets. Add PROVIDERS as a secret using this format. Replace every placeholder before deploying.",
    );
    snippet(
      panel,
      JSON.stringify({
        "Pocket ID": {
          issuer: "https://id.example.org",
          id: "CLIENT_ID",
          secret: "CLIENT_SECRET",
        },
      }),
    );
    add(
      panel,
      "p",
      "Keep the client secret in Cloudflare. After deploying, refresh this page and sign in.",
    );
    button(panel, "Check configuration", () => location.reload(), "");
    return;
  }
  const first = !!pending.command;
  add(panel, "small", first ? "Installation · 2 of 3" : "Access request");
  add(panel, "h1", first ? "Verify ownership" : "Approval needed");
  add(panel, "p", "Signed in as account #" + pending.id);
  add(panel, "code", pending.issuer + " • " + pending.subject);
  if (first) {
    add(
      panel,
      "p",
      "Installing CleanerLinks? Check that the identity above is yours. In Cloudflare, open Storage & databases → D1 → your CleanerLinks database → Console.",
    );
    add(
      panel,
      "p",
      "Run only the command from your own signed-in browser. Never run one sent by another person. This authorizes the account above to become the first administrator.",
    );
    snippet(panel, pending.command);
    add(
      panel,
      "p",
      "Return here and verify before " +
        new Date(pending.expires * 1000).toLocaleTimeString() +
        ". If it expires, sign in again.",
    );
    button(
      panel,
      "Verify ownership",
      async () => {
        await api("setup", "POST");
        location.replace("/");
      },
      "",
    );
  } else {
    add(
      panel,
      "p",
      "Ask your administrator to approve this account under People. Share the account number and verify the identity above with them. Once approved, sign in again.",
    );
  }
  for (const name of providers)
    add(panel, "a", "Sign in again with " + name, "retry").href =
      "/login?provider=" + encodeURIComponent(name);
}
function welcome() {
  const panel = document.createElement("section");
  panel.id = "welcome";
  $(".heading").after(panel);
  panel.append($("#landscape").content.cloneNode(true));
  const copy = add(panel, "div", "", "intro");
  add(
    copy,
    "small",
    setup ? "Administrator guide · 3 of 3" : "Getting started",
  );
  add(copy, "h2", "Welcome to CleanerLinks");
  add(
    copy,
    "p",
    "Paste a destination, pick a short path and share your link. " +
      (setup
        ? "Use People to approve new accounts."
        : "Use Stats to see how often people follow it."),
  );
  const details = add(copy, "details");
  add(
    details,
    "summary",
    setup ? "Extension and setup details" : "Connect your browser extension",
  );
  add(
    details,
    "p",
    "For Safari, choose API → Pair Safari. For Chrome or Edge, enter this address in your extension.",
  );
  snippet(details, location.origin);
  if (setup && !setup.passwords)
    add(
      details,
      "p",
      "Add a random PEPPER secret of at least 32 bytes to enable password protection.",
    );
  if (setup && !setup.analytics)
    add(
      details,
      "p",
      "For Stats, set ACCOUNT_ID and add ANALYTICS_TOKEN with Account Analytics Read access.",
    );
  button(
    copy,
    "Got it",
    async () => {
      await api("welcome", "POST");
      panel.remove();
    },
    "outline",
  );
}

const incoming = new URLSearchParams(location.hash.slice(1)).get("url");
if (incoming) {
  history.replaceState(null, "", "/");
  sessionStorage.setItem("draft", incoming);
}
if (!me) {
  const panel = $("#login");
  panel.hidden = false;
  if (pending || !providers.length) guide(panel);
  else
    for (const name of providers)
      add(panel, "a", "Continue with " + name, "sign").href =
        "/login?provider=" + encodeURIComponent(name);
} else {
  $("#home").hidden = false;
  $("#domain").textContent = domains[0];
  const nav = $("#nav");
  const identity = add(
    nav,
    "span",
    String(me.name || "U")
      .slice(0, 1)
      .toUpperCase(),
    "avatar",
  );
  identity.title = me.name || me.role;
  if (me.role === "admin") button(nav, "People", users);
  button(nav, "API", keys);
  button(nav, "Sign out", async () => {
    await api("logout", "POST");
    location.replace("/");
  });
  $("#filter").onchange = () => {
    page = 0;
    list().catch(report);
  };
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
  if (!me.welcomed) welcome();
  await list().catch(report);
}
