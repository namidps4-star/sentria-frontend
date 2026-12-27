# Put the SentrIA add-on in the Chrome Web Store

For the person who publishes. Copy each text into the field with the same name.

Do this after the order pages are live on app.sentriahq.dev. The reviewer opens the app and the privacy page.

## 1. Before

1. Open https://chrome.google.com/webstore/devconsole and pay the one-time fee. Google shows the contact email to the public and it cannot be changed later: use one made for this.
2. In Account, say if you are a trader. SentrIA is a business. Google then checks and shows its name and contact details.
3. Press New item. Choose `sentria-chrome-store-1.0.0.zip` (made by `node scripts/pack-addon.mjs <folder>`).

## 2. Store listing

**Description, French**

```
Mettez votre commande SentrIA sur le site de votre grossiste, sans la retaper.

Pour les pharmacies qui utilisent SentrIA.

1. Dans SentrIA, appuyez sur Commander.
2. Le site du grossiste s'ouvre. L'extension y met le fichier de commande.
3. Vous vérifiez la liste et vous envoyez la commande vous-même.

La première fois chez un grossiste, l'extension demande votre accord pour son site, puis vous lui montrez une fois où le site prend un fichier de commande. Elle retient l'endroit.

L'extension n'envoie et ne confirme aucune commande. Elle ne lit pas votre mot de passe. La commande reste dans votre navigateur et ne va qu'au site du grossiste que vous avez choisi.

Il faut un compte SentrIA, et un grossiste dont le site prend un fichier de commande.
```

**Description, English**

```
Put your SentrIA order on your wholesaler's site without typing it again.

For pharmacies that use SentrIA.

1. In SentrIA, press Order.
2. The wholesaler's site opens. The extension puts the order file there.
3. You check the list and you send the order yourself.

The first time at a wholesaler, the extension asks if it may use that site, then you show it once where the site takes an order file. It remembers the place.

The extension sends and confirms no order. It does not read your password. The order stays in your browser and goes only to the site of the wholesaler you chose.

You need a SentrIA account, and a wholesaler whose site takes an order file.
```

**Category:** Workflow & Planning. **Language:** French.

**Store icon:** `icon-128.png`. **Screenshots:** `screen-fr-1` to `screen-fr-4` for French, `screen-en-1` to `screen-en-4` for English. **Small promo tile:** `tile-440x280.png`.

**Homepage URL:** https://app.sentriahq.dev/addon

## 3. Privacy

**Single purpose**

```
Puts an order the user made in SentrIA into the order-file field of the wholesaler's website the user chose.
```

**storage**

```
Keeps, on this computer only: the order that waits to be put on the wholesaler's site, the sites the user allowed, and where each site takes an order file. An order is not used after 30 minutes.
```

**scripting**

```
Runs the packaged script that puts the order file in, only on wholesaler sites the user allowed one by one. Also starts the packaged script in SentrIA pages that were already open when the extension was installed or updated. No code is downloaded.
```

**Host permission**

```
app.sentriahq.dev: SentrIA itself, where the order comes from when the user presses Order.
www.ubphar.com: a wholesaler whose order form is known, where the order file goes.
https://*/* is optional and never asked for as a whole. Each pharmacy has its own wholesalers, so the sites cannot be listed in advance. When the user orders from a wholesaler for the first time, the extension asks for that one site, after a page that says why.
```

**Remote code:** No, I am not using remote code.

**Data usage:** tick **Website content** (the order is read from the SentrIA page). Nothing else is handled: no name, no email, no password, no location, no list of visited pages. Then read and tick the three statements. They are true of this version: nothing is sold, nothing is used for another purpose, nothing is used for credit.

**Privacy policy URL:** https://app.sentriahq.dev/addon?lang=en

## 4. Distribution

Free. Visibility: **Unlisted**, so only people with the link find it. Regions: all.

## 5. Test instructions

Make a SentrIA account for the reviewer, with a stock list and one wholesaler that has an example order file. Type its username and password in the form only, never in this file.

```
1. Sign in at https://app.sentriahq.dev with the account above.
2. Open Orders, then What to order. Press Order if you see it, then Order under a wholesaler, or the wholesaler's name in the black box.
3. The wholesaler's site opens, and the extension asks if it may use that site.
4. After you allow it, a note on the site asks you to press the site's own button for an order file. The order goes in there.
The extension never sends the order. Please do not send one from a real wholesaler's site.
```

## 6. After Google says yes

Set `NEXT_PUBLIC_ADDON_URL` on Vercel (project `sentria-dashboard`, Production) to the add-on's page, `https://chromewebstore.google.com/detail/...`, and deploy again. The button "Install the Chrome extension" then shows over the carts. Without that setting no button shows.

## A new version

Raise `version` in `chrome-helper/manifest.json`, run `node scripts/pack-addon.mjs <folder>`, upload the new file. Chrome updates it on each computer by itself. When what it keeps or reaches changes, change `lib/addon-page.ts` and the answers above first.
