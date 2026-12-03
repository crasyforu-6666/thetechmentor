ID = "resume-role-bundle"
TITLE = "SAP SD / FICO / ABAP / BASIS Role-Specific Resume Bundle"
SUB = "Four role-specific resume templates with summaries, skills, project bullets and a keyword bank for each role."

W = (40 * 2.83, 134 * 2.83)


def role(title, headline, summary, skills, bullets, keywords):
    return [("h1", title),
            ("p", f"<b>[Your Name]</b><br/><b>{headline}</b><br/>[City] · [+91 XXXXX XXXXX] · [email] · linkedin.com/in/[profile]"),
            ("h3", "SUMMARY"), ("p", summary),
            ("h3", "CORE SKILLS"), ("table", [["Area", "Skills"]] + skills, W),
            ("h3", "EXPERIENCE — pick bullets that are true for you"),
            ("p", "<b>[Company] — [Role] — [YYYY]–Present</b>"), ("ul", bullets),
            ("h3", "EDUCATION & CERTIFICATION"),
            ("ul", ["[Degree] — [College] — [Year]", "[SAP certification — only if passed]", "SAP S/4HANA training — theTechMentor — [Month Year]"]),
            ("h3", "KEYWORD BANK"), ("p", keywords), ("pb",)]


BLOCKS = [
    ("h1", "How to use this bundle"),
    ("ol", ["Pick your role template and copy it into Word or Google Docs.",
            "Replace every [bracket]; delete bullets you did not do yourself.",
            "Add numbers (volumes, %, tickets/month, users, plants) — they make you credible.",
            "Before applying, compare the job description with the keyword bank and make sure the matching words appear naturally.",
            "Single column, simple font, no tables or graphics in the final version — ATS-friendly."]),
    ("pb",),
] + role(
    "1. SAP SD Consultant",
    "SAP SD Consultant | [4] yrs | S/4HANA Order-to-Cash | Pricing, Billing, Credit Management",
    "SAP SD consultant with [4] years’ experience across [1] S/4HANA implementation and [2] years of AMS. Configures the order-to-cash cycle — sales documents, pricing, availability check, "
    "delivery, billing and revenue account determination — and integrates with MM, FI and EWM. Strong in business requirement gathering and ticket resolution.",
    [["Sales", "Sales document types, item & schedule-line categories, copy control, partner determination, incompletion procedure"],
     ["Pricing", "Condition technique, pricing procedure, access sequences, condition types, rebates awareness"],
     ["Logistics", "Availability check (ATP), delivery types, shipping point & route determination, picking/PGI"],
     ["Billing & FI", "Billing types, VKOA revenue account determination, credit management (S/4HANA FSCM), output via BRF+"],
     ["Processes", "Standard order, returns, credit/debit memo, consignment, third-party, intercompany, STO"]],
    ["Configured sales document types and item categories for [n] order types including returns and free-of-charge.",
     "Designed pricing procedure with [12] condition types, discounts, freight and tax; reduced pricing errors by [x]%.",
     "Set up VKOA revenue account determination with FI for domestic and export sales.",
     "Configured credit management in S/4HANA (credit segments, rules, blocked orders) and trained credit team.",
     "Configured intercompany and third-party sales with MM and FI teams.",
     "Resolved [20]+ incidents/month on pricing, incompletion, billing split and output issues within SLA.",
     "Wrote functional specs for invoice forms and an order-to-cash dashboard; tested with ABAP team.",
     "Migrated customers (BP), pricing conditions and open orders using LTMC; supported cut-over and hypercare."],
    "SAP SD, Sales & Distribution, Order-to-Cash (O2C), S/4HANA, pricing procedure, condition technique, VKOA, billing, credit management, ATP, "
    "delivery, PGI, copy control, item category, intercompany, third-party, returns, Business Partner, BRF+, VA01, VL01N, VF01, V/08, VOV8, OVKK, LTMC, SIT, UAT, AMS.",
) + role(
    "2. SAP FICO Consultant",
    "SAP FICO Consultant | [5] yrs | S/4HANA Finance | GL, AP, AR, Asset Accounting, Controlling",
    "SAP FICO consultant with [5] years’ experience including an S/4HANA Finance implementation and [3] years of support. Configures the Universal Journal, GL, AP, AR, "
    "asset accounting and controlling (cost and profit centres), and supports month-end and year-end close. Qualified [CA Inter/MBA Finance] with strong accounting fundamentals.",
    [["Financial Accounting", "Company code, fiscal year variant, posting periods, GL accounts, document types, tolerance groups, ACDOCA"],
     ["AP / AR", "Vendor & customer (BP) accounts, payment program (F110), dunning, down payments, GR/IR clearing"],
     ["Asset Accounting", "Chart of depreciation, asset classes, depreciation keys, acquisition/retirement/transfer, depreciation run"],
     ["Controlling", "Controlling area, cost elements in S/4HANA, cost centres, profit centres, internal orders, assessments/distribution"],
     ["Integration & tax", "MM–FI (OBYC), SD–FI (VKOA), GST setup awareness, bank accounting, month-end close"]],
    ["Configured enterprise structure for [3] company codes and a common controlling area.",
     "Set up GL accounts, document splitting and parallel ledgers for local and group reporting.",
     "Configured automatic payment program (F110) and house banks; reduced manual payments by [x]%.",
     "Configured asset accounting with [8] asset classes and depreciation keys; ran year-end closing.",
     "Designed cost centre and profit centre hierarchies; set up assessment cycles for overhead allocation.",
     "Supported month-end close: accruals, foreign currency revaluation, GR/IR regrouping, period opening/closing.",
     "Resolved [25]+ tickets/month on posting errors, payment run issues and account determination.",
     "Wrote functional specs for a vendor ageing report and bank statement interface; executed UAT."],
    "SAP FICO, S/4HANA Finance, Universal Journal, ACDOCA, General Ledger, AP, AR, Asset Accounting, Controlling, cost centre, profit centre, internal order, "
    "document splitting, F110, dunning, bank accounting, GST, month-end close, year-end close, OBYC, VKOA, FB50, F-02, FB60, FB70, KS01, KE51, AFAB, SIT, UAT.",
) + role(
    "3. SAP ABAP on HANA Developer",
    "SAP ABAP Developer | [4] yrs | ABAP on HANA, CDS, AMDP, OData, RAP basics",
    "SAP ABAP developer with [4] years building reports, interfaces, conversions, enhancements, forms and workflows (RICEFW) on ECC and S/4HANA. "
    "Writes performance-optimised code using code pushdown — CDS views, AMDP and new Open SQL — and builds OData services for Fiori apps.",
    [["Core ABAP", "Modularisation, internal tables, ALV (SALV), dialog programming, OOABAP, exception classes"],
     ["HANA", "CDS views (annotations, associations), AMDP, new Open SQL, performance analysis (ST05, SAT, SQLM)"],
     ["Enhancements", "BAdIs (classic & new), user exits, implicit/explicit enhancements, BTEs"],
     ["Integration", "OData (SEGW, CDS-based), IDocs, BAPIs, RFC, proxies awareness"],
     ["Forms & other", "Adobe Forms, SmartForms, LSMW/LTMC, workflow basics, RAP/Fiori elements awareness, ABAP Test Cockpit"]],
    ["Developed [30]+ RICEFW objects across MM, SD and FI from functional specs.",
     "Rewrote [5] slow reports with CDS views and AMDP; reduced runtime from [x] minutes to [y] seconds.",
     "Built OData services for [3] Fiori apps (approval, stock overview, order status).",
     "Implemented BAdIs and enhancement spots for pricing and PO validation requirements.",
     "Developed IDoc-based interfaces with [third-party system] and handled error monitoring.",
     "Created Adobe Forms for PO, invoice and delivery note with dynamic logos and QR codes.",
     "Performed S/4HANA custom-code adaptation using ATC checks during migration.",
     "Supported production issues through debugging, short-dump analysis (ST22) and transport management."],
    "SAP ABAP, ABAP on HANA, S/4HANA, CDS views, AMDP, Open SQL, OData, SEGW, Fiori, RAP, BAdI, user exit, enhancement framework, ALV, OOABAP, IDoc, BAPI, RFC, "
    "Adobe Forms, SmartForms, ATC, ST05, SAT, ST22, SE80, SE38, SE24, RICEFW, code pushdown, performance tuning.",
) + role(
    "4. SAP BASIS Administrator",
    "SAP BASIS Consultant | [4] yrs | S/4HANA & HANA DB | Installations, upgrades, monitoring, security",
    "SAP BASIS consultant with [4] years administering ECC and S/4HANA landscapes on HANA DB. Handles system monitoring, user and role administration, transport management, "
    "kernel/support-pack upgrades, backups and performance tuning, and supports migrations and system copies.",
    [["Administration", "SM50/SM66 work processes, SM21 logs, ST22 dumps, SM37 jobs, RZ10/RZ11 profiles, SICK, SGEN"],
     ["HANA DB", "HANA Studio/Cockpit, backups & recovery, memory and alert monitoring, tenant DBs"],
     ["Transports", "STMS configuration, transport routes, import queues, TMS troubleshooting"],
     ["Security", "SU01 users, PFCG roles, SU53/ST01 traces, SUIM reports, SoD awareness"],
     ["Projects", "Installations (SWPM), kernel upgrades, SPAM/SAINT, SUM upgrades, system copy/refresh, SSL/certificates (STRUST)"]],
    ["Administered a landscape of [12] systems (DEV/QAS/PRD) across ECC and S/4HANA on HANA.",
     "Performed kernel and support-pack upgrades for [n] systems with zero unplanned downtime.",
     "Executed quarterly system refreshes (PRD → QAS) including post-processing steps.",
     "Configured STMS transport routes and managed [200]+ transports/month.",
     "Managed users and roles (SU01, PFCG) and resolved authorisation issues using SU53 and ST01.",
     "Set up HANA backups, retention and alerting; tested restore procedures.",
     "Analysed performance issues using ST03N, ST04 and HANA cockpit; tuned parameters and jobs.",
     "Supported S/4HANA conversion (SUM, SPDD/SPAU coordination) and post-go-live stabilisation."],
    "SAP BASIS, S/4HANA, HANA DB, NetWeaver, STMS, transport management, kernel upgrade, SPAM, SAINT, SUM, SWPM, system copy, refresh, SU01, PFCG, SU53, ST01, SUIM, "
    "SM50, SM66, SM21, ST22, SM37, RZ10, ST03N, ST04, STRUST, SSL, backup, monitoring, Solution Manager, high availability awareness.",
)
