//! Commandes Tauri : fines enveloppes autour de `astralith-core`.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use astralith_core::install::{install_release as core_install, InstallProgress};
use astralith_core::installed::{list_installed as core_list_installed, InstalledVersion};
use astralith_core::launch::launch_game as core_launch;
use astralith_core::paths::validate_tag;
use astralith_core::releases::{fetch_releases, RELEASES_API_URL};
use astralith_core::settings::{load_settings, save_settings, validate_player_name, Settings};
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

use crate::AppState;

/// Données envoyées à l'interface au démarrage.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Bootstrap {
    pub settings: Settings,
    pub installed: Vec<InstalledVersion>,
    pub paths: PathsInfo,
    pub app_version: String,
    pub platform: String,
    pub releases_url: String,
    pub game_repo: String,
}

/// Emplacements affichés dans l'interface.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PathsInfo {
    pub root: String,
    pub versions: String,
    pub game: String,
    pub saves: String,
}

/// Avancement d'un téléchargement envoyé à l'interface (`install://progress`).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct InstallProgressEvent {
    tag: String,
    downloaded: u64,
    total: u64,
    percent: f64,
}

/// État initial : réglages, versions installées et chemins utiles.
#[tauri::command]
pub fn get_bootstrap(state: State<'_, AppState>) -> Bootstrap {
    let paths = &state.paths;
    Bootstrap {
        settings: load_settings(paths),
        installed: core_list_installed(paths),
        paths: PathsInfo {
            root: paths.root().to_string_lossy().to_string(),
            versions: paths.versions_dir().to_string_lossy().to_string(),
            game: paths.game_dir().to_string_lossy().to_string(),
            saves: paths.saves_dir().to_string_lossy().to_string(),
        },
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        releases_url: RELEASES_API_URL.to_string(),
        game_repo: format!(
            "{}/{}",
            astralith_core::releases::GAME_OWNER,
            astralith_core::releases::GAME_REPO
        ),
    }
}

/// Enregistre le pseudo choisi (premier démarrage ou modification).
#[tauri::command]
pub fn save_player_name(state: State<'_, AppState>, name: String) -> Result<Settings, String> {
    let clean = validate_player_name(&name).map_err(|error| error.to_string())?;
    let mut settings = load_settings(&state.paths);
    settings.player_name = clean;
    settings.onboarding_completed = true;
    save_settings(&state.paths, &settings).map_err(|error| error.to_string())
}

/// Mémorise la version sélectionnée dans les réglages.
#[tauri::command]
pub fn select_release(state: State<'_, AppState>, tag: String) -> Result<Settings, String> {
    validate_tag(&tag).map_err(|error| error.to_string())?;
    let mut settings = load_settings(&state.paths);
    settings.selected_release = Some(tag);
    save_settings(&state.paths, &settings).map_err(|error| error.to_string())
}

/// Renvoie la liste des versions publiées sur GitHub (mise en cache, ou rechargée si `refresh`).
#[tauri::command]
pub async fn list_releases(
    state: State<'_, AppState>,
    refresh: bool,
) -> Result<Vec<astralith_core::releases::ReleaseInfo>, String> {
    if !refresh {
        let cached = state
            .releases
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone();
        if let Some(releases) = cached {
            return Ok(releases);
        }
    }
    let releases = fetch_releases_from_github().await?;
    *state
        .releases
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(releases.clone());
    Ok(releases)
}

/// Liste les versions installées sur ce PC.
#[tauri::command]
pub fn list_installed(state: State<'_, AppState>) -> Vec<InstalledVersion> {
    core_list_installed(&state.paths)
}

/// Télécharge et installe une version, puis renvoie ses informations.
#[tauri::command]
pub async fn install_release(
    app: AppHandle,
    state: State<'_, AppState>,
    tag: String,
) -> Result<InstalledVersion, String> {
    validate_tag(&tag).map_err(|error| error.to_string())?;
    let release = find_release(&state, &tag).await?;
    if release.asset.is_none() {
        return Err(format!(
            "La version {tag} n'a pas de fichier pour Windows 64 bits."
        ));
    }

    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut cancels = state
            .cancels
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if cancels.contains_key(&tag) {
            return Err("Un téléchargement est déjà en cours pour cette version.".to_string());
        }
        cancels.insert(tag.clone(), Arc::clone(&cancel));
    }

    let paths = state.paths.clone();
    let task_app = app.clone();
    let task_tag = tag.clone();
    let task_cancel = Arc::clone(&cancel);
    let result = tauri::async_runtime::spawn_blocking(move || {
        let mut last_emit = Instant::now() - Duration::from_secs(1);
        let mut last_bucket = -1i32;
        core_install(
            &paths,
            &release,
            &task_cancel,
            &mut |progress: InstallProgress| {
                let total = progress.total.unwrap_or(0);
                let percent = if total > 0 {
                    (progress.downloaded as f64 / total as f64 * 100.0).clamp(0.0, 100.0)
                } else {
                    0.0
                };
                let now = Instant::now();
                let bucket = percent as i32;
                let finished = total > 0 && progress.downloaded >= total;
                if now.duration_since(last_emit) >= Duration::from_millis(70)
                    || bucket != last_bucket
                    || finished
                {
                    last_emit = now;
                    last_bucket = bucket;
                    let _ = task_app.emit(
                        "install://progress",
                        InstallProgressEvent {
                            tag: task_tag.clone(),
                            downloaded: progress.downloaded,
                            total,
                            percent: (percent * 10.0).round() / 10.0,
                        },
                    );
                }
            },
        )
    })
    .await;

    state
        .cancels
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .remove(&tag);

    match result {
        Ok(Ok(installed)) => Ok(installed),
        Ok(Err(error)) => Err(error.to_string()),
        Err(error) => Err(format!(
            "Le téléchargement s'est arrêté de façon inattendue : {error}"
        )),
    }
}

/// Demande l'arrêt du téléchargement en cours pour cette version.
#[tauri::command]
pub fn cancel_install(state: State<'_, AppState>, tag: String) -> bool {
    let cancels = state
        .cancels
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    match cancels.get(&tag) {
        Some(flag) => {
            flag.store(true, Ordering::Relaxed);
            true
        }
        None => false,
    }
}

/// Lance la version installée avec le pseudo du joueur. Renvoie le numéro du processus du jeu.
#[tauri::command]
pub fn launch_game(state: State<'_, AppState>, tag: String) -> Result<u32, String> {
    let settings = load_settings(&state.paths);
    if !settings.onboarding_completed || settings.player_name.is_empty() {
        return Err("Choisis d'abord ton pseudo.".to_string());
    }
    core_launch(&state.paths, &tag, &settings.player_name).map_err(|error| error.to_string())
}

async fn fetch_releases_from_github() -> Result<Vec<astralith_core::releases::ReleaseInfo>, String>
{
    tauri::async_runtime::spawn_blocking(fetch_releases)
        .await
        .map_err(|_| "La lecture des versions a été interrompue.".to_string())?
        .map_err(|error| error.to_string())
}

/// Retrouve une version dans le cache, sinon la recharge depuis GitHub.
async fn find_release(
    state: &State<'_, AppState>,
    tag: &str,
) -> Result<astralith_core::releases::ReleaseInfo, String> {
    {
        let cache = state
            .releases
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(found) = cache
            .as_ref()
            .and_then(|releases| releases.iter().find(|release| release.tag == tag))
        {
            return Ok(found.clone());
        }
    }
    let releases = fetch_releases_from_github().await?;
    let found = releases.iter().find(|release| release.tag == tag).cloned();
    *state
        .releases
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(releases);
    found.ok_or_else(|| format!("La version {tag} est introuvable sur GitHub."))
}
