//! Erreurs du lanceur, avec des messages lisibles par le joueur.

use std::fmt;

/// Erreur renvoyée par la logique du lanceur.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CoreError {
    /// Lecture ou écriture d'un fichier local.
    Io(String),
    /// Connexion réseau impossible (DNS, délai, connexion coupée).
    Network(String),
    /// GitHub a répondu avec un code d'erreur HTTP.
    Http { status: u16, detail: String },
    /// Réponse ou fichier illisible.
    InvalidData(String),
    /// Le fichier téléchargé ne correspond pas à l'empreinte publiée.
    Checksum(String),
    /// Le joueur a annulé le téléchargement.
    Cancelled,
    /// La version demandée n'est pas installée.
    NotInstalled(String),
    /// Le jeu n'existe pas pour ce système.
    UnsupportedPlatform(String),
    /// Valeur refusée (pseudo, étiquette de version, etc.).
    Validation(String),
}

impl fmt::Display for CoreError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Io(detail) => write!(f, "Erreur de fichier : {detail}"),
            Self::Network(_) => f.write_str(
                "Connexion à GitHub impossible. Vérifie ta connexion Internet, puis réessaie.",
            ),
            Self::Http { status, .. } => match status {
                403 | 429 => f.write_str(
                    "GitHub limite les demandes pour le moment. Patiente quelques minutes, puis réessaie.",
                ),
                404 => f.write_str("La page des versions d'Astralith est introuvable sur GitHub."),
                500..=599 => f.write_str(
                    "GitHub rencontre un problème temporaire. Réessaie dans quelques minutes.",
                ),
                other => write!(f, "GitHub a répondu avec le code d'erreur {other}."),
            },
            Self::InvalidData(detail) => write!(f, "Données illisibles : {detail}"),
            Self::Checksum(detail) => f.write_str(detail),
            Self::Cancelled => f.write_str("Téléchargement annulé."),
            Self::NotInstalled(_) => {
                f.write_str("Cette version n'est pas installée. Télécharge-la d'abord.")
            }
            Self::UnsupportedPlatform(detail) => f.write_str(detail),
            Self::Validation(detail) => f.write_str(detail),
        }
    }
}

impl std::error::Error for CoreError {}

impl From<std::io::Error> for CoreError {
    fn from(error: std::io::Error) -> Self {
        Self::Io(error.to_string())
    }
}

impl From<ureq::Error> for CoreError {
    fn from(error: ureq::Error) -> Self {
        match error {
            ureq::Error::Status(status, response) => Self::Http {
                status,
                detail: response.status_text().to_string(),
            },
            ureq::Error::Transport(transport) => Self::Network(transport.to_string()),
        }
    }
}
