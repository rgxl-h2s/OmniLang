(() => {
  const keywords = new Set([
    "let", "fn", "return", "if", "else", "while", "for", "class", "true",
    "false", "nil", "break", "continue", "and", "or",
  ]);
  const tokenPattern = /\s+|\/\/[^\n]*|(?:\d+\.\d*|\d+)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[A-Za-z_][A-Za-z0-9_]*|==|!=|<=|>=|&&|\|\||[-+*/%(){}\[\],.=;:< >!]/y;

  class OmniError extends Error {}

  function tokenize(source) {
    const tokens = [];
    let position = 0;
    let line = 1;
    while (position < source.length) {
      tokenPattern.lastIndex = position;
      const match = tokenPattern.exec(source);
      if (!match) throw new OmniError(`Unexpected character '${source[position]}' on line ${line}`);
      const text = match[0];
      position = tokenPattern.lastIndex;
      const tokenLine = line;
      line += (text.match(/\n/g) || []).length;
      if (/^\s+$/.test(text) || text.startsWith("//")) continue;
      let kind = text;
      if (/^\d/.test(text)) kind = "NUMBER";
      else if (/^["']/.test(text)) kind = "STRING";
      else if (/^[A-Za-z_]/.test(text) && !keywords.has(text)) kind = "IDENT";
      tokens.push({ kind, value: text, line: tokenLine });
    }
    tokens.push({ kind: "EOF", value: "", line });
    return tokens;
  }

  class Parser {
    constructor(tokens) {
      this.tokens = tokens;
      this.position = 0;
    }
    peek(kind) {
      return this.tokens[this.position].kind === kind;
    }
    match(...kinds) {
      if (!kinds.includes(this.tokens[this.position].kind)) return false;
      this.position++;
      return true;
    }
    consume(kind, message) {
      if (!this.match(kind)) {
        const token = this.tokens[this.position];
        throw new OmniError(`${message} on line ${token.line}`);
      }
      return this.tokens[this.position - 1];
    }
    parse() {
      const statements = [];
      while (!this.peek("EOF")) statements.push(this.declaration());
      return statements;
    }
    declaration() {
      if (this.match("class")) return this.classDeclaration();
      if (this.match("fn")) return this.functionDeclaration();
      if (this.match("let")) {
        const name = this.consume("IDENT", "Expected variable name").value;
        const initializer = this.match("=") ? this.expression() : null;
        this.consume(";", "Expected ';' after variable declaration");
        return { type: "var", name, initializer };
      }
      return this.statement();
    }
    classDeclaration() {
      const name = this.consume("IDENT", "Expected class name").value;
      this.consume("{", "Expected '{' after class name");
      const methods = [];
      while (!this.peek("}") && !this.peek("EOF")) {
        this.consume("fn", "Expected method declaration");
        methods.push(this.functionDeclaration());
      }
      this.consume("}", "Expected '}' after class");
      return { type: "class", name, methods };
    }
    functionDeclaration() {
      const name = this.consume("IDENT", "Expected function name").value;
      this.consume("(", "Expected '(' after function name");
      const params = [];
      if (!this.peek(")")) {
        do {
          params.push(this.consume("IDENT", "Expected parameter name").value);
        } while (this.match(","));
      }
      this.consume(")", "Expected ')' after parameters");
      this.consume("{", "Expected '{' before function body");
      return { type: "function", name, params, body: this.block() };
    }
    block() {
      const statements = [];
      while (!this.peek("}") && !this.peek("EOF")) statements.push(this.declaration());
      this.consume("}", "Expected '}' after block");
      return statements;
    }
    statement() {
      if (this.match("if")) {
        this.consume("(", "Expected '(' after if");
        const condition = this.expression();
        this.consume(")", "Expected ')' after condition");
        this.consume("{", "Expected '{' after if condition");
        const thenBranch = this.block();
        let elseBranch = null;
        if (this.match("else")) {
          if (this.match("if")) elseBranch = [this.ifStatement()];
          else {
            this.consume("{", "Expected '{' after else");
            elseBranch = this.block();
          }
        }
        return { type: "if", condition, thenBranch, elseBranch };
      }
      if (this.match("while")) {
        this.consume("(", "Expected '(' after while");
        const condition = this.expression();
        this.consume(")", "Expected ')' after condition");
        this.consume("{", "Expected '{' after while condition");
        return { type: "while", condition, body: this.block() };
      }
      if (this.match("for")) return this.forStatement();
      if (this.match("return")) {
        const value = this.peek(";") ? null : this.expression();
        this.consume(";", "Expected ';' after return");
        return { type: "return", value };
      }
      if (this.match("break")) {
        this.consume(";", "Expected ';' after break");
        return { type: "break" };
      }
      if (this.match("continue")) {
        this.consume(";", "Expected ';' after continue");
        return { type: "continue" };
      }
      if (this.match("{")) return { type: "block", body: this.block() };
      const expression = this.expression();
      this.consume(";", "Expected ';' after expression");
      return { type: "expression", expression };
    }
    ifStatement() {
      this.consume("(", "Expected '(' after if");
      const condition = this.expression();
      this.consume(")", "Expected ')' after condition");
      this.consume("{", "Expected '{' after if condition");
      const thenBranch = this.block();
      let elseBranch = null;
      if (this.match("else")) {
        if (this.match("if")) elseBranch = [this.ifStatement()];
        else {
          this.consume("{", "Expected '{' after else");
          elseBranch = this.block();
        }
      }
      return { type: "if", condition, thenBranch, elseBranch };
    }
    forStatement() {
      this.consume("(", "Expected '(' after for");
      let initializer = null;
      if (!this.peek(";")) {
        if (this.match("let")) {
          const name = this.consume("IDENT", "Expected variable name").value;
          this.consume("=", "Expected '=' in for initializer");
          initializer = { type: "var", name, initializer: this.expression() };
        } else initializer = { type: "expression", expression: this.expression() };
      }
      this.consume(";", "Expected ';' after for initializer");
      const condition = this.peek(";") ? { type: "literal", value: true } : this.expression();
      this.consume(";", "Expected ';' after for condition");
      const increment = this.peek(")") ? null : this.expression();
      this.consume(")", "Expected ')' after for clauses");
      this.consume("{", "Expected '{' after for");
      return { type: "for", initializer, condition, increment, body: this.block() };
    }
    expression() {
      return this.assignment();
    }
    assignment() {
      const target = this.or();
      if (!this.match("=")) return target;
      const value = this.assignment();
      if (target.type === "variable") return { type: "assign", name: target.name, value };
      if (target.type === "get") return { type: "set", object: target.object, name: target.name, value };
      if (target.type === "index") return { type: "indexSet", object: target.object, key: target.key, value };
      throw new OmniError("Invalid assignment target");
    }
    or() {
      let expression = this.and();
      while (this.match("||", "or")) expression = { type: "binary", left: expression, operator: "or", right: this.and() };
      return expression;
    }
    and() {
      let expression = this.equality();
      while (this.match("&&", "and")) expression = { type: "binary", left: expression, operator: "and", right: this.equality() };
      return expression;
    }
    equality() {
      let expression = this.comparison();
      while (this.match("==", "!=")) expression = { type: "binary", left: expression, operator: this.tokens[this.position - 1].kind, right: this.comparison() };
      return expression;
    }
    comparison() {
      let expression = this.term();
      while (this.match("<", "<=", ">", ">=")) expression = { type: "binary", left: expression, operator: this.tokens[this.position - 1].kind, right: this.term() };
      return expression;
    }
    term() {
      let expression = this.factor();
      while (this.match("+", "-")) expression = { type: "binary", left: expression, operator: this.tokens[this.position - 1].kind, right: this.factor() };
      return expression;
    }
    factor() {
      let expression = this.unary();
      while (this.match("*", "/", "%")) expression = { type: "binary", left: expression, operator: this.tokens[this.position - 1].kind, right: this.unary() };
      return expression;
    }
    unary() {
      if (this.match("!", "-")) return { type: "unary", operator: this.tokens[this.position - 1].kind, right: this.unary() };
      return this.call();
    }
    call() {
      let expression = this.primary();
      while (true) {
        if (this.match("(")) {
          const args = [];
          if (!this.peek(")")) {
            do {
              args.push(this.expression());
            } while (this.match(","));
          }
          this.consume(")", "Expected ')' after arguments");
          expression = { type: "call", callee: expression, args };
        } else if (this.match(".")) {
          expression = { type: "get", object: expression, name: this.consume("IDENT", "Expected property name").value };
        } else if (this.match("[")) {
          const key = this.expression();
          this.consume("]", "Expected ']' after index");
          expression = { type: "index", object: expression, key };
        } else break;
      }
      return expression;
    }
    primary() {
      if (this.match("true")) return { type: "literal", value: true };
      if (this.match("false")) return { type: "literal", value: false };
      if (this.match("nil")) return { type: "literal", value: null };
      if (this.match("NUMBER")) {
        const text = this.tokens[this.position - 1].value;
        return { type: "literal", value: Number(text) };
      }
      if (this.match("STRING")) {
        const text = this.tokens[this.position - 1].value;
        return { type: "literal", value: text.slice(1, -1).replace(/\\(.)/gs, (_, char) => ({ n: "\n", r: "\r", t: "\t" })[char] ?? char) };
      }
      if (this.match("IDENT")) return { type: "variable", name: this.tokens[this.position - 1].value };
      if (this.match("(")) {
        const expression = this.expression();
        this.consume(")", "Expected ')' after expression");
        return expression;
      }
      if (this.match("[")) {
        const items = [];
        if (!this.peek("]")) {
          do {
            items.push(this.expression());
          } while (this.match(","));
        }
        this.consume("]", "Expected ']' after list");
        return { type: "array", items };
      }
      if (this.match("{")) {
        const entries = [];
        if (!this.peek("}")) {
          do {
            const key = this.peek("STRING")
              ? this.primary().value
              : this.consume("IDENT", "Expected map key").value;
            this.consume(":", "Expected ':' after map key");
            entries.push([key, this.expression()]);
          } while (this.match(","));
        }
        this.consume("}", "Expected '}' after map");
        return { type: "map", entries };
      }
      throw new OmniError(`Unexpected token '${this.tokens[this.position].value}' on line ${this.tokens[this.position].line}`);
    }
  }

  class Environment {
    constructor(parent = null) {
      this.values = new Map();
      this.parent = parent;
    }
    define(name, value) {
      this.values.set(name, value);
    }
    get(name) {
      if (this.values.has(name)) return this.values.get(name);
      if (this.parent) return this.parent.get(name);
      throw new OmniError(`Undefined variable '${name}'`);
    }
    assign(name, value) {
      if (this.values.has(name)) {
        this.values.set(name, value);
        return;
      }
      if (this.parent) {
        this.parent.assign(name, value);
        return;
      }
      throw new OmniError(`Undefined variable '${name}'`);
    }
  }

  class ReturnSignal {
    constructor(value) { this.value = value; }
  }
  class BreakSignal {}
  class ContinueSignal {}

  class OmniMarkup extends String {}

  function escapeHtml(value) {
    return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  }

  class OmniInterpreter {
    constructor(write, read) {
      this.write = write;
      this.read = read;
      this.environment = new Environment();
      this.loops = 0;
      this.calls = 0;
      this.environment.define("print", (...args) => this.write(args.map((value) => this.format(value)).join(" ") + "\n"));
      this.environment.define("input", (prompt = "") => {
        this.write(String(prompt));
        return this.read();
      });
      this.environment.define("len", (value) => value.length ?? Object.keys(value).length);
      this.environment.define("str", String);
      this.environment.define("number", Number);
      this.environment.define("type", (value) => value === null ? "nil" : Array.isArray(value) ? "list" : typeof value === "object" ? "map" : typeof value);
      this.environment.define("range", (start, end, step = 1) => {
        if (end === undefined) [start, end] = [0, start];
        if (step === 0) throw new OmniError("range() step cannot be zero");
        const result = [];
        for (let value = start; step > 0 ? value < end : value > end; value += step) {
          if (result.length >= 10000) throw new OmniError("range() exceeds 10,000 items");
          result.push(value);
        }
        return result;
      });
      this.environment.define("push", (items, value) => (items.push(value), value));
      this.environment.define("keys", (map) => Object.keys(map));
      this.environment.define("values", (map) => Object.keys(map).map((key) => map[key]));
      this.environment.define("html", (tag, attrs = null, ...children) => {
        attrs = attrs || {};
        const attrText = Object.entries(attrs).map(([key, value]) => ` ${key}="${escapeHtml(value)}"`).join("");
        const voidTags = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
        const body = children.flat(Infinity).filter((child) => child !== null)
          .map((child) => child instanceof OmniMarkup ? String(child) : escapeHtml(child)).join("");
        return new OmniMarkup(`<${tag}${attrText}>${voidTags.has(tag) ? "" : `${body}</${tag}>`}`);
      });
      this.environment.define("css", (selector, rules) => `${selector}{${Object.entries(rules).map(([key, value]) => `${key}:${value};`).join("")}}`);
    }
    run(source) {
      if (source.length > 50000) throw new OmniError("Code is limited to 50,000 characters");
      for (const statement of new Parser(tokenize(source)).parse()) this.execute(statement);
    }
    block(statements, environment) {
      const previous = this.environment;
      this.environment = environment;
      try {
        for (const statement of statements) this.execute(statement);
      } finally {
        this.environment = previous;
      }
    }
    execute(statement) {
      switch (statement.type) {
        case "var":
          this.environment.define(statement.name, statement.initializer ? this.evaluate(statement.initializer) : null);
          break;
        case "function":
          this.environment.define(statement.name, { kind: "function", declaration: statement, closure: this.environment });
          break;
        case "class": {
          const methods = new Map(statement.methods.map((method) => [method.name, { kind: "function", declaration: method, closure: this.environment }]));
          this.environment.define(statement.name, { kind: "class", methods });
          break;
        }
        case "block":
          this.block(statement.body, new Environment(this.environment));
          break;
        case "expression":
          this.evaluate(statement.expression);
          break;
        case "return":
          throw new ReturnSignal(statement.value ? this.evaluate(statement.value) : null);
        case "break":
          throw new BreakSignal();
        case "continue":
          throw new ContinueSignal();
        case "if":
          if (this.truthy(this.evaluate(statement.condition))) this.block(statement.thenBranch, new Environment(this.environment));
          else if (statement.elseBranch) this.block(statement.elseBranch, new Environment(this.environment));
          break;
        case "while":
          while (this.truthy(this.evaluate(statement.condition))) {
            this.tickLoop();
            try { this.block(statement.body, new Environment(this.environment)); }
            catch (error) {
              if (error instanceof BreakSignal) break;
              if (!(error instanceof ContinueSignal)) throw error;
            }
          }
          break;
        case "for": {
          const environment = new Environment(this.environment);
          const previous = this.environment;
          this.environment = environment;
          try {
            if (statement.initializer) this.execute(statement.initializer);
            while (this.truthy(this.evaluate(statement.condition))) {
              this.tickLoop();
              try { this.block(statement.body, new Environment(this.environment)); }
              catch (error) {
                if (error instanceof BreakSignal) break;
                if (!(error instanceof ContinueSignal)) throw error;
              }
              if (statement.increment) this.evaluate(statement.increment);
            }
          } finally {
            this.environment = previous;
          }
          break;
        }
        default:
          throw new OmniError(`Unknown statement '${statement.type}'`);
      }
    }
    tickLoop() {
      this.loops++;
      if (this.loops > 20000) throw new OmniError("Execution stopped after 20,000 loop iterations");
    }
    evaluate(expression) {
      switch (expression.type) {
        case "literal": return expression.value;
        case "array": return expression.items.map((item) => this.evaluate(item));
        case "map": {
          const map = Object.create(null);
          for (const [key, value] of expression.entries) map[key] = this.evaluate(value);
          return map;
        }
        case "variable": return this.environment.get(expression.name);
        case "assign": {
          const value = this.evaluate(expression.value);
          this.environment.assign(expression.name, value);
          return value;
        }
        case "unary": {
          const right = this.evaluate(expression.right);
          return expression.operator === "!" ? !this.truthy(right) : -right;
        }
        case "binary": {
          const left = this.evaluate(expression.left);
          if (expression.operator === "and") return this.truthy(left) ? this.evaluate(expression.right) : left;
          if (expression.operator === "or") return this.truthy(left) ? left : this.evaluate(expression.right);
          const right = this.evaluate(expression.right);
          switch (expression.operator) {
            case "+": return typeof left === "string" || typeof right === "string" ? String(left) + String(right) : left + right;
            case "-": return left - right;
            case "*": return left * right;
            case "/": return left / right;
            case "%": return left % right;
            case "==": return left === right;
            case "!=": return left !== right;
            case "<": return left < right;
            case "<=": return left <= right;
            case ">": return left > right;
            case ">=": return left >= right;
            default: throw new OmniError(`Unknown operator '${expression.operator}'`);
          }
        }
        case "call": {
          const callee = this.evaluate(expression.callee);
          const args = expression.args.map((arg) => this.evaluate(arg));
          return this.call(callee, args);
        }
        case "get": {
          const object = this.evaluate(expression.object);
          if (object === null || object === undefined) throw new OmniError(`Cannot read '${expression.name}' from nil`);
          if (object.kind === "instance") {
            if (Object.hasOwn(object.fields, expression.name)) return object.fields[expression.name];
            const method = object.klass.methods.get(expression.name);
            if (method) return { kind: "bound", method, instance: object };
            throw new OmniError(`Undefined property '${expression.name}'`);
          }
          if (Array.isArray(object) || typeof object === "string") {
            if (expression.name === "length") return object.length;
            throw new OmniError(`Undefined property '${expression.name}'`);
          }
          if (typeof object === "object" && Object.hasOwn(object, expression.name)) return object[expression.name];
          throw new OmniError(`Undefined property '${expression.name}'`);
        }
        case "set": {
          const object = this.evaluate(expression.object);
          const value = this.evaluate(expression.value);
          if (object?.kind === "instance") object.fields[expression.name] = value;
          else if (object && typeof object === "object" && !Array.isArray(object)) object[expression.name] = value;
          else throw new OmniError("Only maps and instances have assignable properties");
          return value;
        }
        case "index": return this.evaluate(expression.object)[this.evaluate(expression.key)];
        case "indexSet": {
          const object = this.evaluate(expression.object);
          const value = this.evaluate(expression.value);
          object[this.evaluate(expression.key)] = value;
          return value;
        }
        default: throw new OmniError(`Unknown expression '${expression.type}'`);
      }
    }
    call(callee, args) {
      if (typeof callee === "function") return callee(...args);
      if (callee?.kind === "class") {
        const instance = { kind: "instance", klass: callee, fields: Object.create(null) };
        const initializer = callee.methods.get("__init__");
        if (initializer) this.call({ kind: "bound", method: initializer, instance }, args);
        return instance;
      }
      if (callee?.kind === "bound") return this.invoke(callee.method, args, callee.instance);
      if (callee?.kind === "function") return this.invoke(callee, args);
      throw new OmniError("Attempted to call a non-callable value");
    }
    invoke(fn, args, instance = null) {
      if (this.calls >= 100) throw new OmniError("Maximum function call depth reached");
      this.calls++;
      const environment = new Environment(fn.closure);
      if (instance) environment.define("this", instance);
      fn.declaration.params.forEach((name, index) => environment.define(name, args[index]));
      try {
        this.block(fn.declaration.body, environment);
      } catch (signal) {
        if (signal instanceof ReturnSignal) return signal.value;
        throw signal;
      } finally {
        this.calls--;
      }
      return null;
    }
    truthy(value) {
      return value !== null && value !== false;
    }
    format(value) {
      if (value instanceof OmniMarkup) return String(value);
      if (Array.isArray(value)) return `[${value.map((item) => this.format(item)).join(", ")}]`;
      if (value && typeof value === "object" && !value.kind) {
        return `{${Object.entries(value).map(([key, item]) => `${key}: ${this.format(item)}`).join(", ")}}`;
      }
      if (value === null) return "nil";
      if (value?.kind === "instance") return `<${value.klass.name || "instance"}>`;
      return String(value);
    }
  }

  window.OmniRuntime = { OmniInterpreter, OmniError };
})();
