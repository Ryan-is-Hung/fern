"use strict";

const form = document.getElementById("sj-form");
const address = document.getElementById("sj-address");
const searchEngine = document.getElementById("sj-search-engine");
const error = document.getElementById("sj-error");
const errorCode = document.getElementById("sj-error-code");

const tabsEl = document.getElementById("tabs");
const barForm = document.getElementById("bar-form");
const barAddress = document.getElementById("bar-address");

const { ScramjetController } = $scramjetLoadController();

const scramjet = new ScramjetController({
	files: {
		wasm: "/scram/scramjet.wasm.wasm",
		all: "/scram/scramjet.all.js",
		sync: "/scram/scramjet.sync.js",
	},
});

scramjet.init();

const connection = new BareMux.BareMuxConnection("/baremux/worker.js");

let ready = false;
async function ensureReady() {
	if (ready) return;
	await registerSW();
	const wispUrl =
		(location.protocol === "https:" ? "wss" : "ws") + "://" + location.host + "/wisp/";
	// Network engine: "epoxy" (default) or "libcurl".
	// To switch back, run localStorage.setItem("fern-transport", "libcurl") and reload.
	let engine = "epoxy";
	try {
		engine = localStorage.getItem("fern-transport") || "epoxy";
	} catch {}
	transportPath = engine === "libcurl" ? "/libcurl/index.mjs" : "/epoxy/index.mjs";
	transportOpts = engine === "libcurl" ? [{ websocket: wispUrl }] : [{ wisp: wispUrl }];
	// Always start a fresh connection when the page opens, in case an old one died.
	await connection.setTransport(transportPath, transportOpts);
	await warmUp();
	ready = true;
	startWatchdog();
}

// ---------- auto-reconnect ----------
// If the connection to the server drops ("MuxTaskEnded"), the engine stays broken
// until it is restarted. These helpers restart it and reload the affected tabs.
let transportPath = null;
let transportOpts = null;
const DEAD = /MuxTaskEnded|Multiplexor task ended|websocket (was )?closed|wisp.*(closed|ended)|socket hang up|connection (reset|closed)/i;
let reconnecting = null;
function reconnect() {
	if (!transportPath) return Promise.resolve();
	if (!reconnecting) {
		reconnecting = (async () => {
			try {
				await connection.setTransport(transportPath, transportOpts);
				await warmUp();
			} finally {
				setTimeout(() => (reconnecting = null), 1000);
			}
		})();
	}
	return reconnecting;
}

// Every 25 seconds (while the page is visible), check the connection is alive.
// If it died, restart it quietly so the next click works.
function startWatchdog() {
	if (!BareMux.BareClient) return;
	const client = new BareMux.BareClient();
	setInterval(async () => {
		if (document.hidden || reconnecting) return;
		try {
			await client.fetch("https://www.wikipedia.org/", { method: "HEAD" });
		} catch (e) {
			if (DEAD.test(String(e && e.message))) {
				await reconnect();
				// Reload any tab that is showing the error page.
				for (const t of tabs) {
					if (t.frame && t.url && pageText(t).match(DEAD)) t.frame.reload();
				}
			}
		}
	}, 25000);
}

function pageText(t) {
	try {
		const d = t.frame.frame.contentDocument;
		return (d && d.body && d.body.innerText) || "";
	} catch {
		return "";
	}
}

// The network engine loads in the background. Wait until it answers
// with anything other than "wasm not loaded yet" before opening the first page.
const NOT_READY = /wasm not loaded|not loaded yet|not initiali[sz]ed|before init/i;
async function warmUp() {
	if (!BareMux.BareClient) return;
	const client = new BareMux.BareClient();
	for (let i = 0; i < 40; i++) {
		try {
			await client.fetch("https://www.wikipedia.org/", { method: "HEAD" });
			return;
		} catch (e) {
			if (!NOT_READY.test(String(e && e.message))) return; // engine is up
		}
		await new Promise((r) => setTimeout(r, 300));
	}
}

// ---------- tabs ----------
// Each tab: { id, frame (ScramjetFrame or null), url, title }
const tabs = [];
let active = null;
let nextId = 1;

function hostOf(url) {
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch {
		return url;
	}
}

function renderTabs() {
	tabsEl.textContent = "";
	for (const t of tabs) {
		const el = document.createElement("div");
		el.className = "tab" + (t === active ? " active" : "");
		el.setAttribute("role", "tab");
		el.setAttribute("aria-selected", t === active ? "true" : "false");
		el.title = t.url || "New tab";

		const label = document.createElement("span");
		label.className = "t";
		label.textContent = t.title || "New tab";

		const x = document.createElement("button");
		x.type = "button";
		x.className = "x";
		x.textContent = "×";
		x.setAttribute("aria-label", "Close tab");
		x.addEventListener("click", (e) => {
			e.stopPropagation();
			closeTab(t);
		});

		el.append(label, x);
		el.addEventListener("click", () => activate(t));
		el.addEventListener("auxclick", (e) => {
			if (e.button === 1) closeTab(t); // middle-click closes
		});
		tabsEl.appendChild(el);
	}
	const a = tabsEl.querySelector(".tab.active");
	if (a) a.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function updateTitle() {
	// A tab name chosen in Settings wins over the page title.
	const custom = typeof customTitle === "function" ? customTitle() : "";
	document.title = custom || (active && active.url ? (active.title || hostOf(active.url)) + " · Ryan" : "Ryan");
}

function activate(t) {
	active = t;
	for (const x of tabs) {
		if (x.frame) x.frame.frame.hidden = x !== t || !x.url;
	}
	const browsing = !!(t.frame && t.url);
	document.body.classList.toggle("browsing", browsing);
	barAddress.value = t.url || "";
	error.textContent = "";
	errorCode.textContent = "";
	updateTitle();
	renderTabs();
	if (!browsing) address.focus();
}

function newTab(input) {
	const t = { id: nextId++, frame: null, url: "", title: "New tab" };
	tabs.push(t);
	activate(t);
	if (input) navigate(t, input);
	return t;
}

function closeTab(t) {
	const i = tabs.indexOf(t);
	if (i < 0) return;
	if (t.frame) t.frame.frame.remove();
	tabs.splice(i, 1);
	if (!tabs.length) {
		newTab();
		return;
	}
	if (active === t) activate(tabs[Math.min(i, tabs.length - 1)]);
	else renderTabs();
}

function attachFrame(t) {
	t.frame = scramjet.createFrame();
	const el = t.frame.frame;
	el.className = "sj-frame";
	el.hidden = true;
	document.body.appendChild(el);

	t.frame.addEventListener("urlchange", (e) => {
		t.url = e.url;
		t.title = hostOf(e.url);
		if (t === active) {
			barAddress.value = e.url;
			updateTitle();
		}
		renderTabs();
	});
	el.addEventListener("load", () => {
		let doc = null;
		try {
			doc = el.contentDocument;
		} catch {}
		// First page can race the network engine starting up ("wasm not loaded yet").
		// If that happens, reload the tab once automatically.
		const body = (doc && doc.body && doc.body.innerText) || "";
		if (NOT_READY.test(body)) {
			t.retries = (t.retries || 0) + 1;
			if (t.retries <= 5) setTimeout(() => t.frame.reload(), 1500);
			return;
		}
		// Connection to the server dropped: reconnect, then reload this tab.
		if (DEAD.test(body)) {
			t.retries = (t.retries || 0) + 1;
			if (t.retries <= 3) {
				t.title = "Reconnecting…";
				renderTabs();
				reconnect().then(() => t.frame.reload());
			}
			return;
		}
		t.retries = 0;
		const dt = doc && doc.title;
		if (dt && dt !== "Scramjet") t.title = dt;
		if (t === active) updateTitle();
		renderTabs();
	});
}

async function navigate(t, input) {
	const text = (input || "").trim();
	if (!text) return;

	if (!ready) {
		t.title = "Starting…";
		renderTabs();
	}
	try {
		await ensureReady();
	} catch (err) {
		error.textContent = "Couldn't start the proxy.";
		errorCode.textContent =
			err.toString() +
			(location.protocol !== "https:" && location.hostname !== "localhost"
				? "\nThis site needs HTTPS (or localhost) to work."
				: "");
		throw err;
	}

	const url = search(text, searchEngine.value);
	if (!t.frame) attachFrame(t);
	t.url = url;
	t.title = hostOf(url);
	t.frame.go(url);
	activate(t);
}

function goHome() {
	if (!active) return;
	if (active.frame) active.frame.frame.src = "about:blank";
	active.url = "";
	active.title = "New tab";
	address.value = "";
	activate(active);
}

// ---------- wiring ----------

// Home search box
form.addEventListener("submit", (event) => {
	event.preventDefault();
	navigate(active, address.value);
});

// Toolbar address bar
barForm.addEventListener("submit", (event) => {
	event.preventDefault();
	navigate(active, barAddress.value);
	barAddress.blur();
});
barAddress.addEventListener("focus", () => barAddress.select());

// Toolbar buttons
document.getElementById("btn-home").addEventListener("click", goHome);
document.getElementById("btn-back").addEventListener("click", () => active?.frame?.back());
document.getElementById("btn-forward").addEventListener("click", () => active?.frame?.forward());
document.getElementById("btn-reload").addEventListener("click", () => active?.frame?.reload());
document.getElementById("tab-new").addEventListener("click", () => newTab());

// Shortcut tiles
document.querySelectorAll("[data-go]").forEach((btn) =>
	btn.addEventListener("click", () => navigate(active, btn.dataset.go))
);

// Search engine picker (remembered per browser)
const engineButtons = document.querySelectorAll("[data-engine]");
function setEngine(value) {
	searchEngine.value = value;
	engineButtons.forEach((b) => b.classList.toggle("on", b.dataset.engine === value));
	try {
		localStorage.setItem("fern-engine", value);
	} catch {}
}
engineButtons.forEach((b) => b.addEventListener("click", () => setEngine(b.dataset.engine)));
try {
	const saved = localStorage.getItem("fern-engine");
	if (saved && [...engineButtons].some((b) => b.dataset.engine === saved)) setEngine(saved);
} catch {}

// Start with one empty tab
newTab();

// ---------- Hideable top bar ----------
// The arrow in the top-right corner hides or shows the bar. While it is hidden,
// hovering the small tab in the corner drops the bar down over the page.
(function () {
	const KEY = "fern-bars-hidden";
	const bars = document.getElementById("bars");
	const toggle = document.getElementById("bars-toggle");
	const peek = document.getElementById("bars-peek");
	let leaveTimer = 0;

	function setHidden(hidden) {
		document.body.classList.toggle("bars-hidden", hidden);
		document.body.classList.remove("bars-peeking");
		toggle.title = hidden ? "Keep the top bar showing" : "Hide the top bar";
		toggle.setAttribute("aria-label", toggle.title);
		// Arrow points up when clicking will hide the bar, down when it will bring it back.
		toggle.querySelector("path").setAttribute("d", hidden ? "M6 9l6 6 6-6" : "M6 15l6-6 6 6");
		try {
			localStorage.setItem(KEY, hidden ? "1" : "0");
		} catch {}
	}

	function startPeek() {
		clearTimeout(leaveTimer);
		if (document.body.classList.contains("bars-hidden")) document.body.classList.add("bars-peeking");
	}
	function endPeek() {
		clearTimeout(leaveTimer);
		// Short delay so moving the mouse from the tab onto the bar doesn't close it.
		leaveTimer = setTimeout(() => document.body.classList.remove("bars-peeking"), 250);
	}

	toggle.addEventListener("click", () => setHidden(!document.body.classList.contains("bars-hidden")));
	peek.addEventListener("click", () => setHidden(false));
	peek.addEventListener("mouseenter", startPeek);
	peek.addEventListener("mouseleave", endPeek);
	bars.addEventListener("mouseenter", startPeek);
	bars.addEventListener("mouseleave", endPeek);

	let saved = false;
	try {
		saved = localStorage.getItem(KEY) === "1";
	} catch {}
	setHidden(saved);
})();

// ---------- Settings (saved only on this device) ----------
const SIZE_KEY = "fern-ui-scale";
const TITLE_KEY = "fern-tab-title";
const DEFAULT_TITLE = "Grades and Attendance";

function customTitle() {
	try {
		return localStorage.getItem(TITLE_KEY) || "";
	} catch {
		return "";
	}
}

// Sets the name shown in the browser tab. Inside the about:blank cloak,
// the visible tab is the outer about:blank page, so name that one too.
function applyTabTitle() {
	const name = customTitle();
	try {
		if (window.top !== window.self) window.top.document.title = name || DEFAULT_TITLE;
	} catch {}
	updateTitle();
}

(function () {
	const btn = document.getElementById("settings-btn");
	const panel = document.getElementById("settings");
	const size = document.getElementById("set-size");
	const sizeVal = document.getElementById("set-size-val");
	const titleForm = document.getElementById("set-title-form");
	const titleInput = document.getElementById("set-title");

	function applySize(pct) {
		document.documentElement.style.setProperty("--ui-scale", String(pct / 100));
		size.value = pct;
		sizeVal.textContent = pct + "%";
	}

	let pct = 90;
	try {
		pct = parseInt(localStorage.getItem(SIZE_KEY), 10) || 90;
	} catch {}
	applySize(pct);
	titleInput.value = customTitle();
	applyTabTitle();

	size.addEventListener("input", () => {
		applySize(+size.value);
		try {
			localStorage.setItem(SIZE_KEY, size.value);
		} catch {}
	});

	titleForm.addEventListener("submit", (e) => {
		e.preventDefault();
		const name = titleInput.value.trim();
		try {
			if (name) localStorage.setItem(TITLE_KEY, name);
			else localStorage.removeItem(TITLE_KEY);
		} catch {}
		applyTabTitle();
	});

	// ----- Move a login to another computer -----
	// The proxy keeps each site's cookies in its own IndexedDB ("$scramjet").
	// Export copies those cookies (plus any per-site localStorage) into a code
	// or a file; import writes them back, so a login moves between computers.
	const codeBox = document.getElementById("set-code");
	const codeNote = document.getElementById("set-code-note");
	const fileInput = document.getElementById("set-file");

	function note(msg) {
		codeNote.textContent = msg;
	}
	function openDB() {
		return new Promise((res, rej) => {
			const q = indexedDB.open("$scramjet");
			q.onsuccess = () => res(q.result);
			q.onerror = () => rej(q.error);
		});
	}
	function reqP(r) {
		return new Promise((res, rej) => {
			r.onsuccess = () => res(r.result);
			r.onerror = () => rej(r.error);
		});
	}

	async function exportSession() {
		const out = { v: 1, inline: true, cookies: [], storage: {} };
		try {
			const db = await openDB();
			if ([...db.objectStoreNames].includes("cookies")) {
				const store = db.transaction("cookies", "readonly").objectStore("cookies");
				out.inline = !!store.keyPath; // in-line key vs. separate key
				const keys = await reqP(store.getAllKeys());
				const vals = await reqP(store.getAll());
				out.cookies = vals.map((value, i) => (out.inline ? { value } : { key: keys[i], value }));
			}
			db.close();
		} catch {}
		// Any login a site keeps in localStorage (stored here as "host@name").
		try {
			for (let i = 0; i < localStorage.length; i++) {
				const k = localStorage.key(i);
				if (k.includes("@") && !k.startsWith("fern-")) out.storage[k] = localStorage.getItem(k);
			}
		} catch {}
		return btoa(unescape(encodeURIComponent(JSON.stringify(out))));
	}

	async function importSession(code) {
		const data = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
		if (!data || data.v !== 1) throw new Error("bad");
		try {
			const db = await openDB();
			if (data.cookies && data.cookies.length && [...db.objectStoreNames].includes("cookies")) {
				const tx = db.transaction("cookies", "readwrite");
				const store = tx.objectStore("cookies");
				for (const c of data.cookies) {
					if (store.keyPath) store.put(c.value);
					else store.put(c.value, c.key);
				}
				await new Promise((res) => {
					tx.oncomplete = res;
					tx.onerror = res;
				});
			}
			db.close();
		} catch {}
		try {
			for (const [k, v] of Object.entries(data.storage || {})) localStorage.setItem(k, v);
		} catch {}
	}

	document.getElementById("set-copy").addEventListener("click", async () => {
		const code = await exportSession();
		codeBox.value = code;
		codeBox.focus();
		codeBox.select();
		let copied = false;
		try {
			await navigator.clipboard.writeText(code);
			copied = true;
		} catch {
			try {
				copied = document.execCommand("copy");
			} catch {}
		}
		note(copied ? "Copied. Paste it on the other computer and click Import." : "Select the code above and copy it, then paste it on the other computer.");
	});

	document.getElementById("set-import").addEventListener("click", async () => {
		const code = codeBox.value.trim();
		if (!code) return note("Paste a login code into the box first.");
		try {
			await importSession(code);
			note("Imported. Reloading\u2026");
			setTimeout(() => location.reload(), 600);
		} catch {
			note("That code didn't work. Copy it again on the other computer.");
		}
	});

	document.getElementById("set-save").addEventListener("click", async () => {
		const code = await exportSession();
		codeBox.value = code;
		const blob = new Blob([code], { type: "text/plain" });
		const a = document.createElement("a");
		a.href = URL.createObjectURL(blob);
		a.download = "ryan-login.txt";
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
		note("Saved ryan-login.txt. Move it to the other computer and use Load a file.");
	});

	document.getElementById("set-load").addEventListener("click", () => fileInput.click());
	fileInput.addEventListener("change", () => {
		const file = fileInput.files[0];
		if (!file) return;
		const reader = new FileReader();
		reader.onload = async () => {
			try {
				await importSession(String(reader.result));
				note("Imported from file. Reloading\u2026");
				setTimeout(() => location.reload(), 600);
			} catch {
				note("That file didn't work. Make sure it's the login file you saved.");
			}
		};
		reader.readAsText(file);
		fileInput.value = "";
	});

	function setOpen(open) {
		panel.hidden = !open;
		btn.setAttribute("aria-expanded", open ? "true" : "false");
	}
	btn.addEventListener("click", () => setOpen(panel.hidden));
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape") setOpen(false);
	});
	document.addEventListener("mousedown", (e) => {
		if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) setOpen(false);
	});
})();
