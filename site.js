const menu = document.querySelector(".menu");
menu.onclick = () =>
  menu.setAttribute(
    "aria-expanded",
    document.querySelector("nav").classList.toggle("open"),
  );
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const demo = true;
const action = (url, t, cls = "arrow") =>
  `<a class="btn ${cls}" href="${url}">${t}</a>`;
const note = `<p class="note">${demo ? "<b>DEMO</b> · Sample availability only. Use fictional details. No real bookings or charges.<br>" : process.env.MODE === "sandbox" ? "<b>SANDBOX</b> · Test bookings only. Use a controlled test email.<br>" : ""}All times Eastern (America/New_York).</p>`;
const input = (name, label, value = "", type = "text", extra = "required") =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" maxlength="180" ${extra}></label>`;
const person =
  input("parent", "Parent, guardian or adult player name") +
  input("email", "Contact email", "", "email") +
  input("player", "Player name");
const money = (s) =>
  s.cents ? "$" + (s.cents / 100).toFixed(2) + " USD" : "Price pending (USD)";
const time = (t) => {
  let [h, m] = t.split(":");
  return (+h % 12 || 12) + ":" + m + (+h >= 12 ? " PM" : " AM");
};
const day = (s) =>
  s.day
    ? new Date(s.day + "T12:00:00").toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Date pending";
const summary = (s) =>
  `${s.title} • ${s.age}\n${day(s)}, ${time(s.start)} – ${time(s.end)} ET (America/New_York)\n${s.venue}, ${s.address}\n${money(s)}`;
function row(s, link = true) {
  return `<article class="row" data-sid="${s.id}" data-left="${s.left}" data-version="${s.version}"><div><h3>${esc(s.age)}</h3>${esc(s.title)}</div><div><b>${day(s)}</b><span>${time(s.start)} – ${time(s.end)} ET</span></div><div><b>${esc(s.venue)}</b><span>${esc(s.address)}</span></div><div><b>${money(s)}</b><span>${s.capacity} total · ${s.count} registered</span><strong class="low">${s.left} spot${s.left === 1 ? "" : "s"} left</strong></div>${link ? action("/session/" + s.id, s.left ? "Register" : "Full — Join Waitlist", s.left ? "arrow" : "outline") : ""}</article>`;
}
function schedule(list, q) {
  function filter(k, label) {
    return `<label>${label}<select name="${k}"><option value="">All</option>${[...new Set(list.map((s) => s[k]))].map((x) => `<option ${q[k] === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`;
  }
  return `<section><h1>Sessions</h1>${note}<form class="filters">${filter("age", "Age group")}${input("day", "Date", q.day, "date", "")}${filter("venue", "Location")}<button>Filter</button></form><a class="link" href="/sessions">Clear filters</a>${
    list
      .filter((s) =>
        ["age", "day", "venue"].every((k) => !q[k] || s[k] === q[k]),
      )
      .map((s) => row(s))
      .join("") || "<p>No matching sessions. Try another date or location.</p>"
  }</section>`;
}
function register(s) {
  return `<section><h1>${s.left ? "Register" : "Join the waitlist"}</h1>${note}${row(s, false)}<p>For experienced players. Adults only, please. Demo entries stay in this browser tab only. Use fictional details.</p><form autocomplete="off" method="post"><input type="hidden" name="version" value="${s.version}">${person}${s.left ? `<h3>Cancellation & refund policy</h3><div style="white-space:pre-line">${esc(s.policy) || "Demo only. Policy pending approval."}</div><label><input required type="checkbox" name="agree"> I accept these terms and confirm the player fits this group.</label><label>Payment method<select name="method"><option value="stripe">Credit card / Apple Pay if available</option><option value="venmo">Venmo (eligible US customers)</option></select></label><p>Your place is confirmed only after payment verification.</p><button name="intent" value="buy">Continue to ${demo ? "demo " : ""}checkout</button>` : '<p>No charge and no confirmed spot. If a place opens, Admir can contact you to register and pay.</p><button name="intent" value="wait">Join waitlist</button>'}</form></section>`;
}

const key = "eft-friend-demo-v1";
const now = () => new Date().toISOString().slice(0, 19).replace("T", " ");
function examples() {
  const sessions = ["U8–U9", "U10–U12"].map((age, i) => ({
    age,
    title: "Group skills",
    id: i + 1,
    day: "",
    start: i ? "20:00" : "17:00",
    end: i ? "21:00" : "18:00",
    capacity: 10,
    address: "130 Madison St, New York, NY 10002",
    venue: "The Ground",
    version: 1,
    policy: "",
    cents: null,
  }));
  const entries = [];
  for (const s of sessions) {
    for (let i = 1; i <= (s.id === 1 ? 8 : 10); i++) {
      entries.push({
        ref: "EFT-" + s.id + "-" + i,
        sid: s.id,
        parent: "Demo adult " + i,
        player: "Demo player " + i,
        email: "demo" + i + "@example.invalid",
        status: "confirmed",
        payment: "simulated",
        method: "sample",
        created: now(),
        cents: null,
      });
    }
  }
  return { sessions, entries, logs: [] };
}
const state = JSON.parse(sessionStorage.getItem(key) || "null") || examples();
function save(action, target) {
  if (action) state.logs.unshift({ action, target, created: now() });
  sessionStorage.setItem(key, JSON.stringify(state));
}
function list() {
  for (const e of state.entries)
    if (e.status === "holding" && e.expires <= Date.now()) {
      e.status = e.payment = "expired";
    }
  return state.sessions
    .map((s) => {
      const rows = state.entries.filter((e) => e.sid === s.id);
      const count = rows.filter((e) => e.status === "confirmed").length;
      const holds = rows.filter((e) => e.status === "holding").length;
      return { ...s, count, left: s.capacity - count - holds };
    })
    .sort((a, b) => (a.day + a.start).localeCompare(b.day + b.start));
}
function add(s, b, status) {
  const hold = status === "holding";
  const e = {
    ref: "EFT-" + crypto.randomUUID().slice(0, 8),
    sid: s.id,
    player: b.player.trim(),
    parent: b.parent.trim(),
    email: b.email.trim().toLowerCase(),
    status,
    payment: hold ? "pending" : "unpaid",
    method: hold ? b.method : "none",
    cents: s.cents,
    created: now(),
    expires: hold ? Date.now() + 120000 : null,
  };
  if (status === "waiting")
    e.position =
      1 + state.entries.filter((r) => r.sid === s.id && r.position).length;
  state.entries.push(e);
  save();
  return e;
}
const main = document.querySelector("main");
function publicPages() {
  const sessions = list().filter((s) => !s.closed);
  const path = location.pathname.replace(/\/$/, "");
  if (!path) {
    const upcoming = document.querySelector(".upcoming");
    if (upcoming) {
      upcoming.querySelectorAll(".row").forEach((r) => r.remove());
      upcoming.insertAdjacentHTML(
        "beforeend",
        sessions
          .slice(0, 3)
          .map((s) => row(s))
          .join("") || "<p>New dates coming soon.</p>",
      );
    }
  }
  if (path === "/sessions") {
    const render = (q) => {
      main.innerHTML = schedule(sessions, q);
      main.querySelector("form").onsubmit = (ev) => {
        ev.preventDefault();
        render(Object.fromEntries(new FormData(ev.target)));
      };
    };
    render({});
  }
  if (path.startsWith("/session/")) {
    const s = sessions.find((s) => s.id === Number(path.split("/")[2]));
    if (!s) {
      main.innerHTML =
        "<section><h1>Session closed</h1>" +
        action("/sessions", "View Sessions") +
        "</section>";
      return;
    }
    main.innerHTML = register(s);
    const form = main.querySelector("form"),
      title = main.querySelector("h1");
    function finish(name, info) {
      title.textContent = name;
      form.innerHTML =
        "<p>" + esc(info) + "</p>" + action("/sessions", "View Sessions");
      scrollTo(0, 0);
    }
    form.onsubmit = (ev) => {
      ev.preventDefault();
      const b = Object.fromEntries(new FormData(form));
      if (!b.player.trim() || !b.parent.trim())
        return alert("Please enter both names.");
      if (
        state.entries.some(
          (e) =>
            e.sid === s.id &&
            ["confirmed", "holding", "waiting"].includes(e.status) &&
            e.player.toLowerCase() === b.player.trim().toLowerCase() &&
            e.email === b.email.trim().toLowerCase(),
        )
      )
        return alert("A record already exists for this player.");
      if (!s.left) {
        const e = add(s, b, "waiting");
        return finish(
          "On the waitlist",
          "Demo ticket #" +
            e.position +
            " · " +
            e.ref +
            ". No charge or confirmed spot.",
        );
      }
      const e = add(s, b, "holding");
      title.textContent = "Demo checkout";
      form.innerHTML =
        "<p>Simulated " +
        (e.method === "venmo" ? "Venmo" : "card / Apple Pay") +
        ' payment. Hold expires in two minutes.</p><button value="paid">Simulate success</button><button value="failed">Simulate failure</button><button value="cancelled">Cancel checkout</button>';
      scrollTo(0, 0);
      form.onsubmit = (event) => {
        event.preventDefault();
        const result =
          Date.now() >= e.expires ? "expired" : event.submitter.value;
        if (result === "paid") {
          e.status = "confirmed";
          e.payment = "paid";
          e.receipt = "demo-" + e.ref;
          for (const a of state.entries)
            if (
              a.sid === s.id &&
              ["manual", "offered", "waiting"].includes(a.status) &&
              a.email === e.email &&
              a.player.toLowerCase() === e.player.toLowerCase()
            )
              a.status = "converted";
          save();
          finish(
            "Registration confirmed",
            "Simulated payment only · " +
              e.ref +
              ". No real booking or email sent.",
          );
        } else {
          e.status = e.payment = result;
          save();
          finish("Checkout " + result, "No payment or confirmed spot.");
        }
      };
    };
  }
  const error = document.querySelector("#retry");
  if (error) error.hidden = !location.search.includes("retry");
}
publicPages();
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
