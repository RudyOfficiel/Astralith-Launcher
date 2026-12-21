//! Application de bureau Astralith Launcher (Tauri 2).
//!
//! Toute la logique (réglages, versions GitHub, téléchargement, lancement) vit dans la
//! bibliothèque `astralith-core`. Ce module ne fait que la relier à l'interface.

mod commands;

use std::collections::HashMap;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

use astralith_core::paths::Paths;
use astralith_core::releases::ReleaseInfo;
use tauri::Manager;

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
