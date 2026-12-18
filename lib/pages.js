import { clock, dayLabel, esc, layout, money, sessionRow } from "./html.js";

function paymentNote(config) {
  const bits = [];
  if (!config.stripeReady) {
    bits.push(
      "Card and Apple Pay checkout is not connected yet. A card registration cannot confirm a spot until Stripe keys are added.",
    );
  }
  bits.push(
    "Venmo payments stay pending until the coach confirms the payment. No payment means no confirmed spot.",
  );
  return `<p class="note"><b>PAY TO SECURE A SPOT</b> · ${bits.join(" ")} All times Eastern (America/New_York).</p>`;
}

export function homePage(sessions, config) {
  const rows =
    sessions
      .slice(0, 3)
      .map((session) => sessionRow(session))
      .join("") || "<p>New dates coming soon.</p>";
  return layout({
    title: "Home",
    active: "/",
    extraHead: "",
    body: `<div class="sequence"><div class="cinema">
<div class="field" aria-hidden="true"><picture>
<source media="(max-width:760px) and (max-aspect-ratio: 3/5), (max-width:370px)" srcset="/pitch-small.webp">
<source media="(max-width:760px)" srcset="/pitch-landscape.webp">
<source media="(max-aspect-ratio: 9/10)" srcset="/pitch-tablet.webp">
<source media="(max-aspect-ratio: 13/10)" srcset="/pitch-square.webp">
<source media="(min-aspect-ratio: 19/10)" srcset="/pitch-wide.webp">
<img fetchpriority="high" src="/pitch.webp" alt=""></picture><canvas></canvas></div>
<div class="message"><h1>Every touch<br><span>matters.</span></h1>
<p>Technical soccer &amp; futsal training with Coach Admir.<br>For experienced players from U8 to pro.<br>New York &amp; New Jersey.</p>
<div class="actions"><a class="btn arrow" href="/sessions/">View Sessions</a><a class="btn outline" href="/coach/">Meet Coach Admir</a></div></div>
<div class="mantra"><span>Control.</span><span>Precision.</span><span>Confidence.</span></div>
</div></div><script type="module" src="/scene.js"></script>
<section class="upcoming"><div class="bar"><h2>Upcoming sessions</h2><a class="link" href="/sessions/">View all sessions <span class="link-arrow" aria-hidden="true"></span></a></div>
${paymentNote(config)}
<div id="session-live" data-live="upcoming">${rows}</div></section>
<section class="split dark coach"><img loading="lazy" src="/admir.jpg" alt="Coach Admir"><div><div class="kicker">About the coach</div><h2>Coach Admir</h2><p>Admir is a professional futsal player and the coach behind Elite Feet Training. He works with experienced soccer and futsal players from U8 through the professional level across New York and New Jersey.</p><p>A first touch can open space or give a defender time to close it. Admir works on those details, from the angle of the receiving foot to the timing of the next step.</p><a class="btn arrow" href="/sessions/">View Sessions</a></div></section>
<section class="split programs"><div><div class="kicker">Training options</div><h2>Private technical training</h2><p>Work one-on-one with Admir. Focus on the first touch, footwork and changes of direction you want to sharpen.</p><h2>Group skills sessions</h2><p>Bring your technique into tight spaces. Receive, turn and protect the ball while other players put you under pressure.</p><a class="btn arrow" href="/sessions/">View Sessions</a></div><img loading="lazy" src="/group.webp" alt="Small group practicing on a field"></section>
<section class="finish"><h2>Ready to train?</h2><a class="btn arrow" href="/sessions/">View Sessions</a></section>`,
  });
}

export function coachPage() {
  return layout({
    title: "Coach Admir",
    active: "/coach/",
    body: `<section class="split dark coach"><img src="/admir.jpg" alt="Coach Admir"><div>
      <div class="kicker">The coach</div>
      <h1>Coach Admir</h1>
      <p>Admir is a professional futsal player and the coach behind Elite Feet Training. He trains experienced soccer and futsal players from U8 through the professional level in New York and New Jersey.</p>
      <p>Sessions stay technical. Players work on the first touch, body shape, receiving under pressure, and the next action after the ball arrives. The standard is the same in a private hour and in a small group: control first, then precision, then confidence on the ball.</p>
      <p>Parents register and pay on this site. A child's place in a group session is confirmed only after payment.</p>
      <div class="actions"><a class="btn arrow" href="/sessions/">View sessions</a><a class="btn outline" href="/training/">Training options</a></div>
    </div></section>`,
  });
}

export function trainingPage() {
  return layout({
    title: "Training",
    active: "/training/",
    body: `<section>
      <div class="kicker">How players train</div>
      <h1>Training</h1>
      <p>Elite Feet Training is built for experienced players who want more touches, tighter control, and clearer decisions in small spaces. Group sessions and private work both stay focused on technique.</p>
      <div class="split programs tight">
        <div>
          <h2>Group skills sessions</h2>
          <p>Small groups at a set time and place. Each session lists the age group, capacity, and remaining spots. When a session is full, families can join the waitlist. A place is confirmed only after payment.</p>
          <h2>Private technical training</h2>
          <p>One player with Coach Admir. Use a private session to work on a specific first touch, turn, or change of direction. Ask about private times through the contact page. Group spots are booked from the sessions list.</p>
          <h2>Who it is for</h2>
          <p>Experienced players from U8 through pro, training in New York and New Jersey. The current group sessions are U8–U9 and U10–U12 at The Ground.</p>
          <a class="btn arrow" href="/sessions/">See available sessions</a>
        </div>
        <img src="/group.webp" alt="Small group practicing on a field">
      </div>
    </section>`,
  });
}

export function sessionsPage(sessions, config, query = {}) {
  const ages = [...new Set(sessions.map((s) => s.age))];
  const venues = [...new Set(sessions.map((s) => s.venue))];
  const filtered = sessions.filter(
    (s) =>
      (!query.age || s.age === query.age) &&
      (!query.day || s.day === query.day) &&
      (!query.venue || s.venue === query.venue),
  );
  const option = (value, selected) =>
    `<option ${selected === value ? "selected" : ""}>${esc(value)}</option>`;
  return layout({
    title: "Sessions",
    active: "/sessions/",
    body: `<section>
      <h1>Sessions</h1>
      ${paymentNote(config)}
      <form class="filters" method="get" action="/sessions/">
        <label>Age group<select name="age"><option value="">All</option>${ages.map((age) => option(age, query.age)).join("")}</select></label>
        <label>Date<input name="day" type="date" value="${esc(query.day || "")}"></label>
        <label>Location<select name="venue"><option value="">All</option>${venues.map((venue) => option(venue, query.venue)).join("")}</select></label>
        <button type="submit">Filter</button>
      </form>
      <a class="link" href="/sessions/">Clear filters</a>
      <div id="session-live" data-live="list">${filtered.map((s) => sessionRow(s)).join("") || "<p>No matching sessions. Try another date or location.</p>"}</div>
    </section>`,
  });
}

export function sessionPage(session, config) {
  if (!session) {
    return layout({
      title: "Session",
      active: "/sessions/",
      body: `<section><h1>Session closed</h1><p>This session is not open for registration.</p><a class="btn arrow" href="/sessions/">View sessions</a></section>`,
    });
  }
  const open = !session.full;
  return layout({
    title: `${session.age} session`,
    active: "/sessions/",
    body: `<section>
      <h1>${open ? "Register" : "Join the waitlist"}</h1>
      ${paymentNote(config)}
      <div id="session-live" data-live="detail" data-session="${session.id}">${sessionRow(session, { link: false })}</div>
      <p>Parents and guardians register the player. A group spot is confirmed only after payment. ${open ? "" : "This session is full. The waitlist has no charge and no confirmed spot. If a place opens, the coach can contact the next family."}</p>
      <form id="register-form" method="post" action="${open ? "/api/register" : "/api/waitlist"}" data-session="${session.id}" data-open="${open ? "1" : "0"}">
        <input type="hidden" name="sessionId" value="${session.id}">
        <label>Parent or guardian name<input name="parent" required maxlength="180"></label>
        <label>Contact email<input name="email" type="email" required maxlength="180"></label>
        <label>Phone<input name="phone" type="tel" required maxlength="40"></label>
        <label>Player name<input name="player" required maxlength="180"></label>
        ${
          open
            ? `<h3>Cancellation and payment</h3>
               <div class="policy">${esc(session.policy)}</div>
               <label class="check"><input required type="checkbox" name="agree" value="yes"> I accept these terms and confirm the player fits this group.</label>
               <label>Payment method
                 <select name="method">
                   <option value="stripe">Credit card or Apple Pay</option>
                   <option value="venmo">Venmo</option>
                 </select>
               </label>
               <p class="note">Your place is confirmed only after payment is verified. Leaving checkout unfinished does not keep the spot.</p>
               <button type="submit">Continue to payment</button>`
            : `<button type="submit">Join waitlist</button>`
        }
      </form>
      <p id="form-error" class="low" hidden></p>
    </section>`,
    scripts: `<script defer src="/register.js?v=site2"></script>`,
  });
}

export function contactPage() {
  return layout({
    title: "Contact",
    active: "/contact/",
    body: `<section>
      <div class="kicker">Questions</div>
      <h1>Contact</h1>
      <p>Elite Feet Training runs technical soccer and futsal sessions in New York and New Jersey with Coach Admir. Group registration and payment happen on the sessions pages.</p>
      <p>Instagram: <a class="link" href="https://www.instagram.com/elitefeettraining23/">@elitefeettraining23</a></p>
      <form id="contact-form" method="post" action="/api/contact">
        <label>Name<input name="name" required maxlength="180"></label>
        <label>Email<input name="email" type="email" required maxlength="180"></label>
        <label>Message<textarea name="body" required maxlength="2000" rows="6"></textarea></label>
        <button type="submit">Send message</button>
      </form>
      <p id="form-error" class="low" hidden></p>
      <h2>FAQ</h2>
      <details><summary>When is a spot confirmed?</summary><p>Only after payment succeeds. Card and Apple Pay confirm when Stripe reports a successful payment. Venmo stays pending until the coach confirms the payment. An unfinished checkout does not keep a spot.</p></details>
      <details><summary>What if a session is full?</summary><p>Join the waitlist. There is no charge and no confirmed spot. If a place opens, the coach contacts the next family and that family registers and pays.</p></details>
      <details><summary>Can I cancel?</summary><p>Contact the coach. Cancellations are managed from the coach dashboard so the open spot can be offered to the waitlist.</p></details>
      <details><summary>Where do sessions meet?</summary><p>The current group sessions meet at The Ground, 130 Madison St, New York, NY 10002. Times are Eastern.</p></details>
    </section>`,
    scripts: `<script defer src="/register.js?v=site2"></script>`,
  });
}

export function resultPage({ title, heading, message, href = "/sessions/", action = "View sessions" }) {
  return layout({
    title,
    active: "/sessions/",
    body: `<section><h1>${esc(heading)}</h1><p>${esc(message)}</p><a class="btn arrow" href="${esc(href)}">${esc(action)}</a></section>`,
  });
}

export function venmoPage(registration, session, config) {
  const handle = config.venmoHandle
    ? `<p>Send ${esc(money(registration.cents))} on Venmo to <b>${esc(config.venmoHandle)}</b>. Put reference <b>${esc(registration.ref)}</b> in the payment note.</p>`
    : `<p>The Venmo handle is not published on the site yet. Keep reference <b>${esc(registration.ref)}</b> and contact the coach to complete payment. The spot stays unconfirmed until that payment is verified.</p>`;
  return layout({
    title: "Venmo payment",
    active: "/sessions/",
    body: `<section>
      <h1>Payment pending</h1>
      <p>This registration is not confirmed. Reference ${esc(registration.ref)}.</p>
      <p>${esc(session.age)} · ${esc(dayLabel(session.day))} · ${esc(clock(session.start))} – ${esc(clock(session.end))} ET · ${esc(session.venue)}</p>
      ${handle}
      <p class="note"><b>NOT CONFIRMED</b> · The spot is held only while this payment is pending. If payment is not confirmed, the hold expires and the place opens again.</p>
      <a class="btn arrow" href="/sessions/">Back to sessions</a>
    </section>`,
  });
}

export function adminLoginPage({ configured, error }) {
  return layout({
    title: "Coach login",
    body: `<section>
      <h1>Coach login</h1>
      ${
        configured
          ? `<form method="post" action="/admin/login">
              <label>Password<input name="password" type="password" required autocomplete="current-password"></label>
              <button type="submit">Sign in</button>
            </form>`
          : `<p class="note"><b>LOGIN NOT CONFIGURED</b> · Set EFT_ADMIN_PASSWORD on the server. Until then the dashboard stays closed.</p>`
      }
      ${error ? `<p class="low">${esc(error)}</p>` : ""}
    </section>`,
  });
}

export function adminPage() {
  return layout({
    title: "Coach desk",
    body: `<section class="desk">
      <div class="bar"><h1>Coach desk</h1><form method="post" action="/admin/logout"><button class="outline" type="submit">Sign out</button></form></div>
      <p class="note"><b>PRIVATE</b> · Registered players, payments, spots, waitlists, and session details.</p>
      <div class="jump" id="desk-jump"></div>
      <div id="desk"><p>Loading dashboard…</p></div>
    </section>`,
    scripts: `<script defer src="/admin.js?v=site3"></script>`,
  });
}

export function missingPage() {
  return layout({
    title: "Not found",
    body: `<section><h1>Page not found</h1><a class="btn arrow" href="/">Home</a></section>`,
  });
}
