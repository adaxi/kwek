"""Makes packages/shared/assets/time-zones.json: the position of the city of each time zone, for
sunrise and sunset (FR-61). Run: python3 tools/time-zones.py (needs the system's time zone files,
which are in the public domain)."""

import json
import re
from pathlib import Path

OUTPUT = Path(__file__).resolve().parents[1] / 'packages/shared/assets/time-zones.json'


def degrees(text):
    """From ±DDMM, ±DDDMM, ±DDMMSS or ±DDDMMSS."""
    sign, digits = text[0], text[1:]
    seconds = digits[-2:] if len(digits) > 5 else '0'
    digits = digits[:-2] if len(digits) > 5 else digits
    value = int(digits[:-2]) + int(digits[-2:]) / 60 + int(seconds) / 3600
    return round(-value if sign == '-' else value, 1)


zones = {}
for line in Path('/usr/share/zoneinfo/zone.tab').read_text().splitlines():
    if line and not line.startswith('#'):
        _, position, name, *_ = line.split('\t')
        zones[name] = [degrees(part) for part in re.findall(r'[+-]\d+', position)]
rows = ',\n'.join(f'  {json.dumps(name)}: {json.dumps(at)}' for name, at in sorted(zones.items()))
OUTPUT.write_text('{\n' + rows + '\n}\n')
