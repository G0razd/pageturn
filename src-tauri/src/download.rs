use std::io::Read;
use tauri::{
    http::{header, HeaderName, HeaderValue, Response, StatusCode},
    UriSchemeResponder,
};

const MAX_BYTES: u64 = 100 * 1024 * 1024;
const PASSED_ON: [HeaderName; 2] = [header::CONTENT_TYPE, header::CONTENT_DISPOSITION];

fn requested(query: Option<&str>) -> Option<String> {
    let address = tauri::Url::parse(&format!("http://download/?{}", query?)).ok()?;
    let (_, url) = address.query_pairs().find(|(name, _)| name == "url")?;
    (url.starts_with("https://") || url.starts_with("http://")).then(|| url.into_owned())
}

fn fetch(url: &str) -> Result<Response<Vec<u8>>, StatusCode> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .http_status_as_error(false)
        .build()
        .into();
    let found = agent.get(url).call().map_err(|_| StatusCode::BAD_GATEWAY)?;
    let (parts, mut body) = found.into_parts();
    let mut bytes = Vec::new();
    body.as_reader()
        .take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| StatusCode::BAD_GATEWAY)?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err(StatusCode::PAYLOAD_TOO_LARGE);
    }
    let mut response = Response::new(bytes);
    *response.status_mut() = parts.status;
    for name in PASSED_ON {
        if let Some(value) = parts.headers.get(&name) {
            response.headers_mut().insert(name, value.clone());
        }
    }
    Ok(response)
}

fn answer(query: Option<&str>) -> Response<Vec<u8>> {
    let result = requested(query)
        .ok_or(StatusCode::BAD_REQUEST)
        .and_then(|url| fetch(&url));
    let mut response = result.unwrap_or_else(|status| {
        let mut refused = Response::new(Vec::new());
        *refused.status_mut() = status;
        refused
    });
    let headers = response.headers_mut();
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_ORIGIN,
        HeaderValue::from_static("*"),
    );
    headers.insert(
        header::ACCESS_CONTROL_EXPOSE_HEADERS,
        HeaderValue::from_static("content-disposition"),
    );
    response
}

pub fn serve(query: Option<String>, responder: UriSchemeResponder) {
    std::thread::spawn(move || responder.respond(answer(query.as_deref())));
}

#[cfg(test)]
mod tests {
    use super::requested;

    #[test]
    fn downloads_only_web_addresses() {
        assert_eq!(
            requested(Some("url=https%3A%2F%2Fexample.org%2Fa%20b.epub")).as_deref(),
            Some("https://example.org/a b.epub")
        );
        assert_eq!(requested(Some("url=file%3A%2F%2F%2Fetc%2Fpasswd")), None);
        assert_eq!(requested(None), None);
    }
}
