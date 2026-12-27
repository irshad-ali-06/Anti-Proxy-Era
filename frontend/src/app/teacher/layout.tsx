import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Anti Proxy Era — Teacher Portal",
};

export default function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
