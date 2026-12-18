// Website Manager API: read, add, update, and delete text rows in the `content` table.
// Requires a D1 binding named DB.

const KEY_RE = /^[A-Za-z0-9._-]{1,100}$/;
const MAX_VALUE_LENGTH = 5000;

const json = (data, status = 200) =>
    Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function readBody(request) {
    try {
        return await request.json();
    } catch {
        return null;
    }
}

function validate(body, { needValue }) {
    if (!body || typeof body.key !== "string" || !KEY_RE.test(body.key)) {
        return "Key must be 1-100 characters: letters, numbers, dots, dashes, or underscores.";
    }
    if (needValue) {
        if (typeof body.value !== "string") return "Value must be text.";
        if (body.value.length > MAX_VALUE_LENGTH) {
            return `Value must be ${MAX_VALUE_LENGTH} characters or fewer.`;
        }
    }
    return null;
}

// List every row
export async function onRequestGet({ env }) {
    const { results } = await env.DB
        .prepare("SELECT key, value, updated_at FROM content ORDER BY key")
        .all();
    return json(results);
}

// Add a new row (fails if the key already exists)
export async function onRequestPost({ request, env }) {
    const body = await readBody(request);
    const error = validate(body, { needValue: true });
    if (error) return json({ error }, 400);

    const result = await env.DB
        .prepare("INSERT INTO content (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO NOTHING")
        .bind(body.key, body.value)
        .run();

    if (result.meta.changes === 0) {
        return json({ error: `"${body.key}" already exists. Edit it from the list instead.` }, 409);
    }
    return json({ ok: true }, 201);
}

// Update an existing row
export async function onRequestPut({ request, env }) {
    const body = await readBody(request);
    const error = validate(body, { needValue: true });
    if (error) return json({ error }, 400);

    const result = await env.DB
        .prepare("UPDATE content SET value = ?1, updated_at = CURRENT_TIMESTAMP WHERE key = ?2")
        .bind(body.value, body.key)
        .run();

    if (result.meta.changes === 0) {
        return json({ error: `"${body.key}" doesn't exist.` }, 404);
    }
    return json({ ok: true });
}

// Delete a row
export async function onRequestDelete({ request, env }) {
    const body = await readBody(request);
    const error = validate(body, { needValue: false });
    if (error) return json({ error }, 400);

    const result = await env.DB
        .prepare("DELETE FROM content WHERE key = ?1")
        .bind(body.key)
        .run();

    if (result.meta.changes === 0) {
        return json({ error: `"${body.key}" doesn't exist.` }, 404);
    }
    return json({ ok: true });
}