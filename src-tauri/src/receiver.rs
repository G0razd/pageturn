use crate::{inbox, publisher::is_web_app};
use serde::Serialize;
use std::{
    io::{Read, Write},
    sync::{Arc, Mutex, Weak},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, State};
use tiny_http::{Header, Method, Request, Response, Server};

const OPEN_FOR: Duration = Duration::from_secs(15 * 60);
const REPORT_EVERY: u64 = 4 * 1024 * 1024;

#[derive(Default)]
pub struct Receiver(Mutex<Weak<Server>>);

impl Receiver {
    fn is_open(&self, server: &Arc<Server>) -> bool {
        std::ptr::eq(self.0.lock().unwrap().as_ptr(), Arc::as_ptr(server))
    }

    fn close(&self) {
        let open = std::mem::take(&mut *self.0.lock().unwrap());
        if let Some(server) = open.upgrade() {
            server.unblock();
        }
    }
}

#[derive(Serialize)]
pub struct Address {
    port: u16,
    key: String,
}

#[derive(Clone, Serialize)]
struct Received {
    loaded: u64,
    total: u64,
}

fn new_key() -> Result<String, String> {
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).map_err(|error| error.to_string())?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}

fn header_of(request: &Request, name: &'static str) -> String {
    request
        .headers()
        .iter()
        .find(|header| header.field.equiv(name))
        .map(|header| header.value.to_string())
        .unwrap_or_default()
}

fn answer(request: Request, status: u16, origin: &str) {
    let mut response = Response::empty(status);
    for (name, value) in [
        ("Access-Control-Allow-Origin", origin),
        ("Access-Control-Allow-Methods", "POST"),
        ("Access-Control-Allow-Headers", "content-type"),
        ("Access-Control-Allow-Private-Network", "true"),
        ("Vary", "Origin"),
    ] {
        if let Ok(header) = Header::from_bytes(name, value) {
            response.add_header(header);
        }
    }
    let _ = request.respond(response);
}

fn copy_body(
    body: &mut dyn Read,
    file: &mut dyn Write,
    total: u64,
    go_on: &dyn Fn(u64) -> bool,
) -> std::io::Result<()> {
    let mut buffer = vec![0u8; 256 * 1024];
    let (mut loaded, mut reported) = (0u64, 0u64);
    loop {
        let read = body.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        file.write_all(&buffer[..read])?;
        loaded += read as u64;
        if loaded - reported >= REPORT_EVERY {
            reported = loaded;
            if !go_on(loaded) {
                return Err(std::io::ErrorKind::ConnectionAborted.into());
            }
        }
    }
    if loaded != total {
        return Err(std::io::ErrorKind::UnexpectedEof.into());
    }
    if !go_on(loaded) {
        return Err(std::io::ErrorKind::ConnectionAborted.into());
    }
    file.flush()
}

fn receive(app: &AppHandle, server: &Arc<Server>, request: &mut Request) -> std::io::Result<()> {
    let total = request
        .body_length()
        .ok_or(std::io::ErrorKind::InvalidInput)? as u64;
    let (path, mut file) = inbox::new_file(app)?;
    let go_on = |loaded| {
        let open = app.state::<Receiver>().is_open(server);
        if open {
            let _ = app.emit("receiving", Received { loaded, total });
        }
        open
    };
    go_on(0);
    if let Err(error) = copy_body(request.as_reader(), &mut file, total, &go_on) {
        let _ = std::fs::remove_file(path);
        return Err(error);
    }
    drop(file);
    inbox::add(app, path, "books.pageturn".into(), true);
    Ok(())
}

fn listen(app: AppHandle, server: Arc<Server>, key: String) {
    let receiver = app.state::<Receiver>();
    let until = Instant::now() + OPEN_FOR;
    while let Some(left) = until.checked_duration_since(Instant::now()) {
        let received = server.recv_timeout(left);
        if !receiver.is_open(&server) {
            return;
        }
        let mut request = match received {
            Ok(Some(request)) => request,
            Ok(None) => continue,
            Err(_) => break,
        };
        let origin = header_of(&request, "Origin");
        if !is_web_app(&origin) || request.url().trim_start_matches('/') != key {
            let _ = request.respond(Response::empty(403));
            continue;
        }
        match request.method() {
            Method::Options => answer(request, 204, &origin),
            Method::Post => match receive(&app, &server, &mut request) {
                Ok(()) => {
                    answer(request, 204, &origin);
                    return;
                }
                Err(error) => {
                    if receiver.is_open(&server) {
                        let _ = app.emit("receiving-failed", error.to_string());
                    }
                    answer(request, 500, &origin);
                }
            },
            _ => answer(request, 405, &origin),
        }
    }
    let _ = app.emit("receiving-failed", "No books arrived in time");
}

#[tauri::command]
pub fn start_receiving(app: AppHandle, receiver: State<'_, Receiver>) -> Result<Address, String> {
    receiver.close();
    let server = Arc::new(Server::http("127.0.0.1:0").map_err(|error| error.to_string())?);
    let port = server
        .server_addr()
        .to_ip()
        .ok_or("The app could not open a port")?
        .port();
    let key = new_key()?;
    *receiver.0.lock().unwrap() = Arc::downgrade(&server);
    let address = Address {
        port,
        key: key.clone(),
    };
    std::thread::spawn(move || listen(app, server, key));
    Ok(address)
}

#[tauri::command]
pub fn stop_receiving(receiver: State<'_, Receiver>) {
    receiver.close();
}

#[cfg(test)]
mod tests {
    use super::{copy_body, new_key, Receiver};
    use std::{net::TcpStream, sync::Arc, time::Duration};
    use tiny_http::Server;

    #[test]
    fn refuses_books_that_stop_half_way() {
        let mut file = Vec::new();
        assert!(copy_body(&mut &b"alice"[..], &mut file, 9, &|_| true).is_err());
        assert!(copy_body(&mut &b"alice"[..], &mut file, 5, &|_| true).is_ok());
    }

    #[test]
    fn stops_taking_books_the_reader_cancelled() {
        let mut file = Vec::new();
        assert!(copy_body(&mut &b"alice"[..], &mut file, 5, &|_| false).is_err());
    }

    #[test]
    fn closes_the_port_when_it_stops_listening() {
        let receiver = Receiver::default();
        let server = Arc::new(Server::http("127.0.0.1:0").unwrap());
        let address = server.server_addr().to_ip().unwrap();
        *receiver.0.lock().unwrap() = Arc::downgrade(&server);
        assert!(receiver.is_open(&server));
        receiver.close();
        assert!(!receiver.is_open(&server));
        drop(server);
        std::thread::sleep(Duration::from_millis(300));
        assert!(TcpStream::connect(address).is_err());
    }

    #[test]
    fn makes_a_new_long_key_each_time() {
        let key = new_key().unwrap();
        assert_eq!(key.len(), 32);
        assert_ne!(key, new_key().unwrap());
    }
}
