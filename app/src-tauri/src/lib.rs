use base64::Engine;
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    AppHandle, Emitter, Manager, RunEvent, Wry,
};

/// Shared native state.
pub struct NativeState {
    /// Files opened before the frontend was ready to receive events.
    pending_files: Mutex<Vec<String>>,
    /// Recent-files list (mirrors the JS Store copy for the native menu).
    recent: Mutex<Vec<String>>,
    /// Current appearance mode for the View ▸ Appearance checkmarks.
    appearance: Mutex<String>,
    /// Set by the frontend once its `file-opened` listener is attached.
    frontend_ready: AtomicBool,
}

impl Default for NativeState {
    fn default() -> Self {
        Self {
            pending_files: Mutex::new(Vec::new()),
            recent: Mutex::new(Vec::new()),
            appearance: Mutex::new("system".to_string()),
            frontend_ready: AtomicBool::new(false),
        }
    }
}

#[derive(Serialize, Clone)]
struct FileInfo {
    mtime_ms: u64,
    size: u64,
}

/* ------------------------------------------------------------------ */
/* File commands                                                       */
/* ------------------------------------------------------------------ */

/// Refuse to buffer absurdly large files before text validation happens in
/// the frontend (document formats cap at a few MB; this only prevents an
/// accidental multi-GB read from exhausting memory).
const MAX_READ_BYTES: u64 = 64 * 1024 * 1024;

#[tauri::command]
fn read_text(path: String) -> Result<String, String> {
    let size = std::fs::metadata(&path)
        .map_err(|e| format!("Cannot read {path}: {e}"))?
        .len();
    if size > MAX_READ_BYTES {
        return Err(format!(
            "{path} exceeds the {MAX_READ_BYTES}-byte read limit."
        ));
    }
    std::fs::read_to_string(&path).map_err(|e| format!("Cannot read {path}: {e}"))
}

/// Legacy (v1) character flattening: every character outside `[A-Za-z0-9._-]`
/// becomes `_`. Two different paths can flatten to the same string
/// (`/docs/a b.excalidraw` and `/docs/a_b.excalidraw`), so this name alone is
/// NOT a safe draft identity — see `draft_file_name`.
fn draft_flatten(key: &str) -> String {
    key.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-') {
                c
            } else {
                '_'
            }
        })
        .collect()
}

/// FNV-1a 64-bit over the UTF-8 bytes of the full key. Non-cryptographic but
/// collision-free for the handful of drafts a workspace holds; fixed vectors
/// are asserted here AND in `app/src/lib/platform.test.ts` so the frontend's
/// `sameDraftKey` mirror cannot drift from the native file names.
fn draft_key_hash(key: &str) -> String {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in key.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    format!("{hash:016x}")
}

/// Crash-recovery drafts must survive a crash DURING their own write, so they
/// go through the same temp+fsync+rename path as documents. `key` is the
/// frontend's document path.
///
/// v2 names embed a hash of the full key so distinct paths can never share one
/// draft file. The un-hashed v1 name is the legacy format: it is read once,
/// copied to the v2 name, and removed ONLY after the copy reads back
/// byte-identical (see `load_draft`).
fn draft_file_name(key: &str) -> String {
    format!("{}.{}.json", draft_flatten(key), draft_key_hash(key))
}

fn legacy_draft_file_name(key: &str) -> String {
    format!("{}.json", draft_flatten(key))
}

fn write_draft(base: &std::path::Path, key: &str, contents: &str) -> Result<(), String> {
    write_atomic(&base.join(draft_file_name(key)), contents.as_bytes())
}

/// Load a draft, migrating a legacy un-hashed file on first read.
///
/// Invariants:
/// - The legacy bytes are removed ONLY after the v2 file was written and read
///   back byte-identical — never on a guess.
/// - A failed migration still returns the legacy content (no recovery data is
///   lost) and leaves the legacy file in place for a later attempt.
/// - Any unreadable state maps to `None` so a draft problem can never make the
///   real document unopenable (the frontend still guards against drafts that
///   parse as text but not as a scene).
fn load_draft(base: &std::path::Path, key: &str) -> Option<String> {
    let new_path = base.join(draft_file_name(key));
    if let Ok(contents) = std::fs::read_to_string(&new_path) {
        return Some(contents);
    }
    // v2 name missing or unreadable: consult the legacy name for migration.
    let legacy_path = base.join(legacy_draft_file_name(key));
    let legacy = std::fs::read(&legacy_path).ok()?;
    let content = String::from_utf8(legacy.clone()).ok()?;
    if write_atomic(&new_path, &legacy).is_ok()
        && std::fs::read(&new_path)
            .map(|read_back| read_back == legacy)
            .unwrap_or(false)
    {
        // Verified migration: the bytes now exist under the collision-free
        // key, so the ambiguous legacy name can no longer resurrect stale
        // content after a later clean save.
        let _ = std::fs::remove_file(&legacy_path);
    }
    Some(content)
}

fn remove_draft_file(path: &std::path::Path) -> Result<(), String> {
    match std::fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("Cannot delete draft: {e}")),
    }
}

/// Delete both generations of a document's draft. Callers only reach this when
/// recovery is known to be unnecessary for that key (document saved clean, the
/// draft matched disk, the user consented to dropping a damaged draft, or the
/// document was renamed away), so removing the legacy name here cannot destroy
/// the only copy of unsaved work for THIS key. Legacy is removed first: if
/// that fails, the fresh v2 file still exists and wins on the next load.
fn delete_draft(base: &std::path::Path, key: &str) -> Result<(), String> {
    remove_draft_file(&base.join(legacy_draft_file_name(key)))?;
    remove_draft_file(&base.join(draft_file_name(key)))
}

#[tauri::command]
fn draft_save(app: AppHandle, key: String, contents: String) -> Result<(), String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Cannot resolve app data dir: {e}"))?;
    write_draft(&dir, &key, &contents)
}

#[tauri::command]
fn draft_load(app: AppHandle, key: String) -> Option<String> {
    // Never errors: an unreadable draft must not block opening the real file.
    let dir = app.path().app_data_dir().ok()?;
    load_draft(&dir, &key)
}

#[tauri::command]
fn draft_delete(app: AppHandle, key: String) -> Result<(), String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Cannot resolve app data dir: {e}"))?;
    delete_draft(&dir, &key)
}

/// True rename for the document title: move on disk, never overwrite an
/// existing destination (silent data loss guard).
#[tauri::command]
fn rename_file(src: String, dst: String) -> Result<(), String> {
    let source = std::path::Path::new(&src);
    let destination = std::path::Path::new(&dst);
    if !source.is_absolute()
        || !destination.is_absolute()
        || source.parent() != destination.parent()
        || source.file_name().is_none()
        || destination.file_name().is_none()
        || source.extension() != destination.extension()
    {
        return Err("Rename requires paths in the same directory with the same extension.".into());
    }
    rename_without_replacement(source, destination)
        .map_err(|e| format!("Cannot rename {src} to {dst}: {e}"))
}

#[cfg(target_os = "macos")]
fn rename_without_replacement(src: &std::path::Path, dst: &std::path::Path) -> std::io::Result<()> {
    use std::os::unix::ffi::OsStrExt;
    let src = std::ffi::CString::new(src.as_os_str().as_bytes())?;
    let dst = std::ffi::CString::new(dst.as_os_str().as_bytes())?;
    // RENAME_EXCL checks and moves in one filesystem operation, including
    // dangling symlinks. A separate exists() check permits data-loss races.
    let result = unsafe { libc::renamex_np(src.as_ptr(), dst.as_ptr(), libc::RENAME_EXCL) };
    if result == 0 {
        Ok(())
    } else {
        Err(std::io::Error::last_os_error())
    }
}

#[cfg(not(target_os = "macos"))]
fn rename_without_replacement(
    _src: &std::path::Path,
    _dst: &std::path::Path,
) -> std::io::Result<()> {
    Err(std::io::Error::new(
        std::io::ErrorKind::Unsupported,
        "Safe rename is currently available only on macOS.",
    ))
}

/// Atomic write: temp file in the same directory + fsync + rename, so a
/// crash mid-write can never truncate the original document.
fn write_atomic(path: &std::path::Path, bytes: &[u8]) -> Result<(), String> {
    use std::io::Write;
    let dir = path
        .parent()
        .ok_or_else(|| "Invalid file path".to_string())?;
    let file_name = path
        .file_name()
        .ok_or_else(|| "Invalid file path".to_string())?
        .to_string_lossy()
        .to_string();
    let tmp = dir.join(format!(".{file_name}.{}.tmp", std::process::id()));
    let result = (|| -> Result<(), String> {
        let mut f = std::fs::File::create(&tmp).map_err(|e| e.to_string())?;
        f.write_all(bytes).map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
        drop(f);
        std::fs::rename(&tmp, path).map_err(|e| e.to_string())
    })();
    if result.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    result
}

#[tauri::command]
fn save_text_atomic(path: String, contents: String) -> Result<(), String> {
    write_atomic(std::path::Path::new(&path), contents.as_bytes())
}

#[tauri::command]
fn save_bytes_b64(path: String, data: String) -> Result<(), String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data)
        .map_err(|e| e.to_string())?;
    write_atomic(std::path::Path::new(&path), &bytes)
}

#[tauri::command]
fn file_info(path: String) -> Result<Option<FileInfo>, String> {
    match std::fs::metadata(&path) {
        Ok(md) => {
            let mtime_ms = md
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);
            Ok(Some(FileInfo {
                mtime_ms,
                size: md.len(),
            }))
        }
        Err(_) => Ok(None),
    }
}

#[tauri::command]
fn reveal_in_finder(path: String) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .args(["-R", &path])
            .status()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(target_os = "macos"))]
    {
        let dir = std::path::Path::new(&path)
            .parent()
            .map(|p| p.display().to_string())
            .unwrap_or_default();
        std::process::Command::new("xdg-open")
            .arg(&dir)
            .status()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
}

/* ------------------------------------------------------------------ */
/* File-open delivery (cold start, single instance, menus)             */
/* ------------------------------------------------------------------ */

fn is_supported_document(path: &str) -> bool {
    let path = path.to_ascii_lowercase();
    path.ends_with(".excalidraw") || path.ends_with(".mmd") || path.ends_with(".mermaid")
}

/// Deliver opened files: queue them while the frontend is still booting,
/// emit `file-opened` once it is listening.
fn deliver(app: &AppHandle, paths: Vec<String>) {
    let files: Vec<String> = paths
        .into_iter()
        .filter(|p| is_supported_document(p))
        .collect();
    if files.is_empty() {
        return;
    }
    focus_main_window(app);
    let state = app.state::<NativeState>();
    if state.frontend_ready.load(Ordering::SeqCst) {
        let _ = app.emit("file-opened", files);
    } else {
        state.pending_files.lock().unwrap().extend(files);
    }
}

fn focus_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

/// Resolve symlinks (macOS: /tmp → /private/tmp) so the same file always
/// maps to one document path in the frontend.
#[tauri::command]
fn canonical_path(path: String) -> String {
    std::fs::canonicalize(&path)
        .map(|p| p.display().to_string())
        .unwrap_or(path)
}

#[tauri::command]
fn pending_files(app: AppHandle) -> Vec<String> {
    let state = app.state::<NativeState>();
    let taken = std::mem::take(&mut *state.pending_files.lock().unwrap());
    taken
}

#[tauri::command]
fn set_frontend_ready(app: AppHandle) {
    app.state::<NativeState>()
        .frontend_ready
        .store(true, Ordering::SeqCst);
}

/// Keep the View ▸ Appearance checkmarks in sync with the frontend store.
#[tauri::command]
fn set_appearance_mode(app: AppHandle, mode: String) -> Result<(), String> {
    {
        let state = app.state::<NativeState>();
        let mut current = state.appearance.lock().unwrap();
        if *current == mode {
            return Ok(());
        }
        *current = mode;
    }
    let menu = build_menu(&app).map_err(|e| e.to_string())?;
    app.set_menu(menu).map_err(|e| e.to_string()).map(|_| ())
}

/// Smoke-test hook (scripts/native-smoke.sh): returns the file path to
/// open+edit+save when `LOUPE_SMOKE_SAVE` is set, `None` otherwise.
#[tauri::command]
fn smoke_save_target() -> Option<String> {
    std::env::var("LOUPE_SMOKE_SAVE")
        .ok()
        .filter(|s| !s.is_empty())
}

#[tauri::command]
fn set_recent_files(app: AppHandle, paths: Vec<String>) -> Result<(), String> {
    {
        let state = app.state::<NativeState>();
        *state.recent.lock().unwrap() = paths;
    }
    // Rebuild the File menu so the Open Recent submenu matches.
    let menu = build_menu(&app).map_err(|e| e.to_string())?;
    app.set_menu(menu).map_err(|e| e.to_string())?;
    Ok(())
}

/* ------------------------------------------------------------------ */
/* Native menus                                                        */
/* ------------------------------------------------------------------ */

fn build_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let state = app.state::<NativeState>();
    let recent_paths: Vec<String> = state.recent.lock().unwrap().clone();

    let open = MenuItem::with_id(app, "open", "Open…", true, Some("CmdOrCtrl+O"))?;
    let save = MenuItem::with_id(app, "save", "Save", true, Some("CmdOrCtrl+S"))?;
    let save_as = MenuItem::with_id(app, "save-as", "Save As…", true, Some("Shift+CmdOrCtrl+S"))?;
    let import_svg = MenuItem::with_id(app, "import-svg-asset", "Import SVG…", true, None::<&str>)?;
    let close_tab = MenuItem::with_id(app, "close-tab", "Close Tab", true, Some("CmdOrCtrl+W"))?;

    // Open Recent (empty state shows a disabled placeholder)
    let mut recent_items: Vec<&dyn tauri::menu::IsMenuItem<Wry>> = Vec::new();
    let placeholder: MenuItem<Wry>;
    if recent_paths.is_empty() {
        placeholder = MenuItem::with_id(
            app,
            "recent-empty",
            "No Recent Documents",
            false,
            None::<&str>,
        )?;
        recent_items.push(&placeholder);
    }
    let recent_owned: Vec<MenuItem<Wry>> = recent_paths
        .iter()
        .map(|p| {
            let name = std::path::Path::new(p)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| p.clone());
            MenuItem::with_id(app, format!("recent:{p}"), name, true, None::<&str>)
        })
        .collect::<Result<_, _>>()?;
    for item in &recent_owned {
        recent_items.push(item);
    }
    let recent_menu = Submenu::with_items(app, "Open Recent", true, &recent_items)?;
    drop(recent_items);

    let file_menu = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &open,
            &recent_menu,
            &PredefinedMenuItem::separator(app)?,
            &save,
            &save_as,
            &import_svg,
            &PredefinedMenuItem::separator(app)?,
            &close_tab,
        ],
    )?;

    let undo = PredefinedMenuItem::undo(app, Some("Undo"))?;
    let redo = PredefinedMenuItem::redo(app, Some("Redo"))?;
    let cut = PredefinedMenuItem::cut(app, Some("Cut"))?;
    let copy = PredefinedMenuItem::copy(app, Some("Copy"))?;
    let paste = PredefinedMenuItem::paste(app, Some("Paste"))?;
    let select_all = PredefinedMenuItem::select_all(app, Some("Select All"))?;
    let edit_menu = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &undo,
            &redo,
            &PredefinedMenuItem::separator(app)?,
            &cut,
            &copy,
            &paste,
            &PredefinedMenuItem::separator(app)?,
            &select_all,
        ],
    )?;

    let split_h = MenuItem::with_id(
        app,
        "split-h",
        "Split Editor Side by Side",
        true,
        Some("CmdOrCtrl+\\"),
    )?;
    let split_v = MenuItem::with_id(
        app,
        "split-v",
        "Split Editor Stacked",
        true,
        Some("Shift+CmdOrCtrl+\\"),
    )?;
    let next_tab = MenuItem::with_id(
        app,
        "next-tab",
        "Next Tab",
        true,
        Some("Alt+CmdOrCtrl+Right"),
    )?;
    let prev_tab = MenuItem::with_id(
        app,
        "prev-tab",
        "Previous Tab",
        true,
        Some("Alt+CmdOrCtrl+Left"),
    )?;
    let toggle_inspector = MenuItem::with_id(
        app,
        "toggle-inspector",
        "Toggle Inspector",
        true,
        Some("Shift+CmdOrCtrl+I"),
    )?;
    let appearance = {
        let cur = state.appearance.lock().unwrap().clone();
        let sys = CheckMenuItem::with_id(
            app,
            "appearance-system",
            "System",
            true,
            cur == "system",
            None::<&str>,
        )?;
        let light = CheckMenuItem::with_id(
            app,
            "appearance-light",
            "Light",
            true,
            cur == "light",
            None::<&str>,
        )?;
        let dark = CheckMenuItem::with_id(
            app,
            "appearance-dark",
            "Dark",
            true,
            cur == "dark",
            None::<&str>,
        )?;
        Submenu::with_items(app, "Appearance", true, &[&sys, &light, &dark])?
    };
    let close_group =
        MenuItem::with_id(app, "close-group", "Close Editor Group", true, None::<&str>)?;
    let export_png = MenuItem::with_id(app, "export-png", "Export PNG…", true, None::<&str>)?;
    let export_svg = MenuItem::with_id(app, "export-svg", "Export SVG…", true, None::<&str>)?;
    let view_menu = Submenu::with_items(
        app,
        "View",
        true,
        &[
            &split_h,
            &split_v,
            &close_group,
            &PredefinedMenuItem::separator(app)?,
            &next_tab,
            &prev_tab,
            &toggle_inspector,
            &PredefinedMenuItem::separator(app)?,
            &appearance,
            &PredefinedMenuItem::separator(app)?,
            &export_png,
            &export_svg,
        ],
    )?;

    let hide = PredefinedMenuItem::hide(app, Some("Hide Loupe"))?;
    let hide_others = PredefinedMenuItem::hide_others(app, Some("Hide Others"))?;
    let show_all = PredefinedMenuItem::show_all(app, Some("Show All"))?;
    let quit = PredefinedMenuItem::quit(app, None)?;
    let app_menu = Submenu::with_items(
        app,
        "Loupe",
        true,
        &[
            &hide,
            &hide_others,
            &show_all,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;

    let minimize = PredefinedMenuItem::minimize(app, Some("Minimize"))?;
    let zoom = PredefinedMenuItem::zoom(app, Some("Zoom"))?;
    let close_window = PredefinedMenuItem::close_window(app, Some("Close Window"))?;
    let window_menu = Submenu::with_items(
        app,
        "Window",
        true,
        &[
            &minimize,
            &zoom,
            &PredefinedMenuItem::separator(app)?,
            &close_window,
        ],
    )?;

    let menu = Menu::with_items(
        app,
        &[&app_menu, &file_menu, &edit_menu, &view_menu, &window_menu],
    )?;
    Ok(menu)
}

/* ------------------------------------------------------------------ */
/* Setup                                                               */
/* ------------------------------------------------------------------ */

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            // Another instance launched with file arguments (Windows/Linux;
            // macOS double-clicks go through RunEvent::Opened instead).
            let files: Vec<String> = argv
                .into_iter()
                .skip(1)
                .filter(|a| is_supported_document(a))
                .collect();
            deliver(app, files);
        }))
        .manage(NativeState::default())
        .invoke_handler(tauri::generate_handler![
            read_text,
            draft_save,
            draft_load,
            draft_delete,
            rename_file,
            save_text_atomic,
            save_bytes_b64,
            file_info,
            reveal_in_finder,
            canonical_path,
            pending_files,
            set_frontend_ready,
            set_recent_files,
            set_appearance_mode,
            smoke_save_target,
        ])
        .on_menu_event(|app, event| {
            let id = event.id().0.clone();
            if let Some(path) = id.strip_prefix("recent:") {
                deliver(&app.clone(), vec![path.to_string()]);
                return;
            }
            let _ = app.emit("menu-action", id);
        })
        .setup(|app| {
            // Cold launch: files passed as CLI args (mainly Windows/Linux).
            let argv_files: Vec<String> = std::env::args()
                .skip(1)
                .filter(|a| is_supported_document(a))
                .collect();
            if !argv_files.is_empty() {
                let handle = app.handle().clone();
                deliver(&handle, argv_files);
            }

            let menu = build_menu(&app.handle().clone())?;
            app.set_menu(menu)?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Loupe");

    app.run(|app_handle, event| {
        if let RunEvent::Opened { urls, .. } = event {
            let files: Vec<String> = urls
                .iter()
                .filter_map(|u| u.to_file_path().ok())
                .map(|p| p.display().to_string())
                .collect();
            deliver(app_handle, files);
        }
    });
}

/* ------------------------------------------------------------------ */
/* Tests — exercise the REAL command functions against a real FS       */
/* ------------------------------------------------------------------ */

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rename_rejects_cross_directory_or_extension() {
        let dir = scratch("rename-invalid");
        let source = dir.join("source.excalidraw");
        let subdir = dir.join("other");
        std::fs::create_dir_all(&subdir).unwrap();
        std::fs::write(&source, "original").unwrap();
        let cross_directory = subdir.join("destination.excalidraw");
        let wrong_extension = dir.join("destination.mmd");
        for destination in [&cross_directory, &wrong_extension] {
            assert!(rename_file(
                source.display().to_string(),
                destination.display().to_string()
            )
            .is_err());
            assert!(!destination.exists());
        }
        assert_eq!(std::fs::read_to_string(source).unwrap(), "original");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    #[cfg(target_os = "macos")]
    fn concurrent_renames_never_replace_a_winner() {
        let dir = scratch("rename-race");
        let a = dir.join("a.excalidraw");
        let b = dir.join("b.excalidraw");
        let destination = dir.join("result.excalidraw");
        std::fs::write(&a, "a").unwrap();
        std::fs::write(&b, "b").unwrap();
        let barrier = std::sync::Arc::new(std::sync::Barrier::new(3));
        let workers: Vec<_> = [a.clone(), b.clone()]
            .into_iter()
            .map(|source| {
                let barrier = barrier.clone();
                let destination = destination.clone();
                std::thread::spawn(move || {
                    barrier.wait();
                    rename_file(
                        source.display().to_string(),
                        destination.display().to_string(),
                    )
                })
            })
            .collect();
        barrier.wait();
        let successes = workers
            .into_iter()
            .map(|worker| worker.join().unwrap())
            .filter(Result::is_ok)
            .count();
        assert_eq!(successes, 1);
        let winner = std::fs::read_to_string(&destination).unwrap();
        let remaining = if a.exists() { &a } else { &b };
        let loser = std::fs::read_to_string(remaining).unwrap();
        assert_ne!(winner, loser);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    #[cfg(unix)]
    fn rename_file_refuses_a_dangling_symlink_destination() {
        use std::os::unix::fs::symlink;
        let dir = scratch("rename-dangling");
        let source = dir.join("source.excalidraw");
        let destination = dir.join("destination.excalidraw");
        let missing = dir.join("missing.excalidraw");
        std::fs::write(&source, "source contents").unwrap();
        symlink(&missing, &destination).unwrap();
        let result = rename_file(
            source.display().to_string(),
            destination.display().to_string(),
        );
        assert!(
            result.is_err(),
            "a dangling symlink must count as an existing destination"
        );
        assert_eq!(std::fs::read_to_string(&source).unwrap(), "source contents");
        assert_eq!(std::fs::read_link(&destination).unwrap(), missing);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn rename_file_moves_without_duplicates_and_refuses_collisions() {
        let dir = scratch("rename");
        let a = dir.join("a.excalidraw");
        let b = dir.join("b.excalidraw");
        std::fs::write(&a, "content-a").unwrap();
        // Normal move: source gone, destination holds the bytes.
        rename_file(a.display().to_string(), b.display().to_string()).unwrap();
        assert!(!a.exists(), "source must not remain after a true rename");
        assert_eq!(std::fs::read_to_string(&b).unwrap(), "content-a");
        // Collision: refused, destination untouched.
        let c = dir.join("c.excalidraw");
        std::fs::write(&c, "content-c").unwrap();
        let result = rename_file(c.display().to_string(), b.display().to_string());
        assert!(result.is_err(), "existing destination must be refused");
        assert_eq!(std::fs::read_to_string(&b).unwrap(), "content-a");
        assert_eq!(std::fs::read_to_string(&c).unwrap(), "content-c");
        // Missing source: refused.
        let missing = dir.join("missing.excalidraw");
        assert!(rename_file(
            missing.display().to_string(),
            dir.join("x.excalidraw").display().to_string()
        )
        .is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn draft_file_names_are_collision_free_and_writes_stay_atomic() {
        let dir = scratch("drafts");
        // Fixed vector — mirrored in app/src/lib/platform.test.ts.
        assert_eq!(
            draft_file_name("/docs/a.excalidraw"),
            "_docs_a.excalidraw.b0ec8b672d0cc7d5.json"
        );
        assert_eq!(
            legacy_draft_file_name("/docs/a.excalidraw"),
            "_docs_a.excalidraw.json"
        );
        // Two paths sharing the legacy flattened name get distinct v2 files.
        assert_ne!(
            draft_file_name("/docs/a b.excalidraw"),
            draft_file_name("/docs/a_b.excalidraw")
        );
        assert_eq!(
            draft_key_hash("/docs/a b.excalidraw"),
            "d0c7de67e21b7243",
            "fixed hash vector mirrored by the frontend"
        );
        assert_eq!(draft_key_hash("/docs/a_b.excalidraw"), "0597afc87725a6a2");

        write_draft(&dir, "/docs/a.excalidraw", "{\"v\":2}").unwrap();
        let written = dir.join("_docs_a.excalidraw.b0ec8b672d0cc7d5.json");
        assert_eq!(std::fs::read_to_string(&written).unwrap(), "{\"v\":2}");
        let entries: Vec<_> = std::fs::read_dir(&dir)
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        assert_eq!(
            entries.len(),
            1,
            "no temp leftovers after atomic draft write"
        );
        // Overwrite keeps exactly one file (rename replaces, no duplicate).
        write_draft(&dir, "/docs/a.excalidraw", "{\"v\":3}").unwrap();
        assert_eq!(std::fs::read_to_string(&written).unwrap(), "{\"v\":3}");
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn legacy_draft_migrates_once_and_is_isolated_per_exact_key() {
        let dir = scratch("legacy-migrate");
        let key = "/docs/a b.excalidraw";
        std::fs::write(dir.join(legacy_draft_file_name(key)), "{\"v\":1}").unwrap();

        // First read returns the legacy content AND migrates it.
        assert_eq!(load_draft(&dir, key).as_deref(), Some("{\"v\":1}"));
        let migrated = dir.join(draft_file_name(key));
        assert_eq!(std::fs::read_to_string(&migrated).unwrap(), "{\"v\":1}");
        assert!(
            !dir.join(legacy_draft_file_name(key)).exists(),
            "verified migration removes the ambiguous legacy name"
        );

        // The migrated content is visible only under the exact hashed key;
        // the path that used to collide reads nothing.
        assert_eq!(load_draft(&dir, "/docs/a_b.excalidraw"), None);

        // Subsequent reads come from the v2 file directly.
        std::fs::write(&migrated, "{\"v\":2}").unwrap();
        assert_eq!(load_draft(&dir, key).as_deref(), Some("{\"v\":2}"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn failed_legacy_migration_keeps_the_legacy_bytes_and_returns_content() {
        let dir = scratch("legacy-fail");
        let key = "/docs/a b.excalidraw";
        std::fs::write(dir.join(legacy_draft_file_name(key)), "{\"v\":1}").unwrap();
        // Occupy the v2 destination so the atomic write cannot succeed.
        std::fs::create_dir(dir.join(draft_file_name(key))).unwrap();

        assert_eq!(
            load_draft(&dir, key).as_deref(),
            Some("{\"v\":1}"),
            "a failed migration must not hide the recovery content"
        );
        assert!(
            dir.join(legacy_draft_file_name(key)).exists(),
            "legacy bytes are never deleted without a verified copy"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn delete_draft_removes_both_generations_and_tolerates_missing_files() {
        let dir = scratch("legacy-delete");
        let key = "/docs/a b.excalidraw";
        std::fs::write(dir.join(legacy_draft_file_name(key)), "{\"v\":1}").unwrap();
        write_draft(&dir, key, "{\"v\":2}").unwrap();

        delete_draft(&dir, key).unwrap();
        assert!(!dir.join(legacy_draft_file_name(key)).exists());
        assert!(!dir.join(draft_file_name(key)).exists());
        // Missing files are not an error (save/close flows call this blindly).
        delete_draft(&dir, key).unwrap();
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn supported_document_paths_include_mermaid_and_excalidraw_only() {
        for path in [
            "/docs/diagram.excalidraw",
            "/docs/diagram.MMD",
            "/docs/diagram.MERMAID",
        ] {
            assert!(is_supported_document(path), "{path}");
        }
        for path in [
            "/docs/diagram.svg",
            "/docs/diagram.mmd.txt",
            "/docs/.mmd-backup",
        ] {
            assert!(!is_supported_document(path), "{path}");
        }
    }

    #[test]
    fn read_text_rejects_files_above_the_size_limit() {
        let dir = scratch("read-limit");
        let path = dir.join("huge.mmd");
        let file = std::fs::File::create(&path).unwrap();
        file.set_len(64 * 1024 * 1024 + 1).unwrap();
        drop(file);
        let result = read_text(path.display().to_string());
        assert!(
            result.is_err(),
            "oversized read must be refused before buffering"
        );
        let small = dir.join("small.mmd");
        std::fs::write(&small, "graph TD\nA --> B\n").unwrap();
        assert_eq!(
            read_text(small.display().to_string()).unwrap(),
            "graph TD\nA --> B\n"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn bundle_registers_mermaid_and_excalidraw() {
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let associations = config["bundle"]["fileAssociations"].as_array().unwrap();
        for extension in ["mmd", "mermaid", "excalidraw"] {
            assert!(
                associations.iter().any(|item| item["ext"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|value| value.as_str() == Some(extension))),
                "{extension}"
            );
        }
    }

    fn scratch(tag: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("loupe-test-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn save_text_atomic_writes_content_and_leaves_no_temp_file() {
        let dir = scratch("atomic");
        let path = dir.join("doc.excalidraw");
        let body = "{\"type\":\"excalidraw\",\"version\":2,\"elements\":[]}";

        save_text_atomic(path.display().to_string(), body.to_string()).unwrap();

        assert_eq!(std::fs::read_to_string(&path).unwrap(), body);
        let entries: Vec<_> = std::fs::read_dir(&dir)
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        assert_eq!(
            entries,
            vec![std::ffi::OsString::from("doc.excalidraw")],
            "no .tmp leftovers after atomic write"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn save_text_atomic_overwrites_existing_file_in_place() {
        let dir = scratch("overwrite");
        let path = dir.join("doc.excalidraw");
        save_text_atomic(path.display().to_string(), "old".into()).unwrap();
        save_text_atomic(path.display().to_string(), "new-content".into()).unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "new-content");
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn save_bytes_b64_roundtrips_binary_export_payload() {
        let dir = scratch("bytes");
        let path = dir.join("export.png");
        let data: Vec<u8> = vec![0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 255];
        let b64 = base64::engine::general_purpose::STANDARD.encode(&data);

        save_bytes_b64(path.display().to_string(), b64).unwrap();

        assert_eq!(std::fs::read(&path).unwrap(), data);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn file_info_reports_size_and_mtime_and_none_for_missing() {
        let dir = scratch("info");
        let path = dir.join("doc.excalidraw");
        save_text_atomic(path.display().to_string(), "12345".into()).unwrap();

        let info = file_info(path.display().to_string())
            .unwrap()
            .expect("info");
        assert_eq!(info.size, 5);
        assert!(info.mtime_ms > 0);

        let missing = file_info(dir.join("nope.excalidraw").display().to_string()).unwrap();
        assert!(missing.is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn external_change_is_visible_through_file_info_mtime() {
        // The "never overwrite silently" guard depends on mtime moving when
        // another program rewrites the file.
        let dir = scratch("mtime");
        let path = dir.join("doc.excalidraw");
        save_text_atomic(path.display().to_string(), "v1".into()).unwrap();
        let first = file_info(path.display().to_string()).unwrap().unwrap();

        std::thread::sleep(std::time::Duration::from_millis(20));
        save_text_atomic(path.display().to_string(), "v2-from-another-program".into()).unwrap();
        let second = file_info(path.display().to_string()).unwrap().unwrap();

        assert!(
            second.mtime_ms >= first.mtime_ms && second.size != first.size,
            "mtime/size must reveal the external change"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
