// Endless question generators for the English 3H page. Pure functions; the page wires up the UI.
(function (root) {
	"use strict";
	var D = typeof module !== "undefined" ? require("./english-data.js") : root;

	// Words used only as look-alike wrong answers (not unit words).
	var EXTRA = {
		stolidly: "without showing emotion (adverb of stolid)",
		opulently: "luxuriously (adverb of opulent)",
	};

	function rnd(n) {
		return Math.floor(Math.random() * n);
	}
	function pick(a) {
		return a[rnd(a.length)];
	}
	function shuffle(a) {
		a = a.slice();
		for (var i = a.length - 1; i > 0; i--) {
			var j = rnd(i + 1);
			var t = a[i];
			a[i] = a[j];
			a[j] = t;
		}
		return a;
	}
	function cap(s) {
		return s.charAt(0).toUpperCase() + s.slice(1);
	}
	function esc(s) {
		return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
	}
	function list(s) {
		return s
			? s.split(",").map(function (x) {
					return x.trim();
				}).filter(Boolean)
			: [];
	}

	// ---------- Vocabulary ----------
	var WORDS = [];
	var BY = {};
	Object.keys(D.VOCAB_RAW).forEach(function (u) {
		D.VOCAB_RAW[u].forEach(function (line) {
			var p = line.split("|");
			var w = { word: p[0], pos: p[1], def: p[2], syn: list(p[3]), ant: list(p[4]), sent: p[5], conf: list(p[6]), unit: +u };
			WORDS.push(w);
			BY[w.word] = w;
		});
	});
	var CLASH = {};
	D.VOCAB_CLASH.forEach(function (g) {
		g.forEach(function (a) {
			CLASH[a] = CLASH[a] || {};
			g.forEach(function (b) {
				if (a !== b) CLASH[a][b] = 1;
			});
		});
	});
	function clashes(a, b) {
		if (a === b) return true;
		if (CLASH[a] && CLASH[a][b]) return true;
		var A = BY[a];
		var B = BY[b];
		if (!A || !B) return false;
		// share a synonym, or one's synonym is the other's antonym
		function inter(x, y) {
			return x.some(function (v) {
				return y.indexOf(v) >= 0;
			});
		}
		return inter(A.syn, B.syn) || inter(A.syn, B.ant) || inter(A.ant, B.syn) || inter(A.ant, B.ant);
	}
	function defOf(word) {
		if (BY[word]) return BY[word].def;
		return EXTRA[word] || "";
	}
	// Pick n words from pool that clash with neither the answer nor each other.
	function distractors(answer, pool, n, filter) {
		var out = [];
		var cands = shuffle(pool);
		for (var i = 0; i < cands.length && out.length < n; i++) {
			var c = cands[i];
			if (filter && !filter(c)) continue;
			if (clashes(answer.word, c.word)) continue;
			if (
				out.some(function (o) {
					return clashes(o.word, c.word);
				})
			)
				continue;
			out.push(c);
		}
		return out;
	}
	function samePos(a, b) {
		return a.pos === b.pos;
	}
	function line(word, text, good) {
		return '<li class="' + (good ? "ok" : "") + '"><b>' + esc(word) + "</b>: " + esc(text) + "</li>";
	}
	function build(prompt, correct, wrongs, explainLines, kind, key) {
		var opts = shuffle([correct].concat(wrongs));
		return { kind: kind, key: key, prompt: prompt, options: opts, answer: correct, explain: "<ul>" + explainLines.join("") + "</ul>" };
	}

	function vocabFill(w) {
		var wrong = w.conf.slice(0, 3);
		var ex = [line(w.word, w.def + " ✓", true)].concat(
			wrong.map(function (x) {
				return line(x, defOf(x));
			})
		);
		return build(esc(w.sent).replace("___", '<span class="blank">______</span>'), w.word, wrong, ex, "Vocabulary · fill in the blank", "fill:" + w.word);
	}
	function vocabDefToWord(w, pool) {
		var ds = distractors(w, pool, 3, function (c) {
			return samePos(c, w);
		});
		if (ds.length < 3) ds = distractors(w, pool, 3);
		var ex = [line(w.word, w.def + " ✓", true)].concat(
			ds.map(function (d) {
				return line(d.word, d.def);
			})
		);
		return build(
			"Which word means “" + esc(w.def) + "”?",
			w.word,
			ds.map(function (d) {
				return d.word;
			}),
			ex,
			"Vocabulary · definition",
			"d2w:" + w.word
		);
	}
	function vocabWordToDef(w, pool) {
		var ds = distractors(w, pool, 3);
		var ex = [line(w.word, w.def + " ✓", true)].concat(
			ds.map(function (d) {
				return line(d.word, d.def + " (not " + w.word + ")");
			})
		);
		return build(
			"What does <b>" + esc(w.word) + "</b> mean?",
			w.def,
			ds.map(function (d) {
				return d.def;
			}),
			ex,
			"Vocabulary · meaning",
			"w2d:" + w.word
		);
	}
	function vocabSyn(w, pool) {
		if (!w.syn.length) return null;
		var right = pick(w.syn);
		var ds = distractors(w, pool, 3, function (c) {
			return samePos(c, w) && c.syn.length;
		});
		if (ds.length < 3) return null;
		var wrong = ds.map(function (d) {
			return pick(d.syn);
		});
		if (wrong.indexOf(right) >= 0) return null;
		var ex = ['<li class="ok"><b>' + esc(right) + "</b>: a synonym of " + esc(w.word) + " (" + esc(w.def) + ") ✓</li>"].concat(
			ds.map(function (d, i) {
				return "<li><b>" + esc(wrong[i]) + "</b>: a synonym of <i>" + esc(d.word) + "</i> (" + esc(d.def) + ")</li>";
			})
		);
		return build("Which word is closest in meaning to <b>" + esc(w.word.toUpperCase()) + "</b>?", right, wrong, ex, "Vocabulary · synonym", "syn:" + w.word);
	}
	function vocabAnt(w, pool) {
		if (!w.ant.length || !w.syn.length) return null;
		var right = pick(w.ant);
		var trap = pick(w.syn);
		var ds = distractors(w, pool, 2, function (c) {
			return samePos(c, w) && c.syn.length;
		});
		if (ds.length < 2) return null;
		var others = ds.map(function (d) {
			return pick(d.syn);
		});
		var wrong = [trap].concat(others);
		if (wrong.indexOf(right) >= 0) return null;
		var ex = [
			'<li class="ok"><b>' + esc(right) + "</b>: the opposite of " + esc(w.word) + " (" + esc(w.def) + ") ✓</li>",
			"<li><b>" + esc(trap) + "</b>: a SYNONYM of " + esc(w.word) + ", the trap answer</li>",
		].concat(
			ds.map(function (d, i) {
				return "<li><b>" + esc(others[i]) + "</b>: a synonym of <i>" + esc(d.word) + "</i> (" + esc(d.def) + ")</li>";
			})
		);
		return build("Which word is an <b>ANTONYM</b> (opposite) of <b>" + esc(w.word.toUpperCase()) + "</b>?", right, wrong, ex, "Vocabulary · antonym", "ant:" + w.word);
	}
	function vocabQuestion(units) {
		var pool = WORDS.filter(function (w) {
			return units.indexOf(w.unit) >= 0;
		});
		if (pool.length < 8) pool = WORDS;
		for (var tries = 0; tries < 20; tries++) {
			var w = pick(pool);
			var r = Math.random();
			var q =
				r < 0.4 ? vocabFill(w) : r < 0.55 ? vocabDefToWord(w, pool) : r < 0.7 ? vocabWordToDef(w, pool) : r < 0.85 ? vocabSyn(w, pool) : vocabAnt(w, pool);
			if (q) {
				q.kind += " · Unit " + w.unit;
				return q;
			}
		}
		return vocabFill(pick(pool));
	}

	// ---------- Grammar ----------
	var G = D.GR;
	var TYPES = Object.keys(D.GR_DEF);
	var TRAPS = {
		"gerund phrase": ["participial phrase", "infinitive phrase"],
		"participial phrase": ["gerund phrase", "adverb clause"],
		"infinitive phrase": ["prepositional phrase", "gerund phrase"],
		"prepositional phrase": ["adverb clause", "infinitive phrase"],
		"appositive phrase": ["participial phrase", "prepositional phrase"],
		"adverb clause": ["prepositional phrase", "participial phrase"],
	};
	function person() {
		return pick(G.people);
	}
	function mark(s) {
		return "<u><b>" + esc(s) + "</b></u>";
	}
	function idQuestion() {
		var t = pick(TYPES);
		var s, why;
		var p = person();
		if (t === "participial phrase") {
			var ph = Math.random() < 0.6 ? pick(G.partGer) : pick(G.partOnly);
			if (Math.random() < 0.6) s = mark(cap(ph)) + ", " + esc(p) + " " + esc(pick(G.mainAfterPart)) + ".";
			else s = esc(cap(p)) + ", " + mark(ph) + ", " + esc(pick(G.mainAfterPart)) + ".";
			why = "It describes “" + p + ",” so it works as an adjective.";
		} else if (t === "gerund phrase") {
			var g = pick(G.partGer);
			if (Math.random() < 0.6) {
				var gc = pick(G.gerundComp);
				s = mark(cap(g)) + " " + esc(gc) + ".";
				why = "It is the subject. Replace it with “it”: “It " + gc + ".” A noun job means gerund.";
			} else {
				s = esc(cap(p)) + " " + pick(["enjoys", "loves", "hates", "kept"]) + " " + mark(g) + ".";
				why = "It is the direct object of the verb, a noun job, so it's a gerund.";
			}
		} else if (t === "infinitive phrase") {
			var x = pick(G.inf);
			s = esc(cap(pick(G.infFrame).replace("{P}", p).replace("{X}", "\u0001"))).replace("\u0001", mark(x));
			why = "It's “to” + a base verb (" + x.split(" ").slice(0, 2).join(" ") + ").";
		} else if (t === "prepositional phrase") {
			if (Math.random() < 0.4) {
				var pr = pick(G.prepTrap)[0];
				s = mark(cap(pr)) + ", " + esc(p) + " " + esc(pick(G.mainAfterPart)) + ".";
				why = "There's no verb after “" + pr.split(" ").pop() + ",” so it's a phrase, not a clause.";
			} else {
				var y = pick(G.prep);
				s = esc(cap(pick(G.prepFrame).replace("{P}", p).replace("{X}", "\u0001"))).replace("\u0001", mark(y));
				why = "It's a preposition (" + y.split(" ")[0] + ") + its object, with no verb.";
			}
		} else if (t === "appositive phrase") {
			var a = pick(G.appo);
			s = esc(cap(a[0])) + ", " + mark(a[1]) + ", " + esc(a[2]) + ".";
			why = "It sits right next to “" + a[0] + "” and renames it.";
		} else {
			var c = Math.random() < 0.3 ? pick(G.prepTrap)[1] : pick(G.advClause);
			var m = pick(G.advMain).replace("{P}", p);
			if (Math.random() < 0.6) s = mark(cap(c)) + ", " + esc(m) + ".";
			else s = esc(cap(m)) + " " + mark(c) + ".";
			why = "It starts with “" + c.split(" ")[0] + "” and has its own subject and verb.";
		}
		var traps = TRAPS[t].slice();
		var rest = shuffle(
			TYPES.filter(function (x) {
				return x !== t && traps.indexOf(x) < 0;
			})
		);
		var wrong = traps.concat(rest).slice(0, 3);
		var ex = ['<li class="ok"><b>' + t + "</b> ✓: " + esc(why) + "</li>"].concat(
			wrong.map(function (w) {
				return "<li><b>" + w + "</b>: " + esc(D.GR_DEF[w]) + "</li>";
			})
		);
		ex.push('<li class="def"><b>' + t + "</b> means " + esc(D.GR_DEF[t]) + "</li>");
		return build("What is the underlined part of this sentence?<br><span class=\"sent\">" + s + "</span>", t, wrong, ex, "Grammar · identify", "id:" + s);
	}

	// Comma forms: each returns {good, bads[], rule}
	function insertAfterFirstWord(s) {
		var i = s.indexOf(" ");
		return s.slice(0, i) + "," + s.slice(i);
	}
	function commaForm(kind) {
		var p = person();
		if (kind === "clause") {
			var c = pick(G.advClause);
			var m = pick(G.advMain).replace("{P}", p);
			return {
				good: cap(c) + ", " + m + ".",
				bads: [cap(c) + " " + m + ".", insertAfterFirstWord(cap(c)) + " " + m + ".", cap(c) + " " + insertAfterFirstWord(m) + "."],
				rule: "An introductory adverb clause takes a comma after it.",
			};
		}
		if (kind === "appo") {
			var a = pick(G.appo);
			var n = cap(a[0]);
			return {
				good: n + ", " + a[1] + ", " + a[2] + ".",
				bads: [n + " " + a[1] + ", " + a[2] + ".", n + ", " + a[1] + " " + a[2] + ".", n + " " + a[1] + " " + a[2] + "."],
				rule: "A nonessential appositive needs a comma on BOTH sides.",
			};
		}
		if (kind === "gerund") {
			var g = cap(pick(G.partGer));
			var comp = pick(G.gerundComp);
			return {
				good: g + " " + comp + ".",
				bads: [g + ", " + comp + ".", insertAfterFirstWord(g) + " " + comp + ".", g + " " + insertAfterFirstWord(comp) + "."],
				rule: "A gerund phrase used as the subject never gets a comma before its verb.",
			};
		}
		var ph = cap(Math.random() < 0.5 ? pick(G.partGer) : pick(G.partOnly));
		var main = p + " " + pick(G.mainAfterPart);
		return {
			good: ph + ", " + main + ".",
			bads: [ph + " " + main + ".", insertAfterFirstWord(ph) + " " + main + ".", ph + " " + insertAfterFirstWord(main) + "."],
			rule: "An introductory participial phrase takes a comma after it.",
		};
	}
	function commaQuestion() {
		var kinds = ["clause", "appo", "gerund", "part"];
		if (Math.random() < 0.55) {
			var f = commaForm(pick(kinds));
			var ex = ['<li class="ok"><b>' + esc(f.good) + "</b> ✓: " + esc(f.rule) + "</li>"].concat(
				f.bads.map(function (b) {
					return "<li><b>" + esc(b) + "</b>: comma missing or in the wrong place</li>";
				})
			);
			return build("Which sentence is punctuated correctly?", f.good, f.bads, ex, "Grammar · commas", "c1:" + f.good);
		}
		// Which one has an error? One broken sentence among three correct ones of different kinds.
		var ks = shuffle(kinds);
		var forms = ks.map(commaForm);
		var bad = pick(forms[0].bads);
		var goods = forms.slice(1).map(function (f) {
			return f.good;
		});
		var ex2 = ['<li class="ok"><b>' + esc(bad) + "</b> ✓ has the error. Rule: " + esc(forms[0].rule) + "</li>"].concat(
			forms.slice(1).map(function (f) {
				return "<li><b>" + esc(f.good) + "</b>: correct. " + esc(f.rule) + "</li>";
			})
		);
		return build("Which sentence has a comma error?", bad, goods, ex2, "Grammar · commas", "c2:" + bad);
	}
	function grammarQuestion() {
		return Math.random() < 0.65 ? idQuestion() : commaQuestion();
	}

	// ---------- The Awakening ----------
	var deck = [];
	function awakeningQuestion() {
		if (!deck.length) deck = shuffle(D.AW_QUESTIONS.map((_, i) => i));
		var q = D.AW_QUESTIONS[deck.pop()];
		var ex = ['<li class="ok"><b>' + esc(q[1]) + "</b> ✓</li>", "<li>" + esc(q[5]) + "</li>"];
		return build(esc(q[0]), q[1], [q[2], q[3], q[4]], ex, q[0].indexOf("Quote ID") === 0 ? "The Awakening · quote ID" : "The Awakening · symbolism & meaning", "aw:" + q[0]);
	}

	// ---------- Mixed (weighted like the exam: 43 lit, 32 vocab, 25 grammar) ----------
	var recent = [];
	function next(mode, units) {
		for (var t = 0; t < 25; t++) {
			var m = mode;
			if (m === "mixed") {
				var r = Math.random() * 100;
				m = r < 43 ? "awakening" : r < 75 ? "vocab" : "grammar";
			}
			var q = m === "vocab" ? vocabQuestion(units) : m === "grammar" ? grammarQuestion() : awakeningQuestion();
			if (m === "awakening" || recent.indexOf(q.key) < 0) {
				recent.push(q.key);
				if (recent.length > 40) recent.shift();
				return q;
			}
		}
		return q;
	}

	var api = { next: next, WORDS: WORDS, _vocabQuestion: vocabQuestion, _grammarQuestion: grammarQuestion, _awakeningQuestion: awakeningQuestion };
	if (typeof module !== "undefined") module.exports = api;
	else root.EnglishQuiz = api;
})(typeof window !== "undefined" ? window : this);
