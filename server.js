require('dotenv').config();
const express = require('express');

const {
  CLIENT_ID,
  CLIENT_SECRET,
  BOT_TOKEN,
  REDIRECT_URI,
  PORT = 3000,
  SOURCE_GUILD_ID,
  SOURCE_ROLE_ID,
  TARGET_GUILD_ID,
  TARGET_ROLE_ID,
} = process.env;

// Vérifie au démarrage que rien n'a été oublié dans le .env
const required = { CLIENT_ID, CLIENT_SECRET, BOT_TOKEN, REDIRECT_URI, SOURCE_GUILD_ID, SOURCE_ROLE_ID, TARGET_GUILD_ID, TARGET_ROLE_ID };
for (const [key, value] of Object.entries(required)) {
  if (!value) {
    console.error(`Variable manquante dans .env : ${key}`);
    process.exit(1);
  }
}

const app = express();

const AUTHORIZE_URL =
  `https://discord.com/oauth2/authorize` +
  `?client_id=${CLIENT_ID}` +
  `&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
  `&response_type=code` +
  `&scope=${encodeURIComponent('identify guilds.members.read')}` +
  `&prompt=consent`;

function page(title, message, ok = true) {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>${title}</title>
<style>
  body { font-family: system-ui, sans-serif; background:#313338; color:#f2f3f5; display:flex; align-items:center; justify-content:center; height:100vh; margin:0; }
  .card { background:#2b2d31; padding:40px; border-radius:12px; text-align:center; max-width:420px; box-shadow:0 4px 20px rgba(0,0,0,.4); }
  h1 { font-size:20px; margin-bottom:12px; color:${ok ? '#23a55a' : '#f23f42'}; }
  p { color:#b5bac1; line-height:1.5; }
  a.btn { display:inline-block; margin-top:20px; background:#5865f2; color:white; text-decoration:none; padding:12px 24px; border-radius:8px; font-weight:600; }
</style>
</head>
<body>
  <div class="card">
    <h1>${title}</h1>
    <p>${message}</p>
    ${!ok ? `<a class="btn" href="/">Réessayer</a>` : ''}
  </div>
</body>
</html>`;
}

// Page d'accueil avec le bouton "Autoriser"
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Autoriser l'application</title>
<style>
  body { font-family: system-ui, sans-serif; background:#313338; color:#f2f3f5; display:flex; align-items:center; justify-content:center; height:100vh; margin:0; }
  .card { background:#2b2d31; padding:40px; border-radius:12px; text-align:center; max-width:420px; box-shadow:0 4px 20px rgba(0,0,0,.4); }
  h1 { font-size:20px; margin-bottom:12px; }
  p { color:#b5bac1; line-height:1.5; }
  a.btn { display:inline-block; margin-top:24px; background:#5865f2; color:white; text-decoration:none; padding:12px 28px; border-radius:8px; font-weight:600; }
</style>
</head>
<body>
  <div class="card">
    <h1>Débloquer ton rôle</h1>
    <p>Autorise l'application pour vérifier automatiquement ton rôle et recevoir le rôle correspondant.</p>
    <a class="btn" href="${AUTHORIZE_URL}">Autoriser avec Discord</a>
  </div>
</body>
</html>`);
});

// Callback OAuth2 : Discord redirige ici avec un ?code=...
app.get('/callback', async (req, res) => {
  const { code, error } = req.query;

  if (error) {
    return res.status(400).send(page('Autorisation refusée', "Tu as annulé l'autorisation, aucune donnée n'a été utilisée.", false));
  }
  if (!code) {
    return res.status(400).send(page('Erreur', 'Code manquant dans la requête.', false));
  }

  try {
    // 1) Échange du code contre un access_token
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT_URI,
      }),
    });

    if (!tokenRes.ok) {
      console.error('Erreur échange token:', await tokenRes.text());
      return res.status(500).send(page('Erreur', "Impossible de valider l'autorisation avec Discord.", false));
    }

    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;

    // 2) Qui est l'utilisateur ?
    const meRes = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const me = await meRes.json();

    // 3) Est-il membre du serveur SOURCE avec le bon rôle ?
    //    (nécessite que le bot soit aussi membre du serveur SOURCE)
    const memberRes = await fetch(
      `https://discord.com/api/users/@me/guilds/${SOURCE_GUILD_ID}/member`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (memberRes.status === 404) {
      return res.status(403).send(page(
        'Rôle introuvable',
        "Tu n'es pas membre du serveur requis, ou l'application n'a pas pu vérifier ton rôle. Assure-toi d'être bien sur le bon serveur.",
        false
      ));
    }
    if (!memberRes.ok) {
      console.error('Erreur lecture membre:', await memberRes.text());
      return res.status(500).send(page('Erreur', 'Impossible de vérifier ton rôle pour le moment.', false));
    }

    const member = await memberRes.json();
    const hasRole = Array.isArray(member.roles) && member.roles.includes(SOURCE_ROLE_ID);

    if (!hasRole) {
      return res.status(403).send(page(
        'Rôle manquant',
        "Tu n'as pas le rôle requis sur le serveur source. Obtiens ce rôle puis réessaie.",
        false
      ));
    }

    // 4) Ajout du rôle sur LE serveur cible, via le token du BOT
    //    (le bot doit être membre du serveur cible, avec la permission
    //    "Gérer les rôles" et un rôle placé au-dessus du rôle cible)
    const addRoleRes = await fetch(
      `https://discord.com/api/guilds/${TARGET_GUILD_ID}/members/${me.id}/roles/${TARGET_ROLE_ID}`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bot ${BOT_TOKEN}`,
          'X-Audit-Log-Reason': 'Rôle synchronisé via application OAuth2',
        },
      }
    );

    if (addRoleRes.status === 404) {
      return res.status(403).send(page(
        'Impossible de continuer',
        "Tu dois d'abord rejoindre le serveur cible avec ce même compte Discord avant de pouvoir recevoir le rôle.",
        false
      ));
    }
    if (!addRoleRes.ok && addRoleRes.status !== 204) {
      console.error('Erreur ajout rôle:', addRoleRes.status, await addRoleRes.text());
      return res.status(500).send(page('Erreur', "Le rôle n'a pas pu être attribué. Vérifie les permissions du bot.", false));
    }

    return res.send(page('Rôle attribué !', `Bienvenue ${me.username}, ton rôle vient d'être ajouté avec succès.`, true));
  } catch (err) {
    console.error(err);
    return res.status(500).send(page('Erreur inattendue', "Quelque chose s'est mal passé.", false));
  }
});

app.listen(PORT, () => {
  console.log(`Application prête sur http://localhost:${PORT}`);
  console.log(`Lien à partager : http://localhost:${PORT}/`);
});
