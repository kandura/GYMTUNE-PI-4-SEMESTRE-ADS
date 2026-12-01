"""Troca a música de um rádio da academia.

Exemplos (rode dentro da pasta backend):
  python definir_musica.py --listar
  python definir_musica.py 2 http://ice1.somafm.com/metal-128-mp3     # rádio da internet sem propaganda
  python definir_musica.py 3 https://sua-radio.com/stream.mp3          # qualquer link de stream mp3/aac
  python definir_musica.py 4 jamendo:rock,pop                          # playlist da API do Jamendo (precisa de JAMENDO_CLIENT_ID)
Usa o mesmo banco PostgreSQL do site (DATABASE_URL, ou o padrão gymtune:gymtune@localhost:5432/gymtune).
"""
import sys

from app.db import connect, init_db


def main() -> None:
    con = connect()
    init_db(con)
    if len(sys.argv) == 2 and sys.argv[1] == "--listar":
        for r in con.execute("SELECT id, nome, estilo, stream_url FROM ponto_radio ORDER BY id"):
            print(f"{r['id']}  {r['nome']:<20} {r['estilo']:<18} {r['stream_url']}")
        return
    if len(sys.argv) != 3:
        print(__doc__)
        return
    rid, url = int(sys.argv[1]), sys.argv[2]
    if not (url.startswith("http") or url.startswith("jamendo:")):
        sys.exit("O link precisa começar com http, https ou jamendo:")
    con.execute("UPDATE ponto_radio SET stream_url=? WHERE id=?", (url, rid))
    con.commit()
    print(f"Rádio {rid} agora toca: {url}")


if __name__ == "__main__":
    main()
