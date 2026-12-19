"""FE2-05: PayAndSend (frontend/src/components/ServiceParts.jsx) sends for_name="" / for_phone="" when
"for someone else" is ticked but left empty, because its Send button is type="button" outside any <form>,
so the inputs' `required` is never checked. The server then treats the booking as the booker's own.
Run: python docs/audits/repro/FE2-05.py   (prints the server side; the empty send is the UI side, see report)
"""
import os, sys, tempfile
from types import SimpleNamespace

tmp = tempfile.mkdtemp()
os.environ.update(DATABASE_URL=f"sqlite:///{tmp}/t.db", BNB_SKIP_DOTENV="1", UPLOADS_DIR=tmp, PRIVATE_DIR=tmp)
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "..", "backend"))
from app.main import someone_else

# What the UI sends with the box ticked and both fields empty:
sent = SimpleNamespace(for_name="", for_phone="")
result = someone_else(sent)
print("server reads it as:", result)
assert result != (None, None), "FAIL: booking silently becomes the booker's own (no error, no for-name)"
print("PASS")
