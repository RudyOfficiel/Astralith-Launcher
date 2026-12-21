//! Téléchargement, vérification et installation d'une version du jeu.

use std::fs::{self, File};
use std::io::{BufWriter, Read, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use sha2::{Digest, Sha256};

use crate::error::CoreError;
use crate::http::agent;
use crate::installed::{installed_for, record_installed, unix_now, InstalledVersion};
use crate::paths::{validate_tag, Paths};
use crate::releases::ReleaseInfo;

const READ_BUFFER_SIZE: usize = 64 * 1024;
const REPORT_INTERVAL: Duration = Duration::from_millis(80);

/// Avancement d'un téléchargement.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct InstallProgress {
    /// Octets déjà écrits sur le disque.
    pub downloaded: u64,
    /// Taille totale annoncée, si connue.
    pub total: Option<u64>,
}

/// Télécharge le fichier Windows d'une version, vérifie son empreinte SHA-256 puis l'installe.
///
/// Le téléchargement s'écrit d'abord dans un fichier `.part`. Le fichier définitif n'apparaît
/// qu'après la vérification : une version n'est jamais marquée installée si elle est corrompue.
/// `cancel` peut être levé depuis un autre fil pour arrêter le téléchargement.
pub fn install_release(
    paths: &Paths,
    release: &ReleaseInfo,
    cancel: &AtomicBool,
    on_progress: &mut dyn FnMut(InstallProgress),
) -> Result<InstalledVersion, CoreError> {
    validate_tag(&release.tag)?;
    let asset = release.asset.as_ref().ok_or_else(|| {
        CoreError::Validation(format!(
            "La version {} n'a pas de fichier pour Windows.",
            release.tag
        ))
    })?;
    let asset_name = sanitize_asset_name(&asset.name)?;
    if cancel.load(Ordering::Relaxed) {
        return Err(CoreError::Cancelled);
    }
    let version_dir = paths.version_dir(&release.tag);
    fs::create_dir_all(&version_dir)?;
    let destination = version_dir.join(&asset_name);
    if let Some(existing) = installed_for(paths, &release.tag) {
        if existing.asset_name == asset_name && destination.is_file() {
            return Ok(existing);
        }
    }

    let part = version_dir.join(format!("{asset_name}.part"));
    let downloaded = download_to_part(
        &asset.download_url,
        asset.size,
        asset.sha256.as_deref(),
        &part,
        cancel,
        on_progress,
    );
    let (sha256, size) = match downloaded {
        Ok(done) => done,
        Err(error) => {
            let _ = fs::remove_file(&part);
            return Err(error);
        }
    };
    if cancel.load(Ordering::Relaxed) {
        let _ = fs::remove_file(&part);
        return Err(CoreError::Cancelled);
    }
    let _ = fs::remove_file(&destination);
    fs::rename(&part, &destination).map_err(|error| {
        let _ = fs::remove_file(&part);
        CoreError::Io(error.to_string())
    })?;
    let installed = InstalledVersion {
        tag: release.tag.clone(),
        asset_name,
        size,
        sha256,
        installed_at: unix_now(),
    };
    record_installed(paths, installed.clone())?;
    Ok(installed)
}

/// Refuse tout nom de fichier qui ne serait pas un simple fichier Windows (`.exe` ou `.msi`).
fn sanitize_asset_name(name: &str) -> Result<String, CoreError> {
    let lower = name.to_ascii_lowercase();
    let valid = !name.is_empty()
        && name.len() <= 128
        && !name.starts_with('.')
        && (lower.ends_with(".exe") || lower.ends_with(".msi"))
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'));
    if valid {
        Ok(name.to_string())
    } else {
        Err(CoreError::InvalidData(format!(
            "Nom de fichier refusé : « {name} »."
        )))
    }
}

fn download_to_part(
    url: &str,
    size_hint: u64,
    expected_sha256: Option<&str>,
    part: &Path,
    cancel: &AtomicBool,
    on_progress: &mut dyn FnMut(InstallProgress),
) -> Result<(String, u64), CoreError> {
    let response = agent(Duration::from_secs(60))
        .get(url)
        .set("Accept", "application/octet-stream")
        .call()?;
    let total = response
        .header("Content-Length")
        .and_then(|value| value.trim().parse::<u64>().ok())
        .or_else(|| (size_hint > 0).then_some(size_hint));
    let mut reader = response.into_reader();
    let mut writer = BufWriter::new(File::create(part)?);
    let mut hasher = Sha256::new();
    let mut downloaded: u64 = 0;
    let mut buffer = vec![0u8; READ_BUFFER_SIZE];
    let mut last_report = Instant::now() - REPORT_INTERVAL;
    on_progress(InstallProgress {
        downloaded: 0,
        total,
    });
    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err(CoreError::Cancelled);
        }
        let read = reader
            .read(&mut buffer)
            .map_err(|error| CoreError::Network(error.to_string()))?;
        if read == 0 {
            break;
        }
        writer.write_all(&buffer[..read])?;
        hasher.update(&buffer[..read]);
        downloaded += read as u64;
        if last_report.elapsed() >= REPORT_INTERVAL {
            last_report = Instant::now();
            on_progress(InstallProgress { downloaded, total });
        }
    }
    writer.flush()?;
    let computed: String = hasher
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    if let Some(expected) = expected_sha256 {
        if !computed.eq_ignore_ascii_case(expected) {
            return Err(CoreError::Checksum(
                "Le fichier téléchargé est corrompu : son empreinte SHA-256 ne correspond pas à celle publiée. Réessaie le téléchargement."
                    .to_string(),
            ));
        }
    }
    on_progress(InstallProgress {
        downloaded,
        total: Some(total.unwrap_or(downloaded)),
    });
    Ok((computed, downloaded))
}

#[cfg(test)]
mod tests {
    use std::net::TcpListener;
    use std::thread;
    use std::time::{SystemTime, UNIX_EPOCH};

    use super::*;
    use crate::installed::{executable_path, installed_for};
    use crate::releases::ReleaseAsset;

    fn temp_paths(tag: &str) -> Paths {
        let unique = format!(
            "astralith-install-{tag}-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        );
        Paths::new(std::env::temp_dir().join(unique))
    }

    fn sha256_hex(bytes: &[u8]) -> String {
        Sha256::digest(bytes)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect()
    }

    /// Petit serveur HTTP local qui envoie `body` en réponse à une requête.
    fn serve(body: Vec<u8>) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        thread::spawn(move || {
            if let Ok((mut stream, _)) = listener.accept() {
                let mut request = [0u8; 1024];
                let _ = stream.read(&mut request);
                let header = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    body.len()
                );
                if stream.write_all(header.as_bytes()).is_ok() {
                    for chunk in body.chunks(16 * 1024) {
                        if stream.write_all(chunk).is_err() {
                            break;
                        }
                    }
                }
            }
        });
        format!("http://{address}/astralith.exe")
    }

    fn release_for(url: String, body: &[u8], sha256: Option<String>) -> ReleaseInfo {
        ReleaseInfo {
            tag: "v9.9.9".to_string(),
            commit: Some("2e73e5ff7e056e21ab2287cc966248d38f3c38a1".to_string()),
            title: "Astralith v9.9.9".to_string(),
            published_at: "2026-12-21T18:28:33Z".to_string(),
            prerelease: false,
            notes: String::new(),
            asset: Some(ReleaseAsset {
                name: "astralith.exe".to_string(),
                size: body.len() as u64,
                download_url: url,
                sha256,
            }),
            latest: true,
        }
    }

    #[test]
    fn install_downloads_verifies_and_records_the_version() {
        let body = vec![0x5Au8; 300_000];
        let url = serve(body.clone());
        let paths = temp_paths("ok");
        let release = release_for(url, &body, Some(sha256_hex(&body)));
        let cancel = AtomicBool::new(false);
        let mut events = Vec::new();
        let installed = install_release(&paths, &release, &cancel, &mut |progress| {
            events.push(progress)
        })
        .unwrap();

        assert_eq!(installed.size, body.len() as u64);
        assert_eq!(installed.sha256, sha256_hex(&body));
        assert_eq!(installed.asset_name, "astralith.exe");
        assert_eq!(installed_for(&paths, "v9.9.9"), Some(installed.clone()));
        assert_eq!(fs::read(executable_path(&paths, &installed)).unwrap(), body);
        assert_eq!(events.first().unwrap().downloaded, 0);
        assert_eq!(
            events.last().unwrap().downloaded,
            body.len() as u64,
            "la dernière progression annonce le fichier complet"
        );
        assert!(!paths
            .version_dir("v9.9.9")
            .join("astralith.exe.part")
            .exists());
        let _ = fs::remove_dir_all(paths.root());
    }

    #[test]
    fn install_rejects_a_corrupted_download_and_leaves_no_trace() {
        let body = vec![0x33u8; 64_000];
        let url = serve(body.clone());
        let paths = temp_paths("corrupt");
        let bogus = "0".repeat(64);
        let release = release_for(url, &body, Some(bogus));
        let cancel = AtomicBool::new(false);
        let error =
            install_release(&paths, &release, &cancel, &mut |_| {}).expect_err("doit échouer");
        assert!(matches!(error, CoreError::Checksum(_)));
        assert!(installed_for(&paths, "v9.9.9").is_none());
        let dir = paths.version_dir("v9.9.9");
        assert!(!dir.join("astralith.exe").exists());
        assert!(!dir.join("astralith.exe.part").exists());
        let _ = fs::remove_dir_all(paths.root());
    }

    #[test]
    fn install_can_be_cancelled_without_leaving_files() {
        let body = vec![0x11u8; 200_000];
        let url = serve(body.clone());
        let paths = temp_paths("cancel");
        let release = release_for(url, &body, Some(sha256_hex(&body)));
        let cancel = AtomicBool::new(false);
        let error = install_release(&paths, &release, &cancel, &mut |progress| {
            if progress.downloaded == 0 {
                cancel.store(true, Ordering::Relaxed);
            }
        })
        .expect_err("doit être annulé");
        assert_eq!(error, CoreError::Cancelled);
        assert!(installed_for(&paths, "v9.9.9").is_none());
        assert!(!paths.version_dir("v9.9.9").join("astralith.exe").exists());
        assert!(!paths
            .version_dir("v9.9.9")
            .join("astralith.exe.part")
            .exists());
        let _ = fs::remove_dir_all(paths.root());
    }

    #[test]
    fn asset_names_must_be_plain_windows_executables() {
        assert!(sanitize_asset_name("astralith.exe").is_ok());
        assert!(sanitize_asset_name("Aubelande-0.1.1.EXE").is_ok());
        assert!(sanitize_asset_name("../astralith.exe").is_err());
        assert!(sanitize_asset_name("astralith.exe.sig").is_err());
        assert!(sanitize_asset_name("script.bat").is_err());
        assert!(sanitize_asset_name("").is_err());
    }
}
