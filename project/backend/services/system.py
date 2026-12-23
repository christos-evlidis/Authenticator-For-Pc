import logging
import os
import threading
import time

from config import DB_PATH
from utils.db import get_connection

_sampler_started = False
_prev_net_bytes = None


def _read_network_delta_mb():
    global _prev_net_bytes
    try:
        rx_total = 0
        tx_total = 0
        with open("/proc/net/dev", "r", encoding="utf-8") as f:
            for line in f.readlines()[2:]:
                if ":" not in line:
                    continue
                iface, rest = line.split(":", 1)
                if iface.strip() == "lo":
                    continue
                cols = rest.split()
                if len(cols) >= 9:
                    rx_total += int(cols[0])
                    tx_total += int(cols[8])
        if _prev_net_bytes is None:
            _prev_net_bytes = (rx_total, tx_total)
            return 0.0, 0.0
        prx, ptx = _prev_net_bytes
        _prev_net_bytes = (rx_total, tx_total)
        rx_mb = round(max(0, rx_total - prx) / (1024.0 * 1024.0), 3)
        tx_mb = round(max(0, tx_total - ptx) / (1024.0 * 1024.0), 3)
        return rx_mb, tx_mb
    except Exception:
        return 0.0, 0.0


def _read_cpu_pct():
    try:
        def _snap():
            with open("/proc/stat", "r", encoding="utf-8") as f:
                parts = f.readline().split()[1:]
            vals = [int(x) for x in parts]
            idle = vals[3] + (vals[4] if len(vals) > 4 else 0)
            total = sum(vals)
            return idle, total

        idle1, total1 = _snap()
        time.sleep(0.15)
        idle2, total2 = _snap()
        dt = total2 - total1
        if dt <= 0:
            return 0.0
        return round(max(0.0, min(100.0, (1.0 - (idle2 - idle1) / dt) * 100.0)), 1)
    except Exception:
        return 0.0


def _read_ram():
    try:
        info = {}
        with open("/proc/meminfo", "r", encoding="utf-8") as f:
            for line in f:
                parts = line.split()
                if len(parts) >= 2:
                    info[parts[0].rstrip(":")] = int(parts[1])
        total_kb = info.get("MemTotal", 0)
        avail_kb = info.get("MemAvailable", info.get("MemFree", 0))
        if total_kb <= 0:
            return 0.0, 0.0
        used_kb = max(0, total_kb - avail_kb)
        pct = round((used_kb / total_kb) * 100.0, 1)
        used_mb = round(used_kb / 1024.0, 1)
        return pct, used_mb
    except Exception:
        return 0.0, 0.0


def _read_disk_and_db():
    disk_pct = 0.0
    try:
        st = os.statvfs("/")
        total = st.f_blocks * st.f_frsize
        avail = st.f_bavail * st.f_frsize
        if total > 0:
            disk_pct = round(((total - avail) / total) * 100.0, 1)
    except Exception:
        pass

    db_mb = 0.0
    try:
        if os.path.exists(DB_PATH):
            db_mb = round(os.path.getsize(DB_PATH) / (1024.0 * 1024.0), 2)
    except Exception:
        pass
    return disk_pct, db_mb


def record_system_snapshot():
    now_ts = int(time.time())
    conn = None
    try:
        conn = get_connection()
        last = conn.execute("SELECT MAX(created_at) FROM system_metrics").fetchone()[0]
        if last and (now_ts - int(last)) < 50:
            return
        cpu_pct = _read_cpu_pct()
        ram_pct, ram_used_mb = _read_ram()
        disk_pct, db_size_mb = _read_disk_and_db()
        net_rx_mb, net_tx_mb = _read_network_delta_mb()
        conn.execute(
            """
            INSERT INTO system_metrics (cpu_pct, ram_pct, ram_used_mb, disk_pct, db_size_mb, net_rx_mb, net_tx_mb, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (cpu_pct, ram_pct, ram_used_mb, disk_pct, db_size_mb, net_rx_mb, net_tx_mb, now_ts),
        )
        # Keep last 90 days of 1-minute samples
        cutoff = now_ts - 90 * 86400
        conn.execute("DELETE FROM system_metrics WHERE created_at < ?", (cutoff,))
        conn.commit()
    except Exception:
        if conn is not None:
            try:
                conn.rollback()
            except Exception:
                pass
        logging.exception("[system_metrics] Error:")
    finally:
        if conn is not None:
            conn.close()


def _sampler_loop():
    while True:
        record_system_snapshot()
        time.sleep(60)


def start_system_sampler():
    global _sampler_started
    if _sampler_started:
        return
    _sampler_started = True
    t = threading.Thread(target=_sampler_loop, name="system-metrics-sampler", daemon=True)
    t.start()
