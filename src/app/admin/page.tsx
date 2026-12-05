import type { Metadata } from "next";
import { accounts } from "@/content/site";
import Dashboard from "./Dashboard";
import "./admin.css";

export const metadata: Metadata = {
  title: `${accounts.adminTitle} | theTechMentor`,
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return <Dashboard />;
}
