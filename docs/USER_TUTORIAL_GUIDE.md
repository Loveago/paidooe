# Toppify User Tutorial & Feature Guide

This document mirrors the interactive visual guide available inside the user dashboard at `/dashboard/guide`.

## 1. Buy Now (`/dashboard/buy-now`)
- Select a network (`MTN`, `Telecel`, `AT iShare`, `AT Big Time`).
- Tap any bundle, enter the recipient 10-digit Ghana number, and verify the MoMo account name.
- Add to cart and pay directly via Paystack/Moolre (does not deduct from your Main Wallet).
- To redeem a Spin & Win or promo code, click **Free Data** at the top of Buy Now, enter the code and recipient phone number, and submit.

## 2. Bulk Order (`/dashboard/send`)
- Paste multiple numbers (one per line with GB size, e.g., `0241234567 5`) or upload a CSV/Excel file.
- Review the detected networks and total cost before submitting.
- Ensure your Main Wallet balance covers the batch total.

## 3. Orders & Excel Export (`/dashboard/orders`)
- Track every order live: `PENDING`, `PROCESSING`, `DELIVERED`, or `FAILED`.
- Use the date, network, and status filters to narrow results.
- Click **Export Excel** to open the export popup and download a 2-sheet workbook (Summary + Order Details).

## 4. Wallet & Billing (`/dashboard/billing`)
- Click **+ Top up** on your balance card or visit **Billing** to fund your Main Wallet via Paystack/Moolre.
- Main Wallet funds are used for Bulk Orders and instant wholesale purchases.
- If the admin enables **Main Wallet Transfer**, a **Transfer** button appears beside **+ Top up** (moves full balance to Storefront Wallet if you have a store, or sends an SMS OTP-verified MoMo payout request to Admin).

## 5. Affiliate Network & Sub-Agents (`/dashboard/affiliate`)
- Share your referral link (`agent.topiphy.com/<YOUR_CODE>`) to recruit sub-agents across 3 commission tiers.
- Open **Pricing & Promo Profile** to set custom prices, turn Promo Pricing ON/OFF, freeze/hide packages, or pick whether All or Selected sub-agents receive promos.
- Open **Announcements & Alerts** to publish a dashboard banner, send bell notifications, or activate a **Pop-Up Notification (with image)**.
- Withdraw commissions from your Affiliate Wallet to your Main Wallet, Storefront Wallet, or Mobile Money.

## 6. My Storefront (`/dashboard/storefront`)
- **Products / Pricing**: Set selling prices above your wholesale cost, use **Bulk Hide / Show** on multiple checked packages, or toggle **Promo Pricing**.
- **Notifications & Pop-Ups**: Customize the marquee notice banner and upload an image for the storefront visitor pop-up modal.
- **Blacklist**: Block abusive phone numbers on **your storefront only**.
- **Custom Domain**: Follow the Cloudflare DNS setup guide and verify your domain with automated SSL.
- **Wallet**: Withdraw Storefront earnings via MoMo (respecting admin min withdrawal, compulsory %, and tiered fee rules).

## 7. MTN Verification (`/dashboard/mtn-verification`)
- Check single or bulk MTN numbers before sending large bundles.
- Verified numbers can purchase all bundle sizes; unverified numbers follow the active limit.

## 8. Spin & Win & Free Data (`/dashboard/spin`)
- Every user gets **1 free spin per day** for a chance to win a **1 GB** (8%) or **2 GB** (2%) Free Data code.
- Copy the winning code and redeem it on **Buy Now → Free Data**.

## 9. Install App (Android, iPhone & Desktop)
- Click the persistent **Install App** banner at the bottom of the screen.
- **Android / Desktop (Chrome/Edge)**: Confirm the native install dialog.
- **iPhone / iPad (Safari)**: Tap **Share → Add to Home Screen → Add**.

## 10. Not Received Reports & Support Chat (`/dashboard/not-received`)
- File a delivery report for delayed or missing bundles directly from your order list.
- Use the floating Support Chat bubble to send messages, multi-line notes, emojis, and screenshots directly to staff.

## 11. Developer API (`/dashboard/api`)
- Generate API keys, configure webhooks, and test endpoints from the API docs to automate bundle delivery from your own app or website.
