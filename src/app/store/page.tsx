import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Nothing Here | Toppify",
  description:
    "Whatever you are looking for here is not here, but here is a chihuahua for your troubles.",
  icons: {
    icon: [
      { url: "/store/icon.svg", type: "image/svg+xml" },
      { url: "/store/favicon.ico", sizes: "any" },
      { url: "/store/icon.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/store/apple-icon.svg", type: "image/svg+xml" },
      { url: "/store/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default async function StorefrontIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  const params = await searchParams;
  const rawSlug = typeof params.slug === "string" ? params.slug.trim().toLowerCase() : "";
  const cleanSlug = rawSlug.replace(/[^a-z0-9-]/g, "");

  if (cleanSlug) {
    redirect(`/store/${cleanSlug}`);
  }

  return (
    <main className="min-h-screen w-full bg-[#F8FAFC] dark:bg-[#090B10] text-[#0F172A] dark:text-[#F8FAFC] flex items-center justify-center px-4 py-10 sm:px-6 selection:bg-[#4F46E5] selection:text-white">
      <div className="w-full max-w-lg rounded-3xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-5 sm:p-8 shadow-xl shadow-slate-200/70 dark:shadow-black/50 text-center space-y-6">
        <div className="aspect-square w-full overflow-hidden rounded-2xl border border-[#E2E8F0]/80 dark:border-[#252B3B] bg-[#F1F5F9] dark:bg-[#1A1F2C]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/chihuahua-chair.jpg"
            alt="A chihuahua sitting calmly in a chair"
            className="h-full w-full object-cover object-center"
          />
        </div>

        <p className="font-display text-lg sm:text-xl font-medium tracking-tight leading-relaxed text-[#1E293B] dark:text-[#E2E8F0] px-1">
          Whatever you are looking for here is not here, but here is a chihuahua for your troubles.
        </p>
      </div>
    </main>
  );
}
