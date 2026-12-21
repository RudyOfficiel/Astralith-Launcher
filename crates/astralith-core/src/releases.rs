//! Liste des versions d'Astralith publiées sur GitHub.

use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::error::CoreError;
use crate::http::agent;

/// Dépôt GitHub qui contient le jeu et ses versions.
pub const GAME_OWNER: &str = "RudyOfficiel";
/// Nom du dépôt GitHub du jeu.
pub const GAME_REPO: &str = "3D-Voxel";
/// Adresse de l'API GitHub qui liste les versions publiées (les brouillons sont filtrés).
pub const RELEASES_API_URL: &str =
    "https://api.github.com/repos/RudyOfficiel/3D-Voxel/releases?per_page=50";

/// Fichier téléchargeable d'une version.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseAsset {
    /// Nom du fichier publié (ex. `astralith.exe`).
    pub name: String,
    /// Taille du fichier en octets.
    pub size: u64,
    /// Adresse de téléchargement directe.
    pub download_url: String,
    /// Empreinte SHA-256 publiée par GitHub, si disponible.
    pub sha256: Option<String>,
}

/// Version publiée sur GitHub, prête à être affichée et téléchargée.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseInfo {
    /// Étiquette de la version (ex. `v0.1.2`).
    pub tag: String,
    /// Titre lisible de la version.
    pub title: String,
    /// Date de publication au format ISO 8601.
    pub published_at: String,
    /// Vrai pour une pré-version (bêta).
    pub prerelease: bool,
    /// Notes de version publiées sur GitHub.
    pub notes: String,
    /// Fichier Windows choisi pour cette version (`.exe` en priorité).
    pub asset: Option<ReleaseAsset>,
    /// Vrai pour la version stable la plus récente.
    pub latest: bool,
}

#[derive(Debug, Deserialize)]
struct ApiRelease {
    #[serde(default)]
    tag_name: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    #[serde(default)]
    published_at: Option<String>,
    #[serde(default)]
    body: Option<String>,
    #[serde(default)]
    assets: Vec<ApiAsset>,
}

#[derive(Debug, Deserialize)]
struct ApiAsset {
    #[serde(default)]
    name: String,
    #[serde(default)]
    size: u64,
    #[serde(default)]
    browser_download_url: String,
    #[serde(default)]
    digest: Option<String>,
}

/// Transforme la réponse JSON de GitHub en liste de versions, de la plus récente à la plus ancienne.
pub fn parse_releases(json: &str) -> Result<Vec<ReleaseInfo>, CoreError> {
    let api_releases: Vec<ApiRelease> = serde_json::from_str(json)
        .map_err(|error| CoreError::InvalidData(format!("liste des versions : {error}")))?;
    let mut releases: Vec<ReleaseInfo> = api_releases
        .into_iter()
        .filter(|release| !release.draft && !release.tag_name.trim().is_empty())
        .map(|release| {
            let tag = release.tag_name.trim().to_string();
            let title = release
                .name
                .map(|name| name.trim().to_string())
                .filter(|name| !name.is_empty())
                .unwrap_or_else(|| tag.clone());
            ReleaseInfo {
                title,
                published_at: release.published_at.unwrap_or_default(),
                prerelease: release.prerelease,
                notes: release.body.unwrap_or_default(),
                asset: pick_windows_asset(&release.assets),
                latest: false,
                tag,
            }
        })
        .collect();
    releases.sort_by(|a, b| b.published_at.cmp(&a.published_at));
    if let Some(latest) = releases.iter_mut().find(|release| !release.prerelease) {
        latest.latest = true;
    }
    Ok(releases)
}

/// Choisit le fichier Windows d'une version : `.exe` d'abord, `.msi` ensuite.
fn pick_windows_asset(assets: &[ApiAsset]) -> Option<ReleaseAsset> {
    let find = |extension: &str| {
        assets.iter().find(|asset| {
            !asset.browser_download_url.is_empty()
                && asset.name.to_ascii_lowercase().ends_with(extension)
        })
    };
    let asset = find(".exe").or_else(|| find(".msi"))?;
    let sha256 = asset
        .digest
        .as_deref()
        .and_then(|digest| digest.strip_prefix("sha256:"))
        .map(|hash| hash.trim().to_ascii_lowercase())
        .filter(|hash| hash.len() == 64 && hash.chars().all(|c| c.is_ascii_hexdigit()));
    Some(ReleaseAsset {
        name: asset.name.clone(),
        size: asset.size,
        download_url: asset.browser_download_url.clone(),
        sha256,
    })
}

/// Interroge l'API GitHub et renvoie les versions publiées d'Astralith.
pub fn fetch_releases() -> Result<Vec<ReleaseInfo>, CoreError> {
    let response = agent(Duration::from_secs(20))
        .get(RELEASES_API_URL)
        .set("Accept", "application/vnd.github+json")
        .set("X-GitHub-Api-Version", "2022-11-28")
        .call()?;
    let body = response
        .into_string()
        .map_err(|error| CoreError::Network(error.to_string()))?;
    parse_releases(&body)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r#"[
      {
        "tag_name": "v0.1.2",
        "name": "Astralith v0.1.2",
        "draft": false,
        "prerelease": false,
        "published_at": "2026-12-21T18:28:33Z",
        "body": "Nouveautés de la v0.1.2",
        "assets": [
          {
            "name": "astralith.exe.sig",
            "size": 444,
            "browser_download_url": "https://example.invalid/astralith.exe.sig",
            "digest": "sha256:1111111111111111111111111111111111111111111111111111111111111111"
          },
          {
            "name": "astralith.exe",
            "size": 14689280,
            "browser_download_url": "https://example.invalid/astralith.exe",
            "digest": "sha256:BF3400191D0044FCB06B32A374F1BB4D112A0523C60F688226F55613F5C34571"
          }
        ]
      },
      {
        "tag_name": "v0.1.3-beta",
        "name": "",
        "draft": false,
        "prerelease": true,
        "published_at": "2026-12-22T10:00:00Z",
        "body": null,
        "assets": []
      },
      {
        "tag_name": "v0.1.1",
        "name": "Aubelande v0.1.1",
        "draft": false,
        "prerelease": false,
        "published_at": "2026-12-21T17:43:20Z",
        "body": "",
        "assets": [
          {
            "name": "aubelande.exe",
            "size": 14669312,
            "browser_download_url": "https://example.invalid/aubelande.exe"
          }
        ]
      },
      {
        "tag_name": "v0.1.4-draft",
        "name": "Brouillon",
        "draft": true,
        "prerelease": false,
        "published_at": "2026-12-23T10:00:00Z",
        "assets": []
      }
    ]"#;

    #[test]
    fn parsing_sorts_filters_drafts_and_marks_latest_stable() {
        let releases = parse_releases(SAMPLE).unwrap();
        assert_eq!(releases.len(), 3);
        let tags: Vec<&str> = releases.iter().map(|r| r.tag.as_str()).collect();
        assert_eq!(tags, vec!["v0.1.3-beta", "v0.1.2", "v0.1.1"]);
        assert!(releases[0].prerelease);
        assert_eq!(releases[0].title, "v0.1.3-beta");
        assert!(releases[0].asset.is_none());
        assert!(!releases[0].latest);
        assert!(releases[1].latest);
        assert!(!releases[2].latest);
    }

    #[test]
    fn parsing_picks_exe_and_reads_sha256_digest() {
        let releases = parse_releases(SAMPLE).unwrap();
        let asset = releases[1].asset.as_ref().unwrap();
        assert_eq!(asset.name, "astralith.exe");
        assert_eq!(asset.size, 14_689_280);
        assert_eq!(
            asset.sha256.as_deref(),
            Some("bf3400191d0044fcb06b32a374f1bb4d112a0523c60f688226f55613f5c34571")
        );
        assert_eq!(releases[1].notes, "Nouveautés de la v0.1.2");
        // Les anciennes versions sans empreinte publiée restent téléchargeables.
        let old_asset = releases[2].asset.as_ref().unwrap();
        assert_eq!(old_asset.name, "aubelande.exe");
        assert!(old_asset.sha256.is_none());
    }

    #[test]
    fn invalid_json_is_reported_as_invalid_data() {
        let error = parse_releases("pas du json").unwrap_err();
        assert!(matches!(error, CoreError::InvalidData(_)));
    }
}
