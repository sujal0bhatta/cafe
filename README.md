# Cafe QR Menu Ordering Website

A fast, mobile-first QR menu ordering site built with plain HTML, CSS, and JavaScript — no backend, no database, and no frameworks. Customers scan a table QR code, browse the menu, customize their cart, and send the order directly to your cafe's WhatsApp.

## File Structure

- `index.html` — Page layout
- `style.css` — Mobile-first responsive styles
- `app.js` — Menu rendering, search/category filters, localStorage cart, and WhatsApp link builder
- `menu.js` — **Menu data only** (add, edit, or remove items here)
- `config.js` — Cafe name, WhatsApp number, and currency symbol
- `images/` — One photo per menu item

---

## 1. Change Cafe Name, Currency & WhatsApp Number

Open `config.js` and edit:

```js
export const CAFE_CONFIG = {
  cafeName: "Roast & Crumb Cafe",
  whatsappNumber: "919876543210", // Country code + number (digits only, no + or spaces)
  currency: "₹",
};
```

---

## 2. Add, Remove, or Mark Items Sold Out

Open `menu.js`. Each item looks like this:

```js
{
  id: 1,
  name: "Cappuccino",
  category: "Coffee",
  price: 150,
  image: "images/cappuccino.jpg",
  available: true,
}
```

- **Add an item:** Copy an item block, give it a new unique `id`, fill in `name`, `category`, `price`, `image`, and drop the matching photo in `images/`.
- **Remove an item:** Delete its `{ ... },` block from `menu.js`.
- **Mark sold out:** Change `available: true` to `available: false`.
- **Missing photos:** If a photo is missing or fails to load, the menu automatically shows a clean placeholder.

---

## 3. Host It Free (GitHub Pages or Netlify)

Because `app.js` uses standard ES modules (`import`/`export`), open it via a web server (or live host) rather than double-clicking `index.html`.

### Option A: Netlify Drop (Fastest, 1 minute)
1. Go to [app.netlify.com/drop](https://app.netlify.com/drop).
2. Drag and drop this entire project folder onto the page.
3. Netlify gives you a live HTTPS link (e.g. `https://your-cafe-menu.netlify.app`).

### Option B: GitHub Pages
1. Create a free GitHub repository and upload all files (`index.html`, `style.css`, `app.js`, `menu.js`, `config.js`, and `images/`).
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, pick `main` / `/ (root)`, and click **Save**.
4. Your menu will be live at `https://<username>.github.io/<repo-name>/`.

### Testing Locally
Run a quick static server inside this folder:
```bash
python -m http.server 8000
```
Then open `http://localhost:8000/?table=5` in your browser.

---

## 4. Generate QR Codes Per Table

Add `?table=<number>` to your live URL for each table:

- Table 1: `https://your-menu-link.com/?table=1`
- Table 2: `https://your-menu-link.com/?table=2`
- Table 5: `https://your-menu-link.com/?table=5`

Generate free printable QR codes for each table URL using any QR generator (such as [qr-code-generator.com](https://www.qr-code-generator.com/) or Chrome's built-in **Share → Create QR Code** button), print them, and place them on your tables.
