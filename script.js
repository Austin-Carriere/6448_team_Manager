const entriesEl = document.getElementById("entries");
const searchEl = document.getElementById("search");
const addForm = document.getElementById("addForm");
const newKeyEl = document.getElementById("newKey");
const newValueEl = document.getElementById("newValue");
const toastEl = document.getElementById("toast");

let toastTimer;

function toast(message, isError = false) {
    toastEl.textContent = message;
    toastEl.classList.toggle("error", isError);
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2800);
}

async function api(method, body) {
    const res = await fetch("./functions/api/content", {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong.");
    return data;
}

function formatStamp(stamp) {
    if (!stamp) return "";
    // D1 stores UTC as "YYYY-MM-DD HH:MM:SS"
    const date = new Date(stamp.replace(" ", "T") + "Z");
    return "Saved " + date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function groupOf(key) {
    return key.includes(".") ? key.split(".")[0] : "other";
}

function buildRow(item) {
    const row = document.createElement("div");
    row.className = "row";
    row.dataset.key = item.key;

    const top = document.createElement("div");
    top.className = "rowTop";
    const keyEl = document.createElement("span");
    keyEl.className = "key";
    keyEl.textContent = item.key;
    const stamp = document.createElement("span");
    stamp.className = "stamp";
    stamp.textContent = formatStamp(item.updated_at);
    top.append(keyEl, stamp);

    const textarea = document.createElement("textarea");
    textarea.value = item.value;
    textarea.setAttribute("aria-label", "Text for " + item.key);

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

    let saved = item.value;

    function autosize() {
        textarea.style.height = "auto";
        textarea.style.height = textarea.scrollHeight + 2 + "px";
    }

    textarea.addEventListener("input", () => {
        const dirty = textarea.value !== saved;
        saveBtn.disabled = !dirty;
        row.classList.toggle("dirty", dirty);
        autosize();
    });

    saveBtn.addEventListener("click", async () => {
        saveBtn.disabled = true;
        try {
            await api("PUT", { key: item.key, value: textarea.value });
            saved = textarea.value;
            row.classList.remove("dirty");
            stamp.textContent = "Saved just now";
            toast("Saved " + item.key);
        } catch (err) {
            saveBtn.disabled = false;
            toast(err.message, true);
        }
    });

    deleteBtn.addEventListener("click", async () => {
        if (!confirm(`Delete "${item.key}"? The website will fall back to its built-in text.`)) return;
        try {
            await api("DELETE", { key: item.key });
            row.remove();
            toast("Deleted " + item.key);
            hideEmptyGroups();
        } catch (err) {
            toast(err.message, true);
        }
    });

    row.append(top, textarea, actions);
    requestAnimationFrame(autosize);
    return row;
}

function render(items) {
    entriesEl.replaceChildren();

    if (items.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty";
        empty.textContent = "No text saved yet. Add your first entry above.";
        entriesEl.append(empty);
        return;
    }

    const groups = new Map();
    for (const item of items) {
        const name = groupOf(item.key);
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(item);
    }

    for (const [name, groupItems] of groups) {
        const section = document.createElement("div");
        section.className = "group";
        const heading = document.createElement("h2");
        heading.textContent = name;
        section.append(heading);
        for (const item of groupItems) section.append(buildRow(item));
        entriesEl.append(section);
    }
}

function hideEmptyGroups() {
    for (const group of entriesEl.querySelectorAll(".group")) {
        group.hidden = group.querySelectorAll(".row:not([hidden])").length === 0;
    }
}

// Filter by hiding rows, so unsaved edits are never lost
searchEl.addEventListener("input", () => {
    const query = searchEl.value.trim().toLowerCase();
    for (const row of entriesEl.querySelectorAll(".row")) {
        const text = row.querySelector("textarea").value.toLowerCase();
        row.hidden = query !== "" && !row.dataset.key.toLowerCase().includes(query) && !text.includes(query);
    }
    hideEmptyGroups();
});

addForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const key = newKeyEl.value.trim();
    try {
        await api("POST", { key, value: newValueEl.value });
        newKeyEl.value = "";
        newValueEl.value = "";
        toast("Added " + key);
        await load();
    } catch (err) {
        toast(err.message, true);
    }
});

async function load() {
    try {
        render(await api("GET"));
    } catch (err) {
        entriesEl.replaceChildren();
        const msg = document.createElement("p");
        msg.className = "empty";
        msg.textContent = "Couldn't load the saved text: " + err.message;
        entriesEl.append(msg);
    }
}

load();