use base64::{engine::general_purpose::STANDARD, Engine};
use std::{fs::File, io::Write, sync::Mutex};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FsExt, OpenOptions};

#[derive(Default)]
pub struct Saver(Mutex<Option<File>>);

#[tauri::command]
pub async fn begin_save(
    app: AppHandle,
    saver: State<'_, Saver>,
    name: String,
) -> Result<bool, String> {
    let (sender, chosen) = std::sync::mpsc::channel();
    app.dialog()
        .file()
        .set_file_name(name)
        .save_file(move |path| {
            let _ = sender.send(path);
        });
    let Some(path) = chosen.recv().map_err(|error| error.to_string())? else {
        return Ok(false);
    };
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    let file = app
        .fs()
        .open(path, options)
        .map_err(|error| error.to_string())?;
    *saver.0.lock().unwrap() = Some(file);
    Ok(true)
}

#[tauri::command]
pub async fn save_part(saver: State<'_, Saver>, part: String) -> Result<(), String> {
    let bytes = STANDARD.decode(part).map_err(|error| error.to_string())?;
    let mut file = saver.0.lock().unwrap();
    file.as_mut()
        .ok_or("No file is being saved")?
        .write_all(&bytes)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn finish_save(saver: State<'_, Saver>) -> Result<(), String> {
    let file = saver.0.lock().unwrap().take();
    file.ok_or("No file is being saved")?
        .sync_all()
        .map_err(|error| error.to_string())
}
