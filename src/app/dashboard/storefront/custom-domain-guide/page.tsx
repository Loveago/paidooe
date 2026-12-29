import Link from "next/link";
import { ArrowLeft, Globe, CheckCircle2, AlertTriangle, ShieldCheck } from "lucide-react";
import { VPS_PUBLIC_IP } from "@/lib/custom-domains";
import { PrintGuideButton } from "@/components/storefront/print-guide-button";

export default function CustomDomainGuidePage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12 print:max-w-none print:p-0 print:space-y-4">
      {/* Top Action Bar (hidden when printing to PDF) */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/dashboard/storefront/settings"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Storefront Settings
        </Link>
        <PrintGuideButton />
      </div>

      {/* Printable Document Sheet */}
      <article className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm space-y-8 text-slate-800 dark:border-slate-800 dark:bg-[#0b1322] dark:text-slate-100 print:border-0 print:shadow-none print:rounded-none print:p-0 print:bg-white print:text-black">
        {/* Title */}
        <header className="border-b border-slate-200 dark:border-slate-800 pb-6 print:border-slate-300">
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 print:text-indigo-700 text-xs font-bold uppercase tracking-wider mb-2">
            <Globe className="h-4 w-4" />
            <span>Toppify Storefront Documentation</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white print:text-black">
            Custom Domain Setup Guide
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 print:text-slate-700">
            Step-by-step instructions to connect your own domain (e.g. <span className="font-mono font-semibold">myshop.com</span>) to your Toppify storefront with free, automatic HTTPS SSL.
          </p>
        </header>

        {/* Step 1 */}
        <section className="space-y-2.5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white print:text-black">
            Step 1 — Buy a Domain (Cloudflare Recommended)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 print:text-slate-700 leading-relaxed">
            We strongly recommend purchasing your domain through <strong>Cloudflare Registrar</strong> (<em>dash.cloudflare.com → Domain Registration → Register Domains</em>):
          </p>
          <ul className="space-y-1.5 pl-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 print:text-slate-700 list-disc">
            <li>At-cost renewal pricing with zero hidden markup.</li>
            <li>Built-in fast global DNS (changes propagate in 1–5 minutes).</li>
            <li>Free WHOIS privacy protection included by default.</li>
          </ul>
          <p className="text-xs text-slate-500 print:text-slate-600">
            <em>Already own a domain from Namecheap, GoDaddy, or elsewhere?</em> You can use it too — just add the same DNS records in Step 3.
          </p>
        </section>

        {/* Step 2 */}
        <section className="space-y-2.5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white print:text-black">
            Step 2 — Enter &amp; Save Your Domain on Toppify
          </h2>
          <ol className="space-y-1.5 pl-5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 print:text-slate-700 list-decimal">
            <li>Log in to your Toppify dashboard and open <strong>My Storefront → Settings</strong>.</li>
            <li>Scroll to the <strong>Custom Domain</strong> card.</li>
            <li>Enter your root domain name (for example <span className="font-mono font-semibold">myshop.com</span> — do not include <span className="font-mono">https://</span> or <span className="font-mono">www.</span>).</li>
            <li>Click <strong>Save Domain</strong>. The status will change to <strong>Waiting for DNS</strong>.</li>
          </ol>
        </section>

        {/* Step 3 */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white print:text-black">
            Step 3 — Point Your DNS Records to Toppify
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 print:text-slate-700">
            In Cloudflare, go to <strong>Websites → Select your domain → DNS → Records</strong> and add these two <strong>A</strong> records:
          </p>

          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 print:border-slate-400">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 print:bg-slate-100 print:text-black">
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Name / Host</th>
                  <th className="px-4 py-2.5">IPv4 Address (Value)</th>
                  <th className="px-4 py-2.5">Proxy Status (Cloudflare)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono text-xs dark:divide-slate-700 print:divide-slate-300">
                <tr>
                  <td className="px-4 py-3 font-bold text-indigo-700 dark:text-indigo-400 print:text-black">A</td>
                  <td className="px-4 py-3 font-bold">@</td>
                  <td className="px-4 py-3 font-bold">{VPS_PUBLIC_IP}</td>
                  <td className="px-4 py-3 font-sans font-semibold text-slate-700 dark:text-slate-200 print:text-black">
                    DNS only (Grey cloud)
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-bold text-indigo-700 dark:text-indigo-400 print:text-black">A</td>
                  <td className="px-4 py-3 font-bold">www</td>
                  <td className="px-4 py-3 font-bold">{VPS_PUBLIC_IP}</td>
                  <td className="px-4 py-3 font-sans font-semibold text-slate-700 dark:text-slate-200 print:text-black">
                    DNS only (Grey cloud)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200 print:border-amber-500 print:bg-amber-50 print:text-black">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <p>
              <strong>Important:</strong> Click the orange cloud icon on both records in Cloudflare so it turns <strong>grey (DNS only)</strong> before verifying. If the orange cloud is left ON, our SSL issuer (Let&apos;s Encrypt) cannot verify your domain directly.
            </p>
          </div>
        </section>

        {/* Step 4 */}
        <section className="space-y-2.5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white print:text-black">
            Step 4 — Verify &amp; Activate SSL
          </h2>
          <ol className="space-y-1.5 pl-5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 print:text-slate-700 list-decimal">
            <li>Wait 1–5 minutes after saving your DNS records.</li>
            <li>Go back to Toppify → <strong>My Storefront → Settings → Custom Domain</strong>.</li>
            <li>Click <strong>Verify &amp; Activate Domain</strong>.</li>
            <li>When the confirmation pop-up asks <em>&ldquo;Have you pointed the DNS?&rdquo;</em>, confirm your checklist and click <strong>Yes, Verify &amp; Activate</strong>.</li>
            <li>Toppify checks your DNS, configures routing, and issues your free HTTPS SSL certificate automatically.</li>
            <li>Once complete, the status changes to <strong>Live (HTTPS)</strong> and your store is reachable at <span className="font-mono font-semibold">https://myshop.com</span>.</li>
          </ol>
        </section>

        {/* Step 5 */}
        <section className="space-y-2.5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white print:text-black">
            Step 5 (Optional) — Turning Cloudflare Proxy Back On
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 print:text-slate-700 leading-relaxed">
            If you prefer to keep Cloudflare&apos;s proxy (orange cloud) enabled after your domain shows <strong>Live (HTTPS)</strong>:
          </p>
          <ul className="space-y-1 pl-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 print:text-slate-700 list-disc">
            <li>In Cloudflare go to <strong>SSL/TLS → Overview</strong> and set encryption mode to <strong>Full (strict)</strong>.</li>
            <li>Do <strong>not</strong> use &ldquo;Flexible&rdquo; mode — it can cause redirect loops.</li>
            <li>Then you may toggle the proxy cloud back to orange.</li>
          </ul>
        </section>

        {/* Troubleshooting */}
        <section className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-6 print:border-slate-300">
          <h2 className="text-base font-bold text-slate-900 dark:text-white print:text-black flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Troubleshooting &amp; Quick Checklist
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800 print:border-slate-300">
              <p className="font-bold text-slate-900 dark:text-white print:text-black">
                &ldquo;Cloudflare Proxy is turned ON&rdquo;
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300 print:text-slate-700">
                Switch both <span className="font-mono">@</span> and <span className="font-mono">www</span> records to <strong>DNS only (grey cloud)</strong>, wait 2 minutes, and click Verify again.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800 print:border-slate-300">
              <p className="font-bold text-slate-900 dark:text-white print:text-black">
                &ldquo;No A record found&rdquo;
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300 print:text-slate-700">
                Double-check that your <span className="font-mono">A</span> record points to <span className="font-mono font-bold">{VPS_PUBLIC_IP}</span> and remove any old parking <span className="font-mono">A</span> / <span className="font-mono">AAAA</span> records.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800 print:border-slate-300">
              <p className="font-bold text-slate-900 dark:text-white print:text-black">
                SSL Renewal
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300 print:text-slate-700">
                Your HTTPS certificate renews automatically before expiry — no manual action required.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800 print:border-slate-300">
              <p className="font-bold text-slate-900 dark:text-white print:text-black">
                Changing or Removing a Domain
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300 print:text-slate-700">
                Click <strong>Remove</strong> in Storefront Settings at any time. Your default <span className="font-mono">buydata.topiphy.com</span> link always continues to work.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2 text-[11px] text-slate-500 print:text-slate-600">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span>Tip: Click <strong>Export to PDF</strong> (top-right) and choose &ldquo;Save as PDF&rdquo; to share this guide with your team or customers.</span>
          </div>
        </section>
      </article>
    </div>
  );
}
