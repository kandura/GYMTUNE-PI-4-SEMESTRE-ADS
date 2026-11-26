import { useEffect, useState } from "react";
import { Activity, AudioLines, Check, CircleAlert, LoaderCircle, Music2, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { ApiError, getDashboard } from "../api";
import type { DashboardResponse } from "../types";

type DashboardState =
  | { status: "loading" }
  | { status: "error"; error: unknown }
  | { status: "ready"; data: DashboardResponse };

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("pt-BR");
}

function Header({ name }: { name?: string }) {
  return (
    <header className="cabecalho">
      <Link className="marca" to="/" aria-label="GymTune, início">
        <span className="marca-icone" aria-hidden="true">GT</span>
        <span>Gym<span className="marca-destaque">Tune</span></span>
      </Link>
      <nav className="menu" aria-label="Navegação principal">
        <a className="menu-ativo" href="#inicio">Início</a>
        <a href="#ranking">Ranking</a>
        <a href="#desafio">Desafios</a>
        <a href="#radio">Rádios</a>
      </nav>
      {name
        ? <div className="perfil" aria-label={`Perfil de ${name}`}><span className="perfil-avatar" aria-hidden="true">{initials(name)}</span><span className="perfil-nome">{name}</span></div>
        : <Link className="perfil-entrar" to="/login">Entrar</Link>}
    </header>
  );
}

function DashboardLoading() {
  return (
    <main className="painel home-state" aria-live="polite" aria-busy="true">
      <LoaderCircle className="loading-icon" size={28} aria-hidden="true" />
      <h1>Carregando seu início</h1>
      <p className="texto-suave">Buscando seus dados de treino e pontuação.</p>
    </main>
  );
}

function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  const status = error instanceof ApiError ? error.status : null;
  const message = status === 401
    ? "Entre na sua conta para consultar seus dados."
    : status === 404
      ? "A rota de dados da home ainda não está disponível no backend."
      : "Não foi possível conectar à API agora.";

  return (
    <main className="painel home-state" aria-live="polite">
      <CircleAlert className="error-icon" size={30} aria-hidden="true" />
      <h1>Seu início ainda não carregou</h1>
      <p className="texto-suave">{message}</p>
      <div className="home-state-actions">
        <button className="link-acao retry-button" type="button" onClick={retry}>
          <RefreshCw size={14} aria-hidden="true" /> Tentar novamente
        </button>
        <Link className="link-acao" to="/login">Ir para login <span aria-hidden="true">→</span></Link>
      </div>
    </main>
  );
}

function HomeDashboard({ data }: { data: DashboardResponse }) {
  const { user, radio, session, todayCheckin, weeklyPoints, weeklyRanking, activeChallenge } = data;
  const now = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const progress = session ? Math.min(100, Math.round((session.elapsedSeconds % (session.blockMinutes * 60)) / (session.blockMinutes * 60) * 100)) : 0;

  return (
    <>
      <Header name={user.fullName} />
      <main className="painel" id="inicio">
        <section className="boas-vindas" aria-labelledby="titulo-inicio">
          <div>
            <p className="sobretitulo">{now}</p>
            <h1 id="titulo-inicio">Bom treino, {user.fullName.split(" ")[0]}.</h1>
            <p className="subtitulo">{user.academyName} <span>·</span> {user.unitName}</p>
          </div>
        </section>

        <section className="conexao" id="radio" aria-label="Ponto de rádio atual">
          <span className="conexao-sinal" aria-hidden="true"><AudioLines size={19} /></span>
          {radio ? (
            <>
              <span className="conexao-texto"><strong>{radio.online ? "Conectada" : "Desconectada"} ao {radio.name}</strong><small>{radio.style}{radio.currentTrack ? ` · ${radio.currentTrack}` : ""}</small></span>
              <span className="estado-online"><span aria-hidden="true" />{radio.online ? "Online" : "Offline"}</span>
            </>
          ) : (
            <span className="conexao-texto"><strong>Nenhum ponto de rádio informado</strong><small>O status aparecerá quando a API fornecer essa informação.</small></span>
          )}
        </section>

        <div className="grade-painel">
          <section className="bloco sessao" id="treino" aria-labelledby="titulo-sessao">
            <div className="bloco-topo"><div><p className="sobretitulo">SEU TREINO</p><h2 id="titulo-sessao">Sessão de treino</h2></div>
              {session && <span className="estado-treino"><span aria-hidden="true" />Ativa</span>}
            </div>
            {session ? (
              <>
                <div className="tempo"><strong>{formatDuration(session.elapsedSeconds)}</strong><span>de {session.blockMinutes}:00</span></div>
                <p className="texto-suave">Tempo acumulado nesta sessão.</p>
                <div className="barra-progresso" role="img" aria-label={`${progress}% do bloco concluído`}><span style={{ width: `${progress}%` }} /></div>
                <div className="sessao-rodape"><p><strong>+{session.pointsPerBlock} pts</strong> a cada {session.blockMinutes} min<small>{session.pendingPoints} pts pendentes</small></p></div>
              </>
            ) : <p className="estado-vazio">Nenhuma sessão ativa.</p>}
          </section>

          <section className="bloco resumo" id="pontos" aria-labelledby="titulo-pontos">
            <div className="bloco-topo"><div><p className="sobretitulo">SEUS PONTOS</p><h2 id="titulo-pontos">Esta semana</h2></div><Activity className="resumo-icone" size={25} aria-hidden="true" /></div>
            <p className="total-pontos">{weeklyPoints.total} <span>pts</span></p>
            <div className="divisao-pontos"><div><span>Música</span><strong>{weeklyPoints.music} pts</strong></div><div><span>Check-ins</span><strong>{weeklyPoints.checkins} pts</strong></div></div>
          </section>

          <section className="bloco checkin" aria-labelledby="titulo-checkin">
            {todayCheckin ? <div className="checkin-icone" aria-hidden="true"><Check size={19} /></div> : <div className="checkin-icone checkin-pendente" aria-hidden="true">·</div>}
            <div><p className="sobretitulo">PRESENÇA</p><h2 id="titulo-checkin">{todayCheckin ? "Check-in confirmado" : "Sem check-in hoje"}</h2>
              {todayCheckin && <p className="texto-suave">{formatTime(todayCheckin.checkedInAt)} <span>·</span> +{todayCheckin.points} pts</p>}
            </div>
            {todayCheckin && <span className="sequencia"><strong>{todayCheckin.streakDays}</strong><small>dias seguidos</small></span>}
          </section>

          <section className="bloco ranking" id="ranking" aria-labelledby="titulo-ranking">
            <div className="bloco-topo"><div><p className="sobretitulo">{user.academyName}</p><h2 id="titulo-ranking">Ranking da semana</h2></div><Music2 className="resumo-icone" size={23} aria-hidden="true" /></div>
            <ol className="lista-ranking">
              {weeklyRanking.length ? weeklyRanking.map((member, index) => (
                <li className={member.currentUser ? "linha-voce" : ""} key={`${member.position}-${member.displayName}`}>
                  <span className="posicao">{member.position}</span><span className={`ranking-avatar ${["coral", "verde", "amarelo", "azul"][index % 4]}`}>{initials(member.displayName)}</span>
                  <span className="membro"><strong>{member.currentUser ? "Você" : member.displayName}</strong><small>{member.checkins} check-ins · {member.musicMinutes} min</small></span><strong className="pontuacao">{member.points}</strong>
                </li>
              )) : <li className="ranking-vazio">Ainda não há posições para este período.</li>}
            </ol>
          </section>

          <section className="bloco desafio" id="desafio" aria-labelledby="titulo-desafio">
            <div className="bloco-topo"><div><p className="sobretitulo">SEU GRUPO</p><h2 id="titulo-desafio">{activeChallenge?.groupName ?? "Desafios"}</h2></div>
              {activeChallenge && <span className="grupo-membros">{activeChallenge.memberInitials.join(" · ")}</span>}
            </div>
            {activeChallenge ? (
              <>
                <div className="cartao-desafio"><div className="desafio-info"><span>{activeChallenge.title}</span><span>{activeChallenge.criterion}</span></div>
                  <p className="dia-desafio">Dia <strong>{activeChallenge.currentDay}</strong> <span>de {activeChallenge.durationDays}</span></p>
                  <div className="barra-desafio" role="img" aria-label={`${Math.round(activeChallenge.currentDay / activeChallenge.durationDays * 100)}% do desafio concluído`}><span style={{ width: `${Math.min(100, activeChallenge.currentDay / activeChallenge.durationDays * 100)}%` }} /></div>
                  <p className="texto-suave">{activeChallenge.daysRemaining} dias restantes</p>
                </div>
                <div className="posicao-grupo"><span>Sua posição no grupo</span><strong>{activeChallenge.userPosition}º lugar <span>·</span> {activeChallenge.userCheckins} check-ins</strong></div>
              </>
            ) : <p className="estado-vazio">Nenhum desafio ativo no momento.</p>}
          </section>
        </div>
        <section className="historico" aria-label="Origem dos dados"><span>Informações atualizadas pela sua conta.</span><span className="historico-origem">API GymTune</span></section>
      </main>
    </>
  );
}

function HomePage() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<DashboardState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    document.title = "Início | GymTune";
    setState({ status: "loading" });
    getDashboard().then((data) => {
      if (active) setState({ status: "ready", data });
    }).catch((error: unknown) => {
      if (active) setState({ status: "error", error });
    });
    return () => { active = false; };
  }, [attempt]);

  if (state.status === "loading") {
    return <><Header /><DashboardLoading /></>;
  }
  if (state.status === "error") {
    return <><Header /><DashboardError error={state.error} retry={() => setAttempt((value) => value + 1)} /></>;
  }
  return <HomeDashboard data={state.data} />;
}

export default HomePage;