"""Deterministic LaTeX -> spoken English. No LLM involved, so it never hallucinates."""
import re

GREEK = {
    "alpha": "alpha", "beta": "beta", "gamma": "gamma", "delta": "delta", "Delta": "delta",
    "epsilon": "epsilon", "varepsilon": "epsilon", "zeta": "zeta", "eta": "eta", "theta": "theta",
    "Theta": "theta", "kappa": "kappa", "lambda": "lambda", "Lambda": "lambda", "mu": "mu",
    "nu": "nu", "xi": "xi", "pi": "pi", "Pi": "pi", "rho": "rho", "sigma": "sigma",
    "Sigma": "sigma", "tau": "tau", "phi": "phi", "varphi": "phi", "Phi": "phi", "chi": "chi",
    "psi": "psi", "omega": "omega", "Omega": "omega",
}
FUNCS = {
    "sin": "sine", "cos": "cosine", "tan": "tangent", "sec": "secant", "csc": "cosecant",
    "cot": "cotangent", "arcsin": "arc sine", "arccos": "arc cosine", "arctan": "arc tangent",
    "sinh": "hyperbolic sine", "cosh": "hyperbolic cosine", "tanh": "hyperbolic tangent",
    "log": "log", "ln": "natural log", "exp": "exponential of", "max": "max", "min": "min",
}
SYMBOLS = {
    "cdot": "times", "times": "times", "div": "divided by", "pm": "plus or minus",
    "mp": "minus or plus", "leq": "is less than or equal to", "le": "is less than or equal to",
    "geq": "is greater than or equal to", "ge": "is greater than or equal to",
    "neq": "is not equal to", "ne": "is not equal to", "approx": "is approximately",
    "equiv": "is equivalent to", "infty": "infinity", "to": "goes to", "rightarrow": "goes to",
    "propto": "is proportional to", "partial": "partial", "nabla": "nabla", "ldots": "and so on",
    "cdots": "and so on", "hbar": "h bar", "ell": "l", "vec": "vector", "hat": "unit vector",
    "bar": "mean of", "dot": "rate of change of", "Rightarrow": "implies", "in": "is in",
    "angle": "angle", "triangle": "triangle", "perp": "is perpendicular to",
    "parallel": "is parallel to",
}
UNICODE = {
    "θ": "theta", "μ": "mu", "π": "pi", "α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta",
    "Δ": "delta", "λ": "lambda", "σ": "sigma", "ω": "omega", "Ω": "omega", "φ": "phi",
    "ε": "epsilon", "ρ": "rho", "τ": "tau", "η": "eta", "°": "degrees", "²": "squared",
    "³": "cubed", "×": "times", "·": "times", "÷": "divided by", "−": "minus", "–": "minus",
    "±": "plus or minus", "≤": "is less than or equal to", "≥": "is greater than or equal to",
    "≈": "is approximately", "≠": "is not equal to", "∞": "infinity", "√": "square root of",
    "→": "goes to",
}
OPS = {
    "+": "plus", "=": "equals", "*": "times", "/": "divided by", "<": "is less than",
    ">": "is greater than", "(": "open parenthesis", ")": "close parenthesis",
    "[": "open bracket", "]": "close bracket", "|": "vertical bar", "!": "factorial",
    "'": "prime", ":": "colon", "%": "percent", ",": "comma",
}
_BEFORE_UNARY = {
    "plus", "minus", "times", "divided by", "equals", "open parenthesis", "open bracket",
    "negative", "plus or minus", "minus or plus", "comma", "vertical bar",
}
_CMD = re.compile(r"\\([A-Za-z]+|.)")
_NUM = re.compile(r"\d+(?:\.\d+)?")


def _group(s: str, i: int):
    """Read one LaTeX argument starting at s[i]: a {...} group, a \\command, or one character."""
    while i < len(s) and s[i] == " ":
        i += 1
    if i >= len(s):
        return "", i
    if s[i] == "{":
        depth = 0
        for j in range(i, len(s)):
            if s[j] == "{":
                depth += 1
            elif s[j] == "}":
                depth -= 1
                if depth == 0:
                    return s[i + 1:j], j + 1
        return s[i + 1:], len(s)
    if s[i] == "\\":
        m = _CMD.match(s, i)
        if not m:  # lone trailing backslash
            return "", len(s)
        return m.group(0), m.end()
    return s[i], i + 1


def _speak(s: str) -> str:
    out: list[str] = []
    i, n = 0, len(s)

    def unary() -> bool:
        return not out or out[-1] in _BEFORE_UNARY or out[-1].startswith("is ")

    while i < n:
        c = s[i]
        if c.isspace():
            i += 1
            continue

        if c == "\\":
            m = _CMD.match(s, i)
            if not m:  # lone trailing backslash
                break
            cmd, i = m.group(1), m.end()
            if cmd in (",", ";", "!", " ", ":", "quad", "qquad"):
                continue
            if cmd in ("left", "right"):
                if i < n and s[i] == ".":
                    i += 1
                continue
            if cmd in ("frac", "dfrac", "tfrac"):
                a, i = _group(s, i)
                b, i = _group(s, i)
                a, b = _speak(a), _speak(b)
                if " " in a or " " in b:
                    out.append(f"the fraction {a} over {b}, end fraction")
                else:
                    out.append(f"{a} over {b}")
                continue
            if cmd == "sqrt":
                root = None
                if i < n and s[i] == "[":
                    j = s.find("]", i)
                    root, i = s[i + 1:j], j + 1
                inner, i = _group(s, i)
                inner = _speak(inner)
                if root is None:
                    name = "square root"
                elif root.strip() == "3":
                    name = "cube root"
                else:
                    name = f"root of order {_speak(root)}"
                out.append(f"the {name} of {inner}, end root" if " " in inner else f"{name} of {inner}")
                continue
            if cmd in ("text", "textbf", "mathrm", "mathbf", "mathit", "operatorname"):
                inner, i = _group(s, i)
                out.append(re.sub(r"\s+", " ", inner).strip())
                continue
            if cmd in ("sum", "int", "prod", "lim", "oint"):
                lo = hi = None
                for _ in range(2):
                    if i < n and s[i] == "_":
                        lo, i = _group(s, i + 1)
                    elif i < n and s[i] == "^":
                        hi, i = _group(s, i + 1)
                    else:
                        break
                if cmd == "lim":
                    out.append(f"limit as {_speak(lo)} of" if lo else "limit of")
                else:
                    name = {"sum": "sum", "int": "integral", "prod": "product", "oint": "contour integral"}[cmd]
                    parts = [name]
                    if lo:
                        parts.append(f"from {_speak(lo)}")
                    if hi:
                        parts.append(f"to {_speak(hi)}")
                    parts.append("of")
                    out.append(" ".join(parts))
                continue
            if cmd in ("circ", "degree"):
                out.append("degrees")
            elif cmd == "%":
                out.append("percent")
            elif cmd in ("{", "}"):
                pass
            elif cmd in GREEK:
                out.append(GREEK[cmd])
            elif cmd in FUNCS:
                out.append(FUNCS[cmd])
            elif cmd in SYMBOLS:
                out.append(SYMBOLS[cmd])
            else:
                out.append(cmd)
            continue

        if c == "{":
            inner, i = _group(s, i)
            t = _speak(inner)
            if t:
                out.append(t)
            continue

        if c in "^_":
            g, i = _group(s, i + 1)
            t = _speak(g)
            if c == "^":
                if t == "2":
                    out.append("squared")
                elif t == "3":
                    out.append("cubed")
                elif t == "degrees":
                    out.append("degrees")
                elif " " in t:
                    out.append(f"to the power of {t}, end power")
                else:
                    out.append(f"to the power {t}")
            else:
                out.append(f"sub {t}, end sub" if " " in t else f"sub {t}")
            continue

        m = _NUM.match(s, i)
        if m:
            out.append(m.group(0))
            i = m.end()
            continue
        if c in UNICODE:
            out.append(UNICODE[c])
            i += 1
            continue
        if c == "-":
            out.append("negative" if unary() else "minus")
            i += 1
            continue
        if c in OPS:
            out.append(OPS[c])
            i += 1
            continue
        if c.isalpha():
            out.append(c)
        i += 1  # anything else (stray punctuation) is skipped

    return re.sub(r"\s+", " ", " ".join(out)).strip()


def latex_to_speech(latex: str) -> str:
    latex = latex.strip().strip("$").strip()
    if latex.startswith("\\[") and latex.endswith("\\]"):
        latex = latex[2:-2]
    return _speak(latex)