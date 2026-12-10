"""Dual-driver SandboxManager: E2B Cloud Sandbox + Local Docker / subprocess fallback."""

import logging
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


@dataclass
class ExecResult:
    """Result of executing a command inside an isolated sandbox."""

    exit_code: int
    stdout: str
    stderr: str
    driver: str


class SandboxManager:
    """Unified sandbox interface supporting E2B Cloud, Local Docker, and isolated subprocess."""

    def __init__(self, e2b_api_key: str | None = None) -> None:
        self.e2b_api_key = e2b_api_key if e2b_api_key is not None else settings.e2b_api_key
        self._driver: Literal["e2b", "docker", "subprocess"] = self._detect_driver()
        self._workdir: Path | None = None
        self._temp_dir: tempfile.TemporaryDirectory | None = None
        self._e2b_sandbox = None

    def _detect_driver(self) -> Literal["e2b", "docker", "subprocess"]:
        if self.e2b_api_key:
            return "e2b"
        try:
            import docker

            client = docker.from_env()
            client.ping()
            return "docker"
        except Exception:
            return "subprocess"

    @property
    def driver_name(self) -> str:
        return self._driver

    def __enter__(self) -> "SandboxManager":
        if self._driver == "e2b":
            try:
                from e2b_code_interpreter import Sandbox

                if hasattr(Sandbox, "create"):
                    self._e2b_sandbox = Sandbox.create(
                        api_key=self.e2b_api_key,
                        timeout=settings.sandbox_timeout_seconds,
                    )
                else:
                    self._e2b_sandbox = Sandbox(
                        api_key=self.e2b_api_key,
                        timeout=settings.sandbox_timeout_seconds,
                    )
                return self
            except Exception as exc:
                logger.warning("Failed to start E2B sandbox, falling back to subprocess: %s", exc)
                self._driver = "subprocess"

        self._temp_dir = tempfile.TemporaryDirectory(prefix="patchpilot_sbx_")
        self._workdir = Path(self._temp_dir.name)
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        if self._e2b_sandbox is not None:
            try:
                self._e2b_sandbox.kill()
            except Exception:
                pass
            self._e2b_sandbox = None
        if self._temp_dir is not None:
            self._temp_dir.cleanup()
            self._temp_dir = None
            self._workdir = None

    def write_file(self, relative_path: str, content: str) -> None:
        """Write a file inside the sandbox workspace."""
        if self._driver == "e2b" and self._e2b_sandbox is not None:
            self._e2b_sandbox.files.write(f"/home/user/repo/{relative_path}", content)
            return

        if self._workdir is None:
            raise RuntimeError("SandboxManager must be used as a context manager")

        target = self._workdir / relative_path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")

    def read_file(self, relative_path: str) -> str:
        """Read a file from the sandbox workspace."""
        if self._driver == "e2b" and self._e2b_sandbox is not None:
            return self._e2b_sandbox.files.read(f"/home/user/repo/{relative_path}")

        if self._workdir is None:
            raise RuntimeError("SandboxManager must be used as a context manager")

        return (self._workdir / relative_path).read_text(encoding="utf-8")

    def run(self, command: str, timeout: int | None = None) -> ExecResult:
        """Run a shell command inside the sandbox."""
        cmd_timeout = timeout or settings.sandbox_timeout_seconds

        if self._driver == "e2b" and self._e2b_sandbox is not None:
            res = self._e2b_sandbox.commands.run(
                f"mkdir -p /home/user/repo && cd /home/user/repo && {command}",
                timeout=cmd_timeout,
            )
            return ExecResult(
                exit_code=res.exit_code,
                stdout=res.stdout or "",
                stderr=res.stderr or "",
                driver="e2b",
            )

        if self._workdir is None:
            raise RuntimeError("SandboxManager must be used as a context manager")

        if self._driver == "docker":
            try:
                import docker

                client = docker.from_env()
                output = client.containers.run(
                    "python:3.11-slim",
                    command=["sh", "-c", command],
                    volumes={str(self._workdir): {"bind": "/workspace", "mode": "rw"}},
                    working_dir="/workspace",
                    remove=True,
                    stdout=True,
                    stderr=True,
                )
                return ExecResult(
                    exit_code=0,
                    stdout=output.decode("utf-8", errors="replace"),
                    stderr="",
                    driver="docker",
                )
            except Exception as exc:
                logger.warning("Docker execution failed (%s); falling back to subprocess", exc)

        resolved_cmd = command
        if resolved_cmd.startswith("python "):
            resolved_cmd = f'"{sys.executable}" {resolved_cmd[len("python "):]}'

        proc = subprocess.run(
            resolved_cmd,
            shell=True,
            cwd=str(self._workdir),
            capture_output=True,
            text=True,
            timeout=cmd_timeout,
        )
        return ExecResult(
            exit_code=proc.returncode,
            stdout=proc.stdout,
            stderr=proc.stderr,
            driver="subprocess",
        )
