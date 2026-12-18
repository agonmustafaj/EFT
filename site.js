const menu = document.querySelector(".menu");
if (menu) {
  menu.onclick = () =>
    menu.setAttribute(
      "aria-expanded",
      String(document.querySelector("nav").classList.toggle("open")),
    );
}

const esc = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

function money(cents) {
  return cents ? `$${(cents / 100).toFixed(2)} USD` : "Price pending (USD)";
}
function clock(time) {
  const [h, m] = String(time).split(":");
  const hour = Number(h);
  return `${hour % 12 || 12}:${m}${hour >= 12 ? " PM" : " AM"}`;
}
function dayLabel(day) {
  if (!day) return "Date pending";
  return new Date(`${day}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
function row(session, link = true) {
  const leftLabel = session.full
    ? "FULL"
    : `${session.left} spot${session.left === 1 ? "" : "s"} left`;
  const action = !link
    ? ""
    : session.full
      ? `<a class="btn outline" href="/session/${session.id}/">Full — Join Waitlist</a>`
      : `<a class="btn arrow" href="/session/${session.id}/">Register</a>`;
  return `<article class="row" data-sid="${session.id}" data-left="${session.left}" data-version="${session.version}">
    <div><h3>${esc(session.age)}</h3>${esc(session.title)}</div>
    <div><b>${esc(dayLabel(session.day))}</b><span>${esc(clock(session.start))} – ${esc(clock(session.end))} ET</span></div>
    <div><b>${esc(session.venue)}</b><span>${esc(session.address)}</span></div>
    <div><b>${esc(money(session.cents))}</b><span>${session.capacity} total · ${session.count} registered</span><strong class="low">${esc(leftLabel)}</strong></div>
    ${action}
  </article>`;
}

async function refreshSessions() {
  const live = document.querySelector("#session-live");
  if (!live) return;
  const response = await fetch("/api/sessions");
  if (!response.ok) return;
  const data = await response.json();
  const mode = live.dataset.live;
  if (mode === "upcoming") {
    live.innerHTML =
      data.sessions.slice(0, 3).map((session) => row(session)).join("") ||
      "<p>New dates coming soon.</p>";
  }
  if (mode === "list") {
    const params = new URLSearchParams(location.search);
    const filtered = data.sessions.filter(
      (session) =>
        (!params.get("age") || session.age === params.get("age")) &&
        (!params.get("day") || session.day === params.get("day")) &&
        (!params.get("venue") || session.venue === params.get("venue")),
    );
    live.innerHTML =
      filtered.map((session) => row(session)).join("") ||
      "<p>No matching sessions. Try another date or location.</p>";
  }
  if (mode === "detail") {
    const session = data.sessions.find((item) => String(item.id) === live.dataset.session);
    if (!session) return;
    live.innerHTML = row(session, false);
    const form = document.querySelector("#register-form");
    if (form && form.dataset.open === "1" && session.full) location.reload();
    if (form && form.dataset.open === "0" && !session.full) location.reload();
  }
}

if (document.querySelector("#session-live")) {
  refreshSessions();
  setInterval(refreshSessions, 4000);
}
