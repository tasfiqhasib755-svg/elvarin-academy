import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {title:"ELVARIN Academy",description:"ELVARIN Academy — Education, Life & Learning, Values, Awareness, Righteousness, Integrity and Najah.",manifest:"/manifest.webmanifest"};
export default function RootLayout({children}:{children:React.ReactNode}){
  return <html lang="en"><body>{children}</body></html>
}
