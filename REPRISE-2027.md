# Fitness 2027 · Guide V74

## Version de recette — restauration des interfaces

Branche locale `fitness-restauration-2027`, fondée sur Fitness V74 publiée.
Cette version utilise le cache Fitness V76 et la même base de données que la V74.
Pour tester sans toucher à l’installation habituelle, extraire tout le ZIP et
servir son dossier racine avec un serveur HTTP local. Ouvrir le site dans un
profil Chromium dédié. Le service worker requiert localhost ou HTTPS.
Le programme reste inactif jusqu’à une activation effectuée un lundi.


La V74 corrige des anomalies relevées lors de la recette croisée avec Sculptex V31, sur la base Fitness V73. Le ZIP contient tout le site et ses ressources. L’application ouvre directement le programme Fitness 2027.

## Essai avant la mise en service

1. Extraire le ZIP dans un répertoire vide. Garder les sauvegardes et les fichiers privés dans un autre dossier.
2. Depuis le répertoire contenant index.html, lancer `python -m http.server 8282 --bind 127.0.0.1` et ouvrir `http://127.0.0.1:8282/` dans un profil de test. L’installation PWA et IndexedDB exigent une origine prise en charge.
3. Avant d’activer le cycle, importer la sauvegarde Fitness la plus récente. Importer aussi les visites Basic-Fit si elles ne sont pas déjà présentes. L’import ancien conserve les visites déjà enregistrées. Vérifier les dates et les totaux dans Historique. Exporter une sauvegarde au format Fitness 2027 et vérifier sa restauration dans un second profil.
4. Activer le cycle le lundi choisi. Le jour d’activation sert de première semaine. Les cycles antérieurs déjà activés gardent leur calendrier et leurs journaux. Le total annuel suit l’année civile. Le compteur hebdomadaire inclut le lundi au dimanche, même à cheval sur deux années.
5. Contrôler l’unité et les conditions des charges avant la première série. Les brouillons et les séances partielles sont conservés. Une séance commencée avant minuit garde sa date de début. Les conseils de récupération et de nutrition n’appliquent aucune hausse de charge.
6. La sauvegarde générale conserve les archives anciennes dans Fitness et reste privée. L’export corporel dédié a été retiré. Les anciennes données corporelles ne font l’objet d’aucun import vers Sculptex.
7. Le mode hors ligne requiert une première ouverture connectée et l’activation du service worker. Consulter à l’avance les fiches et les miniatures souhaitées. Garder le navigateur ouvert jusqu’à la fin de l’installation avant de tester le mode avion.

Pour changer de version sur une installation existante, exporter les données au préalable. Terminer l’ancienne séance en cours, charger la nouvelle version, attendre la mise à jour, puis rouvrir l’application. Ne pas effacer les données du navigateur avant une restauration vérifiée.

## Rejouer la recette

Lancer les tests depuis le dossier contenant index.html. Les scripts Python utilisent Playwright avec Chromium dans `/usr/bin/chromium`. Démarrer le serveur de test ci-dessus avant les tests de navigation.

```sh
node --test tests/core.cjs
python tests/legacy.py /chemin/sauvegarde.json
python tests/mobile.py /chemin/sauvegarde.json /chemin/Visites-privees.json
python tests/civil.py
python tests/sync-browser.py
python tests/upgrade.py /chemin/version-précédente-extraite
```

Le test de mise à jour démarre son propre serveur. Il accepte un ZIP complet extrait ou les fichiers JavaScript et HTML d’un correctif cumulatif. La recette Chromium simule un pair Sculptex. Vérifier l’échange avec l’application réelle sur la même origine et le même profil Chrome Android.

## Recette avec les deux applications

Les scripts `tests/cross/` démarrent un serveur éphémère avec `/Fitness/` et `/sculptex/` sur la même origine. Préparer les ZIP extraits de Sculptex et les copies locales des fichiers de migration en dehors de l’application.

```sh
python tests/cross/recette.py --sculptex /chemin/v31 --backup /chemin/sauvegarde.json --visits /chemin/visites.json
python tests/cross/updates.py --sculptex /chemin/v31 --fitness-previous /chemin/fitness-v72 --sculptex-previous /chemin/sculptex-v30
python tests/cross/updates.py --sculptex /chemin/v31 --quota
python tests/cross/minuteurs.py --sculptex /chemin/v31
python tests/cross/programme.py . /chemin/cahier-des-charges-v2.md
```

Le script de quota reproduit et signale les anomalies V31 avec des données fictives. Les résultats Chromium ne couvrent pas les comportements physiques ou les permissions spécifiques au téléphone.
