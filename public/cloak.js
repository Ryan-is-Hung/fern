"use strict";
// about:blank cloak: reopens Fern inside an about:blank tab so the address bar
// and history show "about:blank". Turn it off with the footer switch.
(function () {
	// Already inside the cloak (or embedded somewhere) -> don't cloak again.
	const embedded = window.top !== window.self;

	const KEY = "fern-cloak";
	function isOn() {
		try {
			return localStorage.getItem(KEY) !== "off";
		} catch {
			return true;
		}
	}

	function cloak() {
		let w;
		try {
			w = window.open("about:blank", "_blank");
		} catch {
			return false;
		}
		if (!w || w.closed) return false;

		const d = w.document;
		d.title = "about:blank";
		d.body.style.margin = "0";
		d.body.style.background = "#0d1510";
		const f = d.createElement("iframe");
		f.src = location.href;
		f.style.cssText =
			"position:fixed;inset:0;width:100%;height:100%;border:0;margin:0;padding:0";
		f.setAttribute("allow", "fullscreen; autoplay; clipboard-read; clipboard-write");
		f.setAttribute("allowfullscreen", "");
		d.body.appendChild(f);

		// Send this original tab somewhere else.
		location.replace("https://www.google.com");
		return true;
	}

	if (!embedded && isOn() && !cloak()) {
		// Popup blocked: browsers only allow new tabs after a click,
		// so cloak on the first click anywhere and show a hint.
		const onClick = (e) => {
			if (!isOn()) return;
			if (e.target.closest && e.target.closest("#cloak-toggle")) return;
			if (cloak()) {
				e.preventDefault();
				e.stopPropagation();
			}
		};
		document.addEventListener("click", onClick, true);
		document.addEventListener("DOMContentLoaded", () => {
			const hint = document.createElement("div");
			hint.id = "cloak-hint";
			hint.textContent = "Click anywhere to open Fern in an about:blank tab";
			hint.style.cssText =
				"position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:20;" +
				"background:#18281e;color:#e8f2ea;border:1px solid #2a3f31;border-radius:999px;" +
				"padding:8px 16px;font-size:13px;box-shadow:0 6px 24px rgba(0,0,0,.35)";
			document.body.appendChild(hint);
		});
	}

	// Footer on/off switch
	document.addEventListener("DOMContentLoaded", () => {
		const footer = document.querySelector("#home footer");
		if (!footer) return;
		const btn = document.createElement("a");
		btn.href = "#";
		btn.id = "cloak-toggle";
		const label = () =>
			(btn.textContent = "about:blank mode: " + (isOn() ? "on" : "off"));
		label();
		btn.addEventListener("click", (e) => {
			e.preventDefault();
			try {
				localStorage.setItem(KEY, isOn() ? "off" : "on");
			} catch {}
			label();
			const hint = document.getElementById("cloak-hint");
			if (hint && !isOn()) hint.remove();
		});
		footer.appendChild(btn);
	});
})();
