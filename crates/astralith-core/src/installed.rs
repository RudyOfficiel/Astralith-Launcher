//! Suivi des versions installées (`installed.json`).

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::error::CoreError;
use crate::paths::{validate_tag, Paths};
use crate::storage::write_json_atomic;

/// Version téléchargée et vérifiée, prête à être lancée.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledVersion {
    /// Étiquette de la version (ex. `v0.1.2`).
    pub tag: String,
    /// Nom du fichier installé (ex. `astralith.exe`).
    pub asset_name: String,
    /// Taille du fichier en octets.
    pub size: u64,
    /// Empreinte SHA-256 du fichier installé.
    pub sha256: String,
    /// Date d'installation, en secondes depuis le 1er janvier 1970 (UTC).
    pub installed_at: u64,
}

fn load_index(paths: &Paths) -> BTreeMap<String, InstalledVersion> {
    fs::read_to_string(paths.installed_file())
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

fn save_index(paths: &Paths, index: &BTreeMap<String, InstalledVersion>) -> Result<(), CoreError> {
    paths.ensure_root()?;
    write_json_atomic(&paths.installed_file(), index)
}

/// Chemin du programme d'une version installée.
pub fn executable_path(paths: &Paths, installed: &InstalledVersion) -> PathBuf {
    paths
        .version_dir(&installed.tag)
        .join(&installed.asset_name)
}

/// Renvoie la version installée si son fichier est encore présent sur le disque.
pub fn installed_for(paths: &Paths, tag: &str) -> Option<InstalledVersion> {
    let index = load_index(paths);
    let installed = index.get(tag)?;
    if executable_path(paths, installed).is_file() {
        Some(installed.clone())
    } else {
        None
    }
}

/// Liste les versions installées dont le fichier existe encore, de la plus récente à la plus ancienne.
pub fn list_installed(paths: &Paths) -> Vec<InstalledVersion> {
    let mut versions: Vec<InstalledVersion> = load_index(paths)
        .into_values()
        .filter(|installed| executable_path(paths, installed).is_file())
        .collect();
    versions.sort_by(|a, b| {
        b.installed_at
            .cmp(&a.installed_at)
            .then_with(|| b.tag.cmp(&a.tag))
    });
    versions
}

/// Ajoute (ou remplace) une version dans la liste des versions installées.
pub fn record_installed(paths: &Paths, installed: InstalledVersion) -> Result<(), CoreError> {
    validate_tag(&installed.tag)?;
    let mut index = load_index(paths);
    index.insert(installed.tag.clone(), installed);
    save_index(paths, &index)
}

/// Secondes écoulées depuis le 1er janvier 1970 (UTC).
pub fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_paths(tag: &str) -> Paths {
        let unique = format!(
            "astralith-installed-{tag}-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        );
        Paths::new(std::env::temp_dir().join(unique))
    }

    fn sample(tag: &str, installed_at: u64) -> InstalledVersion {
        InstalledVersion {
            tag: tag.to_string(),
            asset_name: "astralith.exe".to_string(),
            size: 1234,
            sha256: "0".repeat(64),
            installed_at,
        }
    }

    #[test]
    fn list_only_returns_versions_whose_file_exists() {
        let paths = temp_paths("list");
        let old = sample("v0.1.1", 100);
        let new = sample("v0.1.2", 200);
        for item in [&old, &new] {
            fs::create_dir_all(paths.version_dir(&item.tag)).unwrap();
            fs::write(executable_path(&paths, item), b"exe").unwrap();
            record_installed(&paths, item.clone()).unwrap();
        }
        assert_eq!(list_installed(&paths), vec![new.clone(), old.clone()]);
        assert_eq!(installed_for(&paths, "v0.1.2"), Some(new));
        // Un fichier supprimé à la main ne compte plus comme installé.
        fs::remove_file(executable_path(&paths, &old)).unwrap();
        assert_eq!(list_installed(&paths).len(), 1);
        assert_eq!(installed_for(&paths, "v0.1.1"), None);
        let _ = fs::remove_dir_all(paths.root());
    }
}
