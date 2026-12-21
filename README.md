# Astralith Launcher

Lanceur simple et léger pour **Astralith**, le jeu voxel du dépôt
[`RudyOfficiel/3D-Voxel`](https://github.com/RudyOfficiel/3D-Voxel).

**Télécharger :** [dernière release](https://github.com/RudyOfficiel/Astralith-Launcher/releases/latest)
(installeur Windows 64 bits).

Il permet de :

- **choisir son pseudo** au premier lancement (3 à 16 lettres, chiffres, tirets ou tirets bas),
  puis de le modifier à tout moment ;
- **choisir sa version du jeu** parmi les releases publiées sur GitHub (de la v0.1.0 à la dernière),
  avec le commit associé à chaque version ;
- **voir arriver les nouvelles versions tout seul** : le lanceur vérifie GitHub toutes les heures et
  met la liste à jour sans rien redémarrer ;
- **télécharger la version choisie** depuis le lanceur, avec barre de progression, annulation
  possible et vérification de l'empreinte SHA-256 publiée par GitHub ;
- **jouer** : la version installée est lancée directement depuis le lanceur.

## Aperçu

| Premier démarrage | Choix de la version | Version installée |
| --- | --- | --- |
| ![Choix du pseudo](docs/screenshots/onboarding.png) | ![Liste des versions](docs/screenshots/launcher.png) | ![Version installée](docs/screenshots/en-jeu.png) |

Captures prises dans l'aperçu navigateur (téléchargement et lancement simulés).

## Comportement

- Les versions publiées sont lues sur l'API GitHub (`releases`, 50 maximum, brouillons exclus).
  Le fichier Windows choisi est le `.exe` de la release (`.msi` en secours). Le commit de chaque
  version vient de l'API `tags` du jeu (étiquette → commit).
- **Vérification automatique toutes les heures** : dans l'application de bureau, un thread du
  moteur Rust interroge GitHub une fois par heure, met la liste en cache et envoie la liste à
  l'interface (événement `releases://updated`) quand elle a changé. L'interface affiche alors les
  nouvelles versions avec leur commit et un message « Nouvelle version du jeu ». Dans l'aperçu
  navigateur, une minuterie de la page fait la même vérification.
- Données du lanceur, sous `%APPDATA%\com.astralith.launcher` :
  - `launcher.json` : pseudo et version sélectionnée ;
  - `installed.json` : versions installées (nom du fichier, taille, SHA-256, date) ;
  - `versions\<étiquette>\` : exécutable téléchargé de chaque version ;
  - `game\` : dossier de travail commun du jeu. Le jeu y crée ses sauvegardes (`saves\`) et sa
    configuration (`aube_config.toml`), partagées entre les versions.
- Le jeu est lancé dans `game\`, sans argument, avec la variable d'environnement
  `ASTRALITH_PLAYER` qui contient le pseudo.
- Le lancement du jeu fonctionne sous **Windows 64 bits** uniquement (le jeu n'est publié que pour
  Windows).

### Pseudo et jeu

Les versions publiées jusqu'à la **v0.1.2** ne lisent pas encore `ASTRALITH_PLAYER` : le pseudo est
enregistré et affiché par le lanceur, mais il n'apparaît pas encore dans le jeu. Les versions
suivantes pourront lire cette variable pour afficher le pseudo sans changer le lanceur.

## Développement

Prérequis : Node.js 22 ou plus, Rust stable, et sous Windows les outils de compilation Tauri
(Visual Studio Build Tools avec « Développement Desktop en C++ »).

```powershell
npm install
npm run dev            # aperçu navigateur sur http://localhost:3001
npm run build          # vérification TypeScript + build de l'interface
cargo test --manifest-path crates/astralith-core/Cargo.toml
npm run desktop:dev    # application de bureau (Tauri)
npm run desktop:build  # installeur Windows (NSIS)
```

### Aperçu navigateur

`npm run dev` affiche l'interface dans un navigateur. Les versions sont les vraies releases
GitHub, mais le téléchargement et le lancement sont **simulés** (réglages et versions installées
dans `localStorage`). L'application de bureau, elle, télécharge, vérifie et lance réellement.

### Test réel contre GitHub

```bash
cargo test --manifest-path crates/astralith-core/Cargo.toml -- --ignored --nocapture
```

Ce test récupère la liste des releases, télécharge la dernière version stable et vérifie sa taille
et son empreinte SHA-256. Il nécessite Internet.

## Structure

```
├── src/                      interface React + TypeScript + Tailwind
├── src-tauri/                application de bureau Tauri 2 (commandes fines)
├── crates/astralith-core/    logique Rust : réglages, releases, installation, lancement
├── scripts/prepare-assets.mjs  prépare le fond WebP et les icônes
└── .github/workflows/windows.yml  vérifie, compile l'installeur et le publie sur une étiquette v*
```

## Publication d'une version du lanceur

Pousser une étiquette `vX.Y` ou `vX.Y.Z` (par exemple `v1.0` pour la version `1.0.0` déclarée
dans `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json` et `src-tauri/Cargo.toml`)
déclenche la compilation de l'installeur NSIS et sa publication dans une release GitHub du
lanceur. L'installeur se trouve dans les assets de la release
(`Astralith.Launcher_1.0.0_x64-setup.exe`).
