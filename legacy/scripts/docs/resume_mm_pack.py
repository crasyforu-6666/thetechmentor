ID = "resume-mm-pack"
TITLE = "SAP MM Functional Consultant Resume Pack (0–5 Yrs)"
SUB = "Three ready-to-edit resumes (fresher, 2-year support, 5-year implementation), 40 project bullet points and an ATS keyword checklist."

def R(name, headline, contact, summary, skills, exp, projects, edu, certs):
    b = [("h1", name), ("p", f"<b>{headline}</b><br/>{contact}"), ("h3", "PROFESSIONAL SUMMARY"), ("p", summary),
         ("h3", "CORE SKILLS"), ("table", [["Area", "Skills"]] + skills, [40 * 2.83, 134 * 2.83])]
    if exp:
        b.append(("h3", "PROFESSIONAL EXPERIENCE"))
        for role, items in exp:
            b += [("p", f"<b>{role}</b>"), ("ul", items)]
    b += [("h3", "PROJECTS"), ]
    for p, items in projects:
        b += [("p", f"<b>{p}</b>"), ("ul", items)]
    b += [("h3", "EDUCATION"), ("ul", edu), ("h3", "CERTIFICATIONS & TRAINING"), ("ul", certs), ("pb",)]
    return b

BLOCKS = [
    ("h1", "How to use this pack"),
    ("ol", [
        "Pick the resume closest to your experience level and copy it into Word / Google Docs.",
        "Replace everything in [square brackets] with your real details. Never claim projects, clients or certifications you did not do — interviewers check.",
        "Keep it to 1 page (fresher) or 2 pages (2–5 years). Use one simple font, no tables or text boxes in the final version — many ATS systems cannot read them.",
        "Copy 6–10 bullets from the bullet bank (section 4) that match what you actually did, and add numbers (volumes, % improvement, tickets/month).",
        "Run the ATS checklist (section 5) against the job description before you apply.",
    ]),
    ("note", "Tip: recruiters spend 6–8 seconds on the first scan. Put the SAP module, S/4HANA version and years of experience in the first two lines."),
    ("pb",),
    ("h2", "Resume 1 — Fresher / Career Starter (0 years SAP)"),
] + R(
    "[Your Name]",
    "SAP MM Consultant (Trainee) | S/4HANA 2023 | Procure-to-Pay",
    "[City] · [+91 XXXXX XXXXX] · [email] · linkedin.com/in/[profile]",
    "Commerce/engineering graduate trained in SAP S/4HANA Materials Management with hands-on practice on a live S/4HANA system. "
    "Configured enterprise structure, master data and the complete Procure-to-Pay cycle including account determination. "
    "Strong understanding of purchasing, inventory and invoice verification processes; quick learner seeking an SAP MM support or associate consultant role.",
    [["SAP MM", "Enterprise structure, material & vendor (Business Partner) master, purchase info record, source list, PR → RFQ → PO, GR (MIGO), IV (MIRO), stock types & movement types"],
     ["Configuration", "Document types, number ranges, release strategy basics, OBYC account determination, valuation class, split valuation"],
     ["Integration", "MM–FI (automatic postings), MM–SD (stock transfer), MM–PP basics"],
     ["Tools", "SAP GUI, Fiori launchpad, MS Excel (VLOOKUP, pivots), JIRA / ServiceNow basics"]],
    [],
    [("Capstone: Procure-to-Pay implementation on S/4HANA (training project)", [
        "Created company code, plant, storage locations and purchasing organisation for a 2-plant manufacturing scenario.",
        "Configured PR, PO document types and number ranges; built a 2-level release strategy for POs above ₹1,00,000.",
        "Executed end-to-end P2P: PR (ME51N) → RFQ/quotation (ME41/ME47) → PO (ME21N) → GR (MIGO, 101) → invoice (MIRO).",
        "Mapped valuation classes to GL accounts in OBYC (BSX, WRX, GBB, PRD) and validated postings in the FI document.",
        "Documented test scripts for 15 scenarios including returns (122), GR reversal (102) and price variance."]),
     ("Inventory scenarios", [
        "Performed transfer postings (311, 309) and stock-type changes (321 quality → unrestricted).",
        "Ran physical inventory (MI01/MI04/MI07) and analysed differences."])],
    ["[Degree], [College] — [Year] — [CGPA/%]"],
    ["SAP S/4HANA MM training — theTechMentor (hands-on server practice) — [Month Year]",
     "[Optional] SAP Certified Associate — Sourcing and Procurement (only if you have passed it)"],
) + [("h2", "Resume 2 — SAP MM Support Consultant (≈2 years)")] + R(
    "[Your Name]",
    "SAP MM Support Consultant | 2 years | S/4HANA & ECC | AMS / L2 support",
    "[City] · [+91 XXXXX XXXXX] · [email] · linkedin.com/in/[profile]",
    "SAP MM consultant with 2 years of AMS support experience on S/4HANA and ECC for a [manufacturing/retail] client. "
    "Resolve incidents and service requests across purchasing, inventory management and invoice verification within SLA, "
    "and deliver minor enhancements with ABAP and FI teams. Comfortable with root-cause analysis, test scripts and month-end support.",
    [["Procurement", "PR/PO, scheduling agreements, contracts, release strategy, pricing procedure in purchasing, output (NACE/BRF+)"],
     ["Inventory", "Movement types, reservations, transfer postings, batch management, physical inventory, MMPV/period close"],
     ["Invoice", "MIRO, GR/IR clearing (MR11), blocked invoices (MRBR), tolerance limits, ERS"],
     ["Integration & tools", "OBYC, MM-FI, MM-SD STO, ServiceNow, SolMan ChaRM, SE16N, debugging basics"]],
    [("[Company] — SAP MM Consultant (AMS) — [Mon YYYY] to Present", [
        "Resolved 25–30 incidents and service requests per month for a 12-plant client with 98% SLA adherence.",
        "Fixed recurring GR/IR differences by correcting tolerance keys and price-control settings, cutting MR11 clearing effort by 40%.",
        "Configured a new purchasing organisation and plant extension for a site go-live, including OBYC and output determination.",
        "Analysed release-strategy failures (classification CL24N, CT04) and corrected characteristic values for 3 approval groups.",
        "Supported month-end: MMPV, unposted GRs, blocked-invoice reviews with finance.",
        "Prepared functional specs for a PO print-form change and a custom vendor-ageing report; tested with ABAP team."])],
    [("Plant roll-out support — [Client], [Year]", ["Data migration validation of 4,000 materials and 600 vendors via LTMC; hypercare for 6 weeks."])],
    ["[Degree], [College] — [Year]"],
    ["SAP S/4HANA MM — theTechMentor", "[ITIL Foundation, if any]"],
) + [("h2", "Resume 3 — SAP MM Implementation Consultant (≈5 years)")] + R(
    "[Your Name]",
    "Senior SAP MM Consultant | 5 years | 2 full-cycle S/4HANA implementations | P2P, Inventory, Valuation",
    "[City] · [+91 XXXXX XXXXX] · [email] · linkedin.com/in/[profile]",
    "SAP MM consultant with 5 years’ experience including 2 end-to-end S/4HANA implementations and 1 rollout. "
    "Led fit-gap workshops, blueprint and configuration for procurement, inventory and valuation; designed integration with FI, SD, PP and QM. "
    "Experienced with data migration, cut-over, SIT/UAT and hypercare, and mentoring junior consultants.",
    [["Design", "Enterprise structure, procurement strategy, release strategy, pricing schema, output (BRF+), split valuation, material ledger awareness"],
     ["Processes", "P2P, subcontracting, consignment, STO (1-step/2-step), third-party, returns, service procurement"],
     ["Integration", "OBYC, MM-FI, MM-SD, MM-PP, MM-QM, Ariba/Coupa interface awareness"],
     ["Delivery", "Activate methodology, fit-to-standard, FS writing, LTMC/Migration Cockpit, cut-over, SIT/UAT, hypercare"]],
    [("[Company] — Senior SAP MM Consultant — [Mon YYYY] to Present", [
        "Led MM workstream for a greenfield S/4HANA 2022 implementation (5 company codes, 18 plants, 300 users).",
        "Ran 12 fit-to-standard workshops; reduced custom requirements from 34 to 11 by using standard features.",
        "Designed split valuation for imported vs domestic material and configured OBYC for 9 valuation classes.",
        "Built subcontracting and STO processes with SD/FI teams; delivered 140 test scripts for SIT and UAT.",
        "Planned MM cut-over (open POs, stock, info records) and migrated 25,000 materials with zero blocking defects."]),
     ("[Company] — SAP MM Consultant — [Mon YYYY] to [Mon YYYY]", [
        "Rolled out the template to 2 new countries; configured localisation and tax procedure inputs with FI.",
        "Resolved 300+ tickets in AMS; created a knowledge base of 40 recurring fixes."])],
    [],
    ["[Degree], [College] — [Year]"],
    ["SAP Certified Associate — Sourcing and Procurement in S/4HANA [only if passed]", "SAP S/4HANA MM — theTechMentor"],
) + [
    ("h1", "4. Bullet bank — 40 SAP MM project bullets"),
    ("p", "Pick only what you genuinely did. Replace numbers with your own."),
    ("ol", [
        "Configured enterprise structure (company code, plants, storage locations, purchasing organisations) for [n] plants.",
        "Created and maintained material, Business Partner (vendor) and purchasing info records for [n] items.",
        "Configured PR and PO document types, number ranges and field selection.",
        "Designed and configured a [2/3]-level release strategy using classification (CT04, CL02, CL24N).",
        "Set up source lists and quota arrangements to automate vendor selection.",
        "Configured the purchasing pricing procedure and condition types for freight and discounts.",
        "Configured output determination for PO print and email using BRF+ / NACE.",
        "Executed and supported the full P2P cycle: PR → RFQ → PO → GR → IV.",
        "Configured movement types and screen layouts for goods movements in MIGO.",
        "Maintained OBYC account determination for BSX, WRX, GBB, PRD and KDM transactions.",
        "Configured valuation classes and account category references for new material types.",
        "Implemented split valuation for in-house vs procured or domestic vs imported stock.",
        "Set tolerance limits for invoice verification (price, quantity, date) to reduce blocked invoices.",
        "Configured Evaluated Receipt Settlement (ERS) for [n] vendors, saving manual invoicing effort.",
        "Cleared GR/IR differences using MR11 and analysed root causes with FI.",
        "Released blocked invoices using MRBR and documented approval rules.",
        "Configured subcontracting with component provision (movement types 541/543).",
        "Set up vendor consignment and settlement (MRKO).",
        "Configured one-step and two-step stock transport orders with delivery (STO).",
        "Configured third-party and drop-ship processes with SD.",
        "Configured scheduling agreements and delivery schedules for regular suppliers.",
        "Set up outline agreements (contracts) with release orders.",
        "Configured batch management and batch determination for [industry] materials.",
        "Ran physical inventory cycles and posted differences (MI01, MI04, MI07).",
        "Performed period closing (MMPV) and month-end support activities.",
        "Configured service procurement (service masters, service entry sheets).",
        "Wrote functional specifications for [n] RICEFW objects (reports, forms, enhancements).",
        "Tested custom reports and forms with the ABAP team; signed off UAT.",
        "Prepared and executed [n] SIT/UAT test scripts with business users.",
        "Migrated materials, vendors, open POs and stock using LTMC / Migration Cockpit.",
        "Planned and executed MM cut-over activities for go-live.",
        "Provided hypercare for [n] weeks after go-live, resolving [n] critical issues.",
        "Resolved [n] incidents per month within SLA in an AMS model.",
        "Created end-user training material and trained [n] key users.",
        "Analysed and fixed release-strategy and output-determination issues.",
        "Reduced PO approval cycle time by [x]% by redesigning release groups.",
        "Improved first-time-right POs by [x]% through mandatory fields and default values.",
        "Supported audit queries by extracting PO, GR and invoice history (ME2N, MB51, MIR5).",
        "Coordinated with FI, SD, PP and QM teams for integration testing.",
        "Mentored [n] junior consultants on P2P configuration and ticket handling.",
    ]),
    ("pb",),
    ("h1", "5. ATS keyword checklist for SAP MM roles"),
    ("p", "Make sure the words the job description uses appear naturally in your resume (summary, skills and experience)."),
    ("table", [["Category", "Keywords to include (if true for you)"],
               ["Core", "SAP MM, Materials Management, S/4HANA, ECC 6.0, Procure-to-Pay (P2P), Purchasing, Inventory Management, Invoice Verification"],
               ["Transactions", "ME21N, ME51N, MIGO, MIRO, MB51, ME2N, MMPV, MR11, MRBR, OBYC, SPRO"],
               ["Configuration", "Release strategy, pricing procedure, output determination, account determination, valuation class, split valuation, movement types"],
               ["Processes", "Subcontracting, consignment, STO, third-party, scheduling agreement, contracts, physical inventory, batch management"],
               ["Integration", "MM-FI, MM-SD, MM-PP, MM-QM, Business Partner"],
               ["Delivery", "Implementation, rollout, AMS/support, fit-gap, blueprint, functional specification, SIT, UAT, cut-over, hypercare, LTMC"],
               ["Tools", "ServiceNow, JIRA, Solution Manager, Fiori"]]),
    ("h2", "Common reasons SAP resumes get rejected"),
    ("ul", ["Module and years of experience not visible in the first two lines.",
            "Long lists of T-codes with no outcome — show what you achieved with them.",
            "Copy-paste project descriptions that don't match the candidate's level.",
            "Fake projects or certifications — easy to expose in a 10-minute technical round.",
            "Graphics, tables, columns or photos that ATS software cannot parse."]),
    ("note", "Want your resume reviewed? Message us on WhatsApp +91 78489 42021 — live-batch learners get a free resume and LinkedIn review."),
]
