//! Lancement du jeu installé.

use std::fs;
use std::process::Command;

use crate::error::CoreError;
use crate::installed::{executable_path, installed_for};
use crate::paths::{validate_tag, Paths};
use crate::settings::validate_player_name;

/// Variable d'environnement qui transmet le pseudo du joueur au jeu.
///
/// Les versions publiées jusqu'à la v0.1.2 ne lisent pas encore cette variable : le jeu
/// l'ignore sans erreur. Les versions suivantes pourront l'utiliser pour afficher le pseudo.
pub const PLAYER_NAME_ENV: &str = "ASTRALITH_PLAYER";

/// Lance la version installée `tag` dans le dossier de jeu commun et renvoie le numéro du processus.
///
/// Le dossier de travail est `<racine>/game` : le jeu y crée ses sauvegardes (`saves/`) et sa
/// configuration (`aube_config.toml`), partagées entre toutes les versions installées.
pub fn launch_game(paths: &Paths, tag: &str, player_name: &str) -> Result<u32, CoreError> {
    let player_name = validate_player_name(player_name)?;
    validate_tag(tag)?;
    if !cfg!(windows) {
        return Err(CoreError::UnsupportedPlatform(
            "Astralith est publié uniquement pour Windows 64 bits. Le lancement du jeu n'est pas disponible sur cet ordinateur."
                .to_string(),
        ));
    }
    let installed =
        installed_for(paths, tag).ok_or_else(|| CoreError::NotInstalled(tag.to_string()))?;
    let executable = executable_path(paths, &installed);
    if !executable.is_file() {
        return Err(CoreError::NotInstalled(tag.to_string()));
    }
    let game_dir = paths.game_dir();
    fs::create_dir_all(&game_dir)?;

    let mut command = Command::new(&executable);
    command.current_dir(&game_dir);
    command.env(PLAYER_NAME_ENV, &player_name);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // Groupe de processus distinct : le jeu continue si le lanceur est fermé.
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
        command.creation_flags(CREATE_NEW_PROCESS_GROUP);
    }
    let child = command
        .spawn()
        .map_err(|error| CoreError::Io(format!("Impossible de lancer Astralith : {error}")))?;
    Ok(child.id())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn launch_validates_inputs_before_touching_the_system() {
        let paths = Paths::new(std::env::temp_dir().join("astralith-launch-test"));
        assert!(matches!(
            launch_game(&paths, "v0.1.2", "x"),
            Err(CoreError::Validation(_))
        ));
        assert!(matches!(
            launch_game(&paths, "../evil", "Aurore"),
            Err(CoreError::Validation(_))
        ));
        #[cfg(not(windows))]
        assert!(matches!(
            launch_game(&paths, "v0.1.2", "Aurore"),
            Err(CoreError::UnsupportedPlatform(_))
        ));
        #[cfg(windows)]
        assert!(matches!(
            launch_game(&paths, "v0.1.2", "Aurore"),
            Err(CoreError::NotInstalled(_))
        ));
    }
}
