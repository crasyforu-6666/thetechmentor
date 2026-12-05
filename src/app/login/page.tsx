import type { Metadata } from "next";
import Login from "./Login";
import "../admin/admin.css";

export const metadata: Metadata = {
  title: "Log in | theTechMentor",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return <Login />;
}
