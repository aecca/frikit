from __future__ import annotations

import itertools
import json
import os
import queue
import shlex
import shutil
import subprocess
import threading
from collections import deque
from pathlib import Path
from typing import Any, Callable, Dict, Iterable, List, Optional, Sequence, Union

__all__ = ["Frikit", "FrikitError", "PROTOCOL_VERSION", "__version__"]

__version__ = "0.1.0"

PROTOCOL_VERSION = "2026-07-28"

_VERSION_KEY = "io.modelcontextprotocol/protocolVersion"
_CAPABILITIES_KEY = "io.modelcontextprotocol/clientCapabilities"
_CLIENT_KEY = "io.modelcontextprotocol/clientInfo"
_SERVER_KEY = "io.modelcontextprotocol/serverInfo"
_ERROR_KEY = "app.frikit/error"
_CLIENT_INFO = {"name": "frikit-python", "version": __version__}
_BUILT_CLI = Path(__file__).resolve().parents[2] / "dist" / "cli.js"

Progress = Callable[[float, Optional[str]], None]
PathLike = Union[str, "os.PathLike[str]"]


class FrikitError(Exception):
    def __init__(self, code: str, message: str, details: Optional[Dict[str, Any]] = None):
        super().__init__(f"{code}: {message}")
        self.code = code
        self.message = message
        self.details = details or {}


def _default_command() -> List[str]:
    configured = os.environ.get("FRIKIT_MCP_COMMAND")
    if configured:
        return shlex.split(configured)
    node = os.environ.get("FRIKIT_NODE") or shutil.which("node")
    if not node:
        raise FrikitError("unavailable", "frikit needs Node.js 22 or newer. Install it, or set FRIKIT_NODE to its path.")
    if _BUILT_CLI.is_file():
        return [node, str(_BUILT_CLI)]
    installed = shutil.which("frikit-mcp")
    if installed:
        return [installed]
    npx = shutil.which("npx")
    if npx:
        return [npx, "--yes", f"frikit@{__version__}"]
    raise FrikitError(
        "unavailable",
        "There is no frikit MCP server here. Install it with npm install -g frikit, or set FRIKIT_MCP_COMMAND.",
    )


def _protocol_error(error: Dict[str, Any]) -> FrikitError:
    data = error.get("data")
    if isinstance(data, dict) and isinstance(data.get("code"), str) and isinstance(data.get("message"), str):
        details = {key: value for key, value in data.items() if key not in ("code", "message")}
        return FrikitError(data["code"], data["message"], details)
    details = {"rpcCode": error.get("code")}
    if data is not None:
        details["data"] = data
    return FrikitError("failed", str(error.get("message", "The frikit server answered with an error.")), details)


class _Call:
    def __init__(self, on_progress: Optional[Progress]):
        self.replies: "queue.Queue[Optional[Dict[str, Any]]]" = queue.Queue(maxsize=1)
        self.on_progress = on_progress


class Frikit:
    def __init__(
        self,
        allow: Iterable[PathLike] = (),
        out: Optional[PathLike] = None,
        timeout: Optional[float] = None,
        command: Optional[Sequence[str]] = None,
        cwd: Optional[PathLike] = None,
    ):
        args = list(command) if command else _default_command()
        for folder in allow:
            args += ["--allow", os.fspath(folder)]
        if out is not None:
            args += ["--out", os.fspath(out)]
        if timeout is not None:
            args += ["--timeout", str(timeout)]
        try:
            self._process = subprocess.Popen(
                args,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                cwd=None if cwd is None else os.fspath(cwd),
            )
        except OSError as error:
            raise FrikitError("unavailable", f"The frikit server could not start: {error}") from error
        self._ids = itertools.count(1)
        self._calls: Dict[int, _Call] = {}
        self._write_lock = threading.Lock()
        self._log: "deque[str]" = deque(maxlen=40)
        self._tools: Optional[List[Dict[str, Any]]] = None
        self._closed = False
        self._ended = threading.Event()
        self._log_reader = threading.Thread(target=self._read_log, name="frikit-stderr", daemon=True)
        self._log_reader.start()
        threading.Thread(target=self._read, name="frikit-stdout", daemon=True).start()
        try:
            found = self._request("server/discover", timeout=30)
        except BaseException:
            self.close()
            raise
        if PROTOCOL_VERSION not in found.get("supportedVersions", []):
            self.close()
            raise FrikitError("unavailable", f"The frikit server doesn't speak MCP {PROTOCOL_VERSION}.", {"supported": found.get("supportedVersions")})
        self.server: Dict[str, Any] = found.get("_meta", {}).get(_SERVER_KEY, {})
        self.instructions: str = found.get("instructions", "")

    def __enter__(self) -> "Frikit":
        return self

    def __exit__(self, *_exc: object) -> None:
        self.close()

    def tools(self) -> List[Dict[str, Any]]:
        if self._tools is None:
            self._tools = self._request("tools/list", timeout=30)["tools"]
        return self._tools

    def run(
        self,
        name: str,
        arguments: Optional[Dict[str, Any]] = None,
        timeout: Optional[float] = None,
        on_progress: Optional[Progress] = None,
    ) -> Dict[str, Any]:
        result = self._request("tools/call", {"name": name, "arguments": arguments or {}}, timeout, on_progress)
        if result.get("isError"):
            failure = result.get("_meta", {}).get(_ERROR_KEY)
            if isinstance(failure, dict) and isinstance(failure.get("code"), str):
                details = {key: value for key, value in failure.items() if key not in ("code", "message")}
                raise FrikitError(failure["code"], str(failure.get("message", "")), details)
            text = " ".join(block.get("text", "") for block in result.get("content", []) if block.get("type") == "text")
            raise FrikitError("failed", text or f"{name} failed.")
        structured = result.get("structuredContent")
        if not isinstance(structured, dict):
            raise FrikitError("failed", f"{name} returned no structured result.")
        return structured

    def close(self, wait: float = 5.0) -> Optional[int]:
        if self._closed:
            return self._process.returncode
        self._closed = True
        try:
            if self._process.stdin:
                self._process.stdin.close()
        except OSError:
            pass
        try:
            return self._process.wait(timeout=wait)
        except subprocess.TimeoutExpired:
            self._process.terminate()
        try:
            return self._process.wait(timeout=wait)
        except subprocess.TimeoutExpired:
            self._process.kill()
            return self._process.wait()

    def _meta(self) -> Dict[str, Any]:
        return {_VERSION_KEY: PROTOCOL_VERSION, _CAPABILITIES_KEY: {}, _CLIENT_KEY: _CLIENT_INFO}

    def _send(self, message: Dict[str, Any]) -> None:
        line = (json.dumps({"jsonrpc": "2.0", **message}, ensure_ascii=False) + "\n").encode("utf-8")
        with self._write_lock:
            if self._closed or not self._process.stdin:
                raise FrikitError("unavailable", "This frikit client is closed.")
            try:
                self._process.stdin.write(line)
                self._process.stdin.flush()
            except (BrokenPipeError, ValueError, OSError) as error:
                raise self._stopped() from error

    def _request(
        self,
        method: str,
        params: Optional[Dict[str, Any]] = None,
        timeout: Optional[float] = None,
        on_progress: Optional[Progress] = None,
    ) -> Dict[str, Any]:
        request_id = next(self._ids)
        meta = self._meta()
        if on_progress is not None:
            meta["progressToken"] = request_id
        call = _Call(on_progress)
        self._calls[request_id] = call
        try:
            if self._ended.is_set():
                raise self._stopped()
            self._send({"id": request_id, "method": method, "params": {**(params or {}), "_meta": meta}})
            try:
                reply = call.replies.get(timeout=timeout)
            except queue.Empty:
                self._cancel(request_id, "timeout")
                raise FrikitError("timeout", f"{method} took longer than {timeout} s and was cancelled.", {"timeoutMs": int((timeout or 0) * 1000)}) from None
            except BaseException:
                self._cancel(request_id, "interrupted")
                raise
        finally:
            self._calls.pop(request_id, None)
        if reply is None:
            raise self._stopped()
        if "error" in reply:
            raise _protocol_error(reply["error"])
        result = reply.get("result")
        if not isinstance(result, dict) or result.get("resultType", "complete") != "complete":
            raise FrikitError("failed", f"The frikit server sent a reply this client can't read for {method}.")
        return result

    def _cancel(self, request_id: int, reason: str) -> None:
        try:
            self._send({"method": "notifications/cancelled", "params": {"requestId": request_id, "reason": reason, "_meta": {_VERSION_KEY: PROTOCOL_VERSION}}})
        except FrikitError:
            pass

    def _stopped(self) -> FrikitError:
        try:
            self._process.wait(timeout=1)
        except subprocess.TimeoutExpired:
            pass
        self._log_reader.join(timeout=1)
        code = self._process.poll()
        log = "\n".join(self._log).strip()
        message = "The frikit server stopped" + ("" if code is None else f" with exit code {code}") + "."
        return FrikitError("unavailable", f"{message} {log}".strip(), {"exitCode": code, "log": log})

    def _read(self) -> None:
        stream = self._process.stdout
        if stream is not None:
            for raw in stream:
                try:
                    message = json.loads(raw)
                except ValueError:
                    continue
                if not isinstance(message, dict):
                    continue
                if message.get("method") == "notifications/progress":
                    params = message.get("params") or {}
                    call = self._calls.get(params.get("progressToken"))
                    if call and call.on_progress:
                        total = params.get("total") or 100
                        call.on_progress(min(1.0, float(params.get("progress", 0)) / float(total)), params.get("message"))
                    continue
                call = self._calls.get(message.get("id"))
                if call and ("result" in message or "error" in message):
                    self._deliver(call, message)
        self._ended.set()
        for call in list(self._calls.values()):
            self._deliver(call, None)

    @staticmethod
    def _deliver(call: _Call, message: Optional[Dict[str, Any]]) -> None:
        try:
            call.replies.put_nowait(message)
        except queue.Full:
            pass

    def _read_log(self) -> None:
        stream = self._process.stderr
        if stream is None:
            return
        for raw in stream:
            self._log.append(raw.decode("utf-8", "replace").rstrip())
