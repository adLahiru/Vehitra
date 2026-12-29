import { db } from "../../../lib/db";
import { sql } from "drizzle-orm";
export async function GET() {
	try {
		await db.execute(sql`select 1 from vehicles limit 1`);
		return Response.json({ postgres: "ok" });
	} catch {
		return Response.json({ postgres: "unavailable" }, { status: 503 });
	}
}
