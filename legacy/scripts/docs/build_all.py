import importlib, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render import build
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
MODS = ["resume_transition_kit", "resume_ewm_logistics", "resume_role_bundle", "iq_sd_o2c", "iq_fico_abap", "iq_ewm_tm_bank",
        "notes_p2p_o2c_blueprint", "notes_ewm_workbook", "notes_basis_security"]
for name in MODS:
    m = importlib.import_module(name)
    path = os.path.join(OUT, f"{m.ID}.pdf")
    n = build(path, m.TITLE, m.SUB, m.BLOCKS, "Prepared by theTechMentor (youronementor.com) for SAP learners. Free to use for personal preparation; please don't resell.")
    print(m.ID, n, "pages")
