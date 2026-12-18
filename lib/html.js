export function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function money(cents) {
  return cents ? `$${(cents / 100).toFixed(2)} USD` : "Price pending (USD)";
}

export function clock(time) {
  const [h, m] = String(time).split(":");
  const hour = Number(h);
  return `${hour % 12 || 12}:${m}${hour >= 12 ? " PM" : " AM"}`;
}

export function dayLabel(day) {
  if (!day) return "Date pending";
  return new Date(`${day}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function sessionRow(session, { link = true } = {}) {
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

export function layout({ title, active = "", body, extraHead = "", scripts = "" }) {
  const nav = [
    ["/", "Home"],
    ["/coach/", "Coach Admir"],
    ["/training/", "Training"],
    ["/sessions/", "Sessions"],
    ["/contact/", "Contact"],
  ]
    .map(
      ([href, label]) =>
        `<a class="${active === href ? "active" : ""}" href="${href}">${label}</a>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(title)} | Elite Feet Training</title>
  <meta name="description" content="Technical soccer and futsal training for experienced players from U8 through pro level in New York and New Jersey with Coach Admir.">
  <link rel="icon" href="/logo.png">
  <link rel="stylesheet" href="/style.css?v=site3">
  ${extraHead}
</head>
<body>
  <header>
    <a class="brand" href="/"><img src="/logo.png" alt="Elite Feet Training"><span class="word"><span>Elite Feet</span><span>Training</span></span></a>
    <nav>${nav}</nav>
    <a class="btn arrow" href="/sessions/">Register</a>
    <button class="menu" aria-label="Toggle navigation" aria-expanded="false">☰</button>
  </header>
  <main>${body}</main>
  <footer>
    <a class="brand" href="/"><img src="/logo.png" alt="Elite Feet Training"><span class="word"><span>Elite Feet</span><span>Training</span></span></a>
    <a href="https://www.instagram.com/elitefeettraining23/">Instagram <span class="link-arrow" aria-hidden="true"></span></a>
    <a href="/contact/">Contact &amp; FAQ</a>
    <a href="/admin/">Coach Login</a>
  </footer>
  <script defer src="/site.js?v=site3"></script>
  ${scripts}
</body>
</html>`;
}
