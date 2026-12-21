//! Application de bureau Astralith Launcher (Tauri 2).
//!
//! Toute la logique (réglages, versions GitHub, téléchargement, lancement) vit dans la
//! bibliothèque `astralith-core`. Ce module ne fait que la relier à l'interface.

mod commands;

use std::collections::HashMap;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use astralith_core::paths::Paths;
use astralith_core::releases::{fetch_releases, ReleaseInfo};
use tauri::{Emitter, Manager};

/// Délai entre deux vérifications automatiques des nouvelles versions du jeu : une heure.
const RELEASES_CHECK_INTERVAL: Duration = Duration::from_secs(60 * 60);

/// Événement envoyé à l'interface quand la vérification horaire trouve une liste différente.
const RELEASES_UPDATED_EVENT: &str = "releases://updated";

/// État partagé par les commandes Tauri.
pub struct AppState {
    /// Emplacements des données du lanceur.
    pub paths: Paths,
    /// Dernière liste de versions reçue de GitHub.
    pub releases: Mutex<Option<Vec<ReleaseInfo>>>,
    /// Drapeaux d'annulation des téléchargements en cours, par étiquette de version.
    pub cancels: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

/// Point d'entrée de l'application.
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let root = app.path().app_data_dir().map_err(|error| {
                std::io::Error::other(format!("dossier de données introuvable : {error}"))
            })?;
            app.manage(AppState {
                paths: Paths::new(root),
                releases: Mutex::new(None),
                cancels: Mutex::new(HashMap::new()),
            });
            spawn_releases_watcher(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_bootstrap,
            commands::save_player_name,
            commands::select_release,
            commands::list_releases,
            commands::list_installed,
            commands::install_release,
            commands::cancel_install,
            commands::launch_game,
        ])
        .run(tauri::generate_context!())
        .expect("Astralith Launcher n'a pas pu démarrer");
}

/// Vérifie toutes les heures si de nouvelles versions du jeu sont sorties sur GitHub.
///
/// La liste est mise en cache pour les commandes (`list_releases`, `install_release`) et
/// envoyée à l'interface avec l'événement `releases://updated` quand elle a changé.
fn spawn_releases_watcher(app: tauri::AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(RELEASES_CHECK_INTERVAL);
        let Ok(releases) = fetch_releases() else {
            // Réseau indisponible ou GitHub en erreur : nouvel essai dans une heure.
            continue;
        };
        let changed = {
            let state = app.state::<AppState>();
            let mut cache = state
                .releases
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            let changed = cache.as_deref() != Some(releases.as_slice());
            *cache = Some(releases.clone());
            changed
        };
        if changed {
            let _ = app.emit(RELEASES_UPDATED_EVENT, &releases);
        }
    });
}
