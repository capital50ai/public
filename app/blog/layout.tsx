import { PublicShell } from "@/components/public-shell";

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
