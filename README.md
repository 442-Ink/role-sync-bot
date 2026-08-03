# Application de synchronisation de rôle Discord (OAuth2)

Les utilisateurs cliquent sur **Autoriser**, l'application vérifie s'ils ont un rôle
précis sur ton **serveur A**, et si oui leur donne automatiquement un rôle sur
**ton serveur (B)**.

## 1. Créer l'application Discord

1. Va sur https://discord.com/developers/applications → **New Application**
2. Note le **Client ID** (page "General Information")
3. Onglet **OAuth2** → **Reset Secret** → copie le **Client Secret**
4. Toujours dans OAuth2, section **Redirects** → ajoute exactement l'URL que tu
   utiliseras (ex: `http://localhost:3000/callback` en test, ou ton domaine en prod)
5. Onglet **Bot** → **Reset Token** → copie le **Bot Token**
6. Dans **Bot**, active si besoin l'intent nécessaire (pas d'intent privilégié
   requis pour ce système, il fonctionne sans)

## 2. Inviter le bot sur les DEUX serveurs

Le bot doit être présent sur les deux serveurs (mais tu n'as pas besoin de lui
donner de permissions sur le serveur A, juste sur le tien) :

- **Serveur A (source, id `800379282400215121`)** : invite le bot avec la
  permission minimale (aucune permission spéciale requise, juste qu'il soit membre)
- **Serveur B (le tien, id `1387909625902403637`)** : invite le bot avec la
  permission **Gérer les rôles** (Manage Roles), ET place son rôle bot
  **au-dessus** du rôle `1533644761142001735` dans la hiérarchie des rôles
  (Paramètres du serveur > Rôles), sinon Discord refusera l'attribution.

Lien d'invitation type (remplace `CLIENT_ID`) :
```
https://discord.com/api/oauth2/authorize?client_id=CLIENT_ID&permissions=268435456&scope=bot
```
(`268435456` = permission "Gérer les rôles")

## 3. Configurer le projet

```bash
cp .env.example .env
```
Puis remplis `.env` avec ton `CLIENT_ID`, `CLIENT_SECRET`, `BOT_TOKEN` et ton
`REDIRECT_URI` (les IDs de serveurs/rôles sont déjà pré-remplis).

## 4. Lancer

```bash
npm install
npm start
```

L'application tourne alors sur `http://localhost:3000`. Partage ce lien (ou
celui de ton domaine une fois déployé) aux utilisateurs : ils cliquent sur
**Autoriser avec Discord**, et le rôle est attribué automatiquement en
quelques secondes s'ils remplissent la condition.

## 5. Mettre en ligne (pour que ce ne soit pas juste local)

Pour que d'autres personnes puissent réellement utiliser le lien, héberge ce
projet quelque part (Railway, Render, Fly.io, un VPS...) et remplace
`REDIRECT_URI` par l'URL publique — n'oublie pas de la mettre à jour aussi
dans le Developer Portal (étape 1.4).

## Important à savoir

- **Un seul clic suffit** : la vérification est faite au moment de
  l'autorisation. Si la personne perd le rôle sur le serveur A plus tard, le
  rôle sur ton serveur n'est PAS retiré automatiquement (il faudrait un
  mécanisme de re-vérification périodique — possible à ajouter si tu veux).
- La personne doit **déjà être membre de ton serveur B** avec le même compte
  Discord au moment de l'autorisation, sinon l'attribution échoue (Discord
  n'autorise pas à ajouter un rôle à quelqu'un qui n'est pas sur le serveur).
- Rien n'est stocké en base de données dans cette version : c'est un
  vérifie-et-attribue à la volée, simple et sans persistance.
