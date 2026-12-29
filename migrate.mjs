import pg from "pg";
import fs from "node:fs";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local", quiet: true });
const db = new pg.Client({
	connectionString:
		process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
});
await db.connect();
try {
	await db.query("begin");
	await db.query("select pg_advisory_xact_lock(837129)");
	await db.query(
		"create table if not exists vehitra_migrations(name text primary key, applied_at timestamptz default now())",
	);
	for (const file of fs
		.readdirSync("migrations")
		.filter((f) => f.endsWith(".sql"))
		.sort()) {
		if (
			(await db.query("select 1 from vehitra_migrations where name=$1", [file]))
				.rowCount
		)
			continue;
		await db.query(fs.readFileSync("migrations/" + file, "utf8"));
		await db.query("insert into vehitra_migrations values ($1)", [file]);
		console.log("Applied", file);
	}
	await db.query("commit");
	console.log("Schema current");
} finally {
	await db.end();
}
