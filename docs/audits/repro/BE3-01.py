"""BE3 photo upload: a 5 MB limit on the FILE, but no limit on the decoded PICTURE.
A white 10000 x 10000 PNG (100 megapixels) is only a few dozen KB, passes the size check, is fully decoded and
re-encoded (hundreds of MB of memory), and because add_photo is `async def` the whole server (every other request)
waits for it.  Run: python docs/audits/repro/BE3-01.py   (fails today; passes when the upload is refused fast)."""
import ctypes
import ctypes.wintypes as wt
import threading
import time
import warnings
from io import BytesIO

import _be3_env as env

client = env.make_client()
from PIL import Image
from helpers import account, live_place  # noqa: E402

warnings.simplefilter("ignore")  # Pillow only warns between 89 and 178 megapixels


def peak_mb() -> float:
    """Peak memory of this process, from Windows (PeakWorkingSetSize)."""
    class Counters(ctypes.Structure):
        _fields_ = [("cb", wt.DWORD), ("PageFaultCount", wt.DWORD), ("PeakWorkingSetSize", ctypes.c_size_t),
                    ("WorkingSetSize", ctypes.c_size_t), ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPagedPoolUsage", ctypes.c_size_t), ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaNonPagedPoolUsage", ctypes.c_size_t), ("PagefileUsage", ctypes.c_size_t),
                    ("PeakPagefileUsage", ctypes.c_size_t)]
    counters = Counters()
    counters.cb = ctypes.sizeof(Counters)
    kernel, psapi = ctypes.windll.kernel32, ctypes.windll.psapi
    kernel.GetCurrentProcess.restype = wt.HANDLE
    psapi.GetProcessMemoryInfo.argtypes = [wt.HANDLE, ctypes.POINTER(Counters), wt.DWORD]
    psapi.GetProcessMemoryInfo(kernel.GetCurrentProcess(), ctypes.byref(counters), counters.cb)
    return counters.PeakWorkingSetSize / 2**20


account(client, "host@example.com")
place_id = live_place(client)

out = BytesIO()
Image.new("1", (10000, 10000), 1).save(out, "PNG")
bomb = out.getvalue()
print(f"upload size: {len(bomb) / 1024:.0f} KB for {10000 * 10000 / 1e6:.0f} megapixels (the file limit is 5 MB)")

before = peak_mb()
latencies, stop = [], threading.Event()


def poll():
    other = client  # same server, another request while the upload is being handled
    while not stop.is_set():
        started = time.perf_counter()
        other.get("/api/health")
        latencies.append(time.perf_counter() - started)
        time.sleep(0.01)


poller = threading.Thread(target=poll)
poller.start()
time.sleep(0.3)
started = time.perf_counter()
response = client.post(f"/api/host/places/{place_id}/photos", content=bomb, headers={"Content-Type": "image/png"})
took = time.perf_counter() - started
stop.set()
poller.join()
print(f"answer: {response.status_code} after {took:.1f} s; peak memory grew by {peak_mb() - before:.0f} MB")
print(f"slowest /api/health meanwhile: {max(latencies):.2f} s (it normally takes a few ms)")
assert response.status_code in (413, 415) and took < 1.0, "BUG: a 100-megapixel picture was decoded and saved"
