#!/usr/bin/env bash
# Inicia o GymTune (Linux/Mac). Uso: ./iniciar.sh
set -e
cd "$(dirname "$0")"
if command -v docker >/dev/null 2>&1; then
  echo "Ligando o PostgreSQL com Docker..."
  docker compose up -d
  sleep 6
else
  echo "Docker não encontrado. Vou usar o PostgreSQL instalado (banco/usuário/senha: gymtune). Veja o README se der erro."
fi
cd backend
[ -d .venv ] || python3 -m venv .venv
source .venv/bin/activate
python -m pip install -q -r requirements.txt
echo ""
echo "Pronto! Abra no navegador: http://localhost:8000"
echo "Login de teste: marina@gymtune.app / senha12345   (Ctrl+C para parar)"
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
