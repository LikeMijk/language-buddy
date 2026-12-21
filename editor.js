/* Language Buddy - spreadsheet-style editor shared by word lists, sentences and grammar tables */
"use strict";

class TableEditor {
  /**
   * columns: [{key, title, required, unique, width, placeholder}]
   * load:    async () => [{key, values: {colKey: text}, info: "optional pill text", infoKind: ""}]
   * save:    async ([{key, ...values}]) => "message" (throws Error to show a problem)
   */
  constructor(container, { columns, load, save, names = ["entry", "entries"], speakColumn = null, emptyText = "" }) {
    Object.assign(this, { container, columns, load, save, names, speakColumn, emptyText });
    this.rows = [];
    this.query = "";
  }

  async start() {
    this.container.innerHTML = `
      <div class="editor-bar">
        <div class="search">${ICON.search}<input id="edSearch" placeholder="Search…" autocomplete="off"></div>
        <span class="ed-summary" id="edSummary"></span>
        <div class="spacer"></div>
        <button class="btn btn-outline btn-small" id="edUndo">${ICON.undo}Undo all</button>
        <button class="btn btn-teal btn-small" id="edSave">${ICON.check}Save changes</button>
      </div>
      <div class="ed-message" id="edMessage"></div>
      <div class="table-wrap"><table class="ed-table">
        <thead><tr>${this.columns.map((c) => `<th style="width:${c.width || "auto"}">${esc(c.title)}</th>`).join("")}<th class="act"></th></tr></thead>
        <tbody id="edBody"></tbody>
        <tfoot><tr class="add-row">${this.columns.map((c, i) => `<td><input class="cell add" data-col="${i}" placeholder="${esc(c.placeholder || "New " + c.title.toLowerCase())}"></td>`).join("")}
          <td class="act"><button class="icon-btn add-btn" id="edAdd" title="Add (Enter)">${ICON.plus}</button></td></tr></tfoot>
      </table></div>`;
    $("#edSearch").addEventListener("input", (e) => { this.query = e.target.value.trim().toLowerCase(); this.filter(); });
    $("#edSave").addEventListener("click", () => this.doSave());
    $("#edUndo").addEventListener("click", () => this.reload("All unsaved changes were undone."));
    $("#edAdd").addEventListener("click", () => this.addFromBar());
    $$(".cell.add", this.container).forEach((input, i, all) => input.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (i < all.length - 1 && !all[i + 1].value.trim()) all[i + 1].focus(); else this.addFromBar();
    }));
    const tbody = $("#edBody");
    tbody.addEventListener("input", (e) => { if (e.target.matches(".cell")) this.changed(); });
    tbody.addEventListener("keydown", (e) => this.moveKeys(e));
    tbody.addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (!button) return;
      const tr = button.closest("tr");
      const row = this.rows[Number(tr.dataset.index)];
      if (button.dataset.act === "delete") this.toggleDelete(row);
      if (button.dataset.act === "speak") speak(row.inputs[this.speakColumn].value);
    });
    onKeys((e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); this.doSave(); } });
    onLeave(async () => !this.isDirty() || (await confirmDialog("Discard unsaved changes?",
      "You have changes in this table that haven't been saved.", "Discard", true)));
    await this.reload();
  }

  async reload(message = "") {
    const data = await this.load();
    this.rows = data.map((item) => ({ key: item.key, original: this.columns.map((c) => item.values[c.key] ?? ""),
      info: item.info || "", infoKind: item.infoKind || "", deleted: false }));
    this.draw();
    this.message(message);
  }

  draw() {
    const tbody = $("#edBody");
    tbody.innerHTML = this.rows.map((row, index) => this.rowHtml(row, index)).join("") ||
      `<tr class="empty"><td colspan="${this.columns.length + 1}">${esc(this.emptyText || "Nothing here yet. Add the first one below.")}</td></tr>`;
    $$("tr[data-index]", tbody).forEach((tr) => { this.rows[Number(tr.dataset.index)].tr = tr; this.rows[Number(tr.dataset.index)].inputs = $$(".cell", tr); });
    this.filter();
    this.changed();
  }

  rowHtml(row, index) {
    const cells = this.columns.map((c, i) => `<td><input class="cell" data-col="${i}" value="${esc(row.original[i])}"></td>`).join("");
    return `<tr data-index="${index}">${cells}<td class="act">
      ${row.info ? `<span class="status ${esc(row.infoKind)}">${esc(row.info)}</span>` : ""}
      ${this.speakColumn !== null ? `<button class="mini" data-act="speak" title="Listen">${ICON.speaker}</button>` : ""}
      <button class="mini del" data-act="delete" title="Delete">${ICON.trash}</button></td></tr>`;
  }

  values(row) { return row.inputs.map((input) => input.value.trim()); }
  rowState(row) {
    if (row.deleted) return "deleted";
    if (row.key === null) return "new";
    return this.values(row).some((v, i) => v !== String(row.original[i]).trim()) ? "changed" : "same";
  }
  isDirty() { return this.rows.some((row) => this.rowState(row) !== "same"); }

  validate() {
    const problems = new Map();
    this.columns.forEach((column, i) => {
      const seen = new Map();
      this.rows.forEach((row) => {
        if (row.deleted) return;
        const value = row.inputs[i].value.trim();
        if (column.required && !value) problems.set(row.inputs[i], `${column.title} can't be empty.`);
        if (column.unique && value) {
          if (seen.has(value)) {
            problems.set(row.inputs[i], `"${value}" appears more than once.`);
            problems.set(seen.get(value), `"${value}" appears more than once.`);
          } else seen.set(value, row.inputs[i]);
        }
      });
    });
    return problems;
  }

  changed() {
    const problems = this.validate();
    const counts = { changed: 0, new: 0, deleted: 0 };
    this.rows.forEach((row) => {
      const s = this.rowState(row);
      if (s in counts) counts[s] += 1;
      row.tr.className = "r-" + s;
      row.inputs.forEach((input) => { input.disabled = row.deleted; input.classList.toggle("invalid", problems.has(input)); });
      const del = $('[data-act="delete"]', row.tr);
      del.innerHTML = row.deleted ? ICON.undo : ICON.trash;
      del.title = row.deleted ? "Restore" : "Delete";
    });
    const total = this.rows.filter((r) => !r.deleted).length;
    const parts = [plural(total, this.names[0], this.names[1])];
    if (counts.changed) parts.push(`${counts.changed} edited`);
    if (counts.new) parts.push(`${counts.new} new`);
    if (counts.deleted) parts.push(`${counts.deleted} to delete`);
    const bad = new Set([...problems.keys()].map((input) => input.closest("tr"))).size;
    if (bad) parts.push(`${bad} to fix`);
    const summary = $("#edSummary");
    summary.textContent = parts.join(" · ");
    summary.className = "ed-summary" + (bad ? " bad" : this.isDirty() ? " dirty" : "");
    $("#edSave").disabled = !this.isDirty();
    $("#edUndo").disabled = !this.isDirty();
    return problems;
  }

  filter() {
    this.rows.forEach((row) => {
      const match = !this.query || this.values(row).some((v) => v.toLowerCase().includes(this.query));
      row.tr.style.display = match ? "" : "none";
    });
  }

  toggleDelete(row) {
    if (row.key === null) { this.rows.splice(this.rows.indexOf(row), 1); row.tr.remove(); this.reindex(); }
    else row.deleted = !row.deleted;
    this.changed();
  }
  reindex() { this.rows.forEach((row, i) => (row.tr.dataset.index = i)); }

  addFromBar() {
    const inputs = $$(".cell.add", this.container);
    const values = inputs.map((input) => input.value.trim());
    if (!values.some(Boolean)) return;
    const missing = this.columns.filter((c, i) => c.required && !values[i]).map((c) => c.title);
    if (missing.length) { this.message(`Fill in ${missing.join(" and ")} first.`, "bad"); return; }
    const row = { key: null, original: values.map(() => ""), deleted: false, info: "", infoKind: "" };
    this.rows.push(row);
    const tbody = $("#edBody");
    const empty = $("tr.empty", tbody);
    if (empty) empty.remove();
    tbody.insertAdjacentHTML("beforeend", this.rowHtml(row, this.rows.length - 1));
    row.tr = tbody.lastElementChild;
    row.inputs = $$(".cell", row.tr);
    row.inputs.forEach((input, i) => (input.value = values[i]));
    row.tr.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 250, easing: "ease-out" });
    inputs.forEach((input) => (input.value = ""));
    inputs[0].focus();
    $("#edSearch").value = ""; this.query = ""; this.filter();
    const problems = this.changed();
    const issue = row.inputs.map((i) => problems.get(i)).find(Boolean);
    this.message(issue ? issue + " Fix it before saving." : "Added. Press Save changes (Ctrl+S) when you're done.", issue ? "bad" : "ok");
    row.tr.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  moveKeys(event) {
    if (!event.target.matches(".cell") || !["Enter", "ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    const visible = this.rows.filter((r) => r.tr.style.display !== "none");
    const row = this.rows[Number(event.target.closest("tr").dataset.index)];
    const col = Number(event.target.dataset.col);
    const next = visible[visible.indexOf(row) + (event.key === "ArrowUp" ? -1 : 1)];
    if (next) next.inputs[col].focus(); else if (event.key !== "ArrowUp") $$(".cell.add", this.container)[0].focus();
  }

  message(text, kind = "") { const m = $("#edMessage"); if (m) { m.textContent = text; m.className = "ed-message " + kind; } }

  async doSave() {
    const problems = this.changed();
    if (problems.size) {
      const [input, text] = problems.entries().next().value;
      $("#edSearch").value = ""; this.query = ""; this.filter();
      input.focus();
      this.message(text + " Fix the red cells, then save.", "bad");
      return false;
    }
    if (!this.isDirty()) { this.message("Nothing to save."); return true; }
    const payload = this.rows.filter((r) => !r.deleted).map((row) => {
      const item = { key: row.key };
      this.columns.forEach((c, i) => (item[c.key] = row.inputs[i].value.trim()));
      return item;
    });
    try {
      const message = await this.save(payload);
      await this.reload(message || "Saved.");
      this.message(message || "Saved.", "ok");
      toast(message || "Saved.", "ok");
      return true;
    } catch (error) {
      this.message(error.message, "bad");
      return false;
    }
  }
}

function savedMessage(result) {
  const parts = [];
  if (result.added) parts.push(`${result.added} added`);
  if (result.changed) parts.push(`${result.changed} edited`);
  if (result.deleted) parts.push(`${result.deleted} deleted`);
  return "Saved" + (parts.length ? ": " + parts.join(", ") : "") + ".";
}
