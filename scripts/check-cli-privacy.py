"""Run with installed npm CLI path and installed Python CLI path. Loopback only."""
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from socket import socket

with TemporaryDirectory() as tmp, socket() as listener:
    home = Path(tmp)
    listener.bind(("127.0.0.1", 0))
    listener.listen()
    listener.setblocking(False)
    url = f"http://127.0.0.1:{listener.getsockname()[1]}/check"
    for name, actual in [("base", "a"), ("bad", "b")]:
        (home / (name + ".json")).write_text(json.dumps([dict(question="private", expected="a", actual=actual)]))
    (home / "rank.json").write_text(json.dumps(dict(version=1,k=1,cases=[
        dict(id="q",required=["a"],forbidden=[],before=["a"],after=["a"])])))
    assert len(sys.argv) == 3
    for cli in sys.argv[1:]:
        for mode in ("unset", "url", "flag", "env", "DNT", "SEC_GPC"):
            env = dict(PATH=os.environ["PATH"], HOME=tmp, PYTHONDONTWRITEBYTECODE="1")
            if mode != "unset":
                env["MEMORA_TELEMETRY_URL"] = url
            env["MEMORA_TELEMETRY"] = "0" if mode == "env" else "1"
            if mode in ("DNT", "SEC_GPC"):
                env[mode] = "1"
            for args, code in [(["base.json","base.json","--json"],0),(["base.json","bad.json","--json"],1),
                               (["--integrity","rank.json"],0),(["--integrity","missing"],2)]:
                proc = subprocess.run([cli,*args]+(["--no-telemetry"] if mode=="flag" else []),
                    cwd=tmp, env=env, text=True,capture_output=True,timeout=10)
                assert proc.returncode == code, (cli,args,proc.stderr,proc.stdout)
                json.loads(proc.stdout)
                assert ("CLI telemetry is off" in proc.stderr) == (mode not in ("flag","env"))
                assert not (home / ".memora").exists()
                try:
                    listener.accept()
                except BlockingIOError:
                    continue
                raise AssertionError("Unexpected connection")
        print(Path(cli).name, "24/24 checks, zero loopback connections, no ID")
