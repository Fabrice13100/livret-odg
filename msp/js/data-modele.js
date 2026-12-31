/* Modèle pré-rempli : MSP N° 1 à 16, transcrites fidèlement des PDF fournis.
   MSP 1 : "MSP 1 Retard à la garde-OK.pdf" (même contenu que content/msp1-retard-garde.json).
   MSP 2 à 16 : "16 MSP OK.pdf" (fautes d'orthographe d'origine du PDF conservées telles quelles).
   Chargé en script classique (et non par fetch) pour fonctionner à l'ouverture directe en file://. */
(function (MSP) {
  'use strict';
  MSP.MODELE_1 = {
  "format": "concepteur-msp",
  "version": 1,
  "nom": "MSP 1 à 16",
  "pages": [
    {
      "titre": "MSP N° 1 : Retard à la garde (alcool la veille, réveil manqué)",
      "situation": "<p>Lors du rassemblement de la garde à 07h30, l'absence d'un SP affecté au FPT est constatée. L'agent est découvert à 07h40 endormi en chambre de garde, s'étant couché à 05h30 après une soirée bien arrosée. Présentant une fatigue extrême et une imprégnation alcoolique présumée, son état compromet son aptitude opérationnelle immédiate.</p>",
      "ressources": "<p><a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000018531956\"><b style=\"color:#c0141f;font-size:9.5pt\">• Code du Travail :</b> Article R4228-21<br>Interdiction de l'ivresse sur son lieu de travail :</a></p><p><br></p><p><a href=\"https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000044416551/LEGISCTA000044420599/\"><b style=\"color:#c0141f;font-size:9.5pt\">• CGFP :</b> Droits et obligations des fonctionnaires :<br>Assiduité, sobriété et obeïssance.</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Règlement Intérieur du SDIS (RI) :</b><br>Horaires, sobriété, hébergement.</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Règlement opérationnel du SDIS (RO) :</b><br>POJ 100% opérationnel.</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Code de la route :</b></p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Risque d'indisponibilité ou d'incomplétude de l'équipage de l'engin.</p><p><br></p><p><b>H - Humaines :</b></p><p>Coucher 05h30, fatigue/alcool, agacement de la garde, posture ODG.</p><p><br></p><p><b>E - Economiques :</b></p><p>Sucoût financier (rappel astreinte ou heures sup)</p><p><br></p><p><b>E - Environnementales :</b></p><p>Qualité de vie et conditions de travail (QVS) et prévention des addictions.</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Perturbation du rassemblement et désorganisation des piquets de garde.</p><p><br></p><p><b>R - Règlementaires :</b></p><p>Non-respect des règles de ponctualité, sobriété et d'aptitude au service.</p><p><br></p><p><b>I - Image du Service :</b></p><p>Atteinte à la crédibilité de la chaîne de commandement.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Réveiller l'agent et évaluer son état de santé.</li><li>Procéder à son remplacement</li><li>Prévenir le SSSM pour validation aptitude</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Convoquer l'agent pour un entretien de recadrage.</li><li>Rappeler formellement le CGFP et le RI</li><li>Demander un comptre rendu à l'agent</li><li>Rédiger un compte rendu hiérarchique</li><li>Prise en charge de l'agent par le SSSM pour évaluation alcoolémie (alcotest, prise de sang suivant RI du SDIS)</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Rappel collectif sur l'hygiène de vie et la sobriété.</li><li>Inscire l'évènement dans le suivi managérial.</li><li>Sensibilisation SST / QVT sur les riques liés à l'alcool</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Intégrer la préservation du potentiel physique et psychologique",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Proscrire tout comportement addictif (substances dopantes, alcool, activités sportives excessives, jeux...)",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Réagir à toute situation dangereuse ou comportement déviant et remonter l'information (hiérarchie, SSSM, collègue...)",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "Réagir à toute situation dangereuse ou comportement déviant et remonter l'information (hiérarchie, SSSM, collègue...)",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "2",
      "titre": "Malaise à la garde retour inter / forte chaleur",
      "situation": "<p>Au retour d'une intervention éprouvente sous forte chaleur, un SP présente un malaise avec hyperthermie et déshydratation au centre. L'agent est mis au repos immédiat pendant que l'équipe s'inquiète pour son état et que la disponibilité de l'engin est impactée.</p>",
      "ressources": "<p><a href=\"https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000044416551/LEGISCTA000044423931/2022-03-01\"><b style=\"color:#c0141f;font-size:9.5pt\">• CGFP :</b> Santé et sécurité au travail</a></p><p><br></p><p><a href=\"https://www.legifrance.gouv.fr/codes/id/LEGISCTA000006178066\"><b style=\"color:#c0141f;font-size:9.5pt\">• Guide SST :</b> Obligation de sécurité employeur</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• RO :</b> Obligation de traçabilité de l'accident</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• RI :</b> Gestion disponibilité de l'engin.</p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Risque d'indisponibilité ou d'incomplétude de l'équipage de l'engin si l'agent ne peut pas réintégrer son poste à très court terme.</p><p><br></p><p><b>H - Humaines :</b></p><p>Déshydratation, coup de chaleur, inquiétude de l'équipage et soutien de l'ODG.</p><p><br></p><p><b>E - Économiques :</b></p><p>Prise en charge médicale et coûts liés à la déclaration d'accident.</p><p><br></p><p><b>E - Environnementales :</b></p><p>Situation climatique défavorable : Forte chaleur</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Reconditionnement différé et gestion de la recouvertyure opérationnelle.</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Respect des procédures de traçabilités SST et accident de service.</p><p><br></p><p><b>I - Image du Service :</b></p><p>Préservation de la santé des agents et professionnalisme interne.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Ecarter l'agent</li><li>Réaliser un bilan secouriste</li><li>Contacter le SSSM</li><li>Adapter le piquet de garde</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Formaliser la déclaration d'AT/service</li><li>Animer un Rex collectif \"coup de chaud\"</li><li>Rédiger un rapport hiérarchique</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Sensibiliser les équipes sur les risques d'accidents thermiques/déshydratation</li><li>Adapter les séances de sport</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Intégrer la sécurité individuelle et collective dans chacune de ses actions.",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Veiller à la sécurité des personnels sous ses ordres",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Percevoir les signes d'alertes d'atteinte du potentiel physique ou psychologique.",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "L'hygiène et la sécurité en service.",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "3",
      "titre": "ARI à 50 bars (Défaut de vérification)",
      "situation": "<p>Lors du retour d'intervention sur un feu de cave, l'ODG apprend que le contrôle des ARI n'a pas été effectué le matin et que le binôme d'attaque s'est engagé avec une des bouteille gonflée à 50 Bars au lieu de 280/300 Bars.</p>",
      "ressources": "<p><a href=\"https://www.securite-civile.interieur.gouv.fr/documentation/doctrines-et-techniques-professionnelles/sapeurs-pompiers-guides-de-techniques-operationnelles.html\"><b style=\"color:#c0141f;font-size:9.5pt\">• Guide Techniques Opérationnelle :</b> GTO ARI</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Règlement Opérationnel :</b> SDIS</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Consignes de sécurité :</b> équipements du SDIS</p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Engagement ARI 50 bars, réserve d'air, danger vital.</p><p><br></p><p><b>H - Humaines :</b></p><p>Mise en danger du binôme d'attaque, stress en milieu enfumé</p><p><br></p><p><b>E - Économiques :</b></p><p>Coûts potentiel d'un suraccident et maintenance des ari suivant le cas</p><p><br></p><p><b>E - Environnementales :</b></p><p>Exposition aux fumées toxiques et sécurité de l'intervention.</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Rupture du contrôle croisé, réorganisation du FPT et Rex</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Non respect strict du GTO ARI et des consignes de sécurité.</p><p><br></p><p><b>I - Image du Service :</b></p><p>Risque d'atteinte du serieux et du professionnalisme des équipes.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Faire recharger immédiatement la bouteille ARI et contrôler l'ensemble du FPT.</li><li>Retirer le binôme d'attaque ainsi que le Chef d'agrès pour entretien de recadrage.</li><li>Remettre l'engin en conformité opérationnelle stricte.</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Animer un REX obligatoire sur l'ARI avec l'ensemble de la garde</li><li>Rédiger une fiche d'évènement de sécurité ainsi qu'un compte rendu hiérarchique.</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Rappel des procédures du GTO ARI lors des rassemblements.</li><li>Contrôle systématique du matériel par l'ODG</li><li>Intégration d'une séquence de vérification croisée en formation.</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Contrôler et superviser la vérification des matériels et véhicules.",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Organiser ou analyser le contrôle de l'état et du fonctionnement des matériels et véhicules avant, durant et après l'intervention.",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Accompagner les contrôles réalisés",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "Les capacités et modalités d'utilisation des équipements, matériels et véhicules.",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "4",
      "titre": "Vol sur un site de manoeuvre (altercat° SPV / SPP)",
      "situation": "<p>A l'issue d'une manoeuvre extérieure sur le site privé de l'entreprise MENDES (conventionnée SDIS), la disparition d'une tronçonneuse est constatée. Une altercation verbale très vive éclate dans la remise entre un SPP et 3 SPV. Le SPP les acusant de vol et contresignant le tableau de garde arrêté par l'ODG.</p>",
      "ressources": "<p><b style=\"color:#c0141f;font-size:9.5pt\">• Code Pénal :</b> vol <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006418131\">Art 311-3</a> 3 ans de prison et 45000€ d'amende.</p><p><br></p><p><a href=\"https://unsa-sdis33.fr/wp-content/uploads/2015/01/Sanctions-disciplinaires-dans-la-fonction-publiqu.-1.pdf\"><b style=\"color:#c0141f;font-size:9.5pt\">• CGFP :</b> Sanctions disciplinaires</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Réglement Intérieur (RI)</b></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Charte de la mixité SPP / SPV</b></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Convention Mendez / SDIS</b></p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Vol de matériel lors d'une manoeuvre</p><p><br></p><p><b>H - Humaines :</b></p><p>Gérant société MENDEZ furieux /altercation 1SPP 3SPV / Tensions collectives / ODG en défaut</p><p><br></p><p><b>E - Économiques :</b></p><p>Préjudice financier du vol et coût de remplacement équipements.</p><p><br></p><p><b>E - Environnementales :</b></p><p>Relations avec le partenaire et environnement de manoeuvre menacé.</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Perturbation de la manoeuvre, rétablissement de l'ordre et reprise du tableau de garde.</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Code pénal : Vol Art 311-3 Manquement aux devoirs de probité, d'obéissance hiérarchique et RI. Convention Mendes / SDIS</p><p><br></p><p><b>I - Image du Service :</b></p><p>Dégradation image du SDIS auprès des partenaires et du public.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Rétablir immédiatement le calme en remise et séparer les agents</li><li>Prendre contact avec le gérant pour apaiser</li><li>Vérification inventaire matériels.</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Mener des entretiens individuels de cadrage séparés et demander des compte-rendus</li><li>Rappeler la charte de déontologie et l'obéissance hiérarchique.</li><li>Rédiger un compte rendu hiérarchique.</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Action de cohésion sur la mixité et le respect inter-statuts</li><li>Renforcement des procédures de contrôle du matériel en manoeuvre</li><li>Suivi de la plainte et de l'enquête interne concernant le vol.</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Encadrer les équipes de proximité",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Encadrer l'équipe de garde pour la réalisation des missions péri-opérationnelles et opérationnelle, dans le respect des directives du service.",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Gérer et réguler les conflits",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "Les rôles et responsabilités de l'ODG",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "5",
      "titre": "Appel des médias (SP en garde à vue pour vol)",
      "situation": "<p>Un journaliste d'un quotidien régional appelle le CIS pour obtenir une réaction de l'ODG suite au placement en garde à vue d'un SP du centre, soupçonné de vol commis dans un magasin suite à une intervention dans ce même magasin.</p>",
      "ressources": "<p><a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044568210\"><b style=\"color:#c0141f;font-size:9.5pt\">• CPP (Art. 11) :</b></a> Secret de l'enquête et de l'instruction.</p><p><br></p><p><a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006419288/\"><b style=\"color:#c0141f;font-size:9.5pt\">• Code civil (Art.9) :</b></a> Présomption d'innocence.</p><p><br></p><p><a href=\"https://www.service-public.gouv.fr/particuliers/vosdroits/F530\"><b style=\"color:#c0141f;font-size:9.5pt\">• CGFP :</b> Devoir de réserve et de discrétion professionnelle.</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Charte de communication du SDIS :</b> Précise le rôle exclusif du service communication / officier presse.</p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Risque de divulgation d'informations couvertes par le secret de l'enquête ou d'éléments confidentiels du dossier administratif de l'agent.</p><p><br></p><p><b>H - Humaines :</b></p><p>Sidération de l'équipe, inquiétude du collectif et présomption d'innocence.</p><p><br></p><p><b>E - Économiques :</b></p><p>Impact indirect sur le soutien financier local et le partenariat.</p><p><br></p><p><b>E - Environnementales :</b></p><p>Maîtrise de l'écosystème médiatique local et protection des relations.</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Application de la charte média et orientation vers l'officier presse ains que DDSIS.</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Obligation stricte de réserve, de discrétion professionnelle et secret de l'enquête.</p><p><br></p><p><b>I - Image du Service :</b></p><p>Risque élevé de dégradation de la réputation du SDIS dans les médias.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Refuser poliment tout commentaire et appliquer le devoir de réserve.</li><li>Orienter immédiatement le journaliste vers le service Com / officier presse.</li><li>Informer sans délai le CDC et le DDSIS.</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Réunir la garde au calme pour rappeler le droit de réserve.</li><li>Protéger le centre contre les rumeurs et veiller à la présomption d'innocence.</li><li>Rédiger un compte-rendu hiérarchique au CDC.</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Séquence de rappel sur la déontologie et l'usage des réseaux sociaux.</li><li>Accompagnement de l'équipe par la hiérarchie.</li><li>Suivi administratif et diciplinaire de l'agent mis en cause.</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Analyser le contexte, identifier les situations complexes.",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Agir conformément aux missions du service public. Se comporter avec l'usager conformément aux valeurs du service public.",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Se comporter selon les valeurs et les normes de l'organisation.",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "La déontologie et les obligations professionnelles.",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "6",
      "titre": "Demande du Maire (vidange fontaine municipale)",
      "situation": "<p>Le Maire de la commune appelle directement l'officier de garde pour exiger l'envoi immédiat du FPT et d'un équipage afin d'effectuer la vidange et le nettoyage des bassins de la fontaine municipale avant la fête locale prévue le week-end.</p>",
      "ressources": "<p><b style=\"color:#c0141f;font-size:9.5pt\">• CGCT :</b> Missions légales des SDIS (<a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044374325\">Art. L1424-2</a> Ar et <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044374378\">L1424-42 du CGCT</a>)</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Règlement opérationnel (RO) :</b> Régit les conditions de départ des engins</p><p><br></p><p><a href=\"https://www.sdis42.fr/sites/default/files/2025-07/03%20-%20Tarifications%20interventions%20non%20obligatoires_compressed.pdf\"><b style=\"color:#c0141f;font-size:9.5pt\">• Délibération CASDIS :</b> Grille tarifaire des interventions non obligatoires</a></p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Utilisation injustifiée des moyens du CIS pour des travaux communaux.</p><p><br></p><p><b>H - Humaines :</b></p><p>Pression relationnelle exercée par l'élu local sur l'ODG.</p><p><br></p><p><b>E - Économiques :</b></p><p>Usure du matériel, carburant et coût des prestations indues.</p><p><br></p><p><b>E - Environnementales :</b></p><p>Préservation des ressources hydroliques et respect du milieu aquatique.</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>indisponibilité du FPT et du potentiel humain.</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Non-respect du cadre des missions obligatoires (CGCT Art.L1424-2)</p><p><br></p><p><b>I - Image du Service :</b></p><p>Risque d'image de complaisance ou de favoritisme vis à vis du Maire.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Répondre avec courtoisie et diplomatie à Monsieur le Maire.</li><li>Expliquer le cadre légal des missions obligatoires de secours d'urgence.</li><li>Refuser l'engagement des moyens.</li><li>Rendre compte immédiatement au CDC.</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Orienter le Maire vers la grille des prestations payantes du SDIS.</li><li>Rédiger un compte-rendu hiérarchique.</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Rappel institutionnel des missions régaliennes du SDIS aux élus du secteur.</li><li>Clarification des conventions d'utilisation des moyens.</li><li>Sensibilisation de la garde aux sollicitations extérieures.</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Exercer en qualité d'acteur du service public.",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Mesurer les limites d'actions de la fonction publique territoriale du SIS.",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Communiquer, transmettre la culture du service public.",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "L'environnement territorial (missions, organisation et financement)",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "7",
      "titre": "Harcèlement + agression sexuelle en caserne",
      "situation": "<p>Une sapeur-pompier sollicite un entretien confidentiel avec l'ODG pour dénoncer des agissements répétés de harcèlement sexuel (nombreux SMS et photos)et une agression sexuelle commise la nuit présédente en caserne par un sous-officier de la garde. Elle est en état de choc aigu !</p>",
      "ressources": "<p><b style=\"color:#c0141f;font-size:9.5pt\">• Code Pénal :</b> Harcèlement sexuel (<a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000037289662\">Art. 222-33</a>) Agression sexuelle (<a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000043409030\">Art. 222-22</a>)</p><p><br></p><p><a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006574933/\"><b style=\"color:#c0141f;font-size:9.5pt\">• Code Procédure Pénale :</b> Article 40 Obligation de signalement</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• CGFP :</b> La Protection Fonctionnelle (<a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044427622\">Art. L134-1</a>)</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Protocole VSS du SDIS :</b> Violences Sexistes et Sexuelles</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Charte égalité diversité SDIS</b></p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Mesures conservatoires de séparation physique et gel des espaces. Préservation des preuves numériques</p><p><br></p><p><b>H - Humaines :</b></p><p>Souffrance psychologique majeure, detresse de la victime et climat toxique.</p><p><br></p><p><b>E - Économiques :</b></p><p>Prise en charge médicale, frais juridiques (protection fonctionnelle)</p><p><br></p><p><b>E - Environnementales :</b></p><p>Qualité de vie au travail (QVT) environement sain et sécurisé</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Réorganisation de la garde et déclenchement de la cellule VSS</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Impact pénal grave, violation des obligations statutaires des agents publics et application de la protection fonctionnelle ainsi que l'obligation de signalement Art. 40</p><p><br></p><p><b>I - Image du Service :</b></p><p>Atteinte intolérable aux valeurs républicaines et à l'éthique.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Accueillir la victime en entretien confidentiel avec écoute empathique.</li><li>Séparer immédiatement la victime de l'auteur présumé (mesures conservatoires)</li><li>Organiser la prise en charge médicale et psychologique avec le SSSM.</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Rédiger un rapport hiérarchique (Art. 40)</li><li>Activer la cellule VSS du SDIS et solliciter la protection fonctionnelle.</li><li>Informer le CDC et le DDSIS.</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Accompagnement administratif et judiciaire de la victime.</li><li>Séquence de sensibilisation obligatoire VSS pour l'ensemble du centre.</li><li>Suivi de la procédure disciplinaire d'éviction.</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Intégrer la préservation du potentiel physique et psychologique",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Agir et réagir lors d'une agression physique et ou agression psychologique",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Participer à la veille collective de l'état psychologique de ses collègues.",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "les définitions et concepts de la qualité de vie en service (riques psycho-sociaux (RPS), harcèlement, discrimination...)",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "8",
      "titre": "JSP alcoolisé à la Sainte Barbe (parents furieux)",
      "situation": "<p>Le père d'un jeune JSP mineur, se présente furieux au CIS au lendemain de la Sainte Barbe. Il indique que son fils de 15 ans est rentrée au domicile familial en état d'ivresse manifeste après avoir consommé de l'alcool servi lors du vin d'honneur de cette fête en caserne. Il attend des explications.</p>",
      "ressources": "<p><b style=\"color:#c0141f;font-size:9.5pt\">• Code santé publique :</b> Loi Évin <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000031927682\">Art. L3342.1</a> et <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000038369305\">3353.3</a> Distribution d'alcool interdite aux mineurs</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• RI de l'ADJSP :</b> Fonctionnement de l'école des JSP. Rôles des encadrants.</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Réglement Intérieur (RI) SDIS :</b> Interdiction de l'alcool sur le lieux de travail.</p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Rupture du protocole de contrôle de la distribution d'alcool au sein des locaux du CIS.</p><p><br></p><p><b>H - Humaines :</b></p><p>Cosommation d'alcool par un mineur, détresse et colère parentale.</p><p><br></p><p><b>E - Économiques :</b></p><p>Risque d'impact financier ou juridique en cas de plainte pénale des parents.</p><p><br></p><p><b>E - Environnementales :</b></p><p>Ancrage local de la section JSP et lien avec les familles de la commune.</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Défaillance dans l'encadrement des mineurs et flou potentiel entre l'activité opé/admin du CIS et l'activité festive (Amicale/Section).</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Violation de l'interdiction d'alcool aux mineur et obligation de surveillance.</p><p><br></p><p><b>I - Image du Service :</b></p><p>Atteinte grave à la réputation de l'école de JSP, à la crédibilité du centre et à la confiance accordée par les familles du secteur.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Recevoir le parent au calme avec gravité, empathie et écoute.</li><li>Prendre des nouvelles de la santé du JSP et exprimer les regrets du CIS.</li><li>Lancer une vérification interne auprès des encadrants de la soirée.</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Convoquer les encadrants JSP pour recadrage formel</li><li>Rédiger un compte-rendu hiérarchique</li><li>Diligenter une enquête interne sur la distribution d'alcool.</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Mise en place de consignes strictes (zéro alcool)</li><li>Réunion de cadrage avec l'amicale et le bureau JSP</li><li>Sensibilisation des jeunes et encadrants aux adictions</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Intégrer la préservation du potentiel physique et psychologique",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Proscrire tout comportement addictif (substances dopantes, alcool, activités sportives excessives, jeux...)",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Réagir à toute situation dangereuse ou comportement déviant et remonter l'information (hiérarchie, SSSM, collègue...)",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "Règles d'hygiène de vie adaptées aux activités de service (sommeil, nutrition, addictions, hygiène corporelle, surpoids...)",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "9",
      "titre": "Responsable JSP en garde à vue pour pédophilie",
      "situation": "<p>L'officier de garde est informé par la Gendarmerie du placement en garde à vue d'un sapeur-pompier responsable de la section JSP du centre, dans le cadre d'une information judiciaire ouverte pour des faits de pédo-criminalité et atteinte sexuelle sur mineur.</p>",
      "ressources": "<p><a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044568210\"><b style=\"color:#c0141f;font-size:9.5pt\">• Code Pénal et de Procédure Pénale Art.11 :</b></a> Cadre relatif au secret de l'enquête</p><p><br></p><p><a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044425446\"><b style=\"color:#c0141f;font-size:9.5pt\">• CGFP :</b> (Art. L531.1 et suivants)</a> Textes régissant la suspension compensatoire</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Plan de gestion de crise institutionnelle SDIS :</b> Procédure interne (service com et SSSM)</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Règlement école JSP :</b> Statut des encadrants, protection des élèves et gestion des défaillances graves.</p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Gel conservatoire des locaux, matériels et accès informatique.</p><p><br></p><p><b>H - Humaines :</b></p><p>Sidération, traumatisme extrème du JSP, des familles, enfants et sapeurs-pompiers.</p><p><br></p><p><b>E - Économiques :</b></p><p>Coût des prises en charge psychologiques et frais d'accompagnement.</p><p><br></p><p><b>E - Environnementales :</b></p><p>Sécurisation de l'environnement éducatif et associatif des mineurs.</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Suspension des activités JSP et activation de la cellule de crise.</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Infraction pénale gravité exceptionnelle. Suspension conservatoire de l'agent. Secret de l'enquête.</p><p><br></p><p><b>I - Image du Service :</b></p><p>Atteinte d'une gravité exceptionnelle à la réputation du SDIS</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Mettre sous scellés administratifs le bureau et le matériel de la section.</li><li>Suspendre immédiatement à titre conservatoire l'accès du mis en cause du CIS.</li><li>Informer en urgence le CDC et le DDSIS</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Activer la cellule de crise départementale et le soutien psychologique SSSM.</li><li>suspendre temporairement les activités de la section JSP.</li><li>Rédiger un compte-rendu hiérarchique</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Organisation d'une réunion d'information contrôler pour les parents.</li><li>Controle Fichier judiciaire automatisé des auteurs d'infractions sexuelles ou violentes (FIJAISV) pour l'ensemble des encadrants.</li><li>Accompagnement au long cours de la section JSP</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Intégrer la sécurité individuelle et collective dans chacune de ses actions.",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Identifier des situations potentiellement traumatisantes et dispositifs de prise en charge.",
            "niveau": ""
          },
          {
            "label": "Habiletés :",
            "texte": "Réagir aux gestes et comportement violents, aux agressions.",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "QVS Risques psychosociaux (RPS) harcèlement, discrimination...",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "10",
      "titre": "Prière dans la remise (Manquement à la laïcité)",
      "situation": "<p>Pendant le créneau de garde du vendredi après midi un sapeur-pompier est découvert en train d'effectuer un rite de prière religieuse collective avec deux collègues au milieu de la remise opérationnelle, à proximité immédiate des véhicules de secours.</p>",
      "ressources": "<p><a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044427911\"><b style=\"color:#c0141f;font-size:9.5pt\">• CGFP :</b> Art. L121-2</a> Texte fondamental obligation de neutralité etrespect de la laïcité.</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• La loi du <a href=\"https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000508749\" style=\"color:#c0141f\">09/12/1905</a> et loi du <a href=\"https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000043964778\" style=\"color:#c0141f\">24/08/21</a> :</b> Socle législatif régissant la séparation des églises et de l'état et la neutralité des services publics.</p><p><br></p><p><a href=\"https://www.info.gouv.fr/upload/media/organization/0001/01/sites_default_files_contenu_piece-jointe_2021_03_charte_de_la_laicite_egalite_f-h_odl.pdf\"><b style=\"color:#c0141f;font-size:9.5pt\">• Charte de la Laïcité :</b> Document de référence</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Réglement Intérieur (RI) :</b> Utilisation locaux du centre, tenues...</p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>occupation de la remise pour une pratique religieuse.</p><p><br></p><p><b>H - Humaines :</b></p><p>Risque de tensions ou de sentiment de communautarisme dans la garde.</p><p><br></p><p><b>E - Économiques :</b></p><p>Absence d'impact financier</p><p><br></p><p><b>E - Environnementales :</b></p><p>Maintien d'un environnement neutre, laïque et rassemblant les agents.</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Interruption de la pratique et entretien de recadrage individuel.</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Violation du principe de laïcité et neutralité.</p><p><br></p><p><b>I - Image du Service :</b></p><p>Atteinteau principe de neutralité républicaine du service public.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>faire cesser le rituel calmement mais fermement.</li><li>Rappeler la neutralité absolue de l'enceinte de la caserne.</li><li>Demander aux agents de se mettre en tenue de service immédiatement.</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>convoquer les agents en entretien individuel de recadrage.</li><li>Expliciter le principe de laïcité statutaire</li><li>Rédiger un compte rendu hiérarchique</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Rappel collectif sur laïcité et la neutralité du SDIS.</li><li>Diffusion de la charte de la laïcité de la fonction publique.</li><li>Suivi de l'intégration des règles et du respect des règles républicaines.</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Diffuser la culture du service public.",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Adapter son comportement aux circonstances.",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Comuniquer et transmettre la culture du service public.",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "Les droits et obligations du fonctionnaire",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "11",
      "titre": "Grève en caserne suite à caillassage du FPT",
      "situation": "<p>Au retour d'une intervention en zone urbaine sensible, le FPT a essuyé des jets de projectiles (vitres brisées). Une partie de la garde décide spontanément de débrayer sans préavis, peignant \"en grève\" au blanc d'Espagne sur les véhicules et refusant de remettre l'engin en état.</p>",
      "ressources": "<p><b style=\"color:#c0141f;font-size:9.5pt\">• Code Pénal :</b> <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000034114921/\">Article 433-5</a> Outrage PDAP / <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051876328\">Art.222-13 Violences</a> <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000047053456\">Art. 322-1 Dégradations</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• CGFP :</b> Art. L114-1 relatifs au droit de grève et L134-1 pour la protection fonctionnelle</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Règlement opérationnel du SDIS :</b> Zones sensibles = consignes sécurité protocoles SDIS / PN / GN</p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Caillassage FPT, Vitres brisées et marquage au blanc d'espagne.</p><p><br></p><p><b>H - Humaines :</b></p><p>Choc émotionnel suite à l'agression, stress et revendications sociales.</p><p><br></p><p><b>E - Économiques :</b></p><p>Coût des réparations du FPT et impact du mouvement de grèves.</p><p><br></p><p><b>E - Environnementales :</b></p><p>Sécurisation des conditions d'intervention en quartier sensible.</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Canalisation de la garde, remise en état de l'engin et dépôt plainte</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Non-respect du droit de grève (préavis) et protection fonctionnelle.</p><p><br></p><p><b>I - Image du Service :</b></p><p>Tension sociale interne et risque de dégradation de l'image publique.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Canaliser l'équipage agressé et assurer le soutien psychologique SSSM.</li><li>Faire nettoyer le blanc d'espagne et sécuriser le FPT</li><li>Rappeler le cadre légal du droit de grève</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Assurer le remplacement de l'engin ou la réparation d'urgence.</li><li>Accompagner le dépôt de plainte et solliciter la protection fonctionnelle.</li><li>Rédiger un rapport d'agression et de mouvement social au CDC.</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>REX sur les conditions d'engagement en zone urbaine sensible.</li><li>Dialogue social avec les représentants du personnel.</li><li>Suivi de la remise en état et de la procédure judiciaire.</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Encadrer les équipes de proximité",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Participer à la gestion des situations individuelles et collectives.",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Etre attentif à l'équipe (sécurité, préservation physique et psychologique)",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "Les droits et obligations du fonctionnaire.",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "12",
      "titre": "Malaise au sport (suspicion produit illicite)",
      "situation": "<p>Suite à un malaise dans la salle de sport de la caserne, un SP est soupçonné de se droguer en caserne car un collègue rapporte à l'ODG avoir vu un sachet de poudre blanche dans son placard. Après vérification contradictoire, il s'agissait de Créatine.</p>",
      "ressources": "<p><a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006900785\"><b style=\"color:#c0141f;font-size:9.5pt\">• Code du Travail :</b> Art. L1121-1</a> Ouverture placard conditions strictes Présence obligatoire de l'agent et motif légitime.</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Statut juridique de la Créatine :</b> La créatine n'est pas un produit dopant Mais son usage sans apport d'eau suffisant augmente le risque de deshydratation lors d'efforts intenses.</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Réglement Intérieur du SDIS :</b> Obligation de Santé et Sécurité au Travail (SST) et suivi SSSM</p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Prise en charge du malaise et vérification du produit dans le placard (en présence de l'agent ou avec son accord.</p><p><br></p><p><b>H - Humaines :</b></p><p>Malaise d'effort, sentiment d'accusation injustifiée et rumeur interne.</p><p><br></p><p><b>E - Économiques :</b></p><p>Coût des examens médicaux et indisponibilité temporaire.</p><p><br></p><p><b>E - Environnementales :</b></p><p>Sensibilisation à la nutrition sportive, hydratation et prévention.</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>remplacement de l'agent ayant fait le malaise. Avis du médecin SSSM</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Respect du droit des vestiaires Art. L1121-1 du code du travail.</p><p><br></p><p><b>I - Image du Service :</b></p><p>Prévention des suspicions calomnieuses d'usage de l'illicite.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Mettre l'agent au repos et effectuer un bilan secouriste</li><li>Procéder à l'inspection du placard en présence obligatoire de l'agent</li><li>Constater la créatine légale et eteindre la rumeur.</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Entretiens individuels avec la victime et le collègue déclarant.</li><li>Demander un avis médical SSSM sur la prise de compléments sportifs.</li><li>Rédiger un compte rendu au CDC.</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Diffusion d'une consigne locale sur les compléments alimentaires.</li><li>Sensibilisation SSSM sur la nutrition et l'hydratation du sportif.</li><li>Rappel des règles juridiques de respect de la vie privée</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Contribuer au \"bien vivre ensemble\" dans son environnement professionnel.",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Appliquer les principes généraux de prévention et les règles de sécurité en et hors missions opérationnelles.",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Developper la culture collective liée à l'hygiène de vie adaptée aux activités de sapeurs-pompiers.",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "La qualité de vie et de santé en service.",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "13",
      "titre": "Cadeaux d'un particulier (alcool et argent liquide)",
      "situation": "<p>Un particulier se présente au CIS pour remercier l'équipage du VSAV d'avoir sauvé sa mère d'un malaise cardiaque. Pour les remercier il dépose sur la table du réfectoire 2 caisses de champagne et une enveloppe contenant 2000€ en liquide.</p>",
      "ressources": "<p><a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044374378\"><b style=\"color:#c0141f;font-size:9.5pt\">• CGCT :</b> Art. L1424-42 gratuité des secours</a></p><p><br></p><p><a href=\"https://www.legifrance.gouv.fr/codes/id/LEGISCTA000006165364\"><b style=\"color:#c0141f;font-size:9.5pt\">• CGFP :</b> Interdiction des gratifications individuelles et probité</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Réglement Intérieur du SDIS :</b> Réglementation de l'alcool au sein du SDIS</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Règlement Amicale :</b> <a href=\"https://www.legifrance.gouv.fr/loda/id/LEGITEXT000006069570\">Loi 01 juillet 1901 (Don association)</a></p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Réception avec traçabilité comptable des dons matériels et financiers.</p><p><br></p><p><b>H - Humaines :</b></p><p>Gratitude sincère de l'usager. Tentation des agents et besoin de cadrage</p><p><br></p><p><b>E - Économiques :</b></p><p>Traçabilité financière et don officiel au profit de l'amicale des SP.</p><p><br></p><p><b>E - Environnementales :</b></p><p>Valorisation du lien social et d'effection entre la population et les pompiers.</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Réorientation de l'argent vers l'amicale/ODP et gestion du champagne.</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Respect du principe de gratuité des secours et interdiction de pourboires.</p><p><br></p><p><b>I - Image du Service :</b></p><p>Préservation exemplaire de l'intégrité, de la probité et du désintéressement.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Inviter l'usager au bureau avec courtoisie et exprimer la fierté du CIS.</li><li>Refuser l'argent liquide à titre individuel</li><li>Proposer l'orientation vers un don officiel à l'amicale contre reçu fiscal.</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Remettre l'enveloppe au trésorier de l'amicale et stocker le champagne.</li><li>Réunir la garde pour un rappel déontologique et féliciter l'équipe VSAV.</li><li>Rédiger un compte rendu au CDC.</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Proposer une lettre de félicitation pour l'équipage VSAV.</li><li>Séquence d'information collective sur le régime des dons et présents.</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Exercer en qualité d'acteur du service public.",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Agir avec honnêteté, intégrité et loyauté conformément aux droits et obligations",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Développer le sens du contact avec le public (victimes, témoins...)",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "Les valeurs et les normes de l'organisation.",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "14",
      "titre": "Harcèlement homophobie (au rassemblement)",
      "situation": "<p>Lors du rassemblement de la garde un SP expose de manière très énervé qu'il est persécuté par quelques personnels de la garde au sujet de son homosexualité. Ils le traite régulièrement de \"Pédale\" ! Il est à bout et veut porter plainte.</p>",
      "ressources": "<p><b style=\"color:#c0141f;font-size:9.5pt\">• Code pénal :</b> <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000029336939\">Art. 222-33-2 Harcèlement moral</a> <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000045099330\">Art. 132-77 Circonstances aggravantes</a> <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006574933/\">Art. 40 Code des procédures pénales</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• CGFP :</b> <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044427698\">Art.L 131-1 Non discrimination</a> <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044427622\">Art.L134-1 Protection fonctionnelle</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Code du Travail :</b> <a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000042026716\">Art. L.1132-1 Non discrimination</a> <a href=\"https://www.legifrance.gouv.fr/codes/id/LEGISCTA000006177845/\">Art. L. 1152-1 Harcèlement moral</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Réglement Intérieur du SDIS :</b> Dispositif de signalement obligatoire Référent Mixité (RMLD) <a href=\"https://unsa-sdis33.fr/wp-content/uploads/2015/01/Sanctions-disciplinaires-dans-la-fonction-publiqu.-1.pdf\">Sanctions disciplinaires</a></p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Déléguer la responsabilité du rassemblement à un AOG et prendre en charge la victime.</p><p><br></p><p><b>H - Humaines :</b></p><p>Victime en détresse, auteurs présumés, tensions dans l'équipe de garde</p><p><br></p><p><b>E - Économiques :</b></p><p>Prise en charge SSSM, frais juridiques, protection fonctionnelle.</p><p><br></p><p><b>E - Environnementales :</b></p><p>Respect de la diversité et bien être (QVT)</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Perturbation du rassemblement séparation des agents et entretiens de cadrage.</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Infractions pénales (injures, harcèlement) Art. 40, protection fonctionnelle.</p><p><br></p><p><b>I - Image du Service :</b></p><p>Atteinte grave aux valeurs républicaines de tolérances et d'égalité.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Déléguer le rassemblement</li><li>Isoler la victime et l'écouter avec empathie</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Entretien de recadrage des auteurs présumés</li><li>Informer la victime sur la plainte et la protection fonctionnelle</li><li>Rédiger un compte rendu au CDC</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Saisie de la cellule égalité/diversité du SDIS</li><li>Rappel collectif obligatoire sur la tolérance zéro homophobie.</li><li>Suivi de la santé de la victime avec le SSSM.</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Intégrer la préservation du potentiel physique et psychologique",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Agir et réagir lors d'une agression psychologique",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Veiller aux impacts des contraintes Psychologiques et physiologiques.",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "Définitions et concepts de la qualité de vie en service (RPS harcèlement, discrimination...)",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "15",
      "titre": "Inventaires tablette tactile (refonte des corvées)",
      "situation": "<p>Lors du rassemblement de la garde à 07h30, L'ODG fait face au rejet et aux murmures de la garde concernant le déploiement du nouveau projet de digitalisation des inventaires d'engins sur tablette tactile et la refonte des corvées de caserne (binômage imposé ancien/jeune). Les anciens dénoncent un \"flicage numérique\" et la perte de leurs habitudes, créant de la tension avec les jeunes. L'ODG doit affirmer son leadership, réexpliquer le sens du projet et utiliser l'intelligence collective pour remobiliser la garde.</p>",
      "ressources": "<p><a href=\"https://www.legifrance.gouv.fr/codes/id/LEGISCTA000044426306\"><b style=\"color:#c0141f;font-size:9.5pt\">• CGFP :</b> Dispositions relatives au développement des compétences et au management des agents publics.</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• RI et RO du SDIS :</b> Maintien des capacités opérationnelles et règles du fonctionnement du CIS.</p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• Charte qualité QVT du SDIS :</b> Promotion du travail en équipe, de la concertation et du management.</p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Risque d'erreur dans les contrôles d'engins et baisse de la préparation.</p><p><br></p><p><b>H - Humaines :</b></p><p>Rejet du changement, sentiment de flicage et tensions intergénérationnelles.</p><p><br></p><p><b>E - Économiques :</b></p><p>Sous utilisation des tablettes et perte de temps lors des vérifications.</p><p><br></p><p><b>E - Environnementales :</b></p><p>Dégradation du climat social au CIS et démotivation générale.(QVT)</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Retards dans les vérifications et blocage dans la conduite du changement.</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Non-respect des procédures de contrôle et manquement à la discipline.</p><p><br></p><p><b>I - Image du Service :</b></p><p>Atteinte à la cohésion et à la crédibilité du commandement.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Recadrer le rassemblement avec calme</li><li>Réexpliquer les enjeux et fixer un atelier participatif</li><li>Garantir l'armement immédiat des engins</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Animer un atelier en leader facilitateur, écouter les craintes et recueillir les propositions.</li><li>Co-construire le protocole et former des binômes volontaires (intelligence collective)</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Formaliser l'organisation co-construite et la présenter pour validation au CDC.</li><li>Instaurer des points d'étape réguliers lors des réunions et valoriser la dynamique d'équipe.</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Développer le collectif en qualité de leader.",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Dynamiser le groupe et l'esprit collectif",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Utiliser l'intelligence collective",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "L'intelligence collective",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    },
    {
      "numero": "16",
      "titre": "Défaut d'EPI et dysfonctionnement de matériel",
      "situation": "<p>A l'issue du rassemblement de la prise de garde, l'ODG constate qu'un des SP s'apprête à prendre la garde avec une tenue de feu présentant une déchirure importante non signalée. Il repère également une fuite d'air sur un ARI armant le FPT.</p>",
      "ressources": "<p><a href=\"https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000035640828/\"><b style=\"color:#c0141f;font-size:9.5pt\">• Code du Travail :</b> Art.L4121-1 Sécurité et santé des travailleurs.</a></p><p><br></p><p><a href=\"https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000044416551/LEGISCTA000044420599/\"><b style=\"color:#c0141f;font-size:9.5pt\">• CGFP :</b> Droits et obligations</a></p><p><br></p><p><b style=\"color:#c0141f;font-size:9.5pt\">• RI et RO du SDIS :</b> Règlement départemental de matériel et d'habillement.</p>",
      "problematiques": "<p><b>T - Techniques :</b></p><p>Perte d'étanchéité et protection de l'EPI et fuite d'air sur un ARI du FPT.</p><p><br></p><p><b>H - Humaines :</b></p><p>Négligeance ou rétention d'info de l'agent et contrôle superficiel</p><p><br></p><p><b>E - Économiques :</b></p><p>Coût d'usure prématurée, remplacement et risque d'accident de service. Réparation ARI défaillant.</p><p><br></p><p><b>E - Environnementales :</b></p><p>Dégradation de la QVT</p><p><br></p><p><b>O - Organisationnelles :</b></p><p>Retrait temporaire des matériels, traçabilité et réorganisation du piquet le temps de trouver de nouveau EPI.</p><p><br></p><p><b>R - Réglementaires :</b></p><p>Non-respect des règles de sécurité EPI Obligation de sécurité employeur / agent</p><p><br></p><p><b>I - Image du Service :</b></p><p>Atteinte à la crédibilité de l'encadrement et risque pour la réputation.</p>",
      "actions": "<p><b>- Immédiates :</b></p><ul><li>Interdire l'usage de l'EPI dégradé</li><li>Isoler l'ARI défectueux et le remplacer</li><li>Garantir une garde 100% opérationnelle.</li></ul><p><br></p><p><b>- Réfléchies :</b></p><ul><li>Organiser et superviser le contrôle exhaustif des EPI et des véhicules de garde.</li><li>Entretien de rappel aux obligations de sécurité.</li></ul><p><br></p><p><b>- Différées :</b></p><ul><li>Mettre à jour le registre de traçabilité des EPI</li><li>Saisir le responsable matériel et planifier un rappel collectif sur les procédures de contrôle.</li></ul>",
      "evaluation": {
        "referentiel": "RNAC ODG",
        "lignes": [
          {
            "label": "Compétence :",
            "texte": "Contrôler et superviser la vérification des EPI.",
            "niveau": ""
          },
          {
            "label": "Savoir-agir :",
            "texte": "Organiser le contrôle des équipements de protection.",
            "niveau": ""
          },
          {
            "label": "Attitudes :",
            "texte": "Détecter un équipement matériel et véhicule présentant un dysfonctionnement.",
            "niveau": ""
          },
          {
            "label": "Connaissances :",
            "texte": "Capacités et modalités d'utilisation des équipements matériels et véhicules.",
            "niveau": ""
          }
        ]
      },
      "apprenant": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "formateur": {
        "nom": "",
        "prenom": "",
        "date": ""
      },
      "observations": ""
    }
  ]
};
})(window.MSP = window.MSP || {});
