"use strict";
// about:blank cloak: reopens Fern in a real new about:blank tab (outside the
// proxy) so the address bar and history show "about:blank".
// Controlled by the switch in the bottom-right corner.
(function () {
	// Grab the browser's own window.open before the proxy engine loads,
	// so the cloak always opens a real tab, never a tab inside the proxy.
	const nativeOpen = window.open.bind(window);

	const embedded = window.top !== window.self; // already inside the cloak
	const KEY = "fern-cloak";

	function isOn() {
		try {
			return localStorage.getItem(KEY) !== "off";
		} catch {
			return true;
		}
	}
	function setOn(v) {
		try {
			localStorage.setItem(KEY, v ? "on" : "off");
		} catch {}
	}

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
		icon.href = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E %3Crect x='2' y='2' width='60' height='60' rx='7' fill='#fde68a' stroke='#92400e' stroke-width='2.5'/%3E %3Ctext x='7' y='15' font-family='Arial, Helvetica, sans-serif' font-size='10' font-weight='700' fill='#92400e'%3E67%3C/text%3E %3Cg transform='translate(32 27)'%3E %3Cpath d='M-15 2 C-15 -9 -7 -13 0 -13 C7 -13 15 -9 15 2 C10 7 -10 7 -15 2 Z' fill='#fff7e6' stroke='#b45309' stroke-width='1.6'/%3E %3Cpath d='M-15 2 C-19 4 -21 0 -18 -3 M15 2 C19 4 21 0 18 -3' fill='none' stroke='#b45309' stroke-width='1.6' stroke-linecap='round'/%3E %3Cpath d='M-7 -6 Q-5 -2 -7 2 M0 -8 Q2 -3 0 2 M7 -6 Q9 -2 7 2' fill='none' stroke='#d6a25b' stroke-width='1.3' stroke-linecap='round'/%3E %3C/g%3E %3Ctext x='32' y='48' text-anchor='middle' font-family='Arial, Helvetica, sans-serif' font-size='13' font-weight='800' fill='#1f2937'%3EWT%3C/text%3E %3Ctext x='32' y='58' text-anchor='middle' font-family='Arial, Helvetica, sans-serif' font-size='7' font-weight='600' fill='#374151'%3EWontanium%3C/text%3E %3C/svg%3E";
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

	let blocked = false;

	// Try automatically on page load (works when pop-ups are allowed for this site).
	if (!embedded && isOn()) {
		if (cloak()) {
			leave();
			return;
		}
		blocked = true;
	}

	// ----- bottom-right switch -----
	const css = `
#fern-cloak{position:fixed;right:16px;bottom:16px;z-index:50;display:flex;flex-direction:column;align-items:flex-end;gap:8px;font:13px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
body.browsing #fern-cloak{display:none}
#fern-cloak .row{display:flex;align-items:center;gap:10px;background:#18281e;border:1px solid #2a3f31;color:#e8f2ea;border-radius:999px;padding:7px 8px 7px 14px;box-shadow:0 6px 24px rgba(0,0,0,.35);cursor:pointer;user-select:none}
#fern-cloak .track{width:36px;height:20px;border-radius:999px;background:#2a3f31;position:relative;transition:background .15s}
#fern-cloak .knob{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#8fa596;transition:left .15s,background .15s}
#fern-cloak[data-on="1"] .track{background:#7fd18b}
#fern-cloak[data-on="1"] .knob{left:18px;background:#0d1510}
#fern-cloak .open{display:none;background:#7fd18b;color:#0d1510;border:0;border-radius:999px;padding:7px 14px;font:inherit;font-weight:700;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.35)}
#fern-cloak .note{display:none;max-width:240px;text-align:right;color:#8fa596;font-size:12px}
#fern-cloak[data-blocked="1"][data-on="1"] .open,#fern-cloak[data-blocked="1"][data-on="1"] .note{display:block}
`;

	function build() {
		const style = document.createElement("style");
		style.textContent = css;
		document.head.appendChild(style);

		const box = document.createElement("div");
		box.id = "fern-cloak";
		box.innerHTML =
			'<div class="note">Pop-ups are blocked, so it can\'t open by itself. Allow pop-ups for this site to make it automatic.</div>' +
			'<button type="button" class="open">Open in about:blank</button>' +
			'<div class="row" role="switch" tabindex="0" aria-label="about:blank mode">' +
			'<span>about:blank</span><span class="track"><span class="knob"></span></span></div>';
		document.body.appendChild(box);

		const row = box.querySelector(".row");
		const render = () => {
			box.dataset.on = isOn() ? "1" : "0";
			box.dataset.blocked = blocked && !embedded ? "1" : "0";
			row.setAttribute("aria-checked", isOn() ? "true" : "false");
		};

		const toggle = () => {
			const next = !isOn();
			setOn(next);
			// Turning it on is a click, so the browser allows the new tab right away.
			if (next && !embedded) {
				if (cloak()) return leave();
				blocked = true;
			}
			render();
		};
		row.addEventListener("click", toggle);
		row.addEventListener("keydown", (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				toggle();
			}
		});
		box.querySelector(".open").addEventListener("click", () => {
			if (cloak()) leave();
		});

		render();
	}

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
	else build();
})();
