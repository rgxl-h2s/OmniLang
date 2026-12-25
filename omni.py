#!/usr/bin/env python3
import argparse
import re
import sys
from dataclasses import dataclass


class OmniError(Exception):
    pass


TOKEN_RE = re.compile(
    r'''
    (?P<SPACE>\s+)
  | (?P<COMMENT>//[^\n]*)
  | (?P<NUMBER>\d+(?:\.\d*)?)
  | (?P<STRING>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')
  | (?P<IDENT>[A-Za-z_][A-Za-z0-9_]*)
  | (?P<OP>==|!=|<=|>=|&&|\|\||[-+*/%(){}\[\],.=;:<>!])
  ''',
    re.X,
)

KEYWORDS = {"let", "fn", "return", "if", "else", "while", "for", "class", "true", "false", "nil", "break", "continue", "and", "or"}


@dataclass
class Token:
    kind: str
    value: str
    line: int


def lex(source):
    tokens = []
    line = 1
    pos = 0
    while pos < len(source):
        match = TOKEN_RE.match(source, pos)
        if not match:
            raise OmniError(f"Unexpected character {source[pos]!r} on line {line}")
        kind = match.lastgroup
        text = match.group()
        pos = match.end()
        if text.count("\n"):
            line += text.count("\n")
        if kind not in ("SPACE", "COMMENT"):
            value = text
            if kind == "IDENT" and text in KEYWORDS:
                kind = text
            elif kind == "OP":
                kind = text
            tokens.append(Token(kind, value, line))
    tokens.append(Token("EOF", "", line))
    return tokens


@dataclass
class Literal:
    value: object


@dataclass
class Variable:
    name: str


@dataclass
class Unary:
    op: str
    right: object


@dataclass
class Binary:
    left: object
    op: str
    right: object


@dataclass
class Assign:
    target: object
    value: object


@dataclass
class Call:
    callee: object
    args: list


@dataclass
class Get:
    obj: object
    name: str


@dataclass
class Set:
    obj: object
    name: str
    value: object


@dataclass
class Index:
    obj: object
    key: object


@dataclass
class IndexSet:
    obj: object
    key: object
    value: object


@dataclass
class VarDecl:
    name: str
    initializer: object


@dataclass
class FunctionDecl:
    name: str
    params: list
    body: list


@dataclass
class ClassDecl:
    name: str
    methods: list


@dataclass
class If:
    condition: object
    then_branch: list
    else_branch: object


@dataclass
class While:
    condition: object
    body: list


@dataclass
class For:
    initializer: object
    condition: object
    increment: object
    body: list


@dataclass
class Return:
    value: object


@dataclass
class Break:
    pass


@dataclass
class Continue:
    pass


class Parser:
    def __init__(self, tokens):
        self.tokens = tokens
        self.pos = 0

    def peek(self, kind=None):
        token = self.tokens[self.pos]
        return token if kind is None or token.kind == kind else None

    def match(self, *kinds):
        if any(self.peek(kind) for kind in kinds):
            token = self.tokens[self.pos]
            self.pos += 1
            return token
        return None

    def consume(self, kind, message):
        token = self.match(kind)
        if token:
            return token
        token = self.tokens[self.pos]
        raise OmniError(f"{message} on line {token.line}")

    def parse(self):
        statements = []
        while not self.peek("EOF"):
            statements.append(self.declaration())
        return statements

    def declaration(self):
        if self.match("class"):
            return self.class_declaration()
        if self.match("fn"):
            return self.function_declaration()
        if self.match("let"):
            name = self.consume("IDENT", "Expected variable name").value
            initializer = None
            if self.match("="):
                initializer = self.expression()
            self.consume(";", "Expected ';' after variable declaration")
            return VarDecl(name, initializer)
        return self.statement()

    def class_declaration(self):
        name = self.consume("IDENT", "Expected class name").value
        self.consume("{", "Expected '{' after class name")
        methods = []
        while not self.peek("}") and not self.peek("EOF"):
            if not self.match("fn"):
                raise OmniError("Only methods can be declared inside a class")
            methods.append(self.function_declaration())
        self.consume("}", "Expected '}' after class")
        return ClassDecl(name, methods)

    def function_declaration(self):
        name = self.consume("IDENT", "Expected function name").value
        self.consume("(", "Expected '(' after function name")
        params = []
        if not self.peek(")"):
            while True:
                params.append(self.consume("IDENT", "Expected parameter name").value)
                if not self.match(","):
                    break
        self.consume(")", "Expected ')' after parameters")
        self.consume("{", "Expected '{' before function body")
        return FunctionDecl(name, params, self.block())

    def block(self):
        statements = []
        while not self.peek("}") and not self.peek("EOF"):
            statements.append(self.declaration())
        self.consume("}", "Expected '}' after block")
        return statements

    def statement(self):
        if self.match("if"):
            return self.if_statement()
        if self.match("while"):
            return self.while_statement()
        if self.match("for"):
            return self.for_statement()
        if self.match("return"):
            value = None
            if not self.peek(";"):
                value = self.expression()
            self.consume(";", "Expected ';' after return")
            return Return(value)
        if self.match("break"):
            self.consume(";", "Expected ';' after break")
            return Break()
        if self.match("continue"):
            self.consume(";", "Expected ';' after continue")
            return Continue()
        if self.match("{"):
            return self.block()
        expr = self.expression()
        self.consume(";", "Expected ';' after expression")
        return expr

    def if_statement(self):
        self.consume("(", "Expected '(' after if")
        condition = self.expression()
        self.consume(")", "Expected ')' after condition")
        self.consume("{", "Expected '{' after if condition")
        then_branch = self.block()
        else_branch = None
        if self.match("else"):
            if self.match("if"):
                else_branch = [self.if_statement()]
            else:
                self.consume("{", "Expected '{' after else")
                else_branch = self.block()
        return If(condition, then_branch, else_branch)

    def while_statement(self):
        self.consume("(", "Expected '(' after while")
        condition = self.expression()
        self.consume(")", "Expected ')' after condition")
        self.consume("{", "Expected '{' after while condition")
        return While(condition, self.block())

    def for_statement(self):
        self.consume("(", "Expected '(' after for")
        initializer = None
        if not self.peek(";"):
            if self.match("let"):
                name = self.consume("IDENT", "Expected variable name").value
                self.consume("=", "Expected '=' in for initializer")
                initializer = VarDecl(name, self.expression())
            else:
                initializer = self.expression()
        self.consume(";", "Expected ';' after for initializer")
        condition = self.expression() if not self.peek(";") else Literal(True)
        self.consume(";", "Expected ';' after for condition")
        increment = self.expression() if not self.peek(")") else None
        self.consume(")", "Expected ')' after for clauses")
        self.consume("{", "Expected '{' after for")
        return For(initializer, condition, increment, self.block())

    def expression(self):
        return self.assignment()

    def assignment(self):
        expr = self.or_expression()
        if self.match("="):
            value = self.assignment()
            if isinstance(expr, Variable):
                return Assign(expr, value)
            if isinstance(expr, Get):
                return Set(expr.obj, expr.name, value)
            if isinstance(expr, Index):
                return IndexSet(expr.obj, expr.key, value)
            raise OmniError("Invalid assignment target")
        return expr

    def or_expression(self):
        expr = self.and_expression()
        while self.match("||", "or"):
            expr = Binary(expr, "or", self.and_expression())
        return expr

    def and_expression(self):
        expr = self.equality()
        while self.match("&&", "and"):
            expr = Binary(expr, "and", self.equality())
        return expr

    def equality(self):
        expr = self.comparison()
        while self.match("==", "!="):
            expr = Binary(expr, self.tokens[self.pos - 1].kind, self.comparison())
        return expr

    def comparison(self):
        expr = self.term()
        while self.match("<", "<=", ">", ">="):
            expr = Binary(expr, self.tokens[self.pos - 1].kind, self.term())
        return expr

    def term(self):
        expr = self.factor()
        while self.match("+", "-"):
            expr = Binary(expr, self.tokens[self.pos - 1].kind, self.factor())
        return expr

    def factor(self):
        expr = self.unary()
        while self.match("*", "/", "%"):
            expr = Binary(expr, self.tokens[self.pos - 1].kind, self.unary())
        return expr

    def unary(self):
        if self.match("!", "-"):
            return Unary(self.tokens[self.pos - 1].kind, self.unary())
        return self.call()

    def call(self):
        expr = self.primary()
        while True:
            if self.match("("):
                args = []
                if not self.peek(")"):
                    while True:
                        args.append(self.expression())
                        if not self.match(","):
                            break
                self.consume(")", "Expected ')' after arguments")
                expr = Call(expr, args)
            elif self.match("."):
                name = self.consume("IDENT", "Expected property name after '.'").value
                expr = Get(expr, name)
            elif self.match("["):
                key = self.expression()
                self.consume("]", "Expected ']' after index")
                expr = Index(expr, key)
            else:
                break
        return expr

    def primary(self):
        if self.match("true"):
            return Literal(True)
        if self.match("false"):
            return Literal(False)
        if self.match("nil"):
            return Literal(None)
        if self.match("NUMBER"):
            text = self.tokens[self.pos - 1].value
            return Literal(float(text) if "." in text else int(text))
        if self.match("STRING"):
            text = self.tokens[self.pos - 1].value
            return Literal(bytes(text[1:-1], "utf-8").decode("unicode_escape"))
        if self.match("IDENT"):
            return Variable(self.tokens[self.pos - 1].value)
        if self.match("("):
            expr = self.expression()
            self.consume(")", "Expected ')' after expression")
            return expr
        if self.match("["):
            items = []
            if not self.peek("]"):
                while True:
                    items.append(self.expression())
                    if not self.match(","):
                        break
            self.consume("]", "Expected ']' after list")
            return Literal(items)
        if self.match("{"):
            entries = {}
            if not self.peek("}"):
                while True:
                    if self.peek("STRING"):
                        key = self.primary().value
                    else:
                        key = self.consume("IDENT", "Expected map key").value
                    self.consume(":", "Expected ':' after map key")
                    entries[key] = self.expression()
                    if not self.match(","):
                        break
            self.consume("}", "Expected '}' after map")
            return Literal(entries)
        raise OmniError(f"Unexpected token {self.tokens[self.pos].value!r}")


class ReturnSignal(Exception):
    def __init__(self, value):
        self.value = value


class BreakSignal(Exception):
    pass


class ContinueSignal(Exception):
    pass


class Environment:
    def __init__(self, parent=None):
        self.values = {}
        self.parent = parent

    def define(self, name, value):
        self.values[name] = value

    def get(self, name):
        if name in self.values:
            return self.values[name]
        if self.parent:
            return self.parent.get(name)
        raise OmniError(f"Undefined variable '{name}'")

    def assign(self, name, value):
        if name in self.values:
            self.values[name] = value
            return
        if self.parent:
            self.parent.assign(name, value)
            return
        raise OmniError(f"Undefined variable '{name}'")


class OmniFunction:
    def __init__(self, declaration, closure):
        self.declaration = declaration
        self.closure = closure

    def call(self, interpreter, arguments):
        environment = Environment(self.closure)
        for name, value in zip(self.declaration.params, arguments):
            environment.define(name, value)
        try:
            interpreter.execute_block(self.declaration.body, environment)
        except ReturnSignal as signal:
            return signal.value
        return None


class OmniInstance:
    def __init__(self, klass):
        self.klass = klass
        self.fields = {}

    def get(self, name):
        if name in self.fields:
            return self.fields[name]
        method = self.klass.methods.get(name)
        if method:
            return OmniBoundMethod(method, self)
        raise OmniError(f"Undefined property '{name}'")

    def set(self, name, value):
        self.fields[name] = value


class OmniBoundMethod:
    def __init__(self, method, instance):
        self.method = method
        self.instance = instance

    def call(self, interpreter, arguments):
        environment = Environment(self.method.closure)
        environment.define("this", self.instance)
        for name, value in zip(self.method.declaration.params, arguments):
            environment.define(name, value)
        try:
            interpreter.execute_block(self.method.declaration.body, environment)
        except ReturnSignal as signal:
            return signal.value
        return None


class OmniClass:
    def __init__(self, name, methods):
        self.name = name
        self.methods = methods

    def call(self, interpreter, arguments):
        instance = OmniInstance(self)
        initializer = self.methods.get("__init__")
        if initializer:
            OmniBoundMethod(initializer, instance).call(interpreter, arguments)
        return instance

    def get_bound_initializer(self, instance):
        return OmniBoundMethod(self.methods["__init__"], instance)


def html_escape(value):
    return str(value).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


class HtmlMarkup(str):
    pass


def html_builtin(tag, attrs=None, *children):
    attrs = attrs or {}
    attr_text = "".join(f' {key}="{html_escape(value)}"' for key, value in attrs.items())
    void = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
    flattened = []
    for child in children:
        flattened.extend(child if isinstance(child, (list, tuple)) else [child])
    body = "".join(
        "" if child is None else str(child) if isinstance(child, HtmlMarkup) else html_escape(child)
        for child in flattened
    )
    return HtmlMarkup(f"<{tag}{attr_text}>"+("" if tag in void else f"{body}</{tag}>"))


def css_builtin(selector, rules):
    declarations = "".join(f"{key}:{value};" for key, value in rules.items())
    return f"{selector}{{{declarations}}}"


def range_builtin(start, end=None, step=1):
    if end is None:
        start, end = 0, start
    return list(range(start, end, step))


class Interpreter:
    def __init__(self):
        self.globals = Environment()
        self.environment = self.globals
        self.globals.define("print", lambda *args: print(*args))
        self.globals.define("input", lambda prompt="": input(prompt))
        self.globals.define("len", lambda value: len(value))
        self.globals.define("str", lambda value: str(value))
        self.globals.define("number", lambda value: float(value) if "." in str(value) else int(value))
        self.globals.define("type", lambda value: "nil" if value is None else type(value).__name__)
        self.globals.define("range", range_builtin)
        self.globals.define("push", lambda items, value: (items.append(value), value)[1])
        self.globals.define("keys", lambda mapping: list(mapping.keys()))
        self.globals.define("values", lambda mapping: list(mapping.values()))
        self.globals.define("html", html_builtin)
        self.globals.define("css", css_builtin)

    def interpret(self, statements):
        try:
            for statement in statements:
                self.execute(statement)
        except OmniError as error:
            raise error

    def execute_block(self, statements, environment):
        previous = self.environment
        self.environment = environment
        try:
            for statement in statements:
                self.execute(statement)
        finally:
            self.environment = previous

    def execute(self, statement):
        if isinstance(statement, list):
            self.execute_block(statement, Environment(self.environment))
            return None
        if isinstance(statement, VarDecl):
            value = self.evaluate(statement.initializer) if statement.initializer is not None else None
            self.environment.define(statement.name, value)
        elif isinstance(statement, FunctionDecl):
            self.environment.define(statement.name, OmniFunction(statement, self.environment))
        elif isinstance(statement, ClassDecl):
            methods = {}
            for method in statement.methods:
                methods[method.name] = OmniFunction(method, self.environment)
            for method in methods.values():
                method.closure = self.environment
            self.environment.define(statement.name, OmniClass(statement.name, methods))
        elif isinstance(statement, If):
            if self.is_truthy(self.evaluate(statement.condition)):
                self.execute_block(statement.then_branch, Environment(self.environment))
            elif statement.else_branch:
                self.execute_block(statement.else_branch, Environment(self.environment))
        elif isinstance(statement, While):
            while self.is_truthy(self.evaluate(statement.condition)):
                try:
                    self.execute_block(statement.body, Environment(self.environment))
                except BreakSignal:
                    break
                except ContinueSignal:
                    continue
        elif isinstance(statement, For):
            env = Environment(self.environment)
            previous = self.environment
            self.environment = env
            try:
                if statement.initializer:
                    self.execute(statement.initializer)
                while self.is_truthy(self.evaluate(statement.condition)):
                    try:
                        self.execute_block(statement.body, Environment(self.environment))
                    except BreakSignal:
                        break
                    except ContinueSignal:
                        pass
                    if statement.increment:
                        self.evaluate(statement.increment)
            finally:
                self.environment = previous
        elif isinstance(statement, Return):
            raise ReturnSignal(self.evaluate(statement.value) if statement.value is not None else None)
        elif isinstance(statement, Break):
            raise BreakSignal()
        elif isinstance(statement, Continue):
            raise ContinueSignal()
        else:
            return self.evaluate(statement)

    def evaluate(self, expr):
        if isinstance(expr, Literal):
            if isinstance(expr.value, list):
                return [self.evaluate(item) if hasattr(item, "__dataclass_fields__") else item for item in expr.value]
            if isinstance(expr.value, dict):
                return {
                    key: self.evaluate(value) if hasattr(value, "__dataclass_fields__") else value
                    for key, value in expr.value.items()
                }
            return expr.value
        if isinstance(expr, Variable):
            return self.environment.get(expr.name)
        if isinstance(expr, Unary):
            right = self.evaluate(expr.right)
            return not self.is_truthy(right) if expr.op == "!" else -right
        if isinstance(expr, Assign):
            value = self.evaluate(expr.value)
            if isinstance(expr.target, Variable):
                self.environment.assign(expr.target.name, value)
            return value
        if isinstance(expr, Binary):
            left = self.evaluate(expr.left)
            if expr.op == "and":
                return self.evaluate(expr.right) if self.is_truthy(left) else left
            if expr.op == "or":
                return left if self.is_truthy(left) else self.evaluate(expr.right)
            right = self.evaluate(expr.right)
            if expr.op == "+":
                if isinstance(left, str) or isinstance(right, str):
                    return str(left) + str(right)
                return left + right
            if expr.op == "-": return left - right
            if expr.op == "*": return left * right
            if expr.op == "/": return left / right
            if expr.op == "%": return left % right
            if expr.op == "==": return left == right
            if expr.op == "!=": return left != right
            if expr.op == "<": return left < right
            if expr.op == "<=": return left <= right
            if expr.op == ">": return left > right
            if expr.op == ">=": return left >= right
        if isinstance(expr, Call):
            callee = self.evaluate(expr.callee)
            arguments = [self.evaluate(arg) for arg in expr.args]
            if isinstance(callee, (OmniFunction, OmniClass)):
                return callee.call(self, arguments)
            if isinstance(callee, OmniBoundMethod):
                return callee.call(self, arguments)
            if callable(callee):
                return callee(*arguments)
            raise OmniError("Attempted to call a non-callable value")
        if isinstance(expr, Get):
            obj = self.evaluate(expr.obj)
            if isinstance(obj, OmniInstance):
                return obj.get(expr.name)
            if isinstance(obj, dict):
                return obj.get(expr.name)
            return getattr(obj, expr.name)
        if isinstance(expr, Set):
            obj = self.evaluate(expr.obj)
            value = self.evaluate(expr.value)
            if isinstance(obj, OmniInstance):
                obj.set(expr.name, value)
            elif isinstance(obj, dict):
                obj[expr.name] = value
            else:
                setattr(obj, expr.name, value)
            return value
        if isinstance(expr, Index):
            obj = self.evaluate(expr.obj)
            return obj[self.evaluate(expr.key)]
        if isinstance(expr, IndexSet):
            obj = self.evaluate(expr.obj)
            obj[self.evaluate(expr.key)] = self.evaluate(expr.value)
            return obj
        raise OmniError("Unknown expression")

    @staticmethod
    def is_truthy(value):
        return value is not None and value is not False


def execute(source):
    interpreter = Interpreter()
    interpreter.interpret(Parser(lex(source)).parse())
    return interpreter


def repl():
    interpreter = Interpreter()
    print("OmniLang 0.1.0")
    while True:
        try:
            source = input("omni> ")
        except (EOFError, KeyboardInterrupt):
            print()
            break
        if source.strip() in ("exit", "quit"):
            break
        try:
            interpreter.interpret(Parser(lex(source)).parse())
        except OmniError as error:
            print(f"Error: {error}")


def main():
    parser = argparse.ArgumentParser(prog="omni", description="Run OmniLang interactively or execute a .omni file.")
    parser.add_argument("script", nargs="?", help="OmniLang script to execute")
    args = parser.parse_args()

    if args.script is None:
        repl()
        return 0

    try:
        with open(args.script, "r", encoding="utf-8") as handle:
            execute(handle.read())
    except (OSError, OmniError) as error:
        print(f"omni: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
