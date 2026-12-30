mod download;
mod inbox;
mod publisher;
mod receiver;
mod saver;

use inbox::Inbox;
use receiver::Receiver;
use saver::Saver;
use tauri::AppHandle;
#[cfg(desktop)]
use tauri::Manager;
use tauri_plugin_opener::OpenerExt;

#[tauri::command]
fn open_outside(app: AppHandle, url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://") || url.starts_with("mailto:")) {
        return Err("Only web and e-mail addresses open outside the app".into());
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|error| error.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _| {
        inbox::add_paths(app, args.into_iter().skip(1));
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }));

    builder
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Inbox::default())
        .manage(Receiver::default())
        .manage(Saver::default())
        .register_uri_scheme_protocol("incoming", |context, request| {
            inbox::serve(context.app_handle(), request.uri().path())
        })
        .register_asynchronous_uri_scheme_protocol("download", |_, request, responder| {
            download::serve(request.uri().query().map(str::to_owned), responder)
        })
        .invoke_handler(tauri::generate_handler![
            open_outside,
            inbox::take_incoming,
            inbox::drop_incoming,
            receiver::start_receiving,
            receiver::stop_receiving,
            saver::begin_save,
            saver::save_part,
            saver::finish_save,
        ])
        .setup(|app| {
            inbox::empty_cache(app.handle());
            #[cfg(desktop)]
            inbox::add_paths(app.handle(), std::env::args().skip(1));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Pageturn could not start")
        .run(|_app, _event| {
            #[cfg(target_os = "android")]
            if let tauri::RunEvent::Opened { urls } = _event {
                inbox::add_urls(_app, urls);
            }
        });
}
