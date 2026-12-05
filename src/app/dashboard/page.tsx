import type { Metadata } from "next";
import Learner from "./Learner";
import "../admin/admin.css";

export const metadata: Metadata = {
  title: "My learning dashboard | theTechMentor",
  robots: { index: false, follow: false },
};

export default function DashboardPage() {
  return <Learner />;
}
