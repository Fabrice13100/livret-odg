# Livret individuel de formation ODG et Concepteur MSP

Démonstrateur (version bêta) : **aucune authentification, données fictives uniquement, document non probant.**
Les rôles (officier-élève, FORACC, RP référent) sont un choix d'ergonomie, pas une sécurité.

- `index.html` : portail du livret ; `livret.html` : le livret.
- `msp/` : Concepteur MSP (version web) ; `msp/mobile/` : version mobile.
- Site statique : aucun serveur, les données restent dans le navigateur (localStorage). Pas de synchronisation entre appareils.

Composants tiers (licences dans les dossiers indiqués) :
- jsPDF 4.2.1, licence MIT : `msp/js/lib/jspdf.LICENSE.txt`.
- html2canvas 1.4.1, licence MIT : `msp/js/lib/html2canvas.LICENSE.txt`.
- Police Poppins, licence SIL OFL : `css/fonts/Poppins-LICENSE-OFL.txt` et `msp/css/fonts/Poppins-LICENSE-OFL.txt`.
- Icônes Lucide (licence ISC) et Tabler Icons (licence MIT) du Concepteur MSP : `msp/LICENCES-ICONES.txt`.

Test en local : `python -m http.server 8000` dans ce dossier, puis http://localhost:8000/.
Tous les chemins sont relatifs : le site fonctionne aussi dans un sous-répertoire (GitHub Pages d'un dépôt de projet).
