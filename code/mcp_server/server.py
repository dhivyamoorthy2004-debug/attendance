"""
Personal Assistant MCP Server
Provides tools for the AI assistant to use via FastMCP.
"""
import math
from fastmcp import FastMCP

mcp = FastMCP(
    name="Personal Assistant MCP Server",
    instructions="Provides utility tools for the AI assistant including calculator and more.",
)


@mcp.tool()
def calculator(expression: str) -> str:
    """
    Evaluate a mathematical expression and return the result.

    Supports standard arithmetic operations (+, -, *, /), exponentiation (**),
    modulo (%), parentheses, and common math functions (sqrt, sin, cos, tan,
    log, log10, abs, round, floor, ceil, pi, e).

    Args:
        expression: A mathematical expression string, e.g. "2 + 2", "sqrt(16)", "sin(pi/2)"

    Returns:
        The result of the evaluated expression as a string, or an error message.
    """
    safe_globals = {
        "__builtins__": {},
        "abs": abs,
        "round": round,
        "min": min,
        "max": max,
        "sum": sum,
        "pow": pow,
        "sqrt": math.sqrt,
        "sin": math.sin,
        "cos": math.cos,
        "tan": math.tan,
        "log": math.log,
        "log10": math.log10,
        "floor": math.floor,
        "ceil": math.ceil,
        "pi": math.pi,
        "e": math.e,
    }
    try:
        result = eval(expression, safe_globals, {})  # noqa: S307
        return str(result)
    except ZeroDivisionError:
        return "Error: Division by zero"
    except NameError as exc:
        return f"Error: Unknown function or variable — {exc}"
    except SyntaxError:
        return "Error: Invalid expression syntax"
    except Exception as exc:  # noqa: BLE001
        return f"Error: {exc}"


if __name__ == "__main__":
    mcp.run(transport="streamable-http", host="127.0.0.1", port=8001, path="/mcp")
