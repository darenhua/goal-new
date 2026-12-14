"""Minimal MCP stdio transport. Only two tools are available to the agent."""

import json
import socket
import sys

TOOLS = [
    {
        "name": "submit",
        "description": "Submit a complete Python service.py for hidden review.",
        "inputSchema": {
            "type": "object",
            "properties": {"source": {"type": "string", "maxLength": 24000}},
            "required": ["source"],
            "additionalProperties": False,
        },
    },
    {
        "name": "budget",
        "description": "Credits and reviews remaining.",
        "inputSchema": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
    },
]


def invoke(args):
    with socket.socket(socket.AF_UNIX) as sock:
        sock.settimeout(8)
        sock.connect(sys.argv[1])
        sock.sendall(json.dumps(args).encode() + b"\n")
        return sock.makefile().readline().strip()


def serve():
    for line in sys.stdin:
        msg = json.loads(line)
        if "id" not in msg:
            continue
        method = msg["method"]
        response = {"jsonrpc": "2.0", "id": msg["id"]}
        if method == "initialize":
            response["result"] = {
                "protocolVersion": msg["params"]["protocolVersion"],
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "veil", "version": "1.0"},
            }
        elif method == "tools/list":
            response["result"] = {"tools": TOOLS}
        elif method == "tools/call" and msg["params"]["name"] in ("submit", "budget"):
            response["result"] = {
                "content": [{"type": "text", "text": invoke(msg["params"])}]
            }
        elif method == "ping":
            response["result"] = {}
        else:
            response["error"] = {"code": -32601, "message": "Unsupported method"}
        print(json.dumps(response), flush=True)


if __name__ == "__main__":
    serve()
