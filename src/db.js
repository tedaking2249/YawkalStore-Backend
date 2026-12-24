import pg from "pg";
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
pool.on("error", e => console.error("Database:", e.message));
export const q = async (text, values) => (await pool.query(text, values)).rows;