"""Sandbox runner for repo setup, test execution, and git diff extraction."""

from app.sandbox.manager import ExecResult, SandboxManager


class SandboxRunner:
    """High-level operations executed inside SandboxManager."""

    def __init__(self, sandbox: SandboxManager) -> None:
        self.sandbox = sandbox

    def init_repo_from_files(self, files: dict[str, str]) -> None:
        """Initialize a local git repository in the sandbox with baseline files."""
        for path, content in files.items():
            self.sandbox.write_file(path, content)

        self.sandbox.run(
            'git init && git config user.email "patchpilot@local" && '
            'git config user.name "PatchPilot" && git add . && git commit -m "baseline"'
        )

    def clone_repo(self, repo_url: str) -> ExecResult:
        """Clone a remote repository into the sandbox."""
        return self.sandbox.run(f"git clone --depth 1 {repo_url} .")

    def apply_files(self, files: dict[str, str]) -> None:
        """Write modified or new test/source files into the sandbox."""
        for path, content in files.items():
            self.sandbox.write_file(path, content)

    def run_tests(self, test_cmd: str = "pytest -v") -> ExecResult:
        """Execute the test suite inside the sandbox."""
        return self.sandbox.run(test_cmd)

    def extract_git_diff(self) -> str:
        """Extract unified git diff for all modified/untracked changes (excluding Python caches)."""
        self.sandbox.run("git add -N .")
        res = self.sandbox.run('git diff -- . ":(exclude)*__pycache__*" ":(exclude)*.pyc" ":(exclude)*.pytest_cache*"')
        return res.stdout.strip()
