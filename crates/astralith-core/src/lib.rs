//! Logique du lanceur Astralith, sans dépendance à l'interface.
//!
//! Le lanceur :
//! - enregistre le pseudo du joueur (`settings`) ;
//! - lit les versions publiées du jeu sur GitHub (`releases`) ;
//! - télécharge le fichier Windows et vérifie son empreinte SHA-256 (`install`) ;
//! - suit les versions installées (`installed`) ;
//! - lance la version choisie dans un dossier de jeu commun (`launch`).

pub mod error;
pub(crate) mod http;
pub mod install;
pub mod installed;
pub mod launch;
pub mod paths;
pub mod releases;
pub mod settings;
mod storage;
