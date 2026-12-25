import io
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, "..")
from omni import execute, OmniError


class OmniLangTests(unittest.TestCase):
    def test_functions_and_loops(self):
        program = """
        let total = 0;
        fn add(values) {
            let i = 0;
            while (i < len(values)) {
                total = total + values[i];
                i = i + 1;
            }
            return total;
        }
        print(add([1, 2, 3]));
        """
        output = io.StringIO()
        old_stdout = sys.stdout
        sys.stdout = output
        try:
            execute(program)
        finally:
            sys.stdout = old_stdout
        self.assertEqual(output.getvalue(), "6\n")

    def test_class_and_html(self):
        program = """
        class Greeter {
            fn __init__(name) {
                this.name = name;
            }
            fn greet() {
                return "Hello, " + this.name;
            }
        }
        let greeter = Greeter("Ada");
        print(greeter.greet());
        print(html("h1", nil, "Title"));
        """
        output = io.StringIO()
        old_stdout = sys.stdout
        sys.stdout = output
        try:
            execute(program)
        finally:
            sys.stdout = old_stdout
        self.assertEqual(output.getvalue(), "Hello, Ada\n<h1>Title</h1>\n")

    def test_undefined_variable(self):
        with self.assertRaises(OmniError):
            execute("print(missing);")

    def test_input_reads_from_console(self):
        output = io.StringIO()
        with patch("builtins.input", return_value="Ada"), patch("sys.stdout", output):
            execute('let name = input("Name? "); print("Hello, " + name);')
        self.assertEqual(output.getvalue(), "Hello, Ada\n")

    def test_range_accepts_one_argument(self):
        output = io.StringIO()
        with patch("sys.stdout", output):
            execute("print(range(4));")
        self.assertEqual(output.getvalue(), "[0, 1, 2, 3]\n")

    def test_negation_and_map_helpers(self):
        output = io.StringIO()
        with patch("sys.stdout", output):
            execute('let data = {"x": 2}; print(!false); print(keys(data)); print(values(data));')
        self.assertEqual(output.getvalue(), "True\n['x']\n[2]\n")

    def test_html_escapes_text_and_preserves_nested_markup(self):
        output = io.StringIO()
        with patch("sys.stdout", output):
            execute('print(html("div", nil, "<b>", html("span", nil, "safe")));')
        self.assertEqual(output.getvalue(), "<div>&lt;b&gt;<span>safe</span></div>\n")


if __name__ == "__main__":
    unittest.main()
