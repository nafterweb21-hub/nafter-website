(function () {
  "use strict";

  const RECAPTCHA_SITE_KEY = "6LcYUUMuAAAAAEdM0avBaxaTFwTjK99rWp1e2_Jb";
  const CAREER_REDIRECT_URL = "https://forms.gle/PrzRmQu9iQnZEvVP6";
  let recaptchaPromise = null;

  function loadRecaptchaScript() {
    if (window.grecaptcha && typeof window.grecaptcha.execute === "function") {
      return Promise.resolve(window.grecaptcha);
    }
    if (recaptchaPromise) return recaptchaPromise;

    recaptchaPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[src*="google.com/recaptcha/api.js"]');
      if (existing) {
        const wait = setInterval(() => {
          if (window.grecaptcha && typeof window.grecaptcha.ready === "function") {
            clearInterval(wait);
            resolve(window.grecaptcha);
          }
        }, 50);
        setTimeout(() => {
          clearInterval(wait);
          if (window.grecaptcha) resolve(window.grecaptcha);
          else reject(new Error("reCAPTCHA load timeout"));
        }, 6000);
        return;
      }
      const s = document.createElement("script");
      s.src = "https://www.google.com/recaptcha/api.js?render=" + encodeURIComponent(RECAPTCHA_SITE_KEY);
      s.async = true;
      s.defer = true;
      s.onload = () => resolve(window.grecaptcha);
      s.onerror = () => reject(new Error("Failed to load reCAPTCHA"));
      document.head.appendChild(s);
    });
    return recaptchaPromise;
  }

  async function getRecaptchaToken(action) {
    try {
      const gr = await loadRecaptchaScript();
      if (!gr || typeof gr.ready !== "function") return "";
      return await new Promise((resolve) => {
        gr.ready(() => {
          gr.execute(RECAPTCHA_SITE_KEY, { action: action || "submit" })
            .then(resolve)
            .catch(() => resolve(""));
        });
      });
    } catch {
      return "";
    }
  }

  function getStatusElement(form) {
    if (form.id === "contact-audit-form") return document.getElementById("contact-status");
    if (form.id === "career-app-form") return document.getElementById("career-form-status");
    if (form.id === "career-form") return document.getElementById("apply-feedback");

    let status = form.parentElement && form.parentElement.querySelector("[data-form-status]");
    if (!status && form.parentElement) {
      status = document.createElement("p");
      status.setAttribute("data-form-status", "1");
      status.setAttribute("role", "status");
      status.className = "font-mono text-mono-sm text-terminal-signal mt-2 hidden";
      form.insertAdjacentElement("afterend", status);
    }
    return status;
  }

  function showStatus(el, msg, isError) {
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden", "text-success", "text-error", "text-terminal-signal");
    if (isError) {
      el.classList.add("text-error");
    } else if (el.closest("footer")) {
      el.classList.add("text-terminal-signal");
    } else {
      el.classList.add("text-success");
    }
  }

  function appendRecaptchaNotice(form) {
    if (!form || form.dataset.recaptchaNoticeAdded) return;
    form.dataset.recaptchaNoticeAdded = "1";
    const inFooter = Boolean(form.closest("footer"));
    const p = document.createElement("p");
    p.className = inFooter
      ? "font-body text-body-sm text-terminal-muted mt-1"
      : "font-body text-body-sm text-on-surface-variant md:col-span-2 mt-1";
    p.style.fontSize = "11px";
    p.style.lineHeight = "1.35";
    p.innerHTML =
      'Protected by reCAPTCHA · <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" class="underline hover:text-primary">Privacy</a> &amp; <a href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer" class="underline hover:text-primary">Terms</a>';
    if (inFooter) {
      form.insertAdjacentElement("afterend", p);
    } else {
      form.appendChild(p);
    }
  }

  function bindForms() {
    const forms = document.querySelectorAll('form[action="send-mail.php"]');
    forms.forEach((form) => {
      if (form.dataset.nafterFormBound) return;
      form.dataset.nafterFormBound = "1";
      appendRecaptchaNotice(form);

      form.addEventListener("focusin", () => loadRecaptchaScript().catch(() => {}), { once: true });

      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const submitBtn = form.querySelector('button[type="submit"]');
        const statusEl = getStatusElement(form);
        const origHtml = submitBtn ? submitBtn.innerHTML : "";

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.classList.add("opacity-75", "cursor-wait");
          if (submitBtn.textContent.trim().length > 0 && !form.closest("footer")) {
            submitBtn.textContent = "Sending...";
          }
        }

        try {
          const formData = new FormData(form);
          const action = String(formData.get("form_type") || "submit").replace(/[^a-zA-Z0-9_]/g, "_");
          const token = await getRecaptchaToken(action);
          if (token) {
            formData.set("g-recaptcha-response", token);
            const tokenInput = form.querySelector('input[name="g-recaptcha-response"]');
            if (tokenInput) tokenInput.value = token;
          }

          const res = await fetch("send-mail.php", {
            method: "POST",
            body: formData,
            headers: {
              Accept: "application/json",
              "X-Requested-With": "XMLHttpRequest",
            },
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data || !data.ok) {
            throw new Error((data && data.message) || "Submission failed. Please email hi@nafter.in.");
          }

          const redirectUrl = data.redirect_url || (formData.get("form_type") === "career_application" ? CAREER_REDIRECT_URL : "");
          showStatus(
            statusEl,
            redirectUrl ? data.message + " Redirecting to confirmation form..." : data.message,
            false
          );
          form.reset();
          const resumeName = document.getElementById("resume-file-name");
          if (resumeName) resumeName.textContent = "Drop your PDF resume or click to browse";
          const resumeLabel = document.getElementById("resume-label");
          if (resumeLabel) resumeLabel.textContent = "Drop your PDF resume here or click to browse";
          if (redirectUrl) {
            setTimeout(() => {
              window.location.assign(redirectUrl);
            }, 600);
          }
        } catch (err) {
          showStatus(statusEl, err.message || "Could not send right now. Please email hi@nafter.in.", true);
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.classList.remove("opacity-75", "cursor-wait");
            submitBtn.innerHTML = origHtml;
          }
        }
      });
    });

    const params = new URLSearchParams(window.location.search);
    if (params.get("submitted") === "1") {
      const target =
        document.getElementById("contact-status") ||
        document.getElementById("career-form-status") ||
        document.getElementById("apply-feedback");
      if (target) showStatus(target, "Sent to hi@nafter.in! Thank you for contacting Nafter.", false);
    } else if (params.get("error")) {
      const target =
        document.getElementById("contact-status") ||
        document.getElementById("career-form-status") ||
        document.getElementById("apply-feedback");
      if (target) showStatus(target, params.get("error"), true);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindForms);
  } else {
    bindForms();
  }
})();
