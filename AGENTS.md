# Règles du dépôt — WarLike PDF

## Ce dépôt

Un éditeur PDF autonome dans le navigateur : import de plusieurs fichiers, miniatures, réorganisation, rotation, texte, images, numérotation, filigrane, métadonnées et export. Site statique sans étape de build ; `core.mjs` porte la logique testable, `app.js` l'interface.

## Avant de proposer un changement

```sh
npm test
python3 -m http.server 8765 --bind 127.0.0.1 &   # puis, avec Playwright :
node tests/browser-smoke.mjs
```

## Interdit ici

- Faire sortir un PDF, son contenu ou ses métadonnées du navigateur (WL-LOCAL-001). La politique est `connect-src 'self'`, sans aucun autre site.
- Recharger pdf-lib ou PDF.js depuis un CDN, ou les modifier : on remplace les fichiers de `vendor/` depuis npm et on met `THIRD_PARTY_NOTICES.md` à jour.
- Relever les limites d'import (12 fichiers, 40 Mo par fichier, 300 pages) sans mesurer la mémoire utilisée.
- Annoncer une fonction PDF (signature, chiffrement, OCR, formulaires…) qui n'est pas réellement produite et relue par le test navigateur (WL-HONEST-001).
- Modifier le fichier importé de l'utilisateur : l'export est toujours un nouveau fichier.
- Affaiblir `_headers` (`default-src 'none'`, `frame-ancestors 'none'`), écrire un script ou un style dans la page, un `onclick="…"` (WL-WEB-004).

## Autorisations

- Travail sur branche dédiée ; cinq pull requests ouvertes au plus (WL-PR-005).
- Ouvrir une PR, fusionner, modifier `main`, déployer ou toucher à Cloudflare : autorisation explicite du propriétaire (WL-PR-006).

## Règles communes

Ce dépôt suit la bible de production WarLike (dépôt `WarLike-Bible-`). Quand les capacités changent, le README et la version changent dans la même PR (WL-WORK-004).
