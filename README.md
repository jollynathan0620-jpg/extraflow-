# ExtraFlow

> **Chaque extra demandé devient un extra signé et payé.**

Application web SaaS + Fintech (zéro dépendance npm, Node.js ≥ 22.13 + SQLite embarqué `node:sqlite`) permettant aux entreprises du bâtiment, agences, architectes, garages et prestataires de formaliser, faire signer par SMS (OTP + horodatage + SHA-256 + clause L221-25) et encaisser un acompte en 20 secondes.

## Démarrage immédiat (mode démo inclus)

```bash
npm start
```

Ouvrez **[http://localhost:3000](http://localhost:3000)** puis cliquez sur **« Tester la démo en direct »** (1 clic, sans inscription).

* Sans fichier `.env`, tout fonctionne en **mode démo autonome** :
  * Les SMS envoyés s'affichent en direct dans le tableau de bord (liens cliquables) et le code OTP s'affiche sur la page client.
  * Le moteur IA local analyse les dictées vocales/textuelles avec votre catalogue de prix.
  * Les paiements carte / Apple Pay sont simulés pour tester le parcours complet.

## Tests automatisés

```bash
npm test
```

Lance la suite de bout en bout (22 scénarios : IA locale, inscription/connexion, CSRF, verrouillage anti-falsification, OTP, clause B2C L221-25, scellement SHA-256, mode terrain 2 temps, acompte anti-plafond CB, export CSV).

## Passer en production (clés réelles)

Copiez `.env.example` en `.env` et renseignez les clés de votre choix :

| Service | Variables `.env` | Rôle |
| :--- | :--- | :--- |
| **SMS réels** | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` *(ou `BREVO_API_KEY`)* | Envoi des liens d'avenants, codes OTP et relances automatiques |
| **Paiements & Connect** | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID` | Carte, Apple Pay, Google Pay, virement sur le compte du pro + commission `PLATFORM_FEE_PCT` (1,2 % par défaut) |
| **Dictée vocale** | `GROQ_API_KEY` *(Whisper large-v3-turbo)* ou `GEMINI_API_KEY` | Transcription vocale serveur fiable sur tous les navigateurs (Chrome, Edge, Brave, Firefox, Safari), avec repli automatique sur Web Speech API |
| **IA avancée** | `GEMINI_API_KEY` *(optionnel : `GEMINI_MODEL`)* | Structuration IA des dictées vocales complexes avec votre catalogue |
| **Domaine** | `BASE_URL`, `TRUST_PROXY=1` | URL publique HTTPS pour les liens SMS et cookies `Secure` |

## Parcours disponibles

* `/` — Page vitrine, calculateur de pertes, sélecteur de métiers, comparatif et tarifs.
* `/app` — Espace pro (tableau de bord « Argent sécurisé », création vocale IA, validation mode 2 temps, clients, équipe terrain, export CSV / webhook, réglages).
* `/t/<token>` — Interface terrain mobile « 1 pouce » sans mot de passe pour chefs de chantier / chefs de projet.
* `/s/<token>` — Page client sans compte (photo, détail HT/TTC, impact délai, OTP SMS, signature tactile, clause L221-25, paiement carte ou virement).
* `/c/<token>` — Certificat de preuve imprimable/PDF avec vérification d'intégrité cryptographique SHA-256 et journal d'audit complet.
