//! Réglages du lanceur : pseudo du joueur et version sélectionnée.

use std::fs;

use serde::{Deserialize, Serialize};

use crate::error::CoreError;
use crate::paths::{validate_tag, Paths};
use crate::storage::write_json_atomic;

/// Longueur minimale du pseudo.
pub const PLAYER_NAME_MIN: usize = 3;
/// Longueur maximale du pseudo.
pub const PLAYER_NAME_MAX: usize = 16;

/// Réglages enregistrés dans `launcher.json`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    /// Pseudo choisi par le joueur.
    pub player_name: String,
    /// Étiquette de la version sélectionnée (ex. `v0.1.2`).
    pub selected_release: Option<String>,
    /// Vrai une fois que le joueur a choisi son pseudo.
    pub onboarding_completed: bool,
}

/// Vérifie et nettoie un pseudo : 3 à 16 lettres, chiffres, tirets ou tirets bas.
pub fn validate_player_name(raw: &str) -> Result<String, CoreError> {
    let name = raw.trim();
    let length = name.chars().count();
    if !(PLAYER_NAME_MIN..=PLAYER_NAME_MAX).contains(&length) {
        return Err(CoreError::Validation(format!(
            "Le pseudo doit contenir entre {PLAYER_NAME_MIN} et {PLAYER_NAME_MAX} caractères."
        )));
    }
    if !name
        .chars()
        .all(|c| c.is_alphanumeric() || matches!(c, '_' | '-'))
    {
        return Err(CoreError::Validation(
            "Le pseudo accepte seulement les lettres, les chiffres, le tiret et le tiret bas."
                .to_string(),
        ));
    }
    Ok(name.to_string())
}

/// Charge les réglages ; un fichier absent ou illisible donne les réglages par défaut.
pub fn load_settings(paths: &Paths) -> Settings {
    let mut settings: Settings = fs::read_to_string(paths.settings_file())
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default();
    settings.player_name = settings.player_name.trim().to_string();
    if settings.player_name.is_empty() {
        settings.onboarding_completed = false;
    }
    settings
}

/// Enregistre les réglages après validation du pseudo et de la version sélectionnée.
pub fn save_settings(paths: &Paths, settings: &Settings) -> Result<Settings, CoreError> {
    let mut clean = settings.clone();
    clean.player_name = clean.player_name.trim().to_string();
    if clean.onboarding_completed {
        clean.player_name = validate_player_name(&clean.player_name)?;
    }
    if let Some(tag) = &clean.selected_release {
        validate_tag(tag)?;
    }
    paths.ensure_root()?;
    write_json_atomic(&paths.settings_file(), &clean)?;
    Ok(clean)
}

#[cfg(test)]
mod tests {
    use std::time::{SystemTime, UNIX_EPOCH};

    use super::*;

    fn temp_paths(tag: &str) -> Paths {
        let unique = format!(
            "astralith-settings-{tag}-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        );
        Paths::new(std::env::temp_dir().join(unique))
    }

    #[test]
    fn player_name_validation_accepts_clean_names_and_trims() {
        assert_eq!(validate_player_name("  Aurore_7 ").unwrap(), "Aurore_7");
        assert_eq!(
            validate_player_name("Étoile-du-Nord").unwrap(),
            "Étoile-du-Nord"
        );
        assert!(validate_player_name("ab").is_err());
        assert!(validate_player_name("abcdefghijklmnopq").is_err());
        assert!(validate_player_name("deux mots").is_err());
        assert!(validate_player_name("a<b>c").is_err());
    }

    #[test]
    fn settings_round_trip_through_disk() {
        let paths = temp_paths("roundtrip");
        assert_eq!(load_settings(&paths), Settings::default());
        let saved = save_settings(
            &paths,
            &Settings {
                player_name: " Aurore ".to_string(),
                selected_release: Some("v0.1.2".to_string()),
                onboarding_completed: true,
            },
        )
        .unwrap();
        assert_eq!(saved.player_name, "Aurore");
        let loaded = load_settings(&paths);
        assert_eq!(loaded, saved);
        assert_eq!(loaded.selected_release.as_deref(), Some("v0.1.2"));
        let _ = fs::remove_dir_all(paths.root());
    }

    #[test]
    fn save_refuses_invalid_name_once_onboarding_is_completed() {
        let paths = temp_paths("invalid");
        let result = save_settings(
            &paths,
            &Settings {
                player_name: "x".to_string(),
                selected_release: None,
                onboarding_completed: true,
            },
        );
        assert!(result.is_err());
        assert!(!paths.settings_file().exists());
    }
}
