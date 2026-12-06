# PolitiScan — PWA Android de décryptage politique

PWA mobile-first inspirée de l'esprit de **My Politics** (`mypolitics.fr`), capable de recevoir des vidéos partagées depuis les applications **YouTube** et **Instagram** sur Android via la **Web Share Target API**.

## Fonctionnalités

- **Réception native du menu Partager Android (`share_target`)** : après installation depuis Chrome Android, l'application apparaît dans le menu *Partager* de YouTube (vidéos & Shorts) et Instagram (Reels & publications).
- **Extraction intelligente des liens** : gère les formats `youtube.com/watch`, `youtu.be`, `youtube.com/shorts`, `instagram.com/reel`, `instagram.com/p` même lorsque l'application source place le lien dans le champ `text`.
- **Fiches de décryptage structurées** :
  1. **Fact-checking** avec verdicts explicites (`Vérifié`, `Nuancé`, `Trompeur`, `Non vérifiable`) et sources indépendantes.
  2. **Techniques de discours & rhétorique** (cadrage, faux dilemme, chiffres isolés).
  3. **Pluralité des points de vue** (approches équilibrées).
  4. **Mise en perspective 2027** par familles politiques.
- **Qui a dit quoi** : comparateur thématique neutre (Pouvoir d'achat, Énergie & Climat, Immigration & Sécurité, Europe).
- **Boussole citoyenne 100 % locale** : réponses conservées uniquement sur l'appareil (aucun compte requis).
- **IA gratuite automatique sans CAPTCHA (par défaut)** : utilise **Pollinations AI** gratuitement sans clé API ni vérification humaine, avec prise en charge dans *Paramètres* de **Groq**, **OpenRouter (`:free`)**, **Mistral AI**, **Ollama (100 % local)** et **Google Gemini (`gemini-4-hydrogen` + vidéo YouTube directe)**.
- **Passerelle manuelle Duck.ai (optionnelle)** : permet aussi de préparer un prompt neutre à copier sur `duck.ai` si vous le souhaitez.

- **100 % autonome hors-ligne (Android PWA + GitHub Pages)** : le Service Worker met en cache tout le shell applicatif ; les fiches enregistrées (`IndexedDB`), le comparateur et la boussole fonctionnent sans connexion.
- **Google Identity Services (GIS OAuth2) pour Gemini sur Android** : dans *Paramètres*, connectez un compte Google via GIS avec votre **ID Client OAuth Web** Google Cloud (origine autorisée : `https://olepicard.github.io`, API *Generative Language* activée) pour appeler Gemini sans stocker de clé API dans le code.

## Déploiement GitHub Pages (`https://olepicard.github.io/pwa-analyse/`)

Le workflow `.github/workflows/pages.yml` publie automatiquement la version statique 100 % hors-ligne à chaque `push` sur `main`.

### Configurer GIS (Google Identity Services) sur Android / GitHub Pages

1. Dans **Google Cloud Console** → *APIs & Services* → activez **Generative Language API**.
2. Créez un **ID Client OAuth 2.0** de type **Application Web**.
3. Ajoutez `https://olepicard.github.io` dans **Origines JavaScript autorisées**.
4. Dans PolitiScan → **Paramètres**, sélectionnez **Google Gemini**, collez votre ID Client OAuth (`*.apps.googleusercontent.com`) et appuyez sur **Se connecter avec Google (GIS)**.

## Démarrage rapide (local)

```bash
node server.mjs
```

Avec l'analyse IA Gemini côté serveur :

```powershell
$env:GEMINI_API_KEY="votre_cle_api"
node server.mjs
```

L'application est ensuite accessible sur `http://localhost:3000`.

## Tester sur Android (menu Partager)

Sur Android, Chrome exige le protocole **HTTPS** pour installer une PWA en tant que WebAPK (nécessaire pour apparaître dans le menu *Partager* système) :

1. Hébergez les fichiers statiques sur **GitHub Pages**, **Cloudflare Pages**, **Netlify** ou exposez votre serveur local via un tunnel HTTPS (`cloudflared tunnel --url http://localhost:3000`).
2. Ouvrez l'URL HTTPS dans **Chrome sur Android**.
3. Appuyez sur **Installer l'app** (ou menu `⋮` → *Ajouter à l'écran d'accueil* → *Installer*).
4. Dans **YouTube** ou **Instagram**, appuyez sur *Partager* puis sélectionnez **PolitiScan**.
