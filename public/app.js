const form = document.getElementById("resolve-form");
const urlInput = document.getElementById("tiktok-url");
const pasteBtn = document.getElementById("paste-btn");
const clearBtn = document.getElementById("clear-btn");
const submitBtn = document.getElementById("submit-btn");
const btnLabel = submitBtn.querySelector(".btn-label");
const spinner = submitBtn.querySelector(".spinner");
const errorBox = document.getElementById("error-box");

const resultSection = document.getElementById("result-section");
const resultCover = document.getElementById("result-cover");
const resultVideo = document.getElementById("result-video");
const resultDuration = document.getElementById("result-duration");
const previewToggle = document.getElementById("preview-toggle");
const authorAvatar = document.getElementById("author-avatar");
const authorName = document.getElementById("author-name");
const authorHandle = document.getElementById("author-handle");
const resultTitle = document.getElementById("result-title");
const statPlays = document.getElementById("stat-plays");
const statLikes = document.getElementById("stat-likes");
const statComments = document.getElementById("stat-comments");
const downloadActions = document.getElementById("download-actions");
const photosWrapper = document.getElementById("photos-wrapper");
const photosCount = document.getElementById("photos-count");
const photosGrid = document.getElementById("photos-grid");

const historySection = document.getElementById("history-section");
const historyList = document.getElementById("history-list");
const clearHistoryBtn = document.getElementById("clear-history-btn");
const toastEl = document.getElementById("toast");

const HISTORY_KEY = "klip_recent_v1";
let activePreviewUrl = "";
let toastTimer = null;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add("hidden");
  }, 2600);
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove("hidden");
}

function clearError() {
  errorBox.textContent = "";
  errorBox.classList.add("hidden");
}

function setLoading(isLoading) {
  submitBtn.disabled = isLoading;
  urlInput.disabled = isLoading;
  pasteBtn.disabled = isLoading;
  btnLabel.textContent = isLoading ? "Memproses" : "Proses";
  spinner.classList.toggle("hidden", !isLoading);
}

function formatNumber(num) {
  if (!num || Number.isNaN(num)) return "0";
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(num);
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function formatDuration(sec) {
  if (!sec || sec <= 0) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function buildDownloadHref(mediaUrl, filename, type) {
  const params = new URLSearchParams({
    url: mediaUrl,
    filename,
    type,
  });
  return `/api/download?${params.toString()}`;
}

function extractTikTokUrl(rawText) {
  const match = rawText.match(/https?:\/\/[^\s]+/i);
  return match ? match[0].trim() : rawText.trim();
}

function syncClearButton() {
  clearBtn.classList.toggle("hidden", urlInput.value.trim().length === 0);
}

function resetVideoPlayer() {
  resultVideo.pause();
  resultVideo.removeAttribute("src");
  resultVideo.load();
  resultVideo.classList.add("hidden");
  resultCover.classList.remove("hidden");
  previewToggle.classList.toggle("hidden", !activePreviewUrl);
}

function renderResult(data, sourceUrl) {
  activePreviewUrl = data.video.sd_url || data.video.hd_url || "";
  resetVideoPlayer();

  resultCover.src = data.cover || "";
  resultDuration.textContent = formatDuration(data.duration);
  resultDuration.classList.toggle("hidden", !data.duration);

  authorAvatar.src = data.author.avatar || "";
  authorName.textContent = data.author.nickname || "Kreator TikTok";
  authorHandle.textContent = data.author.unique_id ? `@${data.author.unique_id}` : "@tiktok";
  resultTitle.textContent = data.title || "Tanpa keterangan video.";

  statPlays.textContent = formatNumber(data.stats.plays);
  statLikes.textContent = formatNumber(data.stats.likes);
  statComments.textContent = formatNumber(data.stats.comments);

  const baseName = `klip-${data.author.unique_id || "tiktok"}-${data.id || Date.now()}`;
  downloadActions.innerHTML = "";

  if (data.video.hd_url) {
    const sizeText = formatBytes(data.video.hd_size);
    const filename = `${baseName}-hd.mp4`;
    downloadActions.appendChild(
      createDownloadButton(
        "Unduh HD · Tanpa Watermark",
        sizeText ? `MP4 · ${sizeText}` : "MP4 HD",
        buildDownloadHref(data.video.hd_url, filename, "video"),
        filename,
        "dl-btn-primary"
      )
    );
  }

  if (data.video.sd_url) {
    const sizeText = formatBytes(data.video.sd_size);
    const cls = data.video.hd_url ? "dl-btn-secondary" : "dl-btn-primary";
    const filename = `${baseName}.mp4`;
    downloadActions.appendChild(
      createDownloadButton(
        "Unduh SD · Tanpa Watermark",
        sizeText ? `MP4 · ${sizeText}` : "MP4",
        buildDownloadHref(data.video.sd_url, filename, "video"),
        filename,
        cls
      )
    );
  }

  if (data.audio.url) {
    const filename = `${baseName}.mp3`;
    downloadActions.appendChild(
      createDownloadButton(
        "Unduh Audio",
        "MP3",
        buildDownloadHref(data.audio.url, filename, "audio"),
        filename,
        "dl-btn-subtle"
      )
    );
  }

  // Render photo slideshow if present
  if (Array.isArray(data.images) && data.images.length > 0) {
    photosWrapper.classList.remove("hidden");
    photosCount.textContent = `${data.images.length} foto`;
    photosGrid.innerHTML = "";
    data.images.forEach((imgUrl, index) => {
      const card = document.createElement("div");
      card.className = "photo-item";

      const img = document.createElement("img");
      img.src = imgUrl;
      img.alt = `Foto slide ${index + 1}`;
      img.loading = "lazy";

      const photoFile = `${baseName}-slide-${index + 1}.jpg`;
      const photoHref = buildDownloadHref(imgUrl, photoFile, "image");
      const link = document.createElement("a");
      link.className = "photo-dl";
      link.href = photoHref;
      link.setAttribute("download", photoFile);
      link.textContent = "Unduh";
      link.addEventListener("click", (e) => {
        e.preventDefault();
        triggerDirectDownload(link, photoHref, photoFile, `Mengunduh foto #${index + 1}...`);
      });

      card.appendChild(img);
      card.appendChild(link);
      photosGrid.appendChild(card);
    });
  } else {
    photosWrapper.classList.add("hidden");
    photosGrid.innerHTML = "";
  }

  resultSection.classList.remove("hidden");
  resultSection.scrollIntoView({ behavior: "smooth", block: "nearest" });

  saveHistory({
    url: sourceUrl,
    title: data.title || "Video TikTok",
    author: data.author.unique_id ? `@${data.author.unique_id}` : data.author.nickname || "@tiktok",
    cover: data.cover || "",
  });
}

async function triggerDirectDownload(el, href, filename, toastMessage = "Mengunduh file...") {
  if (el.dataset.downloading === "1") return;
  el.dataset.downloading = "1";
  const metaEl = el.querySelector(".dl-meta");
  const originalMeta = metaEl ? metaEl.textContent : null;
  const originalText = !metaEl ? el.textContent : null;

  if (metaEl) metaEl.textContent = "Mengunduh...";
  else el.textContent = "...";
  el.style.opacity = "0.75";
  showToast(toastMessage);

  try {
    const res = await fetch(href);
    if (!res.ok) throw new Error("Download failed");
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);

    const tempLink = document.createElement("a");
    tempLink.href = blobUrl;
    tempLink.download = filename;
    tempLink.style.display = "none";
    document.body.appendChild(tempLink);
    tempLink.click();
    tempLink.remove();

    setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
    showToast("Unduhan selesai!");
  } catch {
    // Fallback langsung jika CDN memblokir fetch CORS
    const fallbackLink = document.createElement("a");
    fallbackLink.href = href;
    fallbackLink.setAttribute("download", filename);
    fallbackLink.style.display = "none";
    document.body.appendChild(fallbackLink);
    fallbackLink.click();
    fallbackLink.remove();
  } finally {
    delete el.dataset.downloading;
    el.style.opacity = "";
    if (metaEl && originalMeta !== null) metaEl.textContent = originalMeta;
    else if (originalText !== null) el.textContent = originalText;
  }
}

function createDownloadButton(label, meta, href, filename, variantClass) {
  const a = document.createElement("a");
  a.className = `dl-btn ${variantClass}`;
  a.href = href;
  a.setAttribute("download", filename);
  a.rel = "noopener";

  const left = document.createElement("span");
  left.textContent = label;

  const right = document.createElement("span");
  right.className = "dl-meta";
  right.textContent = meta;

  a.appendChild(left);
  a.appendChild(right);
  a.addEventListener("click", (e) => {
    e.preventDefault();
    triggerDirectDownload(a, href, filename);
  });
  return a;
}

async function resolveTikTok(rawInput) {
  clearError();
  const cleaned = extractTikTokUrl(rawInput);

  if (!cleaned) {
    showError("Tempel tautan video TikTok terlebih dahulu.");
    return;
  }

  urlInput.value = cleaned;
  syncClearButton();
  setLoading(true);

  try {
    const res = await fetch(`/api/resolve?url=${encodeURIComponent(cleaned)}`);
    const payload = await res.json().catch(() => null);

    if (!res.ok || !payload || !payload.ok) {
      const msg = (payload && payload.error) || "Gagal memproses tautan. Periksa kembali link TikTok kamu.";
      showError(msg);
      return;
    }

    renderResult(payload.data, cleaned);
  } catch {
    showError("Koneksi terganggu. Pastikan internet aktif lalu coba lagi.");
  } finally {
    setLoading(false);
  }
}

// Local History
function loadHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(entry) {
  const list = loadHistory().filter((item) => item.url !== entry.url);
  list.unshift(entry);
  const trimmed = list.slice(0, 5);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
  renderHistory();
}

function renderHistory() {
  const list = loadHistory();
  if (list.length === 0) {
    historySection.classList.add("hidden");
    return;
  }

  historySection.classList.remove("hidden");
  historyList.innerHTML = "";

  list.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "history-item";
    btn.addEventListener("click", () => resolveTikTok(item.url));

    const img = document.createElement("img");
    img.className = "history-thumb";
    img.src = item.cover || "";
    img.alt = "";

    const text = document.createElement("div");
    text.className = "history-text";

    const title = document.createElement("div");
    title.className = "history-title";
    title.textContent = item.title;

    const sub = document.createElement("div");
    sub.className = "history-sub";
    sub.textContent = item.author;

    text.appendChild(title);
    text.appendChild(sub);
    btn.appendChild(img);
    btn.appendChild(text);
    historyList.appendChild(btn);
  });
}

// Event Listeners
form.addEventListener("submit", (e) => {
  e.preventDefault();
  resolveTikTok(urlInput.value);
});

urlInput.addEventListener("input", () => {
  syncClearButton();
  clearError();
});

clearBtn.addEventListener("click", () => {
  urlInput.value = "";
  syncClearButton();
  clearError();
  urlInput.focus();
});

pasteBtn.addEventListener("click", async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) {
      showToast("Clipboard kosong.");
      return;
    }
    const extracted = extractTikTokUrl(text);
    urlInput.value = extracted;
    syncClearButton();
    clearError();
    showToast("Tautan ditempel.");
  } catch {
    showToast("Izinkan akses clipboard atau tempel manual (Ctrl+V).");
    urlInput.focus();
  }
});

previewToggle.addEventListener("click", () => {
  if (!activePreviewUrl) return;
  resultCover.classList.add("hidden");
  previewToggle.classList.add("hidden");
  resultVideo.src = activePreviewUrl;
  resultVideo.classList.remove("hidden");
  resultVideo.play().catch(() => {});
});

clearHistoryBtn.addEventListener("click", () => {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
  showToast("Riwayat dibersihkan.");
});

renderHistory();
syncClearButton();
