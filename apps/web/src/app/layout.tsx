import type { Metadata } from "next";
import "./globals.css";
import Nav from "@/components/Nav";
import { THEME_KEY } from "@/lib/theme";

export const metadata: Metadata = {
  title: "Visual HPC for Engineers — Why Parallel Code Gets Slower",
  description:
    "An interactive performance laboratory: flip the fix and watch the hardware react. Model and real measured 24-core scaling.",
};

// Applies the saved theme during HTML parsing so a light-theme user never sees a dark flash.
const themeScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="light")document.documentElement.setAttribute("data-theme","light")}catch(e){}})()`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body><Nav />{children}</body>
    </html>
  );
}
