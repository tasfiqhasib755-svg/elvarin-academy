import type { Metadata } from "next";
import "./globals.css";
import "./premium.css";
export const metadata: Metadata = {title:"ELVARIN Academy",description:"ELVARIN Academy — Education, Life & Learning, Values, Awareness, Righteousness, Integrity and Najah.",manifest:"/manifest.webmanifest"};
export default function RootLayout({children}:{children:React.ReactNode}){
  return <html lang="bn"><body>{children}</body></html>
}
