const photosEl = document.getElementById("photos");
const uploadForm = document.getElementById("uploadForm");
const filesEl = document.getElementById("files");
const galleryEl = document.getElementById("gallery");
const galleryList = document.getElementById("galleryList");
const uploadBtn = document.getElementById("uploadBtn");
const toastEl = document.getElementById("toast");

const MAX_DIMENSION = 1600;
let toastTimer;

function toast(message, isError = false) {
    toastEl.textContent = message;
    toastEl.classList.toggle("error", isError);
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2800);
}

async function api(method, body) {
    const res = await fetch("/api/images", {
        method,
        headers: body instanceof FormData || !body ? undefined : { "Content-Type": "application/json" },
        body: !body ? undefined : body instanceof FormData ? body : JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong.");
    return data;
}

// Shrinks big phone photos to WebP before upload. GIFs and anything the browser can't decode go up unchanged.
async function prepare(file) {
    if (file.type === "image/gif") return file;
    try {
        const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
        const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.85));
        if (!blob) return file;
        return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
    } catch {
        return file;
    }
}

function field(labelText, control) {
    const label = document.createElement("label");
    label.append(labelText, control);
    return label;
}

function buildCard(photo) {
    const card = document.createElement("div");
    card.className = "photoCard";

    const img = document.createElement("img");
    img.src = `/images/${photo.file}`;
    img.alt = photo.alt;
    img.loading = "lazy";

    const caption = document.createElement("input");
    caption.type = "text";
    caption.value = photo.caption;
    const alt = document.createElement("input");
    alt.type = "text";
    alt.value = photo.alt;
    const gallery = document.createElement("input");
    gallery.type = "text";
    gallery.value = photo.gallery;
    const sort = document.createElement("input");
    sort.type = "number";
    sort.value = photo.sort;

    const inputs = [caption, alt, gallery, sort];
    const saved = () => [photo.caption, photo.alt, photo.gallery, String(photo.sort)];

    const actions = document.createElement("div");
    actions.className = "rowActions";
    const saveBtn = document.createElement("button");
    saveBtn.className = "primary";
    saveBtn.textContent = "Save changes";
    saveBtn.disabled = true;
    const deleteBtn = document.createElement("button");
    deleteBtn.className = "danger";
    deleteBtn.textContent = "Delete";
    actions.append(saveBtn, deleteBtn);

    function checkDirty() {
        const dirty = inputs.some((input, i) => input.value !== saved()[i]);
        saveBtn.disabled = !dirty;
        card.classList.toggle("dirty", dirty);
    }
    inputs.forEach(input => input.addEventListener("input", checkDirty));

    saveBtn.addEventListener("click", async () => {
        saveBtn.disabled = true;
        const next = {
            id: photo.id,
            caption: caption.value,
            alt: alt.value,
            gallery: gallery.value,
            sort: parseInt(sort.value, 10) || 0
        };
        try {
            await api("PUT", next);
            const reorder = (next.gallery.trim() || "main") !== photo.gallery || next.sort !== photo.sort;
            Object.assign(photo, next, { gallery: next.gallery.trim() || "main" });
            toast("Saved");
            if (reorder) await load();
            else checkDirty();
        } catch (err) {
            saveBtn.disabled = false;
            toast(err.message, true);
        }
    });

    deleteBtn.addEventListener("click", async () => {
        if (!confirm("Delete this photo? It will disappear from the website.")) return;
        try {
            await api("DELETE", { id: photo.id });
            toast("Photo deleted");
            await load();
        } catch (err) {
            toast(err.message, true);
        }
    });

    card.append(
        img,
        field("Caption", caption),
        field("Description for screen readers", alt),
        field("Gallery", gallery),
        field("Order (lowest first)", sort),
        actions
    );
    return card;
}

function render(photos) {
    photosEl.replaceChildren();
    galleryList.replaceChildren();

    if (photos.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty";
        empty.textContent = "No photos yet. Upload your first one above.";
        photosEl.append(empty);
        return;
    }

    const groups = new Map();
    for (const photo of photos) {
        if (!groups.has(photo.gallery)) groups.set(photo.gallery, []);
        groups.get(photo.gallery).push(photo);
    }

    for (const [name, items] of groups) {
        const option = document.createElement("option");
        option.value = name;
        galleryList.append(option);

        const section = document.createElement("div");
        section.className = "group";
        const heading = document.createElement("h2");
        heading.textContent = name;
        const grid = document.createElement("div");
        grid.className = "photoGrid";
        grid.append(...items.map(buildCard));
        section.append(heading, grid);
        photosEl.append(section);
    }
}

uploadForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const files = [...filesEl.files];
    const gallery = galleryEl.value.trim() || "main";
    uploadBtn.disabled = true;

    let done = 0;
    for (const file of files) {
        uploadBtn.textContent = `Uploading ${done + 1} of ${files.length}...`;
        try {
            const form = new FormData();
            form.append("file", await prepare(file));
            form.append("gallery", gallery);
            await api("POST", form);
            done++;
        } catch (err) {
            toast(`${file.name}: ${err.message}`, true);
            break;
        }
    }

    uploadBtn.disabled = false;
    uploadBtn.textContent = "Upload photos";
    if (done > 0) {
        toast(done === 1 ? "Photo uploaded" : `${done} photos uploaded`);
        filesEl.value = "";
        await load();
    }
});

async function load() {
    try {
        render(await api("GET"));
    } catch (err) {
        photosEl.replaceChildren();
        const msg = document.createElement("p");
        msg.className = "empty";
        msg.textContent = "Couldn't load the photos: " + err.message;
        photosEl.append(msg);
    }
}

load();
