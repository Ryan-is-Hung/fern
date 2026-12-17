// Flashcards for the English 3H page. Builds itself inside <section id="cards">.
(function () {
	"use strict";
	var root = document.getElementById("cards");
	if (!root || !window.EnglishQuiz) return;
	var WORDS = EnglishQuiz.WORDS;

	var css = document.createElement("style");
	css.textContent =
		"#cards .ctools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}" +
		"#cards .ctools button{font:inherit;font-size:13px;border:1px solid #d1d5db;background:#fff;color:#374151;border-radius:999px;padding:6px 14px;cursor:pointer}" +
		"#cards .ctools button.on{background:#0f766e;border-color:#0f766e;color:#fff}" +
		"#cards .ctools .sep{width:1px;height:22px;background:#e5e7eb;margin:0 4px}" +
		"#cards .scene{perspective:1200px;margin:6px 0 12px}" +
		"#cards .card3d{position:relative;height:280px;transition:transform .45s;transform-style:preserve-3d;cursor:pointer}" +
		"#cards .card3d.flip{transform:rotateY(180deg)}" +
		"#cards .face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border:1px solid #a7f3d0;border-radius:16px;background:#f8fffc;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:22px 26px;text-align:center}" +
		"#cards .back{transform:rotateY(180deg);background:#fff;border-color:#e5e7eb;align-items:flex-start;text-align:left;justify-content:flex-start;overflow:auto}" +
		"#cards .big{font-size:34px;font-weight:700;color:#111827;line-height:1.15}" +
		"#cards .def-front{font-size:20px;font-weight:600;color:#111827;max-width:560px}" +
		"#cards .meta{font-size:12px;font-weight:600;color:#0f766e;text-transform:uppercase;letter-spacing:.05em;margin-bottom:10px}" +
		"#cards .tap{position:absolute;bottom:12px;font-size:12px;color:#9ca3af}" +
		"#cards .back h4{margin:0 0 4px;font-size:22px;color:#111827}" +
		"#cards .back .d{font-size:17px;color:#111827;margin-bottom:10px}" +
		"#cards .back .row{font-size:14px;color:#374151;margin:3px 0}" +
		"#cards .back .row b{color:#0f766e}" +
		"#cards .back .ex{margin-top:10px;font-size:14px;color:#4b5563;font-style:italic}" +
		"#cards .cnav{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}" +
		"#cards .cnav .grp{display:flex;gap:8px;flex-wrap:wrap}" +
		"#cards .cnav button{font:inherit;font-size:14px;font-weight:600;border-radius:10px;padding:9px 16px;cursor:pointer;border:1px solid #d1d5db;background:#fff;color:#374151}" +
		"#cards .cnav button.know{background:#ecfdf5;border-color:#059669;color:#065f46}" +
		"#cards .cnav button.learn{background:#fef2f2;border-color:#dc2626;color:#991b1b}" +
		"#cards .prog{font-size:13px;color:#4b5563;margin-bottom:8px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px}" +
		"#cards .bar{height:6px;background:#f0f1f3;border-radius:99px;overflow:hidden;margin-bottom:12px}" +
		"#cards .bar i{display:block;height:100%;background:#0f766e;width:0;transition:width .2s}" +
		"#cards{-webkit-user-select:none;user-select:none;touch-action:manipulation;cursor:pointer}" +
		"#cards .empty{padding:40px 20px;text-align:center;color:#4b5563;border:1px dashed #d1d5db;border-radius:16px}";
	document.head.appendChild(css);

	root.innerHTML =
		"<h2>Vocabulary Flashcards</h2>" +
		'<p class="hint">Tap anywhere on the card area (or press Space) to flip. Cards come in random order. Use ← → to move between cards. Mark each word “Got it” or “Still learning,” then switch to “Still learning” to drill only the words you missed. Your marks are saved in this browser.</p>' +
		'<div class="ctools" id="cUnits"><button data-u="0" class="on">All units</button><button data-u="1">Unit 1</button><button data-u="2">Unit 2</button><button data-u="3">Unit 3</button><button data-u="4">Unit 4</button><button data-u="5">Unit 5</button></div>' +
		'<div class="ctools"><span class="hint" style="margin:0">Show:</span><button data-f="all" class="on">All words</button><button data-f="learn">Still learning</button><button data-f="new">Not marked yet</button><span class="sep"></span><span class="hint" style="margin:0">Front:</span><button data-s="word" class="on">Word</button><button data-s="def">Definition</button><span class="sep"></span><button id="cShuffle">Shuffle</button><button id="cResetMarks">Clear marks</button></div>' +
		'<div class="prog"><span id="cPos"></span><span id="cCounts"></span></div><div class="bar"><i id="cBar"></i></div>' +
		'<div id="cStage"></div>' +
		'<div class="cnav"><div class="grp"><button id="cPrev">← Prev</button><button id="cFlip">Flip</button><button id="cNext">Next →</button></div><div class="grp"><button class="learn" id="cLearn">Still learning</button><button class="know" id="cKnow">Got it</button></div></div>';

	var KEY = "eng3h-cards";
	var marks = {};
	try {
		marks = JSON.parse(localStorage.getItem(KEY) || "{}") || {};
	} catch (e) {}
	function saveMarks() {
		try {
			localStorage.setItem(KEY, JSON.stringify(marks));
		} catch (e) {}
	}

	var unit = 0, filter = "all", side = "word", deck = [], i = 0, flipped = false;
	function esc(s) {
		return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
	}
	function $(id) {
		return document.getElementById(id);
	}
	function shuffle(a) {
		for (var k = a.length - 1; k > 0; k--) {
			var j = Math.floor(Math.random() * (k + 1));
			var t = a[k];
			a[k] = a[j];
			a[j] = t;
		}
		return a;
	}
	function rebuild(keepOrder) {
		var list = WORDS.filter(function (w) {
			if (unit && w.unit !== unit) return false;
			if (filter === "learn") return marks[w.word] === "learn";
			if (filter === "new") return !marks[w.word];
			return true;
		});
		deck = shuffle(list);
		i = 0;
		flipped = false;
		draw();
	}
	function counts() {
		var pool = WORDS.filter(function (w) {
			return !unit || w.unit === unit;
		});
		var k = 0, l = 0;
		pool.forEach(function (w) {
			if (marks[w.word] === "know") k++;
			else if (marks[w.word] === "learn") l++;
		});
		$("cCounts").textContent = "Got it: " + k + " · Still learning: " + l + " · Not marked: " + (pool.length - k - l);
		$("cBar").style.width = pool.length ? (100 * k) / pool.length + "%" : "0";
	}
	function draw() {
		counts();
		var stage = $("cStage");
		if (!deck.length) {
			stage.innerHTML = '<div class="empty">' + (filter === "learn" ? "No words marked “Still learning” here. Nice work!" : filter === "new" ? "You've marked every word in this set." : "No words.") + "</div>";
			$("cPos").textContent = "0 cards";
			return;
		}
		var w = deck[i];
		var mark = marks[w.word] === "know" ? " · ✓ Got it" : marks[w.word] === "learn" ? " · Still learning" : "";
		var meta = '<div class="meta">Unit ' + w.unit + " · " + esc(w.pos) + "." + mark + "</div>";
		var front = side === "word" ? meta + '<div class="big">' + esc(w.word) + "</div>" : meta + '<div class="def-front">' + esc(w.def) + "</div>";
		var back =
			meta +
			"<h4>" + esc(w.word) + "</h4>" +
			'<div class="d">' + esc(w.def) + "</div>" +
			'<div class="row"><b>Synonyms:</b> ' + esc(w.syn.join(", ") || "none listed") + "</div>" +
			'<div class="row"><b>Antonyms:</b> ' + esc(w.ant.join(", ") || "none listed") + "</div>" +
			'<div class="ex">' + esc(w.sent.replace("___", w.word)) + "</div>";
		stage.innerHTML =
			'<div class="scene"><div class="card3d' + (flipped ? " flip" : "") + '" id="c3d"><div class="face">' + front + '<span class="tap">Tap to flip</span></div><div class="face back">' + back + "</div></div></div>";
		$("cPos").textContent = "Card " + (i + 1) + " of " + deck.length;
	}
	function flip() {
		if (!deck.length) return;
		flipped = !flipped;
		var c = $("c3d");
		if (c) c.classList.toggle("flip", flipped);
	}
	function go(d) {
		if (!deck.length) return;
		i = (i + d + deck.length) % deck.length;
		flipped = false;
		draw();
	}
	function markCard(m) {
		if (!deck.length) return;
		var w = deck[i];
		marks[w.word] = m;
		saveMarks();
		// In a filtered view, a card that no longer fits drops out of the deck.
		if ((filter === "learn" && m !== "learn") || filter === "new") {
			deck.splice(i, 1);
			if (i >= deck.length) i = 0;
			flipped = false;
			draw();
		} else go(1);
	}
	function group(sel, attr, fn) {
		root.querySelectorAll(sel).forEach(function (b) {
			b.addEventListener("click", function () {
				root.querySelectorAll(sel).forEach(function (x) {
					x.classList.toggle("on", x === b);
				});
				fn(b.getAttribute(attr));
			});
		});
	}
	group("#cUnits button", "data-u", function (v) {
		unit = +v;
		rebuild();
	});
	group("button[data-f]", "data-f", function (v) {
		filter = v;
		rebuild();
	});
	group("button[data-s]", "data-s", function (v) {
		side = v;
		flipped = false;
		draw();
	});
	$("cShuffle").addEventListener("click", function () {
		shuffle(deck);
		i = 0;
		flipped = false;
		draw();
	});
	$("cResetMarks").addEventListener("click", function () {
		if (!confirm("Clear all your Got it / Still learning marks?")) return;
		marks = {};
		saveMarks();
		rebuild();
	});
	$("cPrev").addEventListener("click", function () {
		go(-1);
	});
	$("cNext").addEventListener("click", function () {
		go(1);
	});
	$("cFlip").addEventListener("click", flip);
	$("cKnow").addEventListener("click", function () {
		markCard("know");
	});
	$("cLearn").addEventListener("click", function () {
		markCard("learn");
	});
	// Tap or click anywhere in the flashcard area (except on a button) to flip.
	root.addEventListener("click", function (e) {
		if (e.target.closest("button")) return;
		flip();
	});

	// Keyboard only when the cards are on screen, so it doesn't clash with the quiz keys.
	document.addEventListener("keydown", function (e) {
		if (e.target.tagName === "INPUT" || e.target.tagName === "BUTTON") return;
		var r = root.getBoundingClientRect();
		if (r.bottom < 0 || r.top > window.innerHeight) return;
		if (e.key === " ") {
			e.preventDefault();
			flip();
		} else if (e.key === "ArrowRight") go(1);
		else if (e.key === "ArrowLeft") go(-1);
	});
	rebuild();
})();
