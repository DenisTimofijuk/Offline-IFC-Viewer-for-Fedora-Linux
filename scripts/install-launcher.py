#!/usr/bin/env python3
"""Install or remove the per-user Fedora application-menu entry."""
import argparse
import os
from pathlib import Path


def desktop_string(value):
    return str(value).replace('\\', '\\\\').replace('\n', '\\n').replace('\r', '\\r').replace('\t', '\\t')


def exec_argument(value):
    # First Exec quoting, then Desktop Entry string escaping; no shell is used.
    quoted = str(value).replace('\\', '\\\\').replace('"', '\\"').replace('`', '\\`').replace('$', '\\$').replace('%', '%%')
    return desktop_string('"' + quoted + '"')


def install(root, data_home):
    if not (root / 'dist/index.html').is_file():
        raise ValueError('Build the offline assets first with npm run build.')
    target = data_home / 'applications/offline-ifc-viewer.desktop'
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text('[Desktop Entry]\nVersion=1.0\nType=Application\nName=Offline IFC Viewer\n'
                      'Comment=View and inspect local IFC files offline\n'
                      f'Exec=python3 {exec_argument(root / "server.py")}\n'
                      f'Icon={desktop_string(root / "dist/icon.svg")}\n'
                      'Terminal=true\nCategories=Graphics;3DGraphics;\nStartupNotify=false\n', encoding='utf-8')
    return target


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--uninstall', action='store_true')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    data_home = Path(os.environ.get('XDG_DATA_HOME') or Path.home() / '.local/share')
    if not data_home.is_absolute():
        parser.exit(1, 'XDG_DATA_HOME must be absolute.\n')
    if args.uninstall:
        (data_home / 'applications/offline-ifc-viewer.desktop').unlink(missing_ok=True)
        print('Removed the user application-menu entry.')
    else:
        try: install(root, data_home)
        except ValueError as error: parser.exit(1, str(error) + '\n')
        print('Installed Offline IFC Viewer in the user application menu.')


if __name__ == '__main__':
    main()
