"use strict";

const form = document.getElementById("sj-form");
const address = document.getElementById("sj-address");
const searchEngine = document.getElementById("sj-search-engine");
const error = document.getElementById("sj-error");
const errorCode = document.getElementById("sj-error-code");

const toolbar = document.getElementById("toolbar");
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

let frame = null; // one ScramjetFrame, reused for every navigation

async function ensureReady() {
	await registerSW();

	const wispUrl =
		(location.protocol === "https:" ? "wss" : "ws") +
		"://" +
		location.host +
		"/wisp/";
	if ((await connection.getTransport()) !== "/libcurl/index.mjs") {
		await connection.setTransport("/libcurl/index.mjs", [
			{ websocket: wispUrl },
		]);
	}

	if (!frame) {
		frame = scramjet.createFrame();
		frame.frame.id = "sj-frame";
		document.body.appendChild(frame.frame);
		frame.addEventListener("urlchange", (e) => {
			barAddress.value = e.url;
			try {
				document.title = new URL(e.url).hostname + " · Ryan";
			} catch {
				document.title = "Ryan";
			}
		});
	}
}

async function open(input) {
	const text = (input || "").trim();
	if (!text) return;

	error.textContent = "";
	errorCode.textContent = "";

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
	frame.frame.hidden = false;
	toolbar.hidden = false;
	document.body.classList.add("browsing");
	barAddress.value = url;
	frame.go(url);
}

function goHome() {
	document.body.classList.remove("browsing");
	toolbar.hidden = true;
	if (frame) {
		frame.frame.hidden = true;
		frame.frame.src = "about:blank";
	}
	document.title = "Ryan";
	address.value = "";
	address.focus();
}

// Home search box
form.addEventListener("submit", (event) => {
	event.preventDefault();
	open(address.value);
});

// Toolbar address bar
barForm.addEventListener("submit", (event) => {
	event.preventDefault();
	open(barAddress.value);
	barAddress.blur();
});
barAddress.addEventListener("focus", () => barAddress.select());

// Toolbar buttons
document.getElementById("btn-home").addEventListener("click", goHome);
document.getElementById("btn-back").addEventListener("click", () => frame?.back());
document.getElementById("btn-forward").addEventListener("click", () => frame?.forward());
document.getElementById("btn-reload").addEventListener("click", () => frame?.reload());

// Shortcut tiles
document.querySelectorAll("[data-go]").forEach((btn) =>
	btn.addEventListener("click", () => open(btn.dataset.go))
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
