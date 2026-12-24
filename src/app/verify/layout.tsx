import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "TPF — MTN Number Verification" },
  description: "Submit MTN numbers for verification or check verification status.",
};

export default function VerifyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
