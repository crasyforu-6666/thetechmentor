ID = "iq-fico-abap"
TITLE = "SAP FICO & ABAP Technical Interview Cheat Sheet"
SUB = "38 compact Q&A for FICO consultants and ABAP developers — Universal Journal, AP/AR, assets, closing, ABAP on HANA, CDS, AMDP, enhancements and debugging."

def S(t, qas):
    return [("h1", t)] + [("qa", q, a) for q, a in qas]

BLOCKS = [("note", "Part A is for FICO consultants, Part B for ABAP developers. Each answer is written to be said aloud in under a minute.")] + S("Part A1 — Universal Journal & General Ledger", [
    ("What is the Universal Journal (ACDOCA)?", "A single line-item table in S/4HANA that stores FI, CO, asset, material ledger and margin analysis postings together. It removes reconciliation between FI and CO and replaces totals/index tables with on-the-fly aggregation."),
    ("What happened to cost elements in S/4HANA?", "Cost elements are now GL accounts with account type 'Primary/Secondary cost' maintained in FS00. Secondary cost elements are GL accounts of category e.g. 21 (internal settlement), 42 (assessment)."),
    ("Explain document splitting.", "Splits line items by characteristics like profit centre, segment or business area so balanced financial statements can be produced at that level. Configured with splitting method, item categories, business transactions and zero-balance clearing accounts."),
    ("What are ledgers and accounting principles?", "Leading ledger 0L plus extension or non-leading ledgers for parallel accounting (e.g. IFRS vs local GAAP). Each ledger is assigned an accounting principle and can have its own fiscal year variant."),
    ("How do you open/close posting periods?", "OB52 per posting period variant, with interval 1 for general and interval 2 often for specific users; account types (+, A, D, K, M, S) can be controlled separately."),
    ("What is the field status group?", "Controls which fields are required, optional or suppressed when posting to a GL account; assigned in the GL master and combined with posting key field status."),
    ("How does foreign currency revaluation work?", "FAGL_FCV revalues open items and balances in foreign currency at the key-date rate, posting unrealised gains/losses to accounts defined in OBA1, and reverses on the next day."),
]) + S("Part A2 — Accounts Payable & Receivable", [
    ("Explain the automatic payment program F110.", "Parameters (company codes, payment methods, next run date, vendors) → proposal → edit → payment run → print/DME file. Configuration in FBZP: company code, paying company code, payment methods per country/company code, bank determination (ranking, available amounts)."),
    ("What is GR/IR clearing and regrouping?", "GR/IR is a clearing account between goods receipt and invoice. Differences are cleared via MR11 (MM side) and regrouped at period end (FAGL_FCV or F.19 in older) into GR-not-invoiced / invoice-not-received for correct balance sheet presentation."),
    ("How is dunning configured?", "Dunning procedure (FBMP): levels, days in arrears, interest, charges, forms. Assigned to customer master. Run via F150: parameters → proposal → print."),
    ("What are special GL transactions?", "Postings to alternative reconciliation accounts for down payments (A), bills of exchange (W), guarantees (G) etc., identified by special GL indicator, shown separately from normal receivables/payables."),
    ("How does a vendor down payment flow?", "Down payment request (F-47, noted item) → down payment (F-48, special GL A) → invoice (FB60/MIRO) → clear down payment (F-54)."),
    ("Tolerance groups — what do they control?", "Employee tolerance (OBA4) limits amount per document/line and cash discount; customer/vendor tolerance (OBA3) controls permitted payment differences and automatic write-off."),
]) + S("Part A3 — Asset Accounting", [
    ("What are the key configuration objects in Asset Accounting?", "Chart of depreciation, depreciation areas, asset classes (with account determination and screen layout), depreciation keys (methods), and assignment to company code. In S/4HANA new asset accounting posts all areas in real time."),
    ("How is an asset acquisition posted?", "Integrated with AP (F-90), with MM (PO with account assignment A, GR/IR) or without vendor (ABZON). Capitalisation date drives depreciation start via period control."),
    ("How do you run depreciation?", "AFAB posts planned depreciation per period to the GL; in S/4HANA it posts directly to ACDOCA. Errors are usually missing accounts or locked periods."),
    ("What is asset under construction (AuC)?", "Collects costs (e.g. via internal order/WBS settlement) until completion, then settled to final assets (AIAB/AIBU) with distribution rules."),
]) + S("Part A4 — Controlling & closing", [
    ("Cost centre vs profit centre?", "Cost centres collect costs of responsibility areas (overheads); profit centres measure profitability of segments and receive revenue and costs. In S/4HANA profit centre accounting is part of the Universal Journal."),
    ("Assessment vs distribution?", "Assessment allocates using a secondary cost element (original element lost); distribution keeps the primary cost element. Both via cycles (KSU1/KSV1)."),
    ("What are internal orders used for?", "Tracking costs of specific activities (events, maintenance, capital projects); settled to cost centres, assets or GL via settlement rules (KO88)."),
    ("Name typical month-end close activities.", "Open next period (OB52), recurring entries, accruals, depreciation (AFAB), GR/IR, foreign currency revaluation, CO allocations, settlement of orders, reconciliation, MM period close (MMPV), reporting."),
    ("What is Margin Analysis in S/4HANA?", "Account-based profitability analysis integrated in ACDOCA (replacing costing-based CO-PA as default). Revenue and COGS are posted with market segment attributes like customer, product and region."),
]) + S("Part B1 — ABAP on HANA & code pushdown", [
    ("What is code pushdown?", "Moving data-intensive logic from the application server to the HANA database — using new Open SQL expressions, CDS views and AMDP — so aggregation and calculation happen close to the data."),
    ("What are CDS views?", "Core Data Services: semantic data models defined in DDL with associations, annotations and expressions. ABAP CDS views are database-independent, can be consumed in Open SQL, exposed as OData and used for analytics and Fiori."),
    ("Difference between ABAP CDS and AMDP?", "CDS is declarative modelling (views); AMDP is imperative SQLScript inside an ABAP class method for complex logic not expressible in CDS. Use CDS first, AMDP when needed."),
    ("What are associations in CDS?", "Join-on-demand relationships (like LEFT OUTER JOIN with cardinality) that are only executed when the associated fields are used — they enable path expressions and reusable models."),
    ("What is a CDS table function?", "A CDS entity whose implementation is an AMDP function; lets you consume SQLScript logic like a view."),
    ("New Open SQL features you use?", "Inline declarations (@DATA), host variables with @, SQL expressions (CASE, CAST, COALESCE), aggregate functions in SELECT, JOINs on more than 2 tables, UNION, string functions."),
    ("How do you analyse performance?", "ST05 SQL trace, SAT runtime analysis, SQLM/SWLT SQL monitor, ATC with performance checks, and EXPLAIN plan in HANA."),
    ("What is RAP?", "ABAP RESTful Application Programming model: CDS data model + behaviour definition (BDEF) + behaviour implementation + service definition/binding — the S/4HANA standard for Fiori and OData V4 apps."),
]) + S("Part B2 — Enhancements, interfaces & debugging", [
    ("Types of enhancements in SAP?", "User exits (SMOD/CMOD), customer exits, BTEs, classic BAdIs (SE18/SE19), new kernel BAdIs (enhancement spots), implicit and explicit enhancement points/sections."),
    ("How do you find a BAdI for a transaction?", "Set a breakpoint in CL_EXITHANDLER=>GET_INSTANCE (classic) or use SE84/enhancement spots; or search 'CALL BADI' / 'GET BADI' in the program via SE80."),
    ("BAPI vs RFC vs IDoc?", "RFC is the protocol for remote function calls; BAPI is a released RFC-enabled business API with stable interface; IDoc is an asynchronous document-based message format used in ALE/EDI with status monitoring (WE02/BD87)."),
    ("How do you create an OData service?", "SEGW project (model from DDIC/CDS), generate runtime artefacts, implement DPC_EXT methods, register in /IWFND/MAINT_SERVICE; or expose CDS with @OData.publish / RAP service binding."),
    ("How do you debug a background job?", "Use SM37 → select job → JDBG, or SM50 on a running process, or insert a breakpoint for the job user."),
    ("How do you handle a short dump?", "Analyse ST22: error type, program, line, variable values, call stack; reproduce in debugger; fix cause (e.g. uncaught exception, division by zero, timeout)."),
    ("What is the ABAP Test Cockpit (ATC)?", "Static code check framework (performance, security, S/4HANA readiness). Used in custom code migration to find simplification items and in transport release checks."),
    ("SmartForms vs Adobe Forms?", "Both are print forms; Adobe Forms use PDF layouts (designer), interactive forms and are the strategic option; SmartForms are older but widely used in ECC."),
]) + [("note", "Preparing for a FICO or ABAP interview? Our live batches include mock interviews with real scenario questions — WhatsApp +91 78489 42021.")]
