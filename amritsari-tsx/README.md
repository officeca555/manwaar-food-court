# Amritsari Express table menu (Manwaar), React + TypeScript

Live: https://amritsari-express-menu.vercel.app/t-5

This is the same menu as https://manwaar-food-court.vercel.app/t-5/f and looks and works exactly the same:

- the opening doors
- menu stations and dish photos
- tray
- payment
- order tracking
- waiter call
- live link to the counter

## Files

| File | What it does |
|---|---|
| `src/AmritsariMenu.tsx` | The TSX component. It loads the original menu code in its original order and keeps the page on Amritsari Express. |
| `src/main.tsx` | Starts React and shows `<AmritsariMenu />`. |
| `src/menu-source/menu.html` | The original menu page, unchanged. It holds the HTML, CSS and JavaScript. |
| `public/img/` | All photos. Amritsari's are `f1.webp` to `f9.webp` and the logo `logo-f.webp`. |
| `public/config.js` | Supabase connection (public key). Orders reach the same live counter: https://manwaar-counter.vercel.app |
| `public/supa-shim.js`, `public/ads.js` | Live-sync and ads helpers the menu uses. |
| `vercel.json` | Makes table links like `/t-5` open the menu on Vercel. |

## Run on your computer

```
npm install
npm run dev
```

Open http://localhost:5173/t-5 (table 5). Use `/t-1`, `/t-2` and so on for other tables.

## Upload to Vercel

1. Put this folder in a new GitHub repo. Don't include `node_modules` or `dist`.
2. On vercel.com, go to **Add New → Project** and import the repo.
3. Vercel detects **Vite**. Keep the defaults:
   - Build command: `npm run build`
   - Output folder: `dist`
4. Click Deploy.
5. Your table links are `https://YOUR-PROJECT.vercel.app/t-1`, `/t-2`, and so on.

## Notes

- **Ordering:** orders from this app go to the same Manwaar Counter as the main food court, because it uses the same database.
- **Separate database:** to use a different database, put that Supabase project's URL and anon key in `public/config.js`.
- **Changing dishes, prices or text:** edit `src/menu-source/menu.html`. Search for the dish name, for example "Choley Bhature". Then redeploy.
- **Back arrow:** the back arrow stays on the Amritsari menu, because this app has only this one brand.
