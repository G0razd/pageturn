use serde::Deserialize;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Publisher {
    web_app: String,
}

const TRIED_LOCALLY: [&str; 1] = ["http://localhost:5181"];

fn web_app() -> String {
    serde_json::from_str::<Publisher>(include_str!("../../publisher.json"))
        .map(|publisher| publisher.web_app)
        .unwrap_or_default()
}

pub fn is_web_app(origin: &str) -> bool {
    origin == web_app() || (cfg!(debug_assertions) && TRIED_LOCALLY.contains(&origin))
}

#[cfg(test)]
mod tests {
    use super::is_web_app;

    #[test]
    fn only_the_web_app_may_send_books() {
        assert!(is_web_app("https://pageturn-ebook-reader.vercel.app"));
        assert!(!is_web_app(
            "https://pageturn-ebook-reader.vercel.app.evil.example"
        ));
        assert!(!is_web_app(""));
    }
}
