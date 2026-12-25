#!/bin/sh
set -eu

PROJECT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PYTHON=$(command -v python3 || command -v python || true)

if [ -z "$PYTHON" ]; then
    echo "Python 3 is required to run OmniLang." >&2
    exit 1
fi
if ! "$PYTHON" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)'; then
    echo "OmniLang requires Python 3.10 or newer." >&2
    exit 1
fi

INSTALL_DIR="${HOME}/.local/bin"
mkdir -p "$INSTALL_DIR"
cat > "$INSTALL_DIR/omni" <<EOF
#!/bin/sh
exec "$PYTHON" "$PROJECT_DIR/omni.py" "\$@"
EOF
chmod +x "$INSTALL_DIR/omni"

case ":${PATH}:" in
    *":${INSTALL_DIR}:"*) ;;
    *) echo "Add ${INSTALL_DIR} to PATH to use 'omni' in new terminals." ;;
esac
echo "OmniLang installed. Run 'omni' or 'omni path/to/script.omni'."
