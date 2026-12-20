# Activer la banque de ZENLOX (version bêta)

Le jeu reste utilisable sans Firebase. **La banque n'est pas activée tant que la configuration et les règles n'ont pas été vérifiées et publiées.** Ne passe pas au forfait Blaze et ne renseigne pas de carte bancaire pour cette version.

## 1. Créer le projet gratuit

Dans https://console.firebase.google.com/ :
- Créer un projet nommé ZENLOX (le nom d'identifiant peut être différent).
- Conserver le forfait Spark. Google Analytics est facultatif et peut être désactivé.
- Dans les paramètres du projet, enregistrer une application **Web** (icône `</>`) appelée ZENLOX. Pas besoin d'activer Firebase Hosting : le jeu est déjà hébergé sur GitHub Pages.
- Copier uniquement l'objet de configuration Web `firebaseConfig` vers `firebase-config.js` dans le dépôt. Cette configuration identifie le projet, ce n'est pas une clé privée de compte de service. Ne jamais coller un mot de passe, un jeton de connexion ou une clé de compte de service dans ce dépôt public.

## 2. Authentification et données

- Authentication → Premiers pas → Mode de connexion → Activer E-mail/Mot de passe.
- Dans Authentication → Paramètres → Domaines autorisés, ajouter `folleyeloise-cloud.github.io` si nécessaire.
- Firestore Database → Créer une base de données en mode production (règles fermées par défaut). Choisir une région européenne disponible.
- Dans Firestore → Règles, examiner et tester les règles proposées dans `firestore.rules` avec l'émulateur / simulateur Firebase avant publication. Ne pas utiliser le mode test avec lecture et écriture publiques.
- Tester avec deux comptes contrôlés (invitation et acceptation, transferts, solde insuffisant, modification directe interdite, achat, attribution admin, réserve et absence de droits pour un non-admin). Les tests réellement connectés ne sont pas encore effectués.

## 3. Propriétaire administrateur

- Une fois la banque configurée, crée ton compte de joueur dans ZENLOX. Un parent doit autoriser et superviser l'inscription d'un enfant.
- Dans Authentication → Utilisateurs, copier l'identifiant UID du compte qui doit être administrateur.
- Dans Firestore, créer manuellement un document de collection `admins` dont l'identifiant du document est exactement cet UID. Ajouter par exemple le champ booléen `enabled: true`. La règle d'autorisation vérifie l'existence du document, pas son contenu. Aucun joueur ne peut créer un document admin via le jeu.
- Déconnecte-toi puis reconnecte-toi : le panneau doit apparaître uniquement pour ce compte.
- Pour révoquer un administrateur, supprimer son document depuis la console Firebase. Le panneau peut rester visible jusqu'à reconnexion, mais les nouvelles écritures administratives seront refusées par les règles.

## Fonctionnement prévu

Les pièces de **banque** sont entièrement virtuelles, séparées des pièces locales gagnées contre les bots. Pas d'argent réel, pas de retrait, pas d'import du solde local (un jeu local peut être modifié). L'administrateur donne des pièces de banque et ressources aux joueurs par code. Les transferts ne sont possibles qu'entre amis acceptés et utilisent une écriture atomique. Les prix de boutique sont modifiables par admin; les cinq armes de départ restent gratuites. Les pouvoirs de partie (bois, santé, déblocage de niveaux, objets, skins) sont destinés aux parties solo et aux parties de survie privées hébergées par l'administrateur. Le compte Firebase ne transforme pas le moteur de jeu client en serveur anti-triche.

Les codes amis ne comportent ni e-mail ni Snapchat. Les messages sont des phrases prédéfinies entre amis acceptés; le système ne divulgue pas les adresses e-mail aux autres joueurs. Aucune discussion libre ou réseau social externe n'est intégré.

**Statut :** intégration préparée, méthodes locales vérifiées; règles Firebase et flux en ligne à tester dans le vrai projet avant activation.
