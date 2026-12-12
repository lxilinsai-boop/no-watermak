import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};

const ALLOWED_HOST_SUFFIXES = [
  "tikwm.com",
  "tiktokcdn.com",
  "tiktokcdn-us.com",
  "tiktokcdn-eu.com",
  "tiktokcdn-in.com",
  "tiktokv.com",
  "tiktok.com",
  "muscdn.com",
  "byteoversea.com",
  "ibytedtos.com",
  "byteimg.com",
  "ttwstatic.com",
  "akamaized.net",
];

function normalizeUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("/")) return `https://www.tikwm.com${trimmed}`;
  return `https://www.tikwm.com/${trimmed}`;
}

function isValidTikTokUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "tiktok.com" ||
      host.endsWith(".tiktok.com") ||
      host === "douyin.com" ||
      host.endsWith(".douyin.com")
    );
  } catch {
    return false;
  }
}

function isAllowedMediaUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`)
    );
  } catch {
    return false;
  }
}

function sanitizeFilename(raw, defaultExt) {
  const cleaned = (raw || "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 80)
    .replace(/^[_.]+|[_.]+$/g, "");
  if (!cleaned) return `klip-tiktok.${defaultExt}`;
  return cleaned.endsWith(`.${defaultExt}`) ? cleaned : `${cleaned}.${defaultExt}`;
}

function sendJson(res, status, obj) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(obj));
}

async function handleResolve(reqUrl, res) {
  const targetUrl = (reqUrl.searchParams.get("url") || "").trim();
  if (!targetUrl) {
    return sendJson(res, 400, { ok: false, error: "Masukkan tautan video TikTok terlebih dahulu." });
  }
  if (!isValidTikTokUrl(targetUrl)) {
    return sendJson(res, 400, {
      ok: false,
      error: "Tautan tidak valid. Gunakan tautan resmi dari TikTok (tiktok.com, vt.tiktok.com, atau vm.tiktok.com).",
    });
  }

  try {
    const body = new URLSearchParams({ url: targetUrl, hd: "1" });
    const upstream = await fetch("https://www.tikwm.com/api/", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
      body,
    });

    if (!upstream.ok) {
      return sendJson(res, 502, {
        ok: false,
        error: "Layanan pemroses video sedang sibuk. Coba lagi sebentar lagi.",
      });
    }

    const parsed = await upstream.json();
    if (parsed.code !== 0 || !parsed.data) {
      return sendJson(res, 404, {
        ok: false,
        error: parsed.msg
          ? `Gagal memproses tautan: ${parsed.msg}`
          : "Video tidak ditemukan atau akun bersifat privat.",
      });
    }

    const d = parsed.data;
    const author = d.author || {};
    const musicInfo = d.music_info || {};

    return sendJson(res, 200, {
      ok: true,
      data: {
        id: d.id || "",
        title: d.title || "",
        cover: normalizeUrl(d.origin_cover) || normalizeUrl(d.cover) || "",
        duration: d.duration || 0,
        author: {
          unique_id: author.unique_id || "",
          nickname: author.nickname || "",
          avatar: normalizeUrl(author.avatar) || "",
        },
        stats: {
          plays: d.play_count || 0,
          likes: d.digg_count || 0,
          comments: d.comment_count || 0,
          shares: d.share_count || 0,
        },
        video: {
          hd_url: normalizeUrl(d.hdplay),
          sd_url: normalizeUrl(d.play),
          wm_url: normalizeUrl(d.wmplay),
          hd_size: d.hd_size || 0,
          sd_size: d.size || 0,
        },
        audio: {
          url: normalizeUrl(d.music) || normalizeUrl(musicInfo.play),
          title: musicInfo.title || "",
          author: musicInfo.author || "",
        },
        images: Array.isArray(d.images) ? d.images.map(normalizeUrl).filter(Boolean) : [],
      },
    });
  } catch (err) {
    return sendJson(res, 502, {
      ok: false,
      error: `Gagal menghubungi server pemroses video: ${err.message}`,
    });
  }
}

async function handleDownload(reqUrl, res) {
  const mediaUrl = (reqUrl.searchParams.get("url") || "").trim();
  const filename = (reqUrl.searchParams.get("filename") || "").trim();
  const kind = (reqUrl.searchParams.get("type") || "video").toLowerCase();

  if (!mediaUrl) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Parameter url wajib diisi.");
  }
  if (!isAllowedMediaUrl(mediaUrl)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Domain media tidak diizinkan.");
  }

  const ext = kind === "audio" ? "mp3" : kind === "image" ? "jpg" : "mp4";
  const defaultMime =
    kind === "audio" ? "audio/mpeg" : kind === "image" ? "image/jpeg" : "video/mp4";
  const safeName = sanitizeFilename(filename, ext);

  try {
    const upstream = await fetch(mediaUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
    });

    if (!upstream.ok) {
      res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("File media tidak tersedia atau tautan kedaluwarsa.");
    }

    const contentType = upstream.headers.get("content-type") || defaultMime;
    const buffer = Buffer.from(await upstream.arrayBuffer());

    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Content-Length": buffer.length,
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Expose-Headers": "Content-Disposition",
    });
    res.end(buffer);
  } catch {
    res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Gagal mengambil file media.");
  }
}

function serveStatic(reqUrl, res) {
  const reqPath = reqUrl.pathname === "/" ? "/index.html" : reqUrl.pathname;
  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.join(PUBLIC_DIR, safePath);

  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("404 Not Found");
  }

  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Cache-Control": "no-store",
  });
  fs.createReadStream(fullPath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || "/", `http://${req.headers.host || `localhost:${PORT}`}`);

  if (reqUrl.pathname === "/api/resolve") {
    return handleResolve(reqUrl, res);
  }
  if (reqUrl.pathname === "/api/download") {
    return handleDownload(reqUrl, res);
  }
  return serveStatic(reqUrl, res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Klip local dev server running at http://localhost:${PORT}`);
});
