use base64::{engine::general_purpose::STANDARD, Engine};
use std::{collections::HashMap, fs::File, io::Write, sync::Mutex};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FsExt, OpenOptions};

#[derive(Default)]
pub struct Saver(Mutex<(u32, HashMap<u32, File>)>);

#[tauri::command]
pub async fn begin_save(
    app: AppHandle,
    saver: State<'_, Saver>,
    name: String,
) -> Result<Option<u32>, String> {
    let (sender, chosen) = std::sync::mpsc::channel();
    app.dialog()
        .file()
        .set_file_name(name)
        .save_file(move |path| {
            let _ = sender.send(path);
        });
    let Some(path) = chosen.recv().map_err(|error| error.to_string())? else {
        return Ok(None);
    };
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    let file = app
        .fs()
        .open(path, options)
        .map_err(|error| error.to_string())?;
    let mut saver = saver.0.lock().unwrap();
    saver.0 += 1;
    let id = saver.0;
    saver.1.insert(id, file);
    Ok(Some(id))
}

#[tauri::command]
pub async fn save_part(saver: State<'_, Saver>, id: u32, part: String) -> Result<(), String> {
    let bytes = STANDARD.decode(part).map_err(|error| error.to_string())?;
    let mut saver = saver.0.lock().unwrap();
    saver
        .1
        .get_mut(&id)
        .ok_or("No file is being saved")?
        .write_all(&bytes)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn finish_save(saver: State<'_, Saver>, id: u32) -> Result<(), String> {
    let file = saver.0.lock().unwrap().1.remove(&id);
    file.ok_or("No file is being saved")?
        .sync_all()
        .map_err(|error| error.to_string())
}
