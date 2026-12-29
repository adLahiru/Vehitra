// CI has no Neon credentials. Only emulate the signed-out session lookup.
import { createServer } from "node:http";

createServer((request, response) => {
	const { pathname } = new URL(request.url, "http://127.0.0.1");
	if (request.method !== "GET" || pathname !== "/neondb/auth/get-session") {
		response.writeHead(404).end();
		return;
	}
	response.writeHead(200, { "Content-Type": "application/json" });
	response.end("null");
}).listen(3028, "127.0.0.1");
