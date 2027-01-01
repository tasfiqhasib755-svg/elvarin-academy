import type { Metadata } from "next";
import PortalPassword from "../../../components/PortalPassword";

export const metadata: Metadata = {
  title: "Account setup | ELVARIN",
  robots: { index: false, follow: false },
  referrer: "no-referrer"
};

export default function Page() {
  return <PortalPassword />;
}
