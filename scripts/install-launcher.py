#!/usr/bin/env python3
"""Install an optional per-user Fedora application-menu entry."""
from pathlib import Path

root = Path(__file__).resolve().parents[1]
# Desktop Entry Exec has its own quoting/field-code rules, not shell quoting.
value = str(root / 'launch.sh').replace('\\', '\\\\').replace('"', '\\"').replace('`', '\\`').replace('$', '\\$').replace('%', '%%')
target = Path.home() / '.local/share/applications/offline-ifc-viewer.desktop'
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text('[Desktop Entry]\nType=Application\nName=Offline IFC Viewer\n'
                  'Comment=Open local IFC files privately\n'
                  f'Exec="{value}"\nTerminal=true\nIcon=applications-graphics\n'
                  'Categories=Graphics;3DGraphics;\n', encoding='utf-8')
print('Installed user application-menu entry for Offline IFC Viewer.')
