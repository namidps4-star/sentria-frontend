/* The text of /addon: what the Chrome add-on (chrome-helper/) does with data. It must say what the code does: change it
 * with the code, and change the store's form too (docs/chrome-store.md). [French, English]. */

type Pair = [string, string]

export const ADDON_PAGE_DATE = "2026-12-27"

export const ADDON_PAGE: { title: Pair; body: Pair[] }[] = [
  {
    title: ["Ce qu'elle fait", "What it does"],
    body: [
      ["Vous appuyez sur Commander dans SentrIA. L'extension met le fichier de cette commande sur le site de votre grossiste, dans votre navigateur.", "You press Order in SentrIA. The extension puts the file of that order on your wholesaler's site, in your browser."],
      ["Vous vérifiez la liste et vous envoyez la commande vous-même. L'extension n'envoie et ne confirme aucune commande.", "You check the list and you send the order yourself. The extension sends and confirms no order."],
    ],
  },
  {
    title: ["Ce qu'elle garde", "What it keeps"],
    body: [
      ["La commande en attente : le nom, le code et le nombre de boîtes de chaque produit, et le site du grossiste. Après 30 minutes elle ne sert plus, et elle est effacée la prochaine fois que vous ouvrez SentrIA.", "The order that waits: the name, the code and the number of boxes of each product, and the wholesaler's site. After 30 minutes it is no longer used, and it is erased the next time you open SentrIA."],
      ["Les sites que vous avez autorisés, et l'endroit où chacun prend un fichier de commande.", "The sites you allowed, and the place where each one takes an order file."],
      ["Tout reste sur cet ordinateur, dans Chrome.", "All of it stays on this computer, in Chrome."],
    ],
  },
  {
    title: ["Où cela va", "Where it goes"],
    body: [
      ["Au site du grossiste que vous avez choisi, et nulle part ailleurs. L'extension n'envoie rien à SentrIA ni à personne d'autre. Rien n'est vendu. Rien ne sert à la publicité.", "To the site of the wholesaler you chose, and nowhere else. The extension sends nothing to SentrIA or to anyone else. Nothing is sold. Nothing is used for ads."],
    ],
  },
  {
    title: ["Ce qu'elle ne fait pas", "What it does not do"],
    body: [
      ["Elle voit qu'un site demande un mot de passe, pour attendre votre connexion. Elle ne lit pas ce que vous tapez et ne le garde pas.", "It sees that a site asks for a password, to wait until you sign in. It does not read what you type and does not keep it."],
      ["Elle ne garde aucune liste des pages que vous visitez.", "It keeps no list of the pages you visit."],
    ],
  },
  {
    title: ["Les sites où elle agit", "The sites where it works"],
    body: [
      ["SentrIA et ubphar.com dès l'installation. Tout autre grossiste seulement si vous l'autorisez, un site à la fois. Chrome vous le demande aussi.", "SentrIA and ubphar.com from the install. Any other wholesaler only if you allow it, one site at a time. Chrome asks you too."],
    ],
  },
  {
    title: ["Tout effacer", "Erase everything"],
    body: [
      ["Retirez l'extension de Chrome : tout ce qu'elle gardait est effacé.", "Remove the extension from Chrome: all it kept is erased."],
    ],
  },
  {
    title: ["Règles du Chrome Web Store", "Chrome Web Store rules"],
    body: [
      ["L'usage des informations reçues respecte les règles du Chrome Web Store sur les données des utilisateurs, y compris les exigences d'usage limité (Limited Use).", "The use of information received adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements."],
      [`Texte du ${ADDON_PAGE_DATE}.`, `Text of ${ADDON_PAGE_DATE}.`],
    ],
  },
]
