#!/bin/sh
cd "$(dirname "$0")"
echo "Valle Grande en http://localhost:8080  (Ctrl+C para cerrar)"
(xdg-open http://localhost:8080 || open http://localhost:8080) >/dev/null 2>&1 &
python3 -m http.server 8080
