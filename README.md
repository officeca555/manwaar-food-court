# Manwaar Food Court — Vercel + Supabase

## 1. Supabase (live orders between tables, counters, mall and TV)
1. Go to supabase.com → New project (free plan is fine). Pick region **Mumbai (ap-south-1)**.
2. Left menu → **SQL Editor** → New query → paste everything from `supabase-setup.sql` → **Run**.
3. Left menu → **Project Settings → API**. Copy:
   - **Project URL** (looks like `https://abcd1234.supabase.co`)
   - **anon public** key (long text starting with `eyJ...`)
4. Open `config.js` in this folder and paste both values.

## 2. Vercel
Option A — GitHub: put this folder in a GitHub repo → vercel.com → Add New → Project → Import the repo → Framework preset **Other** → Deploy.
Option B — Terminal: open this folder and run `npx vercel --prod`.

## 3. Links (replace manwaar.vercel.app with your domain)
- Guest table 5: `https://manwaar.vercel.app/t-5`
- A brand menu at table 5: `https://manwaar.vercel.app/t-5/f`  (h Bake Affair · f Amritsari Express · g Drunken Monkey)
- Counter screens: `/outlet-a` … `/outlet-h`
- Mall dashboard: `/mall`
- TV ready board: `/display`

Old style links with `#` (like `/#t-5`) also work.

## Notes
- If `config.js` is left empty the app still opens, but each phone only sees its own orders.
- Payments are still the demo screen (no money charged). Real UPI/cards need Razorpay or Cashfree.
- The anon key is meant to be public; anyone who has it could write to the orders table. Fine for the launch demo — before real money, we lock it down with sign-in for counter staff.
