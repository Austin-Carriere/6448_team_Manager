// Website Manager API for photos. Needs bindings: DB (D1) and IMAGES (R2).

const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const MAX_SIZE = 10 * 1024 * 1024;   // 10 MB

const json = (data, status = 200) =>
    Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

const clean = (value, max) => String(value ?? "").trim().slice(0, max);

// List all photos
export async function onRequestGet({ env }) {
    const { results } = await env.DB
        .prepare("SELECT id, file, alt, caption, gallery, sort FROM images ORDER BY gallery, sort, id")
        .all();
    return json(results);
}

// Upload a photo (multipart form: file, alt, caption, gallery)
export async function onRequestPost({ request, env }) {
    const form = await request.formData();
    const file = form.get("file");

    if (!(file instanceof File)) return json({ error: "No file attached." }, 400);
    const ext = TYPES[file.type];
    if (!ext) return json({ error: "Use a JPG, PNG, WebP, or GIF." }, 400);
    if (file.size > MAX_SIZE) return json({ error: "Each image must be under 10 MB." }, 400);

    const name = `${crypto.randomUUID()}.${ext}`;
    await env.IMAGES.put(name, file.stream(), { httpMetadata: { contentType: file.type } });

    await env.DB
        .prepare("INSERT INTO images (file, alt, caption, gallery) VALUES (?1, ?2, ?3, ?4)")
        .bind(name, clean(form.get("alt"), 300), clean(form.get("caption"), 300), clean(form.get("gallery"), 50) || "main")
        .run();

    return json({ ok: true, file: name }, 201);
}

// Edit a photo's details
export async function onRequestPut({ request, env }) {
    const body = await request.json().catch(() => null);
    if (!body || !Number.isInteger(body.id)) return json({ error: "Missing photo id." }, 400);

    const sort = Number.isInteger(body.sort) ? body.sort : 0;
    const result = await env.DB
        .prepare("UPDATE images SET alt = ?1, caption = ?2, gallery = ?3, sort = ?4 WHERE id = ?5")
        .bind(clean(body.alt, 300), clean(body.caption, 300), clean(body.gallery, 50) || "main", sort, body.id)
        .run();

    if (result.meta.changes === 0) return json({ error: "Photo not found." }, 404);
    return json({ ok: true });
}

// Delete a photo (file and row)
export async function onRequestDelete({ request, env }) {
    const body = await request.json().catch(() => null);
    const row = body && await env.DB.prepare("SELECT file FROM images WHERE id = ?1").bind(body.id).first();
    if (!row) return json({ error: "Photo not found." }, 404);

    await env.IMAGES.delete(row.file);
    await env.DB.prepare("DELETE FROM images WHERE id = ?1").bind(body.id).run();
    return json({ ok: true });
}
