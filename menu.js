// =============================================================
// MENU DATA
// =============================================================
// How to ADD an item:
//   1. Copy any object block below (everything from { to },).
//   2. Give it a new unique `id` number (e.g. 9, 10, ...).
//   3. Set `name`, `category`, `price`, `image`, and `available`.
//   4. Drop the matching photo inside the `images/` folder.
//
// How to REMOVE an item:
//   Delete its { ... }, block from this list.
//
// How to mark an item SOLD OUT:
//   Change `available: true` to `available: false`.
// =============================================================

export default [
  // --- Coffee ---
  {
    id: 1, // Unique ID for this item (do not repeat IDs)
    name: "Cappuccino", // Item title shown on the card
    category: "Coffee", // Creates/matches a category filter tab automatically
    price: 150, // Numeric price (currency symbol comes from config.js)
    image: "images/cappuccino.jpg", // Photo path inside the images/ folder
    available: true, // Set to false to show "Sold out" and disable ordering
  },
  {
    id: 2,
    name: "Iced Caramel Latte",
    category: "Coffee",
    price: 180,
    image: "images/iced-latte.jpg",
    available: true,
  },

  // --- Tea & Cold Drinks ---
  {
    id: 3,
    name: "Matcha Latte",
    category: "Tea & More",
    price: 170,
    image: "images/matcha-latte.jpg",
    available: true,
  },
  {
    id: 4,
    name: "Berry Smoothie",
    category: "Cold Drinks",
    price: 190,
    image: "images/berry-smoothie.jpg",
    available: true,
  },

  // --- Bakery ---
  {
    id: 5,
    name: "Butter Croissant",
    category: "Bakery",
    price: 110,
    image: "images/croissant.jpg",
    available: true,
  },
  {
    id: 6,
    name: "Brownie",
    category: "Bakery",
    price: 120,
    image: "images/brownie.jpg",
    available: true,
  },
  {
    id: 7,
    name: "Blueberry Cheesecake",
    category: "Bakery",
    price: 200,
    image: "images/cheesecake.jpg",
    available: false, // Example of a sold-out item
  },

  // --- Snacks ---
  {
    id: 8,
    name: "Avocado Toast",
    category: "Snacks",
    price: 220,
    image: "images/avocado-toast.jpg",
    available: true,
  },
  {
    id: 9,
    name: "Chicken Chowmin",
    category: "Snacks",
    price: 160,
    image: "images/chicken-chowmin.jpg",
    available: true,
  },
];
