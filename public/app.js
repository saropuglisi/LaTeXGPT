import { getDocument, GlobalWorkerOptions } from "/pdf.mjs";
GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
const $ = (id) => document.getElementById(id);
const source = $("source"),
  title = $("name"),
  dialog = $("question");
const blank = String.raw`\documentclass[12pt,a4paper]{article}
\usepackage[margin=25mm]{geometry}
\usepackage{amsmath,amssymb}

\begin{document}
\thispagestyle{empty}
\null

\end{document}`;
for (const icon of document.querySelectorAll("i"))
  icon.style.setProperty("--icon", "url(/icons/" + icon.dataset.icon + ".svg)");
let doc, draft, db, pending;
let revision = 0,
  timer,
  pdf,
  previous,
  online = false,
  busy = false;
async function api(path, data = {}, binary = false) {
  const r = await fetch("/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!r.ok) throw Error(await r.text());
  return binary ? r.blob() : r.text();
}
function message(text = "") {
  const box = $("message");
  if ($("home").hidden) document.querySelector("form").prepend(box);
  else document.body.append(box);
  box.hidden = !text;
  $("message").textContent = text;
}
function ask(heading, details, action) {
  $("heading").textContent = heading;
  $("details").textContent = details;
  $("confirm").hidden = !action;
  $("confirm").textContent = action || "";
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise(
    (resolve) => (dialog.onclose = () => resolve(dialog.returnValue === "ok")),
  );
}
$("cancel").onclick = () => dialog.close();
$("confirm").onclick = () => dialog.close("ok");
async function status(login = false) {
  try {
    $("account").disabled = true;
    $("account").querySelector("b").textContent = login
      ? "Accesso in corso…"
      : "Verifica accesso…";
    online = (await api(login ? "login" : "status")) === "true";
    if (login && !online) throw Error("Accesso non completato.");
  } catch (e) {
    online = false;
    message(e.message);
  } finally {
    $("account").disabled = false;
    $("account").classList.toggle("online", online);
    $("account").querySelector("b").textContent = online
      ? "ChatGPT collegato"
      : "Collega ChatGPT";
  }
  return online;
}
async function connect() {
  if (online) return true;
  if (
    !(await ask(
      "Collega ChatGPT",
      "Accedi dal browser con il tuo piano ChatGPT tramite Codex. Le richieste usano i limiti del piano.",
      "Accedi",
    ))
  )
    return false;
  message();
  return status(true);
}
$("account").onclick = async () => {
  if (await status())
    await ask(
      "ChatGPT collegato",
      "Usi Terra 6.1 Medium con la sessione di Codex su questo Mac. Quando invii una richiesta, ChatGPT riceve le istruzioni, i messaggi recenti e il testo del PDF o il sorgente LaTeX. La compilazione avviene in locale.",
    );
  else await connect();
};
async function render(bytes, importing) {
  const task = getDocument({ data: bytes, stopAtErrors: false });
  task.onPassword = () => {
    task.destroy().catch(() => {});
  };
  try {
    const doc = await task.promise;
    if (doc.numPages > (importing ? 12 : 80))
      throw Error(
        importing
          ? "Importa al massimo 12 pagine alla volta."
          : "Anteprima limitata a 80 pagine.",
      );
    const list = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: (importing ? 1850 : 1450) / Math.max(size.width, size.height),
      });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.setAttribute("aria-label", "Pagina " + i);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport })
        .promise;
      list.push(
        importing ? canvas.toDataURL("image/jpeg", 0.92).split(",")[1] : canvas,
      );
      page.cleanup();
    }
    return list;
  } finally {
    await task.destroy();
  }
}
$("upload").onclick = () => $("file").click();
$("file").onchange = (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (file) importPDF(file);
};
$("home").ondragover = (e) => {
  e.preventDefault();
  $("upload").classList.add("drag");
};
$("home").ondragleave = () => $("upload").classList.remove("drag");
$("home").ondrop = (e) => {
  e.preventDefault();
  $("upload").classList.remove("drag");
  if (e.dataTransfer.files.length) importPDF(e.dataTransfer.files[0]);
};
function icon(name) {
  const i = document.createElement("i");
  i.style.setProperty("--icon", "url(/icons/" + name + ".svg)");
  return i;
}
function element(tag, text) {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
}
function database() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("latexgpt", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("chats", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function storage(method, ...args) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      "chats",
      method.startsWith("get") ? "readonly" : "readwrite",
    );
    const req = tx.objectStore("chats")[method](...args);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
function save() {
  doc.name = title.value;
  doc.source = source.value;
  doc.updated = Date.now();
  draft = doc;
  storage("put", doc).catch(() =>
    message(
      "Archivio pieno o non disponibile. Scarica una copia prima di uscire.",
    ),
  );
}
function home() {
  revision++;
  clearTimeout(timer);
  document.body.classList.remove("editing");
  for (const id of ["workspace", "name", "exports"]) $(id).hidden = true;
  $("account").hidden = $("home").hidden = false;
  $("resume").hidden = !draft;
  $("resume").querySelector("b").textContent = draft?.name || "Senza titolo";
  message();
}
$("brand").onclick = home;
$("new").onclick = home;
$("close").onclick = () => $("library").close();
async function archive() {
  const items = (await storage("getAll")).sort((a, b) => b.updated - a.updated);
  function filter() {
    $("records").replaceChildren();
    const q = $("filter").value.toLowerCase();
    for (const item of items) {
      if (
        ![item.name, ...item.chat.map((m) => m.text)]
          .join(" ")
          .toLowerCase()
          .includes(q)
      )
        continue;
      const row = element("div", "");
      const open = element("button", item.name || "Senza titolo");
      open.append(
        element(
          "time",
          (item.file ? "PDF" : "LaTeX") +
            " · " +
            new Date(item.updated).toLocaleString("it-IT"),
        ),
      );
      open.onclick = () => {
        $("library").close();
        openEditor(item);
      };
      const remove = element("button", "");
      remove.setAttribute("aria-label", "Elimina chat " + item.name);
      remove.append(icon("trash-2"));
      remove.onclick = async () => {
        if (
          !(await ask(
            "Eliminare questa chat?",
            "Verranno rimossi anche il documento e le modifiche salvate in questo browser.",
            "Elimina",
          ))
        )
          return;
        await storage("delete", item.id);
        items.splice(items.indexOf(item), 1);
        draft = items[0];
        if (doc?.id === item.id || !$("home").hidden) home();
        filter();
      };
      row.append(open, remove);
      $("records").append(row);
    }
    if (!$("records").children.length)
      $("records").append(
        element(
          "p",
          q
            ? "Nessun risultato."
            : "Le tue chat verranno salvate qui, in questo browser.",
        ),
      );
  }
  $("filter").value = "";
  $("filter").oninput = filter;
  filter();
  $("library").showModal();
  $("filter").focus();
}
$("archive").onclick = archive;
function view(show) {
  $("workspace").classList.toggle("view", show);
  $("viewTab").setAttribute("aria-pressed", show);
  $("codeTab").setAttribute("aria-pressed", !show);
}
$("codeTab").onclick = () => view(false);
$("viewTab").onclick = () => view(true);
function mode(id) {
  for (const key of ["showPDF", "showCode", "original"])
    $(key).setAttribute("aria-pressed", key === id);
  $("pages").hidden = id === "showCode";
  source.hidden = !$("pages").hidden;
  if (!source.hidden) source.focus();
}
$("showCode").onclick = () => mode("showCode");
$("showPDF").onclick = () => {
  mode("showPDF");
  if (doc.file) display(doc.file);
};
$("original").onclick = () => {
  mode("original");
  display(doc.original);
};
function say(role, text, record = true) {
  const node = element("article", "");
  node.className = role;
  if (role !== "user") {
    const label = element("b", "Terra 6.1");
    label.prepend(icon("sparkles"));
    node.append(label);
  }
  node.append(document.createTextNode(text));
  $("thread").append(node);
  $("thread").scrollTop = $("thread").scrollHeight;
  if (record) {
    doc.chat.push({ role, text });
    save();
  }
}
function openEditor(item) {
  doc = item;
  pending = null;
  lock(false);
  previous = null;
  document.body.classList.add("editing");
  for (const id of ["workspace", "name", "exports"]) $(id).hidden = false;
  $("home").hidden = $("account").hidden = true;
  $("showCode").hidden = $("tex").hidden = !!doc.file;
  $("convert").hidden = $("original").hidden = !doc.file;
  $("undo").disabled = true;
  title.value = doc.name;
  source.value = doc.source || "";
  $("request").value = "";
  $("thread").replaceChildren();
  $("pages").replaceChildren();
  message();
  mode("showPDF");
  view(false);
  for (const m of doc.chat) say(m.role, m.text, false);
  if (!doc.chat.length)
    say(
      "assistant",
      doc.file
        ? "Il PDF è pronto. Indicami il testo da cambiare e la sostituzione. Potrai verificare ogni modifica prima di applicarla."
        : "Cosa vuoi scrivere? Posso preparare il documento in LaTeX e aggiornare il PDF qui accanto.",
      false,
    );
  if (doc.proposal) {
    review(doc.proposal);
    lock(false);
  }
  save();
  display(doc.file);
  if (!matchMedia("(max-width:760px)").matches) $("request").focus();
}
const newDoc = (props) =>
  openEditor({ id: crypto.randomUUID(), chat: [], ...props });
$("create").onclick = () => newDoc({ name: "Senza titolo", source: blank });
$("resume").onclick = () => openEditor(draft);
title.oninput = save;
function lock(value, label = "") {
  busy = value;
  for (const id of [
    "brand",
    "archive",
    "new",
    "resume",
    "create",
    "upload",
    "send",
    "account",
    "convert",
    "showPDF",
    "original",
  ])
    $(id).disabled = value;
  $("convert").disabled = value || !!pending;
  $("undo").disabled = value || previous === null || !!pending;
  source.readOnly = $("request").readOnly = value || !!pending;
  $("send").disabled = value || !!pending;
  $("working").textContent = label;
  $("working").hidden = !value;
  $("preview").classList.toggle("busy", value);
}
async function display(file, updated = false, delay = 0) {
  const id = ++revision;
  clearTimeout(timer);
  $("pdf").disabled = true;
  $("state").textContent = file ? "Lettura…" : "Compilazione…";
  if (delay)
    await new Promise((resolve) => (timer = setTimeout(resolve, delay)));
  if (id !== revision) return;
  try {
    const blob = file || (await api("compile", { source: source.value }, true));
    if (id !== revision) return;
    const pages = await render(await blob.arrayBuffer(), false);
    if (id !== revision) return;
    pdf = blob;
    $("pages").classList.toggle("updated", updated);
    $("pages").replaceChildren(...pages);
    $("pdf").disabled = false;
    $("state").textContent =
      pages.length === 1 ? "1 pagina" : pages.length + " pagine";
  } catch (e) {
    if (id !== revision) return;
    $("state").textContent = "Errore";
    message(e.message);
  }
}
source.oninput = () => {
  message();
  previous = null;
  $("undo").disabled = true;
  save();
  display(null, false, 500);
};
async function importPDF(file) {
  if (busy) return;
  if (!/\.pdf$/i.test(file.name) || file.size > 25e6)
    return message("Scegli un PDF fino a 25 MB.");
  lock(true);
  message("Lettura PDF…");
  try {
    const task = getDocument({ data: await file.arrayBuffer() });
    task.onPassword = () => task.destroy().catch(() => {});
    try {
      const input = await task.promise;
      if (input.numPages > 80) throw Error("Massimo 80 pagine.");
    } finally {
      await task.destroy();
    }
    newDoc({ file, original: file, name: file.name.slice(0, -4) });
  } catch (e) {
    message(
      e.message.includes("80")
        ? e.message
        : "Scegli un PDF valido senza password.",
    );
  } finally {
    lock(false);
  }
}
$("convert").onclick = async () => {
  if (
    !(await connect()) ||
    !(await ask(
      "Creare una copia LaTeX?",
      "Invieremo le immagini delle pagine a ChatGPT (massimo 12). La copia può cambiare impaginazione e sostituire le immagini con segnaposto. Il PDF rimane in archivio.",
      "Crea copia",
    ))
  )
    return;
  lock(true, "Trascrivo le pagine…");
  try {
    const pages = await render(await doc.file.arrayBuffer(), true);
    newDoc({ name: doc.name + " · LaTeX", source: await api("ai", { pages }) });
  } catch (e) {
    message(e.message);
  } finally {
    lock(false);
  }
};
function base64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
function patchText(text, changes) {
  const ranges = changes
    .map(({ old, new: value }) => {
      const start = text.indexOf(old);
      if (start < 0 || start !== text.lastIndexOf(old))
        throw Error("Testo ambiguo. Specifica meglio la parte da cambiare.");
      return { start, end: start + old.length, value };
    })
    .sort((a, b) => b.start - a.start);
  let limit = text.length;
  for (const r of ranges) {
    if (r.end > limit)
      throw Error("Modifiche sovrapposte. Selezionane una alla volta.");
    text = text.slice(0, r.start) + r.value + text.slice(r.end);
    limit = r.start;
  }
  return text;
}
function review(changes) {
  pending = changes;
  doc.proposal = changes;
  save();
  const box = element("div", "");
  box.id = "proposal";
  const checks = changes.map((c) => {
    const row = element("label", "");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = true;
    const diff = element("span", "");
    diff.append(
      element("small", doc.file ? "Pagina " + c.id.split(".")[0] : "LaTeX"),
      element("del", c.old),
      element("ins", c.new || "(Elimina)"),
    );
    row.append(input, diff);
    box.append(row);
    return input;
  });
  const actions = element("div", "");
  const apply = element("button", "Applica");
  apply.className = "primary";
  const cancel = element("button", "Scarta");
  function finish() {
    pending = null;
    delete doc.proposal;
    box.remove();
    message();
    lock(false);
  }
  cancel.onclick = () => {
    finish();
    say("assistant", "Proposta scartata. Documento invariato.");
  };
  apply.onclick = async () => {
    const selected = changes.filter((_, i) => checks[i].checked);
    if (!selected.length) return message("Seleziona almeno una modifica.");
    lock(true, "Applico e verifico le modifiche…");
    apply.disabled = cancel.disabled = true;
    try {
      const before = doc.file || source.value;
      if (doc.file) {
        doc.file = await api(
          "patch",
          { file: await base64(doc.file), changes: selected },
          true,
        );
      } else {
        const next = patchText(source.value, selected);
        await api("compile", { source: next }, true);
        source.value = next;
      }
      previous = before;
      finish();
      say(
        "assistant",
        "Modifiche applicate (" +
          selected.length +
          ").\n" +
          selected
            .map(
              (c) =>
                (doc.file ? "Pag. " + c.id.split(".")[0] + " · " : "") +
                c.old.slice(0, 90) +
                " → " +
                (c.new.slice(0, 90) || "Eliminato"),
            )
            .join("\n"),
      );
      mode("showPDF");
      view(true);
      const current = doc;
      await display(doc.file, true);
      if (current === doc && doc.file) {
        const page =
          $("pages").children[Number(selected[0].id.split(".")[0]) - 1];
        if (page)
          $("pages").scrollTop = page.offsetTop - $("pages").offsetTop - 24;
      }
    } catch (e) {
      message(e.message);
    } finally {
      apply.disabled = cancel.disabled = false;
      lock(false);
    }
  };
  actions.append(apply, cancel);
  box.append(actions);
  $("thread").append(box);
  $("thread").scrollTop = $("thread").scrollHeight;
}
$("undo").onclick = () => {
  if (previous === null) return;
  if (doc.file) doc.file = previous;
  else source.value = previous;
  previous = null;
  lock(false);
  say("assistant", "Ho annullato l’ultima modifica.");
  mode("showPDF");
  display(doc.file, true);
};
$("request").onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("send").click();
  }
};
document.querySelector("form").onsubmit = async (e) => {
  e.preventDefault();
  const prompt = $("request").value.trim();
  if (!prompt || busy || pending || !(await connect())) return;
  lock(true, "Terra sta preparando la modifica…");
  message();
  const history = doc.chat.slice(-6);
  say("user", prompt);
  $("request").value = "";
  view(false);
  try {
    const data = doc.file
      ? { file: await base64(doc.file) }
      : { source: source.value };
    const answer = JSON.parse(await api("ai", { ...data, prompt, history }));
    say("assistant", answer.message);
    if (answer.changes.length) review(answer.changes);
  } catch (e) {
    message(e.message);
    $("request").value = prompt;
  } finally {
    lock(false);
  }
};
function download(blob, extension) {
  const a = document.createElement("a");
  a.download = (title.value.trim() || "Documento") + extension;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
$("tex").onclick = () =>
  download(new Blob([source.value], { type: "text/plain" }), ".tex");
$("pdf").onclick = () => download(pdf, ".pdf");
try {
  db = await database();
  const legacy = localStorage.getItem("draft");
  if (legacy) {
    await storage("put", {
      ...JSON.parse(legacy),
      id: "legacy",
      chat: [],
      updated: Date.now(),
    });
    localStorage.removeItem("draft");
  }
  draft = (await storage("getAll")).sort((a, b) => b.updated - a.updated)[0];
  home();
} catch {
  message("Archivio locale non disponibile.");
}
status();
