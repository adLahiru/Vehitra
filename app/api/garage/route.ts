import { auth } from "../../../lib/auth";
import { load, save } from "../../../lib/db";
import { command, GarageError } from "../../../lib/model";
const reply = (data: unknown, status = 200) =>
	Response.json(data, {
		status,
		headers: { "Cache-Control": "private, no-store" },
	});
export async function GET(request: Request) {
	try {
		const { data, error } = await auth.getSession();
		if (error) return reply({ error: "Session unavailable" }, 503);
		if (!data?.user) return reply({ error: "Please sign in" }, 401);
		const user = data.user;
		if (!user.emailVerified)
			return reply({ error: "Verify your email first" }, 403);
		if (request.method === "POST") {
			if (
				!request.headers.get("content-type")?.startsWith("application/json") ||
				request.headers.get("sec-fetch-site") === "cross-site"
			)
				return reply({ error: "Invalid request" }, 403);
			const body = await request.json();
			if (body.actor !== user.id)
				return reply({ error: "Account changed. Reload to continue." }, 403);
			const parsed = command.safeParse(body);
			if (!parsed.success)
				return reply({ error: parsed.error.issues[0].message }, 400);
			try {
				await save(user, parsed.data);
			} catch (e) {
				if (e instanceof GarageError) return reply({ error: e.message }, 409);
				const code = (e as { cause?: { code: string } }).cause?.code;
				if (code === "23505")
					return reply(
						{
							error: "That registration, invitation or record already exists.",
						},
						409,
					);
				throw e;
			}
		}
		return reply(
			await load({ id: user.id, name: user.name, email: user.email }),
		);
	} catch {
		return reply({ error: "Service unavailable. Please retry." }, 503);
	}
}
export const POST = GET;
