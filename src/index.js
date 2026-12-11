import { createServer } from "node:http";
import { fileURLToPath } from "url";
import { hostname } from "node:os";
import { server as wisp, logging } from "@mercuryworkshop/wisp-js/server";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";

import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { libcurlPath } from "@mercuryworkshop/libcurl-transport";
import epoxyPkg from "@mercuryworkshop/epoxy-transport";
const epoxyPath =
	(epoxyPkg && epoxyPkg.epoxyPath) ||
	fileURLToPath(new URL("../node_modules/@mercuryworkshop/epoxy-transport/dist/", import.meta.url));
import { baremuxPath } from "@mercuryworkshop/bare-mux/node";

const publicPath = fileURLToPath(new URL("../public/", import.meta.url));

// Wisp Configuration: Refer to the documentation at https://www.npmjs.com/package/@mercuryworkshop/wisp-js

logging.set_level(logging.NONE);

// Ad networks and trackers (matches the domain and any subdomain of it).
const AD_HOSTS = /(^|\.)(doubleclick\.net|googlesyndication\.com|googletagservices\.com|googleadservices\.com|adservice\.google\.com|adtrafficquality\.google|pagead2\.googlesyndication\.com|amazon-adsystem\.com|criteo\.com|criteo\.net|rubiconproject\.com|pubmatic\.com|openx\.net|adnxs\.com|3lift\.com|gumgum\.com|seedtag\.com|smartadserver\.com|indexww\.com|casalemedia\.com|media\.net|richaudience\.com|btloader\.com|intergient\.com|playwire\.com|sharethrough\.com|teads\.tv|taboola\.com|outbrain\.com|moatads\.com|adsrvr\.org|yieldmo\.com|lijit\.com|sovrn\.com|33across\.com|id5-sync\.com|liadm\.com|scorecardresearch\.com|quantserve\.com|quantcount\.com|adform\.net|onetag-sys\.com|sonobi\.com|bidswitch\.net|rlcdn\.com|crwdcntrl\.net|demdex\.net|everesttech\.net|mathtag\.com|contextweb\.com|districtm\.io|emxdgt\.com|kargo\.com|minutemedia-prebid\.com|undertone\.com|unrulymedia\.com|yieldlab\.net|zemanta\.com|adsafeprotected\.com|doubleverify\.com|confiant-integrations\.net)$/i;
Object.assign(wisp.options, {
	allow_udp_streams: false,
	// Ad and tracker servers are blocked. Pages like Minellion load 30+ ad frames,
	// and running all of them through the proxy can crash the tab on slow computers.
	hostname_blacklist: [/example\.com/, AD_HOSTS],
	dns_servers: ["1.1.1.3", "1.0.0.3"],
});

const fastify = Fastify({
	serverFactory: (handler) => {
		return createServer()
			.on("request", (req, res) => {
				res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
				res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
				handler(req, res);
			})
			.on("upgrade", (req, socket, head) => {
				if (req.url.endsWith("/wisp/")) wisp.routeRequest(req, socket, head);
				else socket.end();
			});
	},
});

fastify.register(fastifyStatic, {
	root: publicPath,
	decorateReply: true,
});

fastify.register(fastifyStatic, {
	root: scramjetPath,
	prefix: "/scram/",
	decorateReply: false,
});

fastify.register(fastifyStatic, {
	root: libcurlPath,
	prefix: "/libcurl/",
	decorateReply: false,
});

fastify.register(fastifyStatic, {
	root: epoxyPath,
	prefix: "/epoxy/",
	decorateReply: false,
});

fastify.register(fastifyStatic, {
	root: baremuxPath,
	prefix: "/baremux/",
	decorateReply: false,
});

fastify.setNotFoundHandler((res, reply) => {
	return reply.code(404).type("text/html").sendFile("404.html");
});

fastify.server.on("listening", () => {
	const address = fastify.server.address();

	// by default we are listening on 0.0.0.0 (every interface)
	// we just need to list a few
	console.log("Listening on:");
	console.log(`\thttp://localhost:${address.port}`);
	console.log(`\thttp://${hostname()}:${address.port}`);
	console.log(
		`\thttp://${
			address.family === "IPv6" ? `[${address.address}]` : address.address
		}:${address.port}`
	);
});

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

function shutdown() {
	console.log("SIGTERM signal received: closing HTTP server");
	fastify.close();
	process.exit(0);
}

let port = parseInt(process.env.PORT || "");

if (isNaN(port)) port = 8080;

fastify.listen({
	port: port,
	host: "0.0.0.0",
});
