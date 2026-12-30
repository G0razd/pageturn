use serde::Serialize;
use std::{
    collections::HashMap,
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::PathBuf,
    sync::{
        atomic::{AtomicU32, Ordering},
        Mutex,
    },
};
use tauri::{
    http::{header, Response, StatusCode},
    AppHandle, Emitter, Manager, State,
};

const MAX_PART: u64 = 16 * 1024 * 1024;

#[derive(Clone, Serialize)]
pub struct Incoming {
    id: u32,
    name: String,
    size: u64,
}

struct Source {
    path: PathBuf,
    copied: bool,
}

#[derive(Default)]
pub struct Inbox {
    next: AtomicU32,
    waiting: Mutex<Vec<Incoming>>,
    sources: Mutex<HashMap<u32, Source>>,
}

fn cache(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_cache_dir().ok()?.join("incoming"))
}

pub fn empty_cache(app: &AppHandle) {
    if let Some(folder) = cache(app) {
        let _ = std::fs::remove_dir_all(folder);
    }
}

pub fn new_file(app: &AppHandle) -> std::io::Result<(PathBuf, File)> {
    let folder = cache(app).ok_or(std::io::ErrorKind::NotFound)?;
    std::fs::create_dir_all(&folder)?;
    let number = app.state::<Inbox>().next.fetch_add(1, Ordering::Relaxed);
    let path = folder.join(number.to_string());
    let file = File::create(&path)?;
    Ok((path, file))
}

pub fn add(app: &AppHandle, path: PathBuf, name: String, copied: bool) {
    let Ok(about) = std::fs::metadata(&path) else {
        add_unreadable(app);
        return;
    };
    if !about.is_file() {
        return;
    }
    let inbox = app.state::<Inbox>();
    let id = inbox.next.fetch_add(1, Ordering::Relaxed);
    inbox
        .sources
        .lock()
        .unwrap()
        .insert(id, Source { path, copied });
    inbox.waiting.lock().unwrap().push(Incoming {
        id,
        name,
        size: about.len(),
    });
    let _ = app.emit("incoming", ());
}

fn add_unreadable(app: &AppHandle) {
    let inbox = app.state::<Inbox>();
    let id = inbox.next.fetch_add(1, Ordering::Relaxed);
    inbox.waiting.lock().unwrap().push(Incoming {
        id,
        name: String::new(),
        size: 1,
    });
    let _ = app.emit("incoming", ());
}

#[cfg(desktop)]
pub fn add_paths(app: &AppHandle, paths: impl Iterator<Item = String>) {
    for path in paths.filter(|path| !path.starts_with('-')) {
        let path = PathBuf::from(path);
        if let Some(name) = path
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
        {
            add(app, path, name, false);
        }
    }
}

#[cfg(target_os = "android")]
pub fn add_urls(app: &AppHandle, urls: Vec<tauri::Url>) {
    let app = app.clone();
    std::thread::spawn(move || {
        for url in urls {
            if copy_shared(&app, &url).is_err() {
                add_unreadable(&app);
            }
        }
    });
}

#[cfg(target_os = "android")]
fn copy_shared(app: &AppHandle, url: &tauri::Url) -> std::io::Result<()> {
    use tauri_plugin_fs::{FilePath, FsExt, OpenOptions};
    if !matches!(url.scheme(), "content" | "file") {
        return Err(std::io::ErrorKind::Unsupported.into());
    }
    let mut options = OpenOptions::new();
    options.read(true);
    let mut shared = app.fs().open(FilePath::Url(url.clone()), options)?;
    let (path, mut file) = new_file(app)?;
    std::io::copy(&mut shared, &mut file)?;
    let name = app
        .path()
        .file_name(url.as_str())
        .unwrap_or_else(|| "book".into());
    add(app, path, name, true);
    Ok(())
}

#[tauri::command]
pub fn take_incoming(inbox: State<'_, Inbox>) -> Vec<Incoming> {
    std::mem::take(&mut *inbox.waiting.lock().unwrap())
}

#[tauri::command]
pub fn drop_incoming(inbox: State<'_, Inbox>, id: u32) {
    if let Some(source) = inbox.sources.lock().unwrap().remove(&id) {
        if source.copied {
            let _ = std::fs::remove_file(source.path);
        }
    }
}

fn parse_part(path: &str) -> Option<(u32, u64, u64)> {
    let mut numbers = path.trim_start_matches('/').split('/');
    let id = numbers.next()?.parse().ok()?;
    let from = numbers.next()?.parse().ok()?;
    let length = numbers.next()?.parse().ok()?;
    (numbers.next().is_none() && length <= MAX_PART).then_some((id, from, length))
}

fn read_part(app: &AppHandle, path: &str) -> Option<Vec<u8>> {
    let (id, from, length) = parse_part(path)?;
    let source = app
        .state::<Inbox>()
        .sources
        .lock()
        .unwrap()
        .get(&id)?
        .path
        .clone();
    let mut file = File::open(source).ok()?;
    file.seek(SeekFrom::Start(from)).ok()?;
    let mut bytes = Vec::with_capacity(length as usize);
    file.take(length).read_to_end(&mut bytes).ok()?;
    Some(bytes)
}

pub fn serve(app: &AppHandle, path: &str) -> Response<Vec<u8>> {
    let part = read_part(app, path);
    let status = if part.is_some() {
        StatusCode::OK
    } else {
        StatusCode::NOT_FOUND
    };
    let mut response = Response::new(part.unwrap_or_default());
    *response.status_mut() = status;
    let headers = response.headers_mut();
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_ORIGIN,
        header::HeaderValue::from_static("*"),
    );
    headers.insert(
        header::CONTENT_TYPE,
        header::HeaderValue::from_static("application/octet-stream"),
    );
    response
}

#[cfg(test)]
mod tests {
    use super::parse_part;

    #[test]
    fn reads_only_a_small_part_of_a_known_file() {
        assert_eq!(parse_part("/3/16777216/500"), Some((3, 16_777_216, 500)));
        assert_eq!(parse_part("/3/0/16777217"), None);
        assert_eq!(parse_part("/3/0"), None);
        assert_eq!(parse_part("/3/0/5/6"), None);
        assert_eq!(parse_part("/../0/5"), None);
    }
}
