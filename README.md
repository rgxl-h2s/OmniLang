# OmniLang

OmniLang is a small, dynamically typed programming language implemented in Python. Its interpreter includes variables, functions, classes, control flow, lists, maps, console input, and helpers for building HTML and CSS.

## Install

On macOS or Linux:

```sh
git clone https://github.com/rgxl-h2s/OmniLang.git
cd OmniLang
./setup.sh
```

On Windows, run `setup.ps1` from PowerShell in the cloned project folder:

```powershell
.\setup.ps1
```

The setup scripts create an `omni` launcher for the current checkout. Start the interactive console with `omni`, or run a file with `omni examples/hello.omni`. Use `exit` or `quit` to leave the console.

You can also run OmniLang without installing the launcher:

```sh
python3 omni.py
python3 omni.py examples/hello.omni
```

To install the Python package into an environment, create and activate a virtual environment, then run `python -m pip install -e .`.

## Console input

Use `input()` to prompt for and read a line:

```omni
let name = input("What is your name? ");
print("Hello, " + name);
```

## GitHub Pages playground and lessons

The learning site is configured for <https://rgxl-h2s.github.io/OmniLang/>. To publish it the first time, open the repository's **Settings → Pages** and set the build source to **GitHub Actions**. The workflow deploys future changes automatically. The site has 110 guided lessons, runnable examples, an editable in-browser playground, and a program-input area for `input()` calls. Browser code is interpreted locally and is not sent to a server. The browser interpreter implements the teaching subset; install the Python-hosted runtime for the complete implementation.

GitHub Pages is deployed from the `docs/` folder by `.github/workflows/pages.yml`.

## Example

```omni
fn greet(person) {
    print("Hello, " + person);
}

greet("world");

let page = html("main", {"class": "card"},
    html("h1", nil, "OmniLang"),
    html("p", nil, "A language to learn by building")
);
print(page);
print(css(".card", {"color": "teal", "padding": "1rem"}));
```

## Run tests

```sh
python3 -m unittest discover -s tests -v
```
