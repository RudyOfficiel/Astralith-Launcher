//! Écriture JSON atomique : fichier temporaire puis renommage.

use std::fs;
use std::path::Path;

use serde::Serialize;

use crate::error::CoreError;

/// Écrit `value` en JSON lisible dans `destination`, via un fichier `.tmp`.
pub(crate) fn write_json_atomic<T: Serialize>(
    destination: &Path,
    value: &T,
) -> Result<(), CoreError> {
    let text = serde_json::to_string_pretty(value)
        .map_err(|error| CoreError::InvalidData(error.to_string()))?;
    if let Some(parent) = destination.parent() {
        fs::create_dir_all(parent)?;
    }
    let mut tmp = destination.as_os_str().to_os_string();
    tmp.push(".tmp");
    let tmp = std::path::PathBuf::from(tmp);
    fs::write(&tmp, text.as_bytes())?;
    fs::rename(&tmp, destination)?;
    Ok(())
}
