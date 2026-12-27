import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Anti Proxy Era — Student Portal",
};

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
