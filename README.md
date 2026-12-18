# WarLike PDF

Éditeur PDF **autonome** côté navigateur. Ne dépend ni du Hub ni de WarLike Server.

## Fonctions

- Importation de plusieurs PDF, par bouton ou glisser-déposer sur la fenêtre (12 fichiers, 40 Mo/fichier, 300 pages au total).
- Miniatures des pages (rendues localement avec PDF.js, chargées au défilement).
- Sélection multiple (clic, Ctrl/Cmd, Maj) et **réorganisation par glisser-déposer** ; monter/descendre en bloc.
- Rotation, duplication, suppression de la sélection ; insertion de **pages blanches** au format de la page voisine (A4 par défaut).
- **Annuler / rétablir** (60 étapes, Ctrl+Z / Ctrl+Y).
- Textes positionnés en % de la page ; clic sur l’aperçu pour choisir la position.
- **Images PNG/JPG** (logo, signature scannée, tampon) avec position et largeur.
- **Numérotation** des pages (format libre `{n} / {total}`, cinq positions) et **filigrane** (texte, couleur, opacité).
- **Titre et auteur** du document dans les métadonnées ; nom de fichier tiré du titre.
- Export de **tout le document, de la sélection ou d’une plage** (`1-3, 5, 8-10`).
- Les textes, images et numéros suivent l’orientation affichée, y compris sur les pages tournées.
- Raccourcis : Suppr, R (Maj+R pour l’autre sens), flèches, Alt+flèches pour déplacer, Ctrl+A.
- **Fichiers** : pages restantes de chaque PDF importé, sélection ou retrait de toutes les pages d’un fichier.
- **Intercaler rectos et versos** numérisés dans deux fichiers séparés (option « versos numérisés de la dernière à la première page »).
- **Sélection par motif** : pages impaires, paires, inversion de la sélection ; **inversion de l’ordre** de la sélection ou de tout le document.
- **Texte sur plusieurs pages** en une fois, et **modification** d’un texte déjà posé.
- **Zoom** de l’aperçu (ajusté, 75 à 200 %).
- Jetons `{date}` et `{titre}` dans le format de numérotation.
- **Découpe à l’export** : un fichier toutes les N pages (20 fichiers au plus ; le navigateur peut demander l’autorisation de télécharger plusieurs fichiers).
- Les PDF restent dans la mémoire locale du navigateur, **jamais envoyés au serveur**.

## Déploiement

Site statique : publier la racine du dépôt sur Cloudflare Pages ou GitHub Pages. En local :

```sh
python -m http.server 8080
```

Les deux bibliothèques JavaScript, `pdf-lib@1.17.1` et `pdfjs-dist@4.10.38`, sont rangées dans `vendor/` : l'application s'ouvre et fonctionne sans connexion, et aucune requête ne part vers un autre site. Les fichiers PDF eux-mêmes ne quittent pas le navigateur.

## Limites

- Les PDF chiffrés / protégés par mot de passe ne sont pas pris en charge.
- Textes et images sont superposés : **pas de réécriture** des paragraphes originaux ni de caviardage sécurisé.
- L'aperçu des annotations est indicatif sur les pages tournées.
- La police standard Helvetica ne couvre pas tous les caractères (emoji, alphabets non latins) : ils sont signalés et remplacés par « ? ».
- Les signatures PDF existantes sont invalidées par toute modification ; conserver l'original.
- Aucune sauvegarde de projet ni signature électronique certifiée (une image de signature n’a pas de valeur cryptographique).
- Le projet en cours est perdu en fermant l’onglet : exporter avant de quitter.

## Bibliothèques

- pdf-lib (MIT) : https://pdf-lib.js.org/
- PDF.js (Apache-2.0) : https://mozilla.github.io/pdf.js/

## Fiabilité de l'import

L'import multipièces est désormais transactionnel au niveau du projet en mémoire : tous les documents sélectionnés sont validés avant d'ajouter leurs pages. Un PDF vide, invalide, chiffré ou dépassant les limites annule le lot sans ajouter de pages partielles. Le navigateur et l'export PDF restent à valider manuellement.

## Tests

- `node --test tests/core.test.mjs` : logique pure (déplacement de pages, sélection, plages, numérotation, historique, noms de fichiers, caractères non pris en charge).
- `node tests/dom-contract.mjs` : chaque sélecteur `#id` utilisé par le JavaScript existe dans la page.
- `node tests/browser-smoke.mjs` (avec un serveur sur le port 8765) : parcours complet dans Chromium, PDF exportés relus avec pdf-lib. Sans accès réseau : `LOCAL_LIBS=chemin/vers/node_modules CHROME_PATH=/usr/bin/google-chrome`.

## Version 0.2.0 — bibliothèques locales

- pdf-lib et PDF.js ne sont plus chargées depuis jsDelivr : elles sont dans `vendor/`, avec leurs licences (`THIRD_PARTY_NOTICES.md`).
- La politique de sécurité (`_headers`) n'autorise plus aucun autre site : `script-src 'self'`, `connect-src 'self'`.
- Le test navigateur n'a plus besoin de réseau ni de `LOCAL_LIBS` ; `tests/policy.test.mjs` vérifie la politique.
- La version est déclarée dans `package.json`. Les règles du dépôt sont dans `AGENTS.md`.
