(function () {
  "use strict";

  let xmlFiles = [];
  let pngFiles = [];
  let outputFolder = null;
  let isProcessing = false;
  let cancelRequested = false;
  let lastErrorMap = new Map();
  const division = 2;

  const pngMetaCache = new Map();
  const xmlMetaCache = new Map();

  const xmlListContainer = document.getElementById("xmlListContainer");
  const pngListContainer = document.getElementById("pngListContainer");
  const outputFolderLabel = document.getElementById("outputFolderLabel");
  const statusText = document.getElementById("statusText");
  const processBtn = document.getElementById("processBtn");
  const PROCESS_BTN_HTML = `<span class="material-symbols-outlined">play_arrow</span> Modify and Resize`;
  const aaCheckbox = document.getElementById("aaCheckbox");
  const clearAllBtn = document.getElementById("clearAllBtn");

  const progressWrap = document.getElementById("progressWrap");
  const progressFill = document.getElementById("progressFill");
  const progressStage = document.getElementById("progressStage");
  const progressPercent = document.getElementById("progressPercent");

  const modalBackdrop = document.getElementById("modalBackdrop");
  const modalIcon = document.getElementById("modalIcon");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  const modalActions = document.getElementById("modalActions");

  const HTML_ESCAPES = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => HTML_ESCAPES[m]);
  }

  function fileKey(f) {
    return `${f.name}::${f.size}::${f.lastModified}`;
  }

  let modalResolve = null;
  let lastFocusedBeforeModal = null;

  function closeModal(result) {
    modalBackdrop.classList.remove("show");
    if (
      lastFocusedBeforeModal &&
      typeof lastFocusedBeforeModal.focus === "function"
    ) {
      try {
        lastFocusedBeforeModal.focus();
      } catch (_) {}
    }
    lastFocusedBeforeModal = null;
    if (modalResolve) {
      const r = modalResolve;
      modalResolve = null;
      r(result);
    }
  }

  function showModal({
    type = "info",
    title = "Notice",
    message = "",
    buttons = [{ label: "OK", value: true, primary: true }],
  }) {
    return new Promise((resolve) => {
      modalResolve = resolve;
      lastFocusedBeforeModal = document.activeElement;

      const iconName =
        type === "error"
          ? "error"
          : type === "success"
            ? "check_circle"
            : type === "warning"
              ? "warning"
              : "info";
      modalIcon.textContent = iconName;
      modalIcon.parentElement.className = "modal-header " + type;
      modalBackdrop
        .querySelector(".modal")
        ?.setAttribute(
          "role",
          type === "error" || type === "warning" ? "alertdialog" : "dialog",
        );
      modalTitle.textContent = title;
      modalBody.textContent = message;

      modalActions.innerHTML = "";
      buttons.forEach((b) => {
        const btn = document.createElement("button");
        btn.className = b.primary
          ? "m3-btn"
          : b.danger
            ? "m3-btn m3-btn-danger"
            : "m3-btn m3-btn-outlined";
        btn.textContent = b.label;
        btn.addEventListener("click", () => closeModal(b.value));
        modalActions.appendChild(btn);
      });

      modalBackdrop.classList.add("show");

      const first = modalActions.querySelector(".m3-btn");
      if (first) setTimeout(() => first.focus(), 60);
    });
  }

  const showAlert = (message, opts = {}) =>
    showModal({
      type: opts.type || "info",
      title: opts.title || "Notice",
      message,
      buttons: [{ label: opts.okLabel || "OK", value: true, primary: true }],
    });

  const showConfirm = (message, opts = {}) =>
    showModal({
      type: opts.type || "warning",
      title: opts.title || "Confirm",
      message,
      buttons: [
        { label: opts.cancelLabel || "Cancel", value: false },
        { label: opts.okLabel || "Confirm", value: true, primary: true },
      ],
    });

  function showPromptModal({ title, message, defaultValue = "" }) {
    return new Promise((resolve) => {
      lastFocusedBeforeModal = document.activeElement;

      modalIcon.textContent = "edit";
      modalIcon.parentElement.className = "modal-header info";
      modalTitle.textContent = title;
      modalBody.textContent = message;

      modalActions.innerHTML = "";
      const input = document.createElement("input");
      input.type = "text";
      input.className = "m3-text-input";
      input.value = defaultValue;
      input.style.cssText =
        "flex:1;min-width:0;background:rgba(13,17,45,.6);border:1px solid #2c3e6b;border-radius:8px;padding:8px 12px;color:#e0e0e0;font-family:inherit;font-size:14px;";
      modalBody.appendChild(document.createElement("div")).appendChild(input);
      modalBackdrop.querySelector(".modal")?.setAttribute("role", "dialog");

      const cancelBtn = document.createElement("button");
      cancelBtn.className = "m3-btn m3-btn-outlined";
      cancelBtn.textContent = "Cancel";
      cancelBtn.addEventListener("click", () => closeModal(null));

      const okBtn = document.createElement("button");
      okBtn.className = "m3-btn";
      okBtn.textContent = "Set";
      okBtn.addEventListener("click", () => closeModal(input.value));

      modalActions.appendChild(cancelBtn);
      modalActions.appendChild(okBtn);

      modalResolve = resolve;
      modalBackdrop.classList.add("show");
      setTimeout(() => {
        input.focus();
        input.select();
      }, 60);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") closeModal(input.value);
      });
    });
  }
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeModal(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modalBackdrop.classList.contains("show")) {
      closeModal(false);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (!modalBackdrop.classList.contains("show")) return;
    if (e.key !== "Tab") return;
    const focusables = modalBackdrop.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  function showProgress(show) {
    progressWrap.classList.toggle("show", !!show);
    if (!show) {
      progressFill.style.width = "0%";
      progressPercent.textContent = "0%";
      progressStage.textContent = "Preparing…";
    }
  }

  function setProgress(fraction, stage) {
    const pct = Math.max(0, Math.min(1, fraction)) * 100;
    progressFill.style.width = pct.toFixed(1) + "%";
    progressPercent.textContent = Math.round(pct) + "%";
    if (stage) progressStage.textContent = stage;
  }

  async function mapLimit(items, limit, worker) {
    const results = new Array(items.length);
    let next = 0;
    async function run() {
      while (next < items.length) {
        const i = next++;
        try {
          results[i] = { ok: true, value: await worker(items[i], i) };
        } catch (e) {
          results[i] = { ok: false, error: e };
        }
      }
    }
    const runners = Array.from({ length: Math.min(limit, items.length) }, run);
    await Promise.all(runners);
    return results;
  }

  const pngThumbUrls = new Set();

  async function generatePngMeta(entry) {
    const key = fileKey(entry.file);
    if (pngMetaCache.has(key)) return pngMetaCache.get(key);

    try {
      const buffer = await entry.file.arrayBuffer();
      const bitmap = await createImageBitmap(
        new Blob([buffer], { type: "image/png" }),
      );

      const THUMB = 56;
      const scale = Math.min(THUMB / bitmap.width, THUMB / bitmap.height, 1);
      const tw = Math.max(1, Math.round(bitmap.width * scale));
      const th = Math.max(1, Math.round(bitmap.height * scale));

      const c = document.createElement("canvas");
      c.width = tw;
      c.height = th;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bitmap, 0, 0, tw, th);

      const blob = await new Promise((r) => c.toBlob(r, "image/png"));
      const thumbUrl = blob ? URL.createObjectURL(blob) : null;
      if (thumbUrl) pngThumbUrls.add(thumbUrl);

      const meta = {
        thumbUrl,
        width: bitmap.width,
        height: bitmap.height,
      };
      bitmap.close?.();
      pngMetaCache.set(key, meta);
      return meta;
    } catch (e) {
      console.warn("PNG meta failed:", entry.name, e);
      return { thumbUrl: null, width: 0, height: 0 };
    }
  }

  async function generateXmlMeta(entry) {
    const key = fileKey(entry.file);
    if (xmlMetaCache.has(key)) return xmlMetaCache.get(key);

    try {
      const text = await entry.file.text();
      const doc = new DOMParser().parseFromString(text, "text/xml");
      if (doc.querySelector("parsererror")) throw new Error("bad xml");

      const root = doc.querySelector("TextureAtlas");
      let texW = root?.getAttribute("width")
        ? parseInt(root.getAttribute("width"), 10)
        : 0;
      let texH = root?.getAttribute("height")
        ? parseInt(root.getAttribute("height"), 10)
        : 0;

      const subTextures = doc.getElementsByTagName("SubTexture");

      if (!texW || !texH) {
        let maxX = 0,
          maxY = 0;
        for (let i = 0; i < subTextures.length; i++) {
          const el = subTextures[i];
          const x = parseFloat(el.getAttribute("x")) || 0;
          const y = parseFloat(el.getAttribute("y")) || 0;
          const w = parseFloat(el.getAttribute("width")) || 0;
          const h = parseFloat(el.getAttribute("height")) || 0;
          maxX = Math.max(maxX, x + w);
          maxY = Math.max(maxY, y + h);
        }
        texW = Math.round(maxX);
        texH = Math.round(maxY);
      }

      const meta = { texW, texH, count: subTextures.length };
      xmlMetaCache.set(key, meta);
      return meta;
    } catch (e) {
      console.warn("XML meta failed:", entry.name, e);
      return { texW: 0, texH: 0, count: 0 };
    }
  }

  function refreshXmlMeta(entries) {
    Promise.all(entries.map(generateXmlMeta)).then(scheduleRender);
  }
  function refreshPngMeta(entries) {
    Promise.all(entries.map(generatePngMeta)).then(scheduleRender);
  }

  function renderLists() {
    if (xmlFiles.length === 0) {
      xmlListContainer.innerHTML = `<div class="list-empty">No XML loaded</div>`;
    } else {
      xmlListContainer.innerHTML = xmlFiles
        .map((f, index) => {
          const meta = xmlMetaCache.get(fileKey(f.file)) || {};
          const dim = meta.texW
            ? `<span class="dim-badge blue" title="Atlas ${meta.texW}×${meta.texH} → ${Math.max(1, Math.round(meta.texW / division))}×${Math.max(1, Math.round(meta.texH / division))}">${meta.texW}×${meta.texH}</span>`
            : "";
          const count = meta.count
            ? `<span class="dim-badge" title="${meta.count} SubTextures">${meta.count}sp</span>`
            : "";
          const err = lastErrorMap.get(fileKey(f.file));
          const errBadge = err
            ? `<span class="dim-badge red" title="${escapeHtml(err)}">!</span>`
            : "";
          return `<div class="list-item" data-index="${index}" data-type="xml"${err ? ' data-has-error="1"' : ""}>
              <span class="material-symbols-outlined">description</span>
              <span class="file-name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>
              ${errBadge}${dim}${count}
              <button class="remove-btn" data-index="${index}" data-type="xml" title="Remove file" aria-label="Remove ${escapeHtml(f.name)}">
                <span class="material-symbols-outlined">close</span>
              </button>
            </div>`;
        })
        .join("");
    }

    if (pngFiles.length === 0) {
      pngListContainer.innerHTML = `<div class="list-empty">No images loaded</div>`;
    } else {
      pngListContainer.innerHTML = pngFiles
        .map((f, index) => {
          const meta = pngMetaCache.get(fileKey(f.file)) || {};
          const thumb = meta.thumbUrl
            ? `<img class="thumb" src="${meta.thumbUrl}" alt="" loading="lazy" />`
            : `<span class="material-symbols-outlined">image</span>`;
          const dim = meta.width
            ? `<span class="dim-badge" title="${meta.width}×${meta.height} → ${Math.max(1, Math.round(meta.width / division))}×${Math.max(1, Math.round(meta.height / division))}">${meta.width}×${meta.height}</span>`
            : "";
          const err = lastErrorMap.get(fileKey(f.file));
          const errBadge = err
            ? `<span class="dim-badge red" title="${escapeHtml(err)}">!</span>`
            : "";
          return `<div class="list-item" data-index="${index}" data-type="png"${err ? ' data-has-error="1"' : ""}>
              ${thumb}
              <span class="file-name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>
              ${errBadge}${dim}
              <button class="remove-btn" data-index="${index}" data-type="png" title="Remove file" aria-label="Remove ${escapeHtml(f.name)}">
                <span class="material-symbols-outlined">close</span>
              </button>
            </div>`;
        })
        .join("");
    }

    updateClearAllButton();
    updateStatus("files");
    updateProcessButtonState();
  }

  let renderScheduled = false;

  function scheduleRender() {
    if (renderScheduled) return;
    renderScheduled = true;
    requestAnimationFrame(() => {
      renderScheduled = false;
      renderLists();
    });
  }

  function removeFile(type, index) {
    if (type === "xml") {
      const removed = xmlFiles.splice(index, 1)[0];
      if (removed) lastErrorMap.delete(fileKey(removed.file));
    } else if (type === "png") {
      const removed = pngFiles.splice(index, 1)[0];
      if (removed) {
        lastErrorMap.delete(fileKey(removed.file));
        const key = fileKey(removed.file);
        const meta = pngMetaCache.get(key);
        if (meta && meta.thumbUrl) {
          URL.revokeObjectURL(meta.thumbUrl);
          pngThumbUrls.delete(meta.thumbUrl);
        }
        pngMetaCache.delete(key);
      }
    }
    renderLists();
  }

  async function clearAllFiles() {
    if (xmlFiles.length === 0 && pngFiles.length === 0) return;

    const confirmed = await showConfirm(
      "Are you sure you want to remove all files?",
      { title: "Clear all files", okLabel: "Clear All", type: "warning" },
    );
    if (confirmed) {
      for (const url of pngThumbUrls) URL.revokeObjectURL(url);
      pngThumbUrls.clear();
      pngMetaCache.clear();
      xmlMetaCache.clear();
      xmlFiles = [];
      pngFiles = [];
      lastErrorMap = new Map();
      renderLists();
      updateStatus("info", "All files cleared");
    }
  }

  function updateClearAllButton() {
    const total = xmlFiles.length + pngFiles.length;
    if (total > 0) {
      clearAllBtn.style.display = "flex";
      clearAllBtn.innerHTML = `<span class="material-symbols-outlined">delete_forever</span> Clear All (${total})`;
    } else {
      clearAllBtn.style.display = "none";
    }
  }

  function updateStatus(type, msg) {
    if (type === "files") {
      const total = xmlFiles.length + pngFiles.length;
      if (total === 0) statusText.textContent = "Ready";
      else if (xmlFiles.length > 1 || pngFiles.length > 1) {
        statusText.textContent = `Batch: ${xmlFiles.length} XML, ${pngFiles.length} PNG`;
      } else if (xmlFiles.length === 1 && pngFiles.length === 1) {
        statusText.textContent = "Single: 1 XML, 1 PNG";
      } else {
        statusText.textContent = `Loaded ${xmlFiles.length} XML, ${pngFiles.length} PNG`;
      }
    } else {
      statusText.textContent = msg || "Ready";
    }
  }

  function updateProcessButtonState() {
    const hasFiles = xmlFiles.length + pngFiles.length > 0;
    const hasOutput = !!outputFolder;
    processBtn.disabled = !hasFiles || !hasOutput || isProcessing;
    processBtn.title = !hasFiles
      ? "Load XML/PNG files first"
      : !hasOutput
        ? "Select an output folder first"
        : "";
  }

  function mergeFiles(existing, incoming) {
    const seen = new Set(existing.map((x) => fileKey(x.file)));
    const merged = existing.slice();
    for (const f of incoming) {
      if (!seen.has(fileKey(f))) {
        merged.push({ name: f.name, file: f });
        seen.add(fileKey(f));
      }
    }
    return merged;
  }

  function handleFiles(files, type) {
    const validFiles = Array.from(files).filter((f) => {
      if (type === "xml") return f.name.toLowerCase().endsWith(".xml");
      if (type === "png") return f.name.toLowerCase().endsWith(".png");
      return false;
    });

    if (validFiles.length === 0) return false;

    let added = [];
    if (type === "xml") {
      const prev = xmlFiles.length;
      xmlFiles = mergeFiles(xmlFiles, validFiles);
      added = xmlFiles.slice(prev);
    } else if (type === "png") {
      const prev = pngFiles.length;
      pngFiles = mergeFiles(pngFiles, validFiles);
      added = pngFiles.slice(prev);
    }

    renderLists();

    if (type === "xml" && added.length) refreshXmlMeta(added);
    if (type === "png" && added.length) refreshPngMeta(added);

    return true;
  }

  function handleFolderFiles(files) {
    const xmlFound = [];
    const pngFound = [];

    for (const file of files) {
      if (file.name.toLowerCase().endsWith(".xml")) xmlFound.push(file);
      else if (file.name.toLowerCase().endsWith(".png")) pngFound.push(file);
    }

    let hasFiles = false;
    let addedXml = [];
    let addedPng = [];

    if (xmlFound.length > 0) {
      const prev = xmlFiles.length;
      xmlFiles = mergeFiles(xmlFiles, xmlFound);
      addedXml = xmlFiles.slice(prev);
      hasFiles = true;
    }
    if (pngFound.length > 0) {
      const prev = pngFiles.length;
      pngFiles = mergeFiles(pngFiles, pngFound);
      addedPng = pngFiles.slice(prev);
      hasFiles = true;
    }

    if (hasFiles) {
      renderLists();
      if (addedXml.length) refreshXmlMeta(addedXml);
      if (addedPng.length) refreshPngMeta(addedPng);
      updateStatus(
        "info",
        `Loaded ${xmlFiles.length} XML and ${pngFiles.length} PNG total`,
      );
      return true;
    }

    updateStatus("info", "No XML or PNG files found in folder");
    return false;
  }

  function setupListDelegation() {
    const handler = (e) => {
      const btn = e.target.closest(".remove-btn");
      if (!btn) return;
      e.stopPropagation();
      const index = parseInt(btn.dataset.index, 10);
      const type = btn.dataset.type;
      if (Number.isNaN(index)) return;
      removeFile(type, index);
    };
    xmlListContainer.addEventListener("click", handler);
    pngListContainer.addEventListener("click", handler);
  }

  const MAX_DEPTH = 10;
  const MAX_TOTAL_FILES = 5000;

  function readAllEntries(entries) {
    const allFiles = [];
    let fileCount = 0;
    let aborted = false;

    const processEntry = (entry, depth = 0) =>
      new Promise((resolve) => {
        if (aborted) return resolve();
        if (depth > MAX_DEPTH) {
          aborted = true;
          updateStatus(
            "info",
            `Folder too deep (>${MAX_DEPTH} levels). Aborted.`,
          );
          return resolve();
        }
        if (entry.isFile) {
          entry.file(
            (file) => {
              fileCount++;
              if (fileCount > MAX_TOTAL_FILES) {
                aborted = true;
                updateStatus(
                  "info",
                  `Too many files (>${MAX_TOTAL_FILES}). Aborted.`,
                );
                return resolve();
              }
              allFiles.push(file);
              resolve();
            },
            () => resolve(),
          );
        } else if (entry.isDirectory) {
          const reader = entry.createReader();
          const readEntries = () => {
            reader.readEntries(
              (batch) => {
                if (aborted || batch.length === 0) resolve();
                else
                  Promise.all(
                    batch.map((e) => processEntry(e, depth + 1)),
                  ).then(readEntries);
              },
              () => resolve(),
            );
          };
          readEntries();
        } else {
          resolve();
        }
      });

    return Promise.all(entries.map((e) => processEntry(e))).then(
      () => allFiles,
    );
  }

  function getEntriesFromDataTransfer(dataTransfer) {
    const entries = [];
    const items = dataTransfer.items;
    if (!items) return entries;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind !== "file") continue;
      const entry = item.webkitGetAsEntry?.() ?? null;
      if (entry) entries.push(entry);
    }
    return entries;
  }

  function hasDirectory(entries) {
    return entries.some((e) => e.isDirectory);
  }

  function setupDragAndDrop() {
    const dropZones = document.querySelectorAll(".drop-zone");

    dropZones.forEach((zone) => {
      ["dragenter", "dragover", "dragleave", "drop"].forEach((eventName) => {
        zone.addEventListener(eventName, (e) => {
          e.preventDefault();
          e.stopPropagation();
        });
      });

      ["dragenter", "dragover"].forEach((eventName) => {
        zone.addEventListener(eventName, () => {
          zone.classList.add("drag-over");
        });
      });

      ["dragleave", "drop"].forEach((eventName) => {
        zone.addEventListener(eventName, () => {
          zone.classList.remove("drag-over");
        });
      });

      zone.addEventListener("drop", (e) => {
        e.preventDefault();
        e.stopPropagation();

        const entries = getEntriesFromDataTransfer(e.dataTransfer);

        if (entries.length === 0 && e.dataTransfer.files.length > 0) {
          updateStatus(
            "info",
            "Drag and drop folder not supported here, use Load button.",
          );
          return;
        }

        if (hasDirectory(entries)) {
          readAllEntries(entries).then((allFiles) => {
            if (allFiles.length > 0) handleFolderFiles(allFiles);
          });
          return;
        }

        const type = zone.dataset.type;
        handleFiles(e.dataTransfer.files, type);
      });
    });

    document.addEventListener("dragover", (e) => {
      e.preventDefault();
    });

    document.addEventListener("drop", (e) => {
      e.preventDefault();
      if (e.target instanceof Element && e.target.closest(".drop-zone")) return;

      const entries = getEntriesFromDataTransfer(e.dataTransfer);

      if (entries.length === 0 && e.dataTransfer.files.length > 0) {
        updateStatus(
          "info",
          "Drag and drop folder not supported here, use Load button.",
        );
        return;
      }

      if (hasDirectory(entries)) {
        readAllEntries(entries).then((allFiles) => {
          if (allFiles.length > 0) handleFolderFiles(allFiles);
        });
        return;
      }

      const files = e.dataTransfer.files;
      if (files.length === 0) return;

      const xmlDropped = Array.from(files).filter((f) =>
        f.name.toLowerCase().endsWith(".xml"),
      );
      const pngDropped = Array.from(files).filter((f) =>
        f.name.toLowerCase().endsWith(".png"),
      );

      let loaded = false;
      if (xmlDropped.length > 0)
        loaded = handleFiles(xmlDropped, "xml") || loaded;
      if (pngDropped.length > 0)
        loaded = handleFiles(pngDropped, "png") || loaded;
      if (!loaded) updateStatus("info", "No valid XML or PNG files found");
    });
  }

  document.getElementById("loadXmlBtn").addEventListener("click", () => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = ".xml";
    input.onchange = (e) => {
      const files = Array.from(e.target.files);
      if (files.length === 0) return;
      handleFiles(files, "xml");
    };
    input.click();
  });

  document.getElementById("loadPngBtn").addEventListener("click", () => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = ".png";
    input.onchange = (e) => {
      const files = Array.from(e.target.files);
      if (files.length === 0) return;
      handleFiles(files, "png");
    };
    input.click();
  });

  document.getElementById("cancelBtn")?.addEventListener("click", () => {
    cancelRequested = true;
    updateStatus("info", "Cancelling… (finishing current file)");
  });

  clearAllBtn.addEventListener("click", clearAllFiles);

  document
    .getElementById("selectOutputBtn")
    .addEventListener("click", async () => {
      if (window.showDirectoryPicker) {
        try {
          const dir = await window.showDirectoryPicker();
          try {
            const perm = await dir.queryPermission({ mode: "readwrite" });
            if (perm !== "granted") {
              const granted = await dir.requestPermission({
                mode: "readwrite",
              });
              if (granted !== "granted") {
                await showAlert("Write permission denied.", { type: "error" });
                return;
              }
            }
          } catch (_) {}
          outputFolder = dir;
          outputFolderLabel.textContent = dir.name;
          updateStatus("info", `Output: ${dir.name}`);
          updateProcessButtonState();
        } catch (err) {
          if (err.name !== "AbortError") {
            await showAlert("Folder error: " + err.message, { type: "error" });
          }
        }
      } else {
        const name = await showPromptModal({
          title: "Output folder name",
          message:
            "Your browser doesn't support choosing a folder directly. Files will be downloaded instead. Enter a name to display:",
          defaultValue: "optimized_output",
        });
        if (name && name.trim()) {
          outputFolder = { name: name.trim(), _fallback: true };
          outputFolderLabel.textContent = name.trim();
          updateStatus("info", `Output: ${name.trim()} (download mode)`);
          updateProcessButtonState();
        } else {
          updateStatus("info", "Output folder not set");
        }
      }
    });

  function smartDivide(value, attr, division) {
    if (value === undefined || value === null) return value;
    const num = parseFloat(value);
    if (isNaN(num)) return value;
    let result = num / division;
    if (["x", "y", "frameX", "frameY"].includes(attr)) {
      result = Math.round(result * 2) / 2;
      return String(result);
    } else if (attr === "frameWidth" || attr === "frameHeight") {
      result = Math.max(0, Math.round(result));
      return String(result);
    } else {
      result = Math.round(result);
      result = Math.max(1, result);
      return String(Math.round(result));
    }
  }

  function processXMLText(xmlText, division) {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, "text/xml");
    const parserError = xmlDoc.querySelector("parsererror");
    if (parserError) {
      const raw = (parserError.textContent || "").trim().slice(0, 200);
      throw new Error("Invalid XML: " + raw);
    }

    const atlas = xmlDoc.querySelector("TextureAtlas");
    if (atlas && division > 1) {
      if (atlas.hasAttribute("width")) {
        atlas.setAttribute(
          "width",
          smartDivide(atlas.getAttribute("width"), "width", division),
        );
      }
      if (atlas.hasAttribute("height")) {
        atlas.setAttribute(
          "height",
          smartDivide(atlas.getAttribute("height"), "height", division),
        );
      }
    }

    const subTextures = xmlDoc.getElementsByTagName("SubTexture");
    for (let i = 0; i < subTextures.length; i++) {
      const el = subTextures[i];
      [
        "x",
        "y",
        "width",
        "height",
        "frameX",
        "frameY",
        "frameWidth",
        "frameHeight",
      ].forEach((attr) => {
        const val = el.getAttribute(attr);
        if (val !== null) {
          el.setAttribute(attr, smartDivide(val, attr, division));
        }
      });
    }

    const serializer = new XMLSerializer();
    let result = serializer.serializeToString(xmlDoc);

    result = result.replace(/^\s*<\?xml[^?]*\?>\s*/i, "");
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + result;
  }

  const MAX_CANVAS_DIM = 16384;

  async function resizePngToBlob(arrayBuffer, division, useAA) {
    const bitmap = await createImageBitmap(
      new Blob([arrayBuffer], { type: "image/png" }),
    );
    const newWidth = Math.max(1, Math.round(bitmap.width / division));
    const newHeight = Math.max(1, Math.round(bitmap.height / division));
    if (newWidth > MAX_CANVAS_DIM || newHeight > MAX_CANVAS_DIM) {
      bitmap.close?.();
      throw new Error(
        `Result ${newWidth}×${newHeight} exceeds canvas limit ${MAX_CANVAS_DIM}`,
      );
    }

    const canvas = document.createElement("canvas");
    canvas.width = newWidth;
    canvas.height = newHeight;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = useAA;
    ctx.imageSmoothingQuality = useAA ? "high" : "low";
    ctx.drawImage(bitmap, 0, 0, newWidth, newHeight);
    bitmap.close?.();

    const blob = await new Promise((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
        "image/png",
      ),
    );
    return blob;
  }

  async function createZipBlob(files) {
    return new Promise((resolve, reject) => {
      if (typeof JSZip === "undefined") {
        const script = document.createElement("script");
        script.src =
          "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
        script.integrity =
          "sha512-XMVd28F1oH/O71fzwBnV7HucLxVwtxf26XV8P4wPk26EDxuGZ91N8bsOttmnomcCD3CS5ZMRL50H0GgOHvegtg==";
        script.crossOrigin = "anonymous";
        script.onload = () => {
          createZipWithJSZip(files).then(resolve).catch(reject);
        };
        script.onerror = () => {
          reject(
            new Error(
              "Failed to load JSZip library. Please check your internet connection.",
            ),
          );
        };
        document.head.appendChild(script);
      } else {
        createZipWithJSZip(files).then(resolve).catch(reject);
      }
    });
  }

  async function createZipWithJSZip(files) {
    const zip = new JSZip();
    for (const file of files) {
      const data = file.data;
      const name = file.name;
      if (typeof data === "string") zip.file(name, data);
      else if (data instanceof Blob) zip.file(name, data);
      else if (data instanceof ArrayBuffer) zip.file(name, data);
    }
    return await zip.generateAsync({
      type: "blob",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });
  }

  async function saveZipFile(blob, fileName) {
    if (
      outputFolder &&
      typeof outputFolder === "object" &&
      "getFileHandle" in outputFolder
    ) {
      try {
        const fileHandle = await outputFolder.getFileHandle(fileName, {
          create: true,
        });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        return;
      } catch (e) {
        console.warn("FS fallback", e);
        updateStatus(
          "info",
          `Saved ${fileName} to Downloads (folder write failed)`,
        );
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function saveFile(data, fileName, mimeType) {
    const blob =
      typeof data === "string"
        ? new Blob([data], { type: mimeType })
        : data instanceof Blob
          ? data
          : new Blob([data], { type: mimeType });

    if (
      outputFolder &&
      typeof outputFolder === "object" &&
      "getFileHandle" in outputFolder
    ) {
      try {
        const fileHandle = await outputFolder.getFileHandle(fileName, {
          create: true,
        });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        return;
      } catch (e) {
        console.warn("FS fallback", e);
        updateStatus(
          "info",
          `Saved ${fileName} to Downloads (folder write failed)`,
        );
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function processFiles() {
    if (isProcessing) return;
    if (xmlFiles.length === 0 && pngFiles.length === 0) {
      await showAlert("Please load XML and/or PNG files.", {
        type: "warning",
        title: "No files",
      });
      updateStatus("info", "No files");
      return;
    }
    if (!outputFolder) {
      await showAlert("Select an output folder first.", {
        type: "warning",
        title: "No output folder",
      });
      updateStatus("info", "No output folder");
      return;
    }

    if (
      typeof outputFolder === "object" &&
      "requestPermission" in outputFolder
    ) {
      try {
        let perm = await outputFolder.queryPermission?.({ mode: "readwrite" });
        if (perm !== "granted") {
          perm = await outputFolder.requestPermission({ mode: "readwrite" });
        }
        if (perm !== "granted") {
          await showAlert("Write permission to the output folder was denied.", {
            type: "error",
          });
          updateStatus("info", "Permission denied");
          return;
        }
      } catch (e) {
        console.warn("requestPermission failed", e);
      }
    }

    const useAA = aaCheckbox.checked;
    const isBatch = xmlFiles.length > 1 || pngFiles.length > 1;
    const totalBytes = [...xmlFiles, ...pngFiles].reduce(
      (s, f) => s + (f.file.size || 0),
      0,
    );
    if (isBatch && totalBytes > 512 * 1024 * 1024) {
      const ok = await showConfirm(
        `This batch is ~${Math.round(totalBytes / 1024 / 1024)} MB. All files are held in memory before zipping and may crash the tab.\n\nContinue?`,
        { title: "Large batch", okLabel: "Continue", type: "warning" },
      );
      if (!ok) {
        updateStatus("info", "Cancelled (large batch)");
        return;
      }
    }

    isProcessing = true;
    lastErrorMap = new Map();
    processBtn.disabled = true;
    processBtn.innerHTML = `<span class="material-symbols-outlined" style="animation:spin 1s linear infinite;">progress_activity</span> Processing...`;
    updateStatus("info", "Processing started...");

    const totalUnits = xmlFiles.length + pngFiles.length + (isBatch ? 1 : 0);

    let doneUnits = 0;
    const bump = (stage) => {
      doneUnits++;
      setProgress(doneUnits / Math.max(1, totalUnits), stage);
    };

    showProgress(true);
    cancelRequested = false;
    setProgress(0, "Starting…");

    const processedFiles = [];
    let xmlProcessed = 0;
    let pngProcessed = 0;
    const errors = [];
    const errorMap = new Map();

    const HW = navigator.hardwareConcurrency || 4;
    const XML_CONCURRENCY = Math.min(4, HW, Math.max(1, xmlFiles.length));
    const PNG_CONCURRENCY = Math.min(2, Math.max(1, pngFiles.length));

    try {
      if (xmlFiles.length > 0) {
        const xmlResults = await mapLimit(
          xmlFiles,
          XML_CONCURRENCY,
          async (entry) => {
            const text = await entry.file.text();
            const processed = processXMLText(text, division);
            return { name: entry.name, data: processed };
          },
        );

        for (let i = 0; i < xmlResults.length; i++) {
          const r = xmlResults[i];
          if (cancelRequested) break;
          if (!r.ok) {
            const msg = `XML ${xmlFiles[i].name}: ${r.error.message}`;
            errors.push(msg);
            errorMap.set(fileKey(xmlFiles[i].file), r.error.message);
          } else {
            if (isBatch) processedFiles.push(r.value);
            else await saveFile(r.value.data, r.value.name, "application/xml");
            xmlProcessed++;
          }
          bump(`XML ${i + 1}/${xmlFiles.length}`);
        }
      }

      if (pngFiles.length > 0) {
        const pngResults = await mapLimit(
          pngFiles,
          PNG_CONCURRENCY,
          async (entry) => {
            const buffer = await entry.file.arrayBuffer();
            const blob = await resizePngToBlob(buffer, division, useAA);
            return { name: entry.name, data: blob };
          },
        );

        for (let i = 0; i < pngResults.length; i++) {
          const r = pngResults[i];
          if (cancelRequested) break;
          if (!r.ok) {
            const msg = `PNG ${pngFiles[i].name}: ${r.error.message}`;
            errors.push(msg);
            errorMap.set(fileKey(pngFiles[i].file), r.error.message);
          } else {
            if (isBatch) processedFiles.push(r.value);
            else await saveFile(r.value.data, r.value.name, "image/png");
            pngProcessed++;
          }
          bump(`Image ${i + 1}/${pngFiles.length}`);
        }
      }

      if (cancelRequested) {
        errors.push("Cancelled by user");
      }

      if (isBatch && !cancelRequested) {
        if (processedFiles.length > 0) {
          setProgress(doneUnits / Math.max(1, totalUnits), "Creating ZIP…");
          try {
            const zipBlob = await createZipBlob(processedFiles);
            await saveZipFile(zipBlob, "optimized_characters.zip");
          } catch (e) {
            errors.push(`ZIP creation: ${e.message}`);
          }
        }
        bump("ZIP done");
      }

      let msg = `Done: ${xmlProcessed} XML, ${pngProcessed} PNG.`;
      if (isBatch) {
        msg += ` ZIP archive created with ${processedFiles.length} files.`;
      }

      if (errors.length) {
        console.error("Processing errors:", errors);
        const shown = errors.slice(0, 5).join("\n• ");
        const more =
          errors.length > 5
            ? `\n…and ${errors.length - 5} more (see browser console)`
            : "";
        await showAlert(
          `Completed with ${errors.length} error(s):\n• ${shown}${more}`,
          { type: "warning", title: "Completed with errors" },
        );
        msg += ` Errors: ${errors.length} (see console)`;
      } else {
        await showAlert("Complete!\n" + msg, {
          type: "success",
          title: "Done",
        });
      }
      updateStatus("info", msg);
      renderLists();
    } catch (err) {
      console.error(err);
      await showAlert("Error: " + err.message, {
        type: "error",
        title: "Failed",
      });
      updateStatus("info", err.message);
    } finally {
      isProcessing = false;
      updateProcessButtonState();
      processBtn.innerHTML = PROCESS_BTN_HTML;
      showProgress(false);
    }
  }

  processBtn.addEventListener("click", processFiles);

  window.addEventListener("beforeunload", () => {
    for (const url of pngThumbUrls) URL.revokeObjectURL(url);
    pngThumbUrls.clear();
  });

  updateProcessButtonState();
  setupDragAndDrop();
  setupListDelegation();
  renderLists();
})();
