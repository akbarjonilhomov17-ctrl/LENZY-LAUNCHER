import argparse
import hashlib
import json
import os
import subprocess
import sys
import urllib.request
from pathlib import Path

try:
    import minecraft_launcher_lib as mclib
except ImportError:
    print("minecraft-launcher-lib topilmadi. O'rnatilmoqda...", flush=True)
    subprocess.check_call([sys.executable, "-m", "pip", "install", "minecraft-launcher-lib"])
    import minecraft_launcher_lib as mclib


def default_mc_dir() -> str:
    if sys.platform == "win32":
        base = os.environ.get("APPDATA") or os.path.join(os.path.expanduser("~"), "AppData", "Roaming")
        return os.path.join(base, ".lenzymc")
    if sys.platform == "darwin":
        return os.path.join(os.path.expanduser("~"), "Library", "Application Support", "lenzymc")
    return os.path.join(os.path.expanduser("~"), ".lenzymc")


def parse_version_and_loader(version_id: str):
    for loader in ("Fabric", "Forge", "NeoForge", "OptiFine", "Quilt", "Vanilla"):
        suffix = f"-{loader}"
        if version_id.endswith(suffix):
            return version_id[: -len(suffix)], loader
    return version_id, "Vanilla"


def resolve_mojang_version(base_ver: str) -> str:
    versions = mclib.utils.get_version_list()
    exact = next((v["id"] for v in versions if v["id"] == base_ver), None)
    if exact:
        return exact
    prefix = ".".join(base_ver.split(".")[:2])
    by_prefix = next((v["id"] for v in versions if v.get("type") == "release" and v["id"].startswith(prefix)), None)
    if by_prefix:
        return by_prefix
    latest = mclib.utils.get_latest_version()
    return latest.get("release") or versions[0]["id"]


def offline_uuid(username: str) -> str:
    digest = hashlib.md5(f"OfflinePlayer:{username}".encode("utf-8")).hexdigest()
    return f"{digest[:8]}-{digest[8:12]}-{digest[12:16]}-{digest[16:20]}-{digest[20:32]}"


def download_mods(mc_dir: str, mods_json_path: str, report):
    if not mods_json_path or not os.path.exists(mods_json_path):
        return
    try:
        with open(mods_json_path, "r", encoding="utf-8") as f:
            items = json.load(f)
    except Exception:
        return

    for idx, item in enumerate(items or []):
        url = str(item.get("url") or "")
        filename = str(item.get("filename") or "").strip()
        folder = str(item.get("folder") or "mods")
        if folder not in ("mods", "shaderpacks", "resourcepacks", "datapacks"):
            folder = "mods"
        if not url.startswith("https://") or not filename:
            continue
        safe_name = "".join(c if c.isalnum() or c in "._-" else "_" for c in filename)
        dest_dir = os.path.join(mc_dir, folder)
        os.makedirs(dest_dir, exist_ok=True)
        dest_path = os.path.join(dest_dir, safe_name)
        if not os.path.exists(dest_path):
            report(78, f"Mod yuklanmoqda ({idx + 1}/{len(items)})", safe_name)
            req = urllib.request.Request(url, headers={"User-Agent": "LenzyLauncher/2.5.3"})
            with urllib.request.urlopen(req, timeout=45) as resp, open(dest_path, "wb") as out:
                out.write(resp.read())


def main():
    parser = argparse.ArgumentParser(description="LenzyLauncher Real Minecraft Runner (minecraft-launcher-lib)")
    parser.add_argument("--version", default="1.21.11-Fabric")
    parser.add_argument("--username", default="LenzyPlayer")
    parser.add_argument("--ram", type=int, default=4096)
    parser.add_argument("--server", default="")
    parser.add_argument("--mc-dir", default=default_mc_dir())
    parser.add_argument("--mods-json", default="")
    parser.add_argument("--json-progress", action="store_true")
    parser.add_argument("--wait", action="store_true")
    args = parser.parse_args()

    mc_dir = args.mc_dir
    os.makedirs(mc_dir, exist_ok=True)

    state = {"max": 100, "stage": "Tayyorlanmoqda..."}

    def emit(percent: int, stage: str, detail: str = ""):
        if args.json_progress:
            print(json.dumps({"percent": int(percent), "stage": stage, "detail": detail}), flush=True)
        else:
            print(f"[{int(percent):3d}%] {stage} {f'- {detail}' if detail else ''}", flush=True)

    def set_status(status: str):
        state["stage"] = status[:80]

    def set_progress(value: int):
        total = max(1, state["max"])
        pct = 12 + int((min(value, total) / total) * 65)
        emit(pct, state["stage"], f"{value}/{total}")

    def set_max(new_max: int):
        state["max"] = max(1, int(new_max))

    callback = {
        "setStatus": set_status,
        "setProgress": set_progress,
        "setMax": set_max,
    }

    base_ver, loader = parse_version_and_loader(args.version)
    emit(5, "Mojang versiyalari tekshirilmoqda...", f"{base_ver} ({loader})")
    mc_ver = resolve_mojang_version(base_ver)
    launch_id = mc_ver

    emit(10, f"Minecraft {mc_ver} fayllari yuklanmoqda...", "Mojang rasmiy serveri")
    mclib.install.install_minecraft_version(mc_ver, mc_dir, callback=callback)

    if loader == "Fabric":
        try:
            emit(76, f"Fabric {mc_ver} o'rnatilmoqda...", "meta.fabricmc.net")
            mclib.fabric.install_fabric(mc_ver, mc_dir, callback=callback)
            installed = mclib.utils.get_installed_versions(mc_dir)
            fab_ver = next((v["id"] for v in installed if "fabric" in v["id"].lower() and mc_ver in v["id"]), None)
            if fab_ver:
                launch_id = fab_ver
        except Exception as exc:
            emit(77, "Fabric ogohlantirish — Vanilla bilan davom etiladi", str(exc))
    elif loader == "Quilt":
        try:
            emit(76, f"Quilt {mc_ver} o'rnatilmoqda...", "meta.quiltmc.org")
            mclib.quilt.install_quilt(mc_ver, mc_dir, callback=callback)
            installed = mclib.utils.get_installed_versions(mc_dir)
            q_ver = next((v["id"] for v in installed if "quilt" in v["id"].lower() and mc_ver in v["id"]), None)
            if q_ver:
                launch_id = q_ver
        except Exception as exc:
            emit(77, "Quilt ogohlantirish — Vanilla bilan davom etiladi", str(exc))
    elif loader == "Forge":
        try:
            emit(76, f"Forge {mc_ver} tekshirilmoqda...", "files.minecraftforge.net")
            forge_ver = mclib.forge.find_forge_version(mc_ver)
            if forge_ver and mclib.forge.supports_forge(forge_ver):
                mclib.forge.install_forge_version(forge_ver, mc_dir, callback=callback)
                installed = mclib.utils.get_installed_versions(mc_dir)
                fg = next((v["id"] for v in installed if "forge" in v["id"].lower() and mc_ver in v["id"]), None)
                if fg:
                    launch_id = fg
        except Exception as exc:
            emit(77, "Forge ogohlantirish — Vanilla bilan davom etiladi", str(exc))

    download_mods(mc_dir, args.mods_json, emit)

    safe_user = "".join(c for c in args.username if c.isalnum() or c == "_")[:16] or "LenzyPlayer"
    ram_mb = max(1024, min(16384, int(args.ram)))
    options = {
        "username": safe_user,
        "uuid": offline_uuid(safe_user),
        "token": "0",
        "jvmArguments": [f"-Xmx{ram_mb}M", f"-Xms{min(ram_mb, 1024)}M"],
        "launcherName": "LenzyLauncher",
        "launcherVersion": "2.5.3",
    }
    if args.server:
        options["server"] = args.server

    emit(94, f"Haqiqiy Minecraft {launch_id} ishga tushirilmoqda...", f"O'yinchi: {safe_user}")
    command = mclib.command.get_minecraft_command(launch_id, mc_dir, options)

    creationflags = 0
    if sys.platform == "win32" and not args.wait:
        creationflags = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)

    proc = subprocess.Popen(command, cwd=mc_dir, creationflags=creationflags)
    if args.json_progress:
        print(
            json.dumps(
                {
                    "percent": 100,
                    "stage": f"Minecraft {launch_id} ishga tushdi!",
                    "detail": f"PID {proc.pid}",
                    "done": True,
                    "pid": proc.pid,
                    "mcVersion": launch_id,
                    "loader": loader,
                    "mcDir": mc_dir,
                }
            ),
            flush=True,
        )
    else:
        print(f"TAYYOR! Minecraft {launch_id} ishga tushdi (PID: {proc.pid})", flush=True)

    if args.wait:
        proc.wait()


if __name__ == "__main__":
    main()
