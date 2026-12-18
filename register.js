function showError(message) {
  const box = document.querySelector("#form-error");
  if (!box) return alert(message);
  box.hidden = false;
  box.textContent = message;
}

async function postForm(form) {
  const data = Object.fromEntries(new FormData(form));
  const response = await fetch(form.action, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(data),
  });
  const payload = await response.json().catch(() => ({}));
  return { response, payload };
}

const registerForm = document.querySelector("#register-form");
if (registerForm) {
  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = registerForm.querySelector("button");
    button.disabled = true;
    try {
      const { response, payload } = await postForm(registerForm);
      if (!response.ok) {
        showError(payload.error || "The spot was not confirmed.");
        button.disabled = false;
        return;
      }
      if (payload.redirect) {
        location.href = payload.redirect;
        return;
      }
      registerForm.outerHTML = `<p>${payload.message || "Saved. No spot was confirmed."}</p><a class="btn arrow" href="/sessions/">View sessions</a>`;
    } catch {
      showError("The request failed. No spot was confirmed.");
      button.disabled = false;
    }
  });
}

const contactForm = document.querySelector("#contact-form");
if (contactForm) {
  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const { response, payload } = await postForm(contactForm);
    if (!response.ok) return showError(payload.error || "Message was not sent.");
    contactForm.outerHTML = `<p>${payload.message}</p>`;
  });
}
