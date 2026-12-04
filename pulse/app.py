"""weblab pulse - a tiny, dependency-free host + Docker monitor.

Reads the HOST (not the container) through read-only bind mounts:
  /host/proc  <- /proc      cpu, memory, load, uptime, network (pid 1 netns), disk io
  /host/sys   <- /sys       temperatures (hwmon)
  /hostfs     <- /          disk usage, os-release
  /var/run/docker.sock      containers + per-container cpu/mem

Routes
  /             private dashboard (dashboard.html)
  /api/full     everything, for the dashboard
  /api/pulse    a small, SAFE subset for the public ilanlab.dev page
                (numbers only: no names, IPs, paths or container list)
  /healthz      liveness

The public tunnel only forwards the exact path /api/pulse to this app,
so nothing else here is reachable from the internet.
"""

import http.client
import math
import http.server
import json
import os
import socket
import ssl
import threading
import time
import urllib.request
from collections import deque
from concurrent.futures import ThreadPoolExecutor

PROC = os.environ.get("HOST_PROC", "/host/proc")
SYS = os.environ.get("HOST_SYS", "/host/sys")
ROOT = os.environ.get("HOST_ROOT", "/hostfs")
DOCKER_SOCK = os.environ.get("DOCKER_SOCK", "/var/run/docker.sock")
PROBE_URL = os.environ.get("PROBE_URL", "https://ilanlab.dev/")
PORT = int(os.environ.get("PORT", "8000"))
HERE = os.path.dirname(os.path.abspath(__file__))

SAMPLE_EVERY = 2.0      # host sample period (s)
DOCKER_EVERY = 5.0      # docker poll period (s)
PROBE_EVERY = 30.0      # public site probe period (s)
HISTORY = 300           # samples kept (300 * 2s = 10 min)

lock = threading.Lock()
state = {"host": {}, "docker": {}, "probe": {}, "static": {}}
history = deque(maxlen=HISTORY)


# ---------------------------------------------------------------- helpers
def read(path, default=""):
    try:
        with open(path) as f:
            return f.read()
    except OSError:
        return default


def num(path):
    try:
        return int(read(path).strip())
    except ValueError:
        return None


# ---------------------------------------------------------------- static info
def static_info():
    osr = {}
    for line in read(f"{ROOT}/etc/os-release").splitlines():
        if "=" in line:
            k, v = line.split("=", 1)
            osr[k] = v.strip('"')
    model = ""
    cores = 0
    for line in read(f"{PROC}/cpuinfo").splitlines():
        if line.startswith("model name") and not model:
            model = line.split(":", 1)[1].strip()
        if line.startswith("processor"):
            cores += 1
    short = model.replace("Intel(R) Core(TM) ", "").replace(" CPU", "").split(" @")[0]
    mem_kb = meminfo().get("MemTotal", 0)
    return {
        "hostname": read(f"{ROOT}/etc/hostname").strip(),
        "kernel": read(f"{PROC}/sys/kernel/osrelease").strip(),
        "os": osr.get("PRETTY_NAME", "Linux"),
        "cpu_model": short or model,
        "cpu_cores": cores,
        "ram_gb": math.ceil(mem_kb / 1024 / 1024),  # 15.5 GiB usable on a 16 GB box
    }


def meminfo():
    out = {}
    for line in read(f"{PROC}/meminfo").splitlines():
        parts = line.split()
        if len(parts) >= 2:
            out[parts[0].rstrip(":")] = int(parts[1])
    return out


# ---------------------------------------------------------------- host sampling
def cpu_times():
    """[(total, idle)] - index 0 = all cpus, then one per core."""
    rows = []
    for line in read(f"{PROC}/stat").splitlines():
        if not line.startswith("cpu"):
            break
        v = list(map(int, line.split()[1:]))
        idle = v[3] + (v[4] if len(v) > 4 else 0)
        rows.append((sum(v[:8]), idle))
    return rows


def net_bytes():
    """Host interfaces only (pid 1's network namespace)."""
    out = {}
    for line in read(f"{PROC}/1/net/dev").splitlines()[2:]:
        name, data = line.split(":", 1)
        name = name.strip()
        if name == "lo" or name.startswith(("veth", "docker", "br-")):
            continue
        f = data.split()
        out[name] = (int(f[0]), int(f[8]))
    return out


def disk_io():
    """Sectors read/written on the physical disks."""
    r = w = 0
    for line in read(f"{PROC}/diskstats").splitlines():
        f = line.split()
        # whole disks only (nvme0n1, sda), not partitions (nvme0n1p2, sda1)
        dev = f[2] if len(f) > 9 else ""
        whole_nvme = dev.startswith("nvme") and "p" not in dev[4:]
        whole_sd = dev.startswith("sd") and not dev[-1].isdigit()
        if whole_nvme or whole_sd:
            r += int(f[5])
            w += int(f[9])
    return r * 512, w * 512


def temps():
    out = {"cpu_package": None, "cores": [], "nvme": None, "board": None}
    base = f"{SYS}/class/hwmon"
    try:
        mons = sorted(os.listdir(base))
    except OSError:
        return out
    for m in mons:
        d = f"{base}/{m}"
        name = read(f"{d}/name").strip()
        files = sorted(x for x in os.listdir(d) if x.startswith("temp") and x.endswith("_input"))
        for fi in files:
            v = num(f"{d}/{fi}")
            if v is None:
                continue
            c = round(v / 1000, 1)
            label = read(f"{d}/{fi.replace('_input', '_label')}").strip()
            if name == "coretemp":
                if label.startswith("Package"):
                    out["cpu_package"] = c
                elif label.startswith("Core"):
                    out["cores"].append(c)
            elif name == "nvme" and (label == "Composite" or out["nvme"] is None):
                out["nvme"] = c
            elif name == "acpitz":
                out["board"] = c
    return out


def host_loop():
    prev_cpu = cpu_times()
    prev_net = net_bytes()
    prev_io = disk_io()
    prev_t = time.time()
    while True:
        time.sleep(SAMPLE_EVERY)
        try:
            now = time.time()
            dt = max(now - prev_t, 0.001)

            cur_cpu = cpu_times()
            usage = []
            for (t1, i1), (t0, i0) in zip(cur_cpu, prev_cpu):
                dtot = t1 - t0
                usage.append(round(100 * (1 - (i1 - i0) / dtot), 1) if dtot > 0 else 0.0)
            cpu_all, cpu_cores = (usage[0], usage[1:]) if usage else (0.0, [])

            cur_net = net_bytes()
            nets = {}
            for k, (rx, tx) in cur_net.items():
                if k in prev_net:
                    nets[k] = {
                        "rx_bps": max(0, (rx - prev_net[k][0]) / dt),
                        "tx_bps": max(0, (tx - prev_net[k][1]) / dt),
                        "rx_total": rx,
                        "tx_total": tx,
                    }

            cur_io = disk_io()
            io = {
                "read_bps": max(0, (cur_io[0] - prev_io[0]) / dt),
                "write_bps": max(0, (cur_io[1] - prev_io[1]) / dt),
            }

            mi = meminfo()
            total = mi.get("MemTotal", 1)
            avail = mi.get("MemAvailable", 0)
            swap_t = mi.get("SwapTotal", 0)
            swap_u = swap_t - mi.get("SwapFree", 0)

            st = os.statvfs(ROOT)
            d_total = st.f_blocks * st.f_frsize
            d_free = st.f_bavail * st.f_frsize

            load = read(f"{PROC}/loadavg").split()
            up = float(read(f"{PROC}/uptime", "0").split()[0])
            tp = temps()

            host = {
                "cpu_pct": cpu_all,
                "cpu_cores_pct": cpu_cores,
                "load": [float(x) for x in load[:3]] if len(load) >= 3 else [0, 0, 0],
                "procs": load[3] if len(load) > 3 else "",
                "mem": {"total": total * 1024, "used": (total - avail) * 1024,
                        "pct": round(100 * (total - avail) / total, 1)},
                "swap": {"total": swap_t * 1024, "used": swap_u * 1024},
                "disk": {"total": d_total, "used": d_total - d_free,
                         "pct": round(100 * (d_total - d_free) / d_total, 1) if d_total else 0},
                "io": io,
                "net": nets,
                "temps": tp,
                "uptime_s": int(up),
                "ts": now,
            }
            lan = nets.get("eno1", {})
            with lock:
                state["host"] = host
                history.append({
                    "t": round(now),
                    "cpu": cpu_all,
                    "mem": host["mem"]["pct"],
                    "temp": tp["cpu_package"],
                    "nvme": tp["nvme"],
                    "rx": round(lan.get("rx_bps", 0)),
                    "tx": round(lan.get("tx_bps", 0)),
                })
            prev_cpu, prev_net, prev_io, prev_t = cur_cpu, cur_net, cur_io, now
        except Exception as e:  # never let the sampler die
            print("host_loop error:", repr(e), flush=True)


# ---------------------------------------------------------------- docker
class UnixHTTPConnection(http.client.HTTPConnection):
    def __init__(self, path, timeout=10):
        super().__init__("localhost", timeout=timeout)
        self._path = path

    def connect(self):
        s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        s.settimeout(self.timeout)
        s.connect(self._path)
        self.sock = s


def docker_get(path):
    c = UnixHTTPConnection(DOCKER_SOCK)
    try:
        c.request("GET", path)
        r = c.getresponse()
        body = r.read()
        if r.status != 200:
            raise RuntimeError(f"docker {path}: {r.status}")
        return json.loads(body)
    finally:
        c.close()


def friendly(c):
    lab = c.get("Labels") or {}
    # Coolify apps carry their resource name; everything else is clearest
    # by container name (coolify-db, coolify-proxy, ...), not compose service.
    return lab.get("coolify.resourceName") or (c.get("Names") or ["?"])[0].lstrip("/")


def group_of(c):
    lab = c.get("Labels") or {}
    n = (c.get("Names") or [""])[0].lstrip("/")
    if lab.get("coolify.applicationUuid") or lab.get("coolify.serviceId"):
        return "app"
    if n.startswith("coolify") or lab.get("coolify.proxy"):
        return "platform"
    return "other"


def docker_loop():
    prev = {}  # id -> (container_total_usage, system_usage)
    pool = ThreadPoolExecutor(max_workers=6)
    while True:
        try:
            info = docker_get("/info")
            lst = docker_get("/containers/json?all=1")

            def stats(cid):
                try:
                    return cid, docker_get(f"/containers/{cid}/stats?stream=false&one-shot=true")
                except Exception:
                    return cid, None

            running = [c["Id"] for c in lst if c.get("State") == "running"]
            st = dict(pool.map(stats, running))
            rows = []
            for c in lst:
                cid = c["Id"]
                s = st.get(cid)
                cpu = mem = mem_lim = None
                if s:
                    cu = s.get("cpu_stats", {}).get("cpu_usage", {}).get("total_usage", 0)
                    su = s.get("cpu_stats", {}).get("system_cpu_usage", 0)
                    ncpu = s.get("cpu_stats", {}).get("online_cpus") or 1
                    if cid in prev and su > prev[cid][1]:
                        cpu = round(100 * ncpu * (cu - prev[cid][0]) / (su - prev[cid][1]), 1)
                    prev[cid] = (cu, su)
                    ms = s.get("memory_stats", {})
                    inactive = (ms.get("stats") or {}).get("inactive_file", 0)
                    if ms.get("usage") is not None:
                        mem = max(0, ms["usage"] - inactive)
                        mem_lim = ms.get("limit")
                rows.append({
                    "name": friendly(c),
                    "group": group_of(c),
                    "image": (c.get("Image") or "").split("@")[0],
                    "state": c.get("State"),
                    "status": c.get("Status"),
                    "created": c.get("Created"),
                    "cpu_pct": cpu,
                    "mem": mem,
                    "mem_limit": mem_lim,
                })
            order = {"app": 0, "platform": 1, "other": 2}
            rows.sort(key=lambda r: (r["state"] != "running", order[r["group"]], r["name"]))
            with lock:
                state["docker"] = {
                    "version": info.get("ServerVersion"),
                    "running": info.get("ContainersRunning"),
                    "total": info.get("Containers"),
                    "images": info.get("Images"),
                    "containers": rows,
                    "ts": time.time(),
                }
        except Exception as e:
            with lock:
                state["docker"] = {"error": str(e), "ts": time.time()}
        time.sleep(DOCKER_EVERY)


# ---------------------------------------------------------------- public probe
def probe_loop():
    ctx = ssl.create_default_context()
    while True:
        t0 = time.time()
        server = ""
        try:
            req = urllib.request.Request(PROBE_URL, headers={"User-Agent": "weblab-pulse/1"})
            with urllib.request.urlopen(req, timeout=10, context=ctx) as r:
                r.read(1)
                code = r.status
                server = r.headers.get("server", "")
        except Exception as e:
            code = getattr(e, "code", 0) or 0
            server = (getattr(e, "headers", None) or {}).get("server", "") if hasattr(e, "headers") else ""
        # Our tunnel always answers as "cloudflare". Anything else (e.g. Hostinger's
        # "hcdn" parking page, seen 4.12) means the domain is not reaching this box.
        with lock:
            state["probe"] = {"url": PROBE_URL, "status": code, "server": server,
                              "via_tunnel": server.lower() == "cloudflare",
                              "ms": round((time.time() - t0) * 1000), "ts": time.time()}
        time.sleep(PROBE_EVERY)


# ---------------------------------------------------------------- views
def full_view():
    with lock:
        return {
            "static": state["static"],
            "host": state["host"],
            "docker": state["docker"],
            "probe": state["probe"],
            "history": list(history),
        }


def public_view():
    """Numbers only. Safe to show to the whole internet."""
    with lock:
        h = state["host"]
        d = state["docker"]
        s = state["static"]
        hist = list(history)[-90:]
    if not h:
        return {"ok": False}
    return {
        "ok": True,
        "os": s.get("os"),
        "cpu": f'{s.get("cpu_model")} · {s.get("cpu_cores")} threads',
        "ram_gb": s.get("ram_gb"),
        "uptime_s": h.get("uptime_s"),
        "cpu_pct": h.get("cpu_pct"),
        "load1": (h.get("load") or [0])[0],
        "mem_pct": h.get("mem", {}).get("pct"),
        "disk_pct": h.get("disk", {}).get("pct"),
        "cpu_temp_c": h.get("temps", {}).get("cpu_package"),
        "containers_running": d.get("running"),
        "spark": {
            "cpu": [p["cpu"] for p in hist],
            "temp": [p["temp"] for p in hist],
        },
        "ts": round(h.get("ts", 0)),
    }


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "weblab-pulse"
    sys_version = ""

    def log_message(self, *a):  # quiet
        pass

    def send_json(self, obj, public=False):
        body = json.dumps(obj, separators=(",", ":")).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        if public:
            self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/api/pulse":
            return self.send_json(public_view(), public=True)
        if path == "/api/full":
            return self.send_json(full_view())
        if path == "/healthz":
            return self.send_json({"ok": True})
        files = {"/": ("dashboard.html", "text/html; charset=utf-8"),
                 "/index.html": ("dashboard.html", "text/html; charset=utf-8"),
                 "/tokens.css": ("tokens.css", "text/css; charset=utf-8")}
        if path in files:
            fname, ctype = files[path]
            body = read(os.path.join(HERE, fname)).encode()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            return self.wfile.write(body)
        self.send_response(404)
        self.send_header("Content-Length", "0")
        self.end_headers()


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True

    def server_bind(self):
        # Skip HTTPServer.server_bind's socket.getfqdn(): it can hang for
        # seconds on reverse DNS. Bind the socket directly.
        import socketserver
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = "weblab-pulse", self.server_address[1]


def main():
    state["static"] = static_info()
    for fn in (host_loop, docker_loop, probe_loop):
        threading.Thread(target=fn, daemon=True).start()
    print(f"weblab-pulse on :{PORT}", flush=True)
    Server(("0.0.0.0", PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
