/* Assistant du livret : questions-réponses et mots voisins (fichier à relire et à modifier).
   Brouillon rédigé le 31/12/2026 à partir des seuls textes du livret (notice d'aide, notice RGPD, textes des pages) ; chaque entrée cite sa source dans « source ».
   L'assistant n'invente rien : si aucune entrée ni aucun texte du livret ne correspond à la question, il le dit.

   FORMAT (JSON strict : guillemets doubles, pas de virgule finale, pas de commentaire entre les accolades).
   « qr » : une entrée par question.
     id          identifiant court (unique)
     questions   façons de poser la question (plus il y en a, mieux l'entrée est retrouvée)
     mots        mots-clés utiles (facultatif)
     reponse     réponse affichée (vouvoiement, sans tiret long)
     reponses    réponse propre à un profil (facultatif) : "stagiaire" (officier-élève), "foracc" ou "rp" ; remplace « reponse » pour ce profil
     pages       pages précises à proposer en lien : [{ "id": "paa14", "rubrique": "paa", "libelle": "texte du lien" }] (identifiant de page du livret, et sa rubrique)
     rubriques   rubriques à proposer en lien : identite, autodiag, foad-discrimination, foad-odg, msp, entretien, paa, contrat, mds, bilan, synthese
                 (un profil qui n'y a pas accès n'a pas le lien : l'assistant le lui dit)
     action      lien vers une fenêtre : "aide", "rgpd" ou "export" ; « onglet » : onglet de l'aide à ouvrir (savoir, stagiaire, foracc, rp)
     dynamique   "rubriques" : ajoute la liste des rubriques accessibles au profil
     source      d'où vient la réponse (pour la relecture, jamais affiché)
   « synonymes » : groupes de mots voisins (le premier mot d'un groupe mène aux autres). Mots écrits sans accent, en minuscules.
   Après modification : enregistrer ; rien d'autre à reconstruire (si le contenu des pages change, relancer python tools/build.py). */
window.LF_ASSISTANT = {
  "version": "20261231",
  "qr": [
    {
      "id": "badge-foad",
      "questions": ["Où déposer mon badge de fin de formation FOAD ?", "Comment déposer le badge Enasis ?"],
      "mots": ["badge", "foad", "enasis", "formation à distance", "discrimination", "officier de garde", "module", "déposer"],
      "reponse": "Ouvrez la formation avec le bouton de la page FOAD : elle s’ouvre dans un nouvel onglet et le livret reste ouvert. Une fois la formation terminée, déposez sur la page le badge obtenu.",
      "reponses": {
        "foracc": "Les formations FOAD sont suivies par l’officier-élève : elles ne font pas partie de votre profil FORACC.",
        "rp": "Le badge est déposé par l’officier-élève sur la page FOAD. En tant que RP référent, vous consultez ses saisies dans les rubriques FOAD."
      },
      "rubriques": ["foad-discrimination", "foad-odg"],
      "source": "Notice d’aide (onglets Officier-élève, FORACC et RP référent) et textes des pages FOAD"
    },
    {
      "id": "msp-depot",
      "questions": ["Où déposer le compte rendu de la mise en situation professionnelle ?", "Comment joindre ma pièce jointe MSP ?", "Quel format pour le compte rendu MSP ?"],
      "mots": ["compte rendu", "pièce jointe", "pj", "msp", "jpeg", "pdf", "5 Mo", "déposer", "dépôt"],
      "reponse": "Sur la page « Mise en situation professionnelle », déposez le compte rendu demandé : Word, PDF, Jpeg, 5 Mo au maximum, un seul fichier (un nouveau dépôt remplace le précédent). Le bilan de vos MSP, renseigné par les formateurs, s’affiche en bas de page, en lecture seule.",
      "reponses": {
        "foracc": "Le compte rendu est déposé par l’officier-élève sur la page « Mise en situation professionnelle » (Word, PDF, Jpeg, 5 Mo au maximum, un seul fichier). Pour évaluer une MSP, utilisez le bouton « Accéder aux Mises en situation professionnelles » de cette page.",
        "rp": "Le compte rendu est déposé par l’officier-élève sur la page « Mise en situation professionnelle » (Word, PDF, Jpeg, 5 Mo au maximum, un seul fichier). Pour évaluer une MSP, utilisez le bouton « Accéder aux Mises en situation professionnelles » de cette page."
      },
      "rubriques": ["msp"],
      "source": "Notice d’aide (onglets Officier-élève, FORACC et RP référent) et texte de la page Mise en situation professionnelle"
    },
    {
      "id": "msp-evaluer",
      "questions": ["Comment évaluer une mise en situation professionnelle ?", "Où ouvrir le Concepteur MSP ?", "Comment actualiser le bilan MSP ?"],
      "mots": ["msp", "concepteur", "évaluer", "évaluation", "bilan msp", "actualiser", "plateau technique"],
      "reponse": "Le bilan de vos MSP, renseigné par les formateurs, s’affiche en bas de la page « Mise en situation professionnelle », en lecture seule.",
      "reponses": {
        "foracc": "Le bouton « Accéder aux Mises en situation professionnelles » ouvre le Concepteur MSP dans un nouvel onglet, avec l’officier-élève du livret déjà sélectionné. Choisissez la situation et la MSP, évaluez, puis validez : tous les champs de l’évaluation doivent être complétés (notez « Sans objet » si besoin). Au retour dans le livret, le bilan MSP se met à jour ; il peut aussi être actualisé depuis le tableau de bord de la synthèse.",
        "rp": "Comme le FORACC, ouvrez le Concepteur MSP depuis le bouton « Accéder aux Mises en situation professionnelles » de la page, puis actualisez le bilan MSP si besoin."
      },
      "rubriques": ["msp"],
      "source": "Notice d’aide (onglets Officier-élève, FORACC et RP référent)"
    },
    {
      "id": "valider",
      "questions": ["Comment valider ma saisie ?", "Que fait le bouton Valider ou Enregistrer ?", "Pourquoi ma page est-elle verrouillée ?"],
      "mots": ["valider", "enregistrer", "horodate", "horodatage", "verrouille", "bouton"],
      "reponse": "Le bouton « Valider » ou « Enregistrer » horodate la page et la verrouille. Seul le RP référent peut la déverrouiller pour une correction.",
      "action": "aide", "onglet": "savoir",
      "source": "Notice d’aide, onglet À savoir (« Valider ou enregistrer »)"
    },
    {
      "id": "deverrouiller",
      "questions": ["Comment corriger une page déjà validée ?", "Comment déverrouiller une page ?", "Comment modifier une saisie validée ?"],
      "mots": ["corriger", "déverrouiller", "débloquer", "modifier", "verrou", "validée", "enregistrée"],
      "reponse": "Une page validée ou enregistrée est verrouillée. Pour la corriger, demandez au RP référent de la déverrouiller.",
      "reponses": {
        "rp": "Le bouton « Déverrouiller » efface l’horodatage d’une validation et rend la page de nouveau modifiable par l’officier-élève. Pour la manière de servir et le contrat pédagogique, un nouveau clic sur le bouton de validation dévalide."
      },
      "source": "Notice d’aide (onglets Officier-élève et RP référent)"
    },
    {
      "id": "champs-obligatoires",
      "questions": ["Dois-je remplir tous les champs ?", "Que veut dire Sans objet ?", "Que signifie la fenêtre Champs à compléter ?"],
      "mots": ["champs", "champ", "compléter", "obligatoire", "sans objet", "vide", "renseigner"],
      "reponse": "Tous les champs d’une page doivent être renseignés avant de la valider ou de l’enregistrer, sauf pour l’Autodiagnostique, le Bilan des compétences et le PAA, que vous pouvez valider ou enregistrer même avec des champs vides. Si un champ ne vous concerne pas, notez « Sans objet ». Sinon, une fenêtre vous liste ce qu’il reste à compléter et vous conduit au premier champ. Les dates, les notes sur 20, les choix de niveau (A, ECA, NA), les listes de choix et la photo d’identité ne peuvent pas être remplacés par « Sans objet ».",
      "action": "aide", "onglet": "savoir",
      "source": "Notice d’aide, onglet À savoir (« Champs à compléter »)"
    },
    {
      "id": "enregistrement-auto",
      "questions": ["Mes saisies sont-elles enregistrées automatiquement ?", "Où sont enregistrées mes données ?", "Que veut dire Enregistré sur cet appareil ?"],
      "mots": ["enregistrement", "automatique", "sauvegarde", "perdre", "appareil", "navigateur", "stockage"],
      "reponse": "Vos saisies sont enregistrées automatiquement dans ce navigateur, sur cet appareil. Le message « Enregistré sur cet appareil » le confirme. Elles ne sont pas visibles depuis un autre appareil.",
      "action": "rgpd",
      "source": "Notice d’aide, onglet À savoir (« Enregistrement ») ; notice RGPD (« Où sont-elles conservées ? »)"
    },
    {
      "id": "rgpd-donnees",
      "questions": ["Quelles données personnelles le livret enregistre-t-il ?", "Qu’est-ce que le RGPD ?", "Qui peut voir mes données ?"],
      "mots": ["rgpd", "données", "personnelles", "dpo", "confidentialité", "vie privée", "photo", "identité", "courriel"],
      "reponse": "Le livret enregistre la fiche Identité, le suivi de formation (niveaux, notes, observations, plans d’action, avec la date et l’heure de chaque validation), les pièces déposées (badge de FOAD, compte rendu MSP), les coordonnées du RP référent et quelques éléments d’utilisation. Tout reste dans le navigateur de l’appareil utilisé. Une personne qui utilise le même navigateur et le même profil de session peut voir ces données : changer de profil dans le livret n’est pas une sécurité, il n’y a pas d’authentification. Le détail est dans la notice RGPD.",
      "action": "rgpd",
      "source": "Notice RGPD (« Quelles données… », « Où sont-elles conservées ? »)"
    },
    {
      "id": "rgpd-envoi",
      "questions": ["Le livret envoie-t-il mes données sur internet ?", "Y a-t-il des cookies ?", "Mes pièces jointes sont-elles téléversées ?"],
      "mots": ["cookie", "cookies", "traceur", "serveur", "internet", "envoi", "mesure d’audience", "téléversées"],
      "reponse": "Le livret n’envoie vos saisies à aucun serveur et ne dépose aucun cookie ; il n’utilise aucun outil de mesure d’audience. Les pièces que vous déposez (badges, compte rendu MSP, photo) restent dans ce navigateur : elles ne sont pas téléversées, donc non visibles depuis un autre appareil. Comme pour tout site, le serveur d’hébergement reçoit votre adresse IP et les requêtes de fichiers de la page. Voir la notice RGPD pour le détail.",
      "action": "rgpd",
      "source": "Notice RGPD (« Où sont-elles conservées ? », « Cookies et traceurs »)"
    },
    {
      "id": "imprimer",
      "questions": ["Comment imprimer le livret ?", "Comment obtenir le PDF du livret ?", "Comment sauvegarder ou exporter le livret ?"],
      "mots": ["imprimer", "pdf", "exporter", "export", "sauvegarder", "importer", "effacer", "impression"],
      "reponse": "Cliquez sur le bouton « Exporter » en haut à droite, puis sur « Imprimer / PDF ». Le PDF reste le livret A4, quel que soit le mode d’affichage (Livret ou Web).",
      "reponses": {
        "foracc": "Dans « Exporter », vous pouvez imprimer (avec le choix des pages) et sauvegarder le livret.",
        "rp": "Dans « Exporter », vous disposez de : imprimer, sauvegarder, importer un livret et tout effacer. Attention : cette dernière action efface les saisies de l’officier-élève sur cet appareil. Le choix « Export API », grisé pour l’instant, sera branché plus tard."
      },
      "action": "export",
      "source": "Notice d’aide (onglets À savoir, FORACC et RP référent)"
    },
    {
      "id": "naviguer-zoom",
      "questions": ["Comment naviguer dans le livret ?", "Comment changer le zoom ?", "Comment passer d’une page à l’autre ?"],
      "mots": ["naviguer", "navigation", "menu", "flèches", "pastilles", "zoom", "page suivante", "agrandir"],
      "reponse": "Naviguez avec le menu de gauche, les flèches du haut ou les pastilles de pages en bas de l’écran. Les boutons « − » et « + » règlent le zoom.",
      "action": "aide", "onglet": "savoir",
      "source": "Notice d’aide, onglet À savoir (« Naviguer »)"
    },
    {
      "id": "livret-web",
      "questions": ["Quelle différence entre le mode Livret et le mode Web ?", "À quoi sert l’interrupteur Livret Web ?", "Mes saisies sont-elles les mêmes en mode Web ?"],
      "mots": ["web", "livret", "interrupteur", "affichage", "présentation", "site"],
      "reponse": "L’interrupteur « Livret / Web » du haut change seulement la présentation. En mode Web, le contenu s’affiche comme un site : une page centrée et aérée, sans couvertures ni pagination, le PAA sur une seule page, la synthèse et la validation sur une autre. Vos saisies et vos validations sont les mêmes dans les deux modes, et le PDF reste le livret A4.",
      "action": "aide", "onglet": "savoir",
      "source": "Notice d’aide, onglet À savoir (« Livret ou Web »)"
    },
    {
      "id": "identite-fiche",
      "questions": ["Comment valider ma fiche Identité ?", "Comment ajouter ma photo d’identité ?", "Pourquoi ne puis-je pas valider ma fiche en mode Web ?"],
      "mots": ["identité", "fiche", "photo", "importer", "portrait", "naissance", "formaltis", "contact", "situation"],
      "reponse": "Complétez votre fiche (photo, situation, contact, dates de formation), puis cliquez sur « Valider ma fiche ». Tous les champs doivent être renseignés. La photo s’ajoute en mode Livret : en mode Web, la fiche ne peut pas être validée tant qu’elle manque.",
      "reponses": {
        "foracc": "La fiche de l’officier-élève est en lecture seule pour vous.",
        "rp": "Vous consultez la fiche Identité de l’officier-élève. Le bouton « Déverrouiller » la rend de nouveau modifiable par l’officier-élève si une correction est nécessaire."
      },
      "rubriques": ["identite"],
      "source": "Notice d’aide (onglets Officier-élève, FORACC et RP référent)"
    },
    {
      "id": "autodiag",
      "questions": ["Comment remplir l’autodiagnostique ?", "Comment valider mon autodiagnostic ?", "Que faut-il indiquer dans l’autodiagnostique ?"],
      "mots": ["autodiagnostique", "autodiagnostic", "compétences", "observations", "plan d’action", "entrée en formation"],
      "reponse": "Pour chacune des 7 compétences, choisissez A (acquis), ECA (en cours d’acquisition) ou NA (non acquis) et indiquez les actions envisagées. Rédigez ensuite vos observations et votre plan d’action initial, puis cliquez sur « Valider mon évaluation ». Les champs peuvent rester vides.",
      "reponses": {
        "rp": "Vous consultez les saisies de l’officier-élève. Le bouton « Déverrouiller » efface l’horodatage d’une validation et rend la page de nouveau modifiable."
      },
      "rubriques": ["autodiag"],
      "source": "Notice d’aide (onglets Officier-élève et RP référent) ; page Autodiagnostique"
    },
    {
      "id": "bilan-competences",
      "questions": ["Comment remplir le bilan de compétences ?", "Quand faire le bilan de fin de formation ?", "Comment valider mon bilan ?"],
      "mots": ["bilan", "compétences", "fin de formation", "plan d’action", "7 compétences"],
      "reponse": "En fin de formation, même démarche que l’autodiagnostique : un niveau (A, ECA ou NA) pour chacune des 7 compétences, votre bilan et votre plan d’action, puis « Valider mon évaluation ». Les champs peuvent rester vides.",
      "reponses": {
        "rp": "Vous consultez les saisies de l’officier-élève. Le bouton « Déverrouiller » efface l’horodatage d’une validation et rend la page de nouveau modifiable."
      },
      "rubriques": ["bilan"],
      "source": "Notice d’aide (onglets Officier-élève et RP référent) ; page Bilan de compétences"
    },
    {
      "id": "niveaux",
      "questions": ["Que veulent dire A, ECA et NA ?", "Quels sont les niveaux d’évaluation ?"],
      "mots": ["niveau", "niveaux", "acquis", "en cours d’acquisition", "non acquis", "eca"],
      "reponse": "A signifie acquis, ECA en cours d’acquisition, NA non acquis.",
      "rubriques": ["autodiag", "bilan"],
      "source": "Notice d’aide et légende « Niveaux » des pages"
    },
    {
      "id": "paa",
      "questions": ["Comment remplir le PAA ?", "Qu’est-ce que la phase d’analyse de l’activité ?", "Comment enregistrer le PAA ?"],
      "mots": ["paa", "phase d’analyse de l’activité", "analyse", "rapport", "entretiens", "zone", "enregistrer"],
      "reponse": "Le PAA (phase d’analyse de l’activité) compte 6 pages : complétez chaque zone, puis cliquez sur « Enregistrer ». Les champs peuvent rester vides. En mode Web, le PAA s’affiche sur une seule page.",
      "reponses": {
        "rp": "Vous consultez les saisies de l’officier-élève dans le PAA. Le bouton « Déverrouiller » efface l’horodatage d’une validation et rend la page de nouveau modifiable par l’officier-élève."
      },
      "rubriques": ["paa"],
      "source": "Notice d’aide (onglets À savoir, Officier-élève et RP référent)"
    },
    {
      "id": "mentor",
      "questions": ["Qui renseigne la partie Mentor du PAA ?", "Qu’est-ce que la partie réservée au mentor ?"],
      "mots": ["mentor", "accompagnement", "observation", "3 jours", "dernière page", "responsable pédagogique"],
      "reponse": "La partie « Mentor » de la dernière page du PAA est renseignée avec votre mentor, en votre présence : c’est la synthèse sur l’accompagnement de l’officier-élève pendant la période des 3 jours d’observation.",
      "pages": [{ "id": "paa14", "rubrique": "paa", "libelle": "PAA, partie 6/6 (synthèse du mentor)" }],
      "source": "Notice d’aide (onglet Officier-élève) ; page PAA 6/6"
    },
    {
      "id": "contrat",
      "questions": ["Comment fonctionne le contrat pédagogique ?", "Qui valide la grille d’évaluation du colloque ?", "Comment noter la grille du contrat pédagogique ?"],
      "mots": ["contrat", "pédagogique", "colloque", "grille", "note", "barème", "sur 20", "valider la grille"],
      "reponse": "Le contrat pédagogique compte 2 pages : l’officier-élève renseigne la grille d’évaluation (notes de 0 à 20) et le RP référent la valide.",
      "reponses": {
        "rp": "L’officier-élève renseigne la grille ; vous la validez avec « Valider la grille ». Un nouveau clic sur le bouton dévalide."
      },
      "rubriques": ["contrat"],
      "source": "Notice d’aide (onglets Officier-élève et RP référent)"
    },
    {
      "id": "maniere-de-servir",
      "questions": ["Comment évaluer la manière de servir ?", "Qui remplit la manière de servir ?"],
      "mots": ["manière de servir", "mds", "critères", "observation", "valider cette évaluation"],
      "reponse": "La manière de servir est réservée au RP référent : il évalue les 9 critères (A, ECA ou NA), ajoute son observation, puis clique sur « Valider cette évaluation ». Un nouveau clic dévalide. Tous les champs doivent être renseignés.",
      "reponses": {
        "stagiaire": "La manière de servir est complétée et notée par le RP référent. Vous pouvez la consulter en lecture seule ; vous n’avez rien à saisir."
      },
      "rubriques": ["mds"],
      "source": "Notice d’aide, onglet RP référent ; page Manière de servir"
    },
    {
      "id": "synthese",
      "questions": ["À quoi sert la synthèse et validation de la formation ?", "Qui valide la synthèse pour la commission ?", "Comment voir l’avancement de ma formation ?"],
      "mots": ["synthèse", "commission", "validation", "avancement", "progression", "parcours", "formaltis", "16 évaluations", "savoirs-agir", "tableau de bord"],
      "reponse": "Dans « Synthèse et validation », vous consultez votre avancement et la synthèse de la formation. La synthèse pour la commission est renseignée et validée par le RP référent. Le menu de gauche affiche aussi l’avancement du parcours (rubriques réalisées et à faire).",
      "reponses": {
        "foracc": "La rubrique « Synthèse de la formation » vous permet de consulter l’avancement et le bilan MSP.",
        "rp": "Renseignez les 16 évaluations (12 savoirs-agir et 4 compétences transversales) de la synthèse pour la commission. Le bouton de validation devient actif lorsque les 16 sont renseignées ; un nouveau clic dévalide."
      },
      "rubriques": ["synthese"],
      "source": "Notice d’aide (onglets Officier-élève, FORACC et RP référent) ; menu de gauche"
    },
    {
      "id": "entretien-manageriel",
      "questions": ["Que contient l’entretien managérial ?", "Où est la note de l’entretien managérial ?"],
      "mots": ["entretien", "managérial", "note", "satisfaisant", "non satisfaisant"],
      "reponse": "Le contenu de la page « Entretien managérial » sera ajouté ultérieurement.",
      "rubriques": ["entretien"],
      "source": "Notice d’aide et texte de la page Entretien managérial"
    },
    {
      "id": "rp-referent",
      "questions": ["Qui est mon responsable pédagogique ?", "Comment contacter le RP référent ?", "Comment modifier le nom ou la photo du RP référent ?"],
      "mots": ["rp", "référent", "responsable pédagogique", "courriel", "mail", "contact", "crayon"],
      "reponse": "Le bloc « Votre Responsable Pédagogique », en bas du menu de gauche, affiche le RP référent de la promo et son courriel.",
      "reponses": {
        "rp": "Le bloc « Votre Responsable Pédagogique », en bas du menu, affiche le RP référent de la promo ; le crayon permet de modifier le nom, le courriel et la photo."
      },
      "source": "Notice d’aide, onglet RP référent ; menu de gauche"
    },
    {
      "id": "mon-role",
      "questions": ["Quel est mon rôle dans le livret ?", "Que puis-je faire avec mon profil ?", "Quelles rubriques puis-je voir avec mon profil ?", "Pourquoi une rubrique n’est-elle pas accessible ?"],
      "mots": ["profil", "rôle", "foracc", "officier-élève", "stagiaire", "accessible", "rubriques", "droits"],
      "reponse": "Vous renseignez votre livret au fil de la formation, dans l’ordre du menu.",
      "reponses": {
        "stagiaire": "Vous êtes l’officier-élève : vous renseignez votre livret au fil de la formation, dans l’ordre du menu. Une page validée ou enregistrée est verrouillée : pour la corriger, demandez au RP référent de la déverrouiller.",
        "foracc": "Vous êtes FORACC : vous évaluez l’officier-élève dont le livret est ouvert, sur le plateau technique. Vos rubriques sont limitées à celles qui vous concernent. Vous ne modifiez ni ne validez les évaluations de l’officier-élève.",
        "rp": "Vous êtes RP référent : vous avez accès à toutes les rubriques, vous validez les évaluations qui vous reviennent et vous déverrouillez les pages de l’officier-élève si une correction est nécessaire."
      },
      "dynamique": "rubriques",
      "action": "aide",
      "source": "Notice d’aide (onglets Officier-élève, FORACC et RP référent) ; menu de gauche"
    },
    {
      "id": "aide",
      "questions": ["Où trouver l’aide du livret ?", "Comment utiliser le livret ?", "Y a-t-il une notice ?"],
      "mots": ["aide", "notice", "mode d’emploi", "tutoriel", "utiliser", "comprendre", "point d’interrogation"],
      "reponse": "Le bouton « ? » en haut à droite ouvre l’aide « Comprendre et utiliser le Livret individuel de formation », avec 4 onglets : « À savoir » pour tous, puis un onglet par profil (officier-élève, FORACC, RP référent).",
      "action": "aide", "onglet": "savoir",
      "source": "Notice d’aide"
    }
  ],
  "synonymes": [
    ["debrief", "debriefing", "retour d experience"],
    ["deposer", "depot", "televerser", "joindre", "pj", "piece jointe"],
    ["valider", "validation", "validee", "valide"],
    ["enregistrer", "enregistrement", "sauvegarder", "sauvegarde"],
    ["deverrouiller", "debloquer", "corriger", "verrou", "verrouille", "verrouillee", "modifier"],
    ["imprimer", "impression", "exporter", "export", "telecharger"],
    ["rgpd", "donnees", "confidentialite", "dpo", "cookie", "traceur", "vie privee"],
    ["rp", "responsable", "referent"],
    ["msp", "situation", "plateau", "concepteur"],
    ["autodiag", "autodiagnostique", "autodiagnostic"],
    ["contrat", "colloque", "grille", "bareme"],
    ["mds", "maniere", "servir"],
    ["foad", "enasis", "distance", "elearning"],
    ["photo", "portrait", "photographie"],
    ["zoom", "agrandir", "grossir", "taille"],
    ["naviguer", "navigation", "menu", "fleches", "pastilles"],
    ["avancement", "progression", "parcours", "avancee"],
    ["aide", "notice", "tutoriel", "emploi"],
    ["contact", "courriel", "mail", "email"]
  ]
};
