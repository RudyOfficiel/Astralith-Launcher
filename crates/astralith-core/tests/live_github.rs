//! Vérification réelle contre GitHub : liste des versions et installation de la dernière version.
//!
//! Ce test nécessite Internet et télécharge l'exécutable du jeu (environ 15 Mo).
//! Il est ignoré par défaut : `cargo test -p astralith-core -- --ignored --nocapture`.

use std::fs;
use std::sync::atomic::AtomicBool;
use std::time::{SystemTime, UNIX_EPOCH};

use astralith_core::install::install_release;
use astralith_core::installed::{executable_path, installed_for};
use astralith_core::paths::Paths;
use astralith_core::releases::fetch_releases;

#[test]
#[ignore = "nécessite Internet et télécharge l'exécutable du jeu"]
fn live_fetch_releases_and_install_latest() {
    let releases = fetch_releases().expect("la liste GitHub doit répondre");
    assert!(!releases.is_empty(), "au moins une version publiée");
    for release in &releases {
        println!(
            "{} ({}) commit {} -> {:?}",
            release.tag,
            release.published_at,
            release.commit.as_deref().unwrap_or("?"),
            release.asset.as_ref().map(|asset| format!(
                "{} ({} octets, sha256 {:?})",
                asset.name, asset.size, asset.sha256
            ))
        );
    }
    let latest = releases
        .iter()
        .find(|release| release.latest)
        .expect("une version stable récente");
    let asset = latest.asset.as_ref().expect("un fichier Windows");
    assert!(
        latest.commit.is_some(),
        "le commit de la dernière version doit être connu"
    );
    println!("Installation de {} ({})…", latest.tag, asset.name);

    let unique = format!(
        "astralith-live-{}-{}",
        std::process::id(),
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    );
    let paths = Paths::new(std::env::temp_dir().join(unique));
    let cancel = AtomicBool::new(false);
    let mut last_percent = -1i32;
    let installed = install_release(&paths, latest, &cancel, &mut |progress| {
        if let Some(total) = progress.total.filter(|total| *total > 0) {
            let percent = (progress.downloaded as f64 / total as f64 * 100.0) as i32;
            if percent / 25 != last_percent / 25 {
                last_percent = percent;
                println!("  {percent} % ({} / {total} octets)", progress.downloaded);
            }
        }
    })
    .expect("le téléchargement et la vérification doivent réussir");

    assert_eq!(installed.tag, latest.tag);
    assert_eq!(installed.asset_name, asset.name);
    assert_eq!(
        installed.size, asset.size,
        "taille identique à celle publiée"
    );
    if let Some(expected) = &asset.sha256 {
        assert_eq!(
            &installed.sha256, expected,
            "empreinte SHA-256 identique à celle publiée"
        );
    }
    let file = executable_path(&paths, &installed);
    assert!(file.is_file());
    assert_eq!(fs::metadata(&file).unwrap().len(), asset.size);
    assert_eq!(installed_for(&paths, &latest.tag), Some(installed.clone()));
    println!("OK : {} installée dans {}", installed.tag, file.display());
    let _ = fs::remove_dir_all(paths.root());
}
