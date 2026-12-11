"use strict";
// about:blank cloak: reopens Fern in a real new about:blank tab (outside the
// proxy) so the address bar and history show "about:blank".
// Always on; if pop-ups are blocked, a button appears to open it with a click.
(function () {
	// Grab the browser's own window.open before the proxy engine loads,
	// so the cloak always opens a real tab, never a tab inside the proxy.
	const nativeOpen = window.open.bind(window);

	const embedded = window.top !== window.self; // already inside the cloak
	// Opens the cloaked tab. Returns true if it worked.
	function cloak() {
		let w = null;
		try {
			w = nativeOpen("about:blank", "_blank");
		} catch {}
		if (!w || w.closed) return false;

		const d = w.document;
		d.title = "Grades and Attendance";
		const icon = d.createElement("link");
		icon.rel = "icon";
		icon.href = location.origin + "/face.webp";
		d.head.appendChild(icon);
		d.body.style.cssText = "margin:0;padding:0;overflow:hidden;background:#0d1510";
		const f = d.createElement("iframe");
		f.src = location.href;
		f.style.cssText =
			"position:fixed;inset:0;width:100%;height:100%;border:0;margin:0;padding:0";
		f.setAttribute("allow", "fullscreen; autoplay; clipboard-read; clipboard-write");
		f.setAttribute("allowfullscreen", "");
		d.body.appendChild(f);
		return true;
	}

	// Leave the original tab once the cloaked one is open.
	function leave() {
		if (embedded) {
			// Inside an old cloak: close that cloak tab if we can.
			try {
				window.top.close();
			} catch {}
		} else {
			location.replace("https://www.google.com");
		}
	}

	// Cloaking is always on: try automatically on page load
	// (works when pop-ups are allowed for this site).
	if (embedded) return;
	if (cloak()) {
		leave();
		return;
	}

	// Pop-ups are blocked: show a button to open it with a click instead.
	const css = `
#fern-cloak{position:fixed;right:16px;bottom:64px;z-index:50;display:flex;flex-direction:column;align-items:flex-end;gap:8px;font:13px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;zoom:var(--ui-scale,1)}
body.browsing #fern-cloak{display:none}
#fern-cloak .open{background:#7fd18b;color:#0d1510;border:0;border-radius:999px;padding:7px 14px;font:inherit;font-weight:700;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.35)}
#fern-cloak .note{max-width:240px;text-align:right;color:#8fa596;font-size:12px}
`;

	function build() {
		const style = document.createElement("style");
		style.textContent = css;
		document.head.appendChild(style);

		const box = document.createElement("div");
		box.id = "fern-cloak";
		box.innerHTML =
			'<div class="note">Pop-ups are blocked, so it can\'t open by itself. Allow pop-ups for this site to make it automatic.</div>' +
			'<button type="button" class="open">Open in about:blank</button>';
		document.body.appendChild(box);
		box.querySelector(".open").addEventListener("click", () => {
			if (cloak()) leave();
		});
	}

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
	else build();
})();
