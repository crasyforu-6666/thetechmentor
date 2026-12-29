import type { Metadata } from "next";
import MockInterview from "./MockInterview";
import "./mock.css";

export const metadata: Metadata = {
  title: "AI SAP Mock Interview: MM, SD, FICO, EWM, PP, TM, ABAP, BASIS | theTechMentor",
  description:
    "Take a realistic SAP S/4HANA mock interview with an AI interviewer. Get a scored Readiness Scorecard on concepts, T-codes and project examples. First interview free (4 questions); Full Mock Interview ₹599 with a detailed report.",
  alternates: { canonical: "https://youronementor.com/mock-interview" },
};

export default function MockInterviewPage() {
  return <MockInterview />;
}
