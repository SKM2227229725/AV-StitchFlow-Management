import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import { I18n } from "@/lib/i18n";
import { ClerkApiBridge } from "@/components/ClerkApiBridge";

export const metadata = { title: "AV StitchFlow", description: "Simple tailor shop management" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider>
      <html lang="en">
        <body>
          <ClerkApiBridge />
          <I18n>{children}</I18n>
        </body>
      </html>
    </ClerkProvider>
  );
}
