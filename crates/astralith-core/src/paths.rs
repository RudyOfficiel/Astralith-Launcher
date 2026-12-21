//! Emplacements des fichiers du lanceur.

use std::fs;
use std::path::{Path, PathBuf};

use crate::error::CoreError;

/// Racine des données du lanceur (`%APPDATA%\com.astralith.launcher` sous Windows).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Paths {
    root: PathBuf,
}

impl Paths {
    /// Crée la description des emplacements pour un dossier racine donné.
    pub fn new(root: impl Into<PathBuf>) -> Self {
        Self { root: root.into() }
    }

    /// Dossier racine de toutes les données du lanceur.
    pub fn root(&self) -> &Path {
        &self.root
    }

    /// Réglages du lanceur (`launcher.json`).
    pub fn settings_file(&self) -> PathBuf {
        self.root.join("launcher.json")
    }

    /// Liste des versions installées (`installed.json`).
    pub fn installed_file(&self) -> PathBuf {
        self.root.join("installed.json")
    }

    /// Dossier qui contient un sous-dossier par version installée.
    pub fn versions_dir(&self) -> PathBuf {
        self.root.join("versions")
    }

    /// Dossier d'une version installée (`versions/<étiquette>`).
    pub fn version_dir(&self, tag: &str) -> PathBuf {
        self.versions_dir().join(tag)
    }

    /// Dossier de travail commun du jeu : `saves/` et `aube_config.toml` y sont créés.
    pub fn game_dir(&self) -> PathBuf {
        self.root.join("game")
    }

    /// Dossier des sauvegardes du jeu.
    pub fn saves_dir(&self) -> PathBuf {
        self.game_dir().join("saves")
    }

    /// Crée la racine des données si besoin.
    pub fn ensure_root(&self) -> Result<(), CoreError> {
        fs::create_dir_all(&self.root)?;
        Ok(())
    }
}

/// Vérifie qu'une étiquette de version (ex. `v0.1.2`) ne peut pas sortir de `versions/`.
pub fn validate_tag(tag: &str) -> Result<(), CoreError> {
    let valid = !tag.is_empty()
        && tag.len() <= 64
        && !tag.starts_with('.')
        && tag
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'));
    if valid {
        Ok(())
    } else {
        Err(CoreError::Validation(format!(
            "Nom de version invalide : « {tag} »."
        )))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tag_validation_refuses_paths_and_strange_names() {
        assert!(validate_tag("v0.1.2").is_ok());
        assert!(validate_tag("v1.0.0-beta_1").is_ok());
        assert!(validate_tag("").is_err());
        assert!(validate_tag("..").is_err());
        assert!(validate_tag(".cache").is_err());
        assert!(validate_tag("v1/../../evil").is_err());
        assert!(validate_tag("v1 beta").is_err());
    }
}
