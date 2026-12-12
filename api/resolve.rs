use serde::{Deserialize, Serialize};
use std::time::Duration;
use url::{form_urlencoded, Url};
use vercel_runtime::{run, service_fn, Error, Request, Response, ResponseBody};

#[derive(Deserialize)]
struct TikWmResponse {
    code: i32,
    #[serde(default)]
    msg: String,
    data: Option<TikWmData>,
}

#[derive(Deserialize)]
struct TikWmData {
    #[serde(default)]
    id: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    cover: String,
    #[serde(default)]
    origin_cover: String,
    #[serde(default)]
    duration: u64,
    #[serde(default)]
    play: String,
    #[serde(default)]
    hdplay: String,
    #[serde(default)]
    wmplay: String,
    #[serde(default)]
    size: u64,
    #[serde(default)]
    hd_size: u64,
    #[serde(default)]
    music: String,
    #[serde(default)]
    music_info: Option<TikWmMusicInfo>,
    #[serde(default)]
    play_count: u64,
    #[serde(default)]
    digg_count: u64,
    #[serde(default)]
    comment_count: u64,
    #[serde(default)]
    share_count: u64,
    #[serde(default)]
    author: Option<TikWmAuthor>,
    #[serde(default)]
    images: Vec<String>,
}

#[derive(Deserialize, Default)]
struct TikWmMusicInfo {
    #[serde(default)]
    title: String,
    #[serde(default)]
    author: String,
    #[serde(default)]
    play: String,
}

#[derive(Deserialize, Default)]
struct TikWmAuthor {
    #[serde(default)]
    unique_id: String,
    #[serde(default)]
    nickname: String,
    #[serde(default)]
    avatar: String,
}

#[derive(Serialize)]
struct ApiResponse {
    ok: bool,
    data: ResolvedMedia,
}

#[derive(Serialize)]
struct ResolvedMedia {
    id: String,
    title: String,
    cover: String,
    duration: u64,
    author: AuthorOut,
    stats: StatsOut,
    video: VideoOut,
    audio: AudioOut,
    images: Vec<String>,
}

#[derive(Serialize)]
struct AuthorOut {
    unique_id: String,
    nickname: String,
    avatar: String,
}

#[derive(Serialize)]
struct StatsOut {
    plays: u64,
    likes: u64,
    comments: u64,
    shares: u64,
}

#[derive(Serialize)]
struct VideoOut {
    hd_url: Option<String>,
    sd_url: Option<String>,
    wm_url: Option<String>,
    hd_size: u64,
    sd_size: u64,
}

#[derive(Serialize)]
struct AudioOut {
    url: Option<String>,
    title: String,
    author: String,
}

#[derive(Serialize)]
struct ErrorResponse {
    ok: bool,
    error: String,
}

fn json_response(status: u16, body: String) -> Result<Response<ResponseBody>, Error> {
    Ok(Response::builder()
        .status(status)
        .header("content-type", "application/json; charset=utf-8")
        .header("cache-control", "no-store")
        .body(ResponseBody::from(body))?)
}

fn error_json(status: u16, message: &str) -> Result<Response<ResponseBody>, Error> {
    let payload = serde_json::to_string(&ErrorResponse {
        ok: false,
        error: message.to_string(),
    })?;
    json_response(status, payload)
}

fn normalize_url(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        Some(trimmed.to_string())
    } else if trimmed.starts_with('/') {
        Some(format!("https://www.tikwm.com{}", trimmed))
    } else {
        Some(format!("https://www.tikwm.com/{}", trimmed))
    }
}

fn is_valid_tiktok_url(input: &str) -> bool {
    let Ok(parsed) = Url::parse(input) else {
        return false;
    };
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return false;
    }
    let Some(host) = parsed.host_str() else {
        return false;
    };
    let host_lower = host.to_ascii_lowercase();
    host_lower == "tiktok.com"
        || host_lower.ends_with(".tiktok.com")
        || host_lower == "douyin.com"
        || host_lower.ends_with(".douyin.com")
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(req: Request) -> Result<Response<ResponseBody>, Error> {
    if req.method().as_str() == "OPTIONS" {
        return Ok(Response::builder()
            .status(204)
            .body(ResponseBody::from(""))?);
    }

    let query = req.uri().query().unwrap_or("");
    let target_url = form_urlencoded::parse(query.as_bytes())
        .find(|(k, _)| k == "url")
        .map(|(_, v)| v.trim().to_string())
        .unwrap_or_default();

    if target_url.is_empty() {
        return error_json(400, "Masukkan tautan video TikTok terlebih dahulu.");
    }

    if !is_valid_tiktok_url(&target_url) {
        return error_json(
            400,
            "Tautan tidak valid. Gunakan tautan resmi dari TikTok (tiktok.com, vt.tiktok.com, atau vm.tiktok.com).",
        );
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(18))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
        .build()?;

    let upstream = client
        .post("https://www.tikwm.com/api/")
        .header("Accept", "application/json")
        .form(&[("url", target_url.as_str()), ("hd", "1")])
        .send()
        .await;

    let resp = match upstream {
        Ok(r) => r,
        Err(_) => {
            return error_json(
                502,
                "Gagal menghubungi server pemroses video. Silakan coba lagi beberapa saat.",
            );
        }
    };

    if !resp.status().is_success() {
        return error_json(
            502,
            "Layanan pemroses video sedang sibuk. Coba lagi sebentar lagi.",
        );
    }

    let parsed: TikWmResponse = match resp.json().await {
        Ok(p) => p,
        Err(_) => {
            return error_json(502, "Respon dari layanan video tidak dapat dibaca.");
        }
    };

    if parsed.code != 0 {
        let msg = if parsed.msg.is_empty() {
            "Video tidak ditemukan atau akun bersifat privat.".to_string()
        } else {
            format!("Gagal memproses tautan: {}", parsed.msg)
        };
        return error_json(404, &msg);
    }

    let Some(data) = parsed.data else {
        return error_json(404, "Data video tidak ditemukan.");
    };

    let author = data.author.unwrap_or_default();
    let music_info = data.music_info.unwrap_or_default();

    let cover = normalize_url(&data.origin_cover)
        .or_else(|| normalize_url(&data.cover))
        .unwrap_or_default();

    let audio_url = normalize_url(&data.music).or_else(|| normalize_url(&music_info.play));
    let images: Vec<String> = data
        .images
        .iter()
        .filter_map(|img| normalize_url(img))
        .collect();

    let result = ApiResponse {
        ok: true,
        data: ResolvedMedia {
            id: data.id,
            title: data.title,
            cover,
            duration: data.duration,
            author: AuthorOut {
                unique_id: author.unique_id,
                nickname: author.nickname,
                avatar: normalize_url(&author.avatar).unwrap_or_default(),
            },
            stats: StatsOut {
                plays: data.play_count,
                likes: data.digg_count,
                comments: data.comment_count,
                shares: data.share_count,
            },
            video: VideoOut {
                hd_url: normalize_url(&data.hdplay),
                sd_url: normalize_url(&data.play),
                wm_url: normalize_url(&data.wmplay),
                hd_size: data.hd_size,
                sd_size: data.size,
            },
            audio: AudioOut {
                url: audio_url,
                title: music_info.title,
                author: music_info.author,
            },
            images,
        },
    };

    let body = serde_json::to_string(&result)?;
    json_response(200, body)
}
