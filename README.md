# 🌙 Coup de Nuit — jeu de cambriolage

Jeu de cambriolage en 3D, en première personne, qui tourne dans le navigateur (PC, iPad, téléphone).
Graphismes simples (style low-poly) : tout est dans le gameplay.

## Le jeu

- **Premier lancement** : le jeu demande ton surnom.
- **Menu** : difficulté (Facile / Moyen / Difficile), **Jouer**, **Jouer avec des amis**.
- **À la maison** : un camion ouvert devant toi. Au fond, la **carte** (E) : tu choisis **Ville** ou **Centre-ville** (niveau 10), puis **JOUER**.
- **Ordinateur du camion** : deux applis, **Outils** et **Fournitures**.
- **Boîte de dépôt** (dehors, à côté du camion) : tu y déposes tes objets volés (50 max), puis tu les **vends**.
- **En mission** : c'est la nuit, les lampadaires sont allumés. Petites maisons (clôture et portail en bois, habitants) et grosses maisons (portail en métal, caméras, gardes, coffres-forts).
- Tu portes **5 objets volés** maximum. Sac plein ? Retourne au camion, ouvre la carte, puis **Revenir à la maison**.

### Règles
| | |
|---|---|
| Habitants | S'ils te voient (y compris par une fenêtre), ils mettent **5 s** à appeler la police |
| Bruit | Casser un portail, une porte ou une vitre, ou courir : les gens entendent et sortent voir |
| Police | Arrive **5 s** après l'appel et te cherche pendant **30 s** |
| Accroupi (C) | Tu marches sans bruit et on te voit moins bien |
| Caméras | Lance des **cailloux** dessus (on en trouve dans les jardins) pour les détruire |

### Outils (ordinateur → Outils)
| Outil | Prix | Niveau | Effet |
|---|---|---|---|
| Pince à crochet | 150 $ | 1 | Ouvre portes et portails sans bruit |
| Coupe-verre | 400 $ | 2 | Découpe les fenêtres sans bruit |
| Batte de baseball | 100 $ | 1 | Assomme 15 s |
| Tazer | 500 $ | 1 | Endort 1 minute |
| Torche à souder | 1 200 $ | 9 | Ouvre les coffres-forts |
| Hache | 2 500 $ | 10 | Casse tout ce qui est en bois |
| Pistolet | 25 000 $ | 10 | Neutralise définitivement (il faut des balles) |
| Perturbateur de réseau | 6 000 $ | 20 | Bloque 3 appels à la police, puis casse |

### Fournitures (ordinateur → Fournitures)
| Objet | Prix | Effet |
|---|---|---|
| Boîte de 30 balles | 3 000 $ | Pour le pistolet (niveau 10) |
| Kit médical | 200 $ | Réanime un ami mis à terre par la police |
| Serre-câble | 300 $ | Attache quelqu'un 3 minutes : il ne peut plus appeler |

### Niveaux
Tu gagnes de l'XP quand tu **vends** (valeur vendue ÷ 5). Il faut `150 + niveau × 100` XP pour monter d'un niveau.
Tout se règle dans `js/config.js` : prix, niveaux, valeurs des objets, difficultés, temps de la police…

## Commandes

**PC** : souris = regarder · ZQSD / WASD = bouger · Maj = courir · C = s'accroupir · E = interagir (maintenir pour crocheter, découper, souder) · clic gauche = utiliser l'objet en main · 1-9 / molette = changer d'objet · G ou clic droit = lancer un caillou · F = lampe torche · Échap = pause

**Téléphone / iPad** : joystick à gauche, glisse à droite pour regarder, boutons UTILISER / E / ACCROUPI / COURIR / LAMPE.

## Mettre le jeu en ligne avec GitHub (gratuit)

1. Crée un nouveau dépôt sur GitHub (par exemple `coup-de-nuit`).
2. Envoie **tous les fichiers** du dossier (`index.html`, `style.css`, `README.md`, `database.rules.json` et le dossier `js/`) : bouton **Add file → Upload files**, glisse tout, puis **Commit changes**.
3. Dans le dépôt : **Settings → Pages → Source : Deploy from a branch → Branch : `main` / `(root)` → Save**.
4. Une à deux minutes plus tard, le jeu est en ligne sur `https://TON-PSEUDO.github.io/coup-de-nuit/`.

Tu peux aussi le brancher sur **Vercel** : *Add New → Project → Import* ton dépôt GitHub, sans réglage (c'est un site statique).

> ⚠️ Ouvrir `index.html` en double-cliquant dessus ne marche pas (les modules JavaScript ont besoin d'un serveur). Passe par GitHub Pages, Vercel, ou en local par `npx serve .`

## Jouer avec des amis (Firebase)

Le mode solo marche tout de suite. Pour jouer à plusieurs :

1. Sur https://console.firebase.google.com, crée un projet (ou reprends un projet existant).
2. **Build → Realtime Database → Créer une base de données** (choisis `europe-west1`), en **mode test**.
3. Onglet **Règles** : colle le contenu de `database.rules.json` puis **Publier**.
4. **Paramètres du projet (⚙️) → Vos applications → icône Web `</>`** : enregistre une appli, puis copie l'objet `firebaseConfig`.
5. Colle les valeurs dans `js/firebase-config.js` (n'oublie pas `databaseURL`) et renvoie le fichier sur GitHub.

Ensuite : **Jouer avec des amis → Créer un salon** donne un code à 5 lettres. Tes amis tapent ce code. L'hôte choisit la ville sur la carte du camion et appuie sur **JOUER** : tout le monde arrive dans la même ville. Chaque joueur garde son argent, son niveau et ses outils.

> Les règles fournies laissent n'importe qui lire et écrire dans les salons : c'est suffisant pour jouer entre potes, mais ce n'est pas sécurisé pour un jeu public.

## Fichiers

```
index.html              page du jeu
style.css               interface (menus, HUD, contrôles tactiles)
database.rules.json     règles Firebase pour le mode amis
js/config.js            ⭐ prix, niveaux, objets, difficultés (à modifier librement)
js/game.js              boucle de jeu, joueur, interactions, police, HUD
js/world.js             construction de la base, du camion, de la ville et des maisons
js/ai.js                habitants, gardes, policiers, caméras, cailloux
js/ui.js                menus, carte, ordinateur, boîte de dépôt
js/net.js               multijoueur Firebase
js/firebase-config.js   ta config Firebase
js/save.js              sauvegarde (dans le navigateur)
js/sfx.js               sons générés (pas de fichiers audio)
js/utils.js             outils mathématiques
```

La sauvegarde est stockée dans le navigateur (localStorage) : elle reste sur l'appareil où tu joues.
