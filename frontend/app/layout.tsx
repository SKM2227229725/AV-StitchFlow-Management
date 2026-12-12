import "./globals.css";
import { I18n } from "@/lib/i18n";
export const metadata = { title: "AV StitchFlow", description: "Simple tailor shop management" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><I18n>{children}</I18n></body></html>;
}
