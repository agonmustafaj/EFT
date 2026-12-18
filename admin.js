(() => {
const desk = document.querySelector("#desk");
const jump = document.querySelector("#desk-jump");

const esc = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

async function api(url, body) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Request failed.");
  return payload;
}

function money(cents) {
  return cents == null ? "Price pending" : `$${(cents / 100).toFixed(2)}`;
}

function render(state) {
  const waiting = state.registrations.filter((row) => ["waiting", "offered"].includes(row.status));
  jump.innerHTML = `
    <a href="#sessions"><strong>${state.sessions.length}</strong>Sessions</a>
    <a href="#roster"><strong>${state.registrations.filter((r) => r.status === "confirmed").length}</strong>Confirmed</a>
    <a href="#pending"><strong>${state.registrations.filter((r) => r.payment === "pending" || r.status === "pending_venmo" || r.status === "holding").length}</strong>Awaiting payment</a>
    <a href="#waitlist"><strong>${waiting.length}</strong>Waitlist</a>`;

  const sessionOptions = state.sessions
    .map((session) => `<option value="${session.id}">${esc(session.age)} · ${esc(session.venue)} · ${esc(session.start)}</option>`)
    .join("");

  desk.innerHTML = `
    <h2 id="sessions">Sessions and spots</h2>
    <div class="scroll"><table class="sessions-table">
      <thead><tr><th>Session</th><th>When</th><th>Place</th><th>Spots</th><th>Price</th><th></th></tr></thead>
      <tbody>
        ${state.sessions
          .map(
            (session) => `<tr>
              <td><b>${esc(session.age)}</b><br>${esc(session.title)}${session.closed ? " · closed" : ""}</td>
              <td>${esc(session.day || "Date pending")}<br>${esc(session.start)}–${esc(session.end)} ET</td>
              <td>${esc(session.venue)}<br>${esc(session.address)}</td>
              <td>${session.capacity} total<br>${session.count} registered<br>${session.holds} held<br><strong>${session.left} left</strong></td>
              <td>${esc(money(session.cents))}</td>
              <td><button data-edit="${session.id}">Edit</button></td>
            </tr>`,
          )
          .join("")}
      </tbody>
    </table></div>
    <div id="session-editor"></div>
    <form id="new-session" class="grid">
      <h3>Add session</h3>
      <label>Age group<input name="age" required></label>
      <label>Title<input name="title" value="Group skills"></label>
      <label>Date<input name="day" type="date"></label>
      <label>Start<input name="start" type="time" required></label>
      <label>End<input name="end" type="time" required></label>
      <label>Location<input name="venue" required></label>
      <label>Address<input name="address" required></label>
      <label>Capacity<input name="capacity" type="number" min="1" value="10" required></label>
      <label>Price USD<input name="price" type="number" min="0" step="0.01"></label>
      <label>Policy<textarea name="policy" rows="3"></textarea></label>
      <button type="submit">Create session</button>
    </form>

    <h2 id="roster">Registered players</h2>
    <label class="roster-filter">Filter roster<input id="roster-q" placeholder="Player, parent, or email"></label>
    <div class="scroll"><table class="roster-table">
      <thead><tr><th>Ref</th><th>Player</th><th>Status</th><th>Payment</th><th>Session</th><th></th></tr></thead>
      <tbody id="roster-body">
        ${state.registrations
          .map(
            (row) => `<tr data-status="${esc(row.status)}" data-search="${esc(`${row.player} ${row.parent} ${row.email}`.toLowerCase())}">
              <td>${esc(row.ref)}</td>
              <td><b>${esc(row.player)}</b><br>${esc(row.parent)}<br>${esc(row.email)}<br>${esc(row.phone)}</td>
              <td><strong>${esc(row.status)}</strong><br>${esc(row.created)}</td>
              <td>${esc(row.payment)} · ${esc(row.method)}<br>${esc(money(row.cents))}</td>
              <td>${esc(row.age)}<br>${esc(row.venue)}</td>
              <td>
                ${row.payment !== "paid" && !["cancelled", "expired", "failed"].includes(row.status) ? `<button data-act="mark_paid" data-id="${row.id}">Mark paid</button>` : ""}
                ${!["cancelled", "expired", "failed"].includes(row.status) ? `<button data-act="cancel" data-id="${row.id}">Cancel</button>` : ""}
                <button data-act="remove" data-id="${row.id}">Remove</button>
              </td>
            </tr>`,
          )
          .join("")}
      </tbody>
    </table></div>

    <h2 id="pending">Awaiting payment</h2>
    <p>Card holds and Venmo registrations stay unconfirmed until payment is verified. Mark paid only after the money is received.</p>

    <h2 id="waitlist">Waitlist</h2>
    <div class="scroll"><table class="waitlist-table">
      <thead><tr><th>Place</th><th>Family</th><th>Status</th><th>Session</th><th></th></tr></thead>
      <tbody>
        ${
          waiting
            .map(
              (row) => `<tr data-status="${esc(row.status)}">
                <td>${esc(row.position || "")}</td>
                <td><b>${esc(row.player)}</b><br>${esc(row.parent)}<br>${esc(row.email)}<br>${esc(row.phone)}</td>
                <td>${esc(row.status)}</td>
                <td>${esc(row.age)}</td>
                <td><button data-act="offer" data-id="${row.id}">Offer spot</button>
                    <button data-act="cancel" data-id="${row.id}">Remove from waitlist</button></td>
              </tr>`,
            )
            .join("") || `<tr><td colspan="5">No families are waiting.</td></tr>`
        }
      </tbody>
    </table></div>

    <h2>Add player</h2>
    <form id="add-player" class="grid">
      <label>Session<select name="sessionId">${sessionOptions}</select></label>
      <label>Parent or guardian<input name="parent" required></label>
      <label>Player<input name="player" required></label>
      <label>Email<input name="email" type="email" required></label>
      <label>Phone<input name="phone" required></label>
      <label>Payment<select name="payment"><option value="unpaid">Unpaid — do not confirm spot</option><option value="paid">Paid — confirm spot</option></select></label>
      <button type="submit">Add player</button>
    </form>

    <h2>Messages</h2>
    <div class="scroll"><table>
      <thead><tr><th>From</th><th>Message</th><th>When</th></tr></thead>
      <tbody>
        ${
          state.messages
            .map(
              (message) => `<tr><td>${esc(message.name)}<br>${esc(message.email)}</td><td>${esc(message.body)}</td><td>${esc(message.created)}</td></tr>`,
            )
            .join("") || `<tr><td colspan="3">No messages yet.</td></tr>`
        }
      </tbody>
    </table></div>
    <p id="desk-error" class="low" hidden></p>`;

  document.querySelector("#roster-q").oninput = (event) => {
    const q = event.target.value.trim().toLowerCase();
    document.querySelectorAll("#roster-body tr").forEach((tr) => {
      tr.hidden = q && !tr.dataset.search.includes(q);
    });
  };

  document.querySelector("#new-session").onsubmit = async (event) => {
    event.preventDefault();
    try {
      await api("/api/admin/sessions", Object.fromEntries(new FormData(event.target)));
      await load();
    } catch (error) {
      show(error.message);
    }
  };

  document.querySelector("#add-player").onsubmit = async (event) => {
    event.preventDefault();
    try {
      await api("/api/admin/players", Object.fromEntries(new FormData(event.target)));
      await load();
    } catch (error) {
      show(error.message);
    }
  };

  desk.querySelectorAll("[data-act]").forEach((button) => {
    button.onclick = async () => {
      try {
        const result = await api(`/api/admin/registrations/${button.dataset.id}`, {
          action: button.dataset.act,
        });
        if (result.contact) {
          alert(
            `Contact ${result.contact.parent} about ${result.contact.player}: ${result.contact.email} · ${result.contact.phone}. The family still needs to register and pay before the spot is confirmed.`,
          );
        }
        await load();
      } catch (error) {
        show(error.message);
      }
    };
  });

  desk.querySelectorAll("[data-edit]").forEach((button) => {
    button.onclick = () => {
      const session = state.sessions.find((item) => String(item.id) === button.dataset.edit);
      const editor = document.querySelector("#session-editor");
      editor.innerHTML = `<form id="edit-session" class="grid">
        <h3>Edit session</h3>
        <label>Age group<input name="age" value="${esc(session.age)}" required></label>
        <label>Title<input name="title" value="${esc(session.title)}"></label>
        <label>Date<input name="day" type="date" value="${esc(session.day || "")}"></label>
        <label>Start<input name="start" type="time" value="${esc(session.start)}" required></label>
        <label>End<input name="end" type="time" value="${esc(session.end)}" required></label>
        <label>Location<input name="venue" value="${esc(session.venue)}" required></label>
        <label>Address<input name="address" value="${esc(session.address)}" required></label>
        <label>Capacity<input name="capacity" type="number" min="1" value="${session.capacity}" required></label>
        <label>Price USD<input name="price" type="number" min="0" step="0.01" value="${session.cents == null ? "" : (session.cents / 100).toFixed(2)}"></label>
        <label>Policy<textarea name="policy" rows="3">${esc(session.policy)}</textarea></label>
        <label>Visibility<select name="closed"><option value="0" ${session.closed ? "" : "selected"}>Open</option><option value="1" ${session.closed ? "selected" : ""}>Closed</option></select></label>
        <button type="submit">Save session</button>
      </form>`;
      document.querySelector("#edit-session").onsubmit = async (event) => {
        event.preventDefault();
        try {
          await api(`/api/admin/sessions/${session.id}`, Object.fromEntries(new FormData(event.target)));
          await load();
        } catch (error) {
          show(error.message);
        }
      };
    };
  });
}

function show(message) {
  const box = document.querySelector("#desk-error");
  if (!box) return alert(message);
  box.hidden = false;
  box.textContent = message;
}

async function load() {
  try {
    render(await api("/api/admin/state"));
  } catch (error) {
    desk.innerHTML = `<p class="low">${esc(error.message)}</p>`;
  }
}

load();
setInterval(() => {
  const active = document.activeElement;
  if (active && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName)) return;
  if (document.querySelector("#session-editor form")) return;
  load();
}, 8000);
})();
