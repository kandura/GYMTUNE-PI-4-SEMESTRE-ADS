import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, login } from "../api";

function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Entrar | GymTune";
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await login({ email, password, rememberMe });
      navigate("/", { replace: true });
    } catch (error) {
      const message = error instanceof ApiError
        ? error.status === 401
          ? "E-mail ou senha inválidos."
          : error.status === 429
            ? "Muitas tentativas. Aguarde 15 minutos e tente novamente."
            : error.status === 404
              ? "A rota de autenticação ainda não está disponível no backend."
              : "Não foi possível entrar. Tente novamente mais tarde."
        : "Não foi possível conectar à API.";
      setFeedback(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="pagina-login">
      <header className="login-cabecalho">
        <Link className="marca" to="/" aria-label="GymTune, início"><span className="marca-icone" aria-hidden="true">GT</span><span>Gym<span className="marca-destaque">Tune</span></span></Link>
        <Link className="login-voltar" to="/">Voltar à home <ArrowRight size={14} aria-hidden="true" /></Link>
      </header>

      <main className="login-layout">
        <section className="login-apresentacao" aria-labelledby="login-chamada">
          <img src="https://images.unsplash.com/photo-1579758629938-03607ccdbaba?auto=format&fit=crop&w=1100&q=85" alt="Atleta treinando em uma academia" className="login-foto" />
          <div className="login-copy"><p className="login-kicker">SEU RITMO CONTINUA</p><h1 id="login-chamada">Volte para a sua trilha.</h1><p>Seus treinos, seus pontos e seu grupo, no mesmo ritmo.</p>
            <div className="login-metricas"><span>Treino conectado</span><span>Conquistas do grupo</span></div>
          </div>
        </section>

        <section className="login-conteudo" aria-labelledby="login-titulo">
          <span className="login-etiqueta">ÁREA DO ALUNO</span>
          <h2 id="login-titulo">Bem-vinda de volta</h2>
          <p className="login-subtitulo">Entre para acompanhar seu próximo treino.</p>
          <form className="login-formulario" onSubmit={handleSubmit}>
            <label htmlFor="email">E-mail</label>
            <input id="email" name="email" type="email" placeholder="voce@email.com" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <label htmlFor="senha">Senha</label>
            <input id="senha" name="senha" type="password" placeholder="Sua senha" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
            <div className="login-opcoes">
              <label className="lembrar"><input type="checkbox" name="lembrar" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} /> Lembrar de mim</label>
              <span className="recuperacao-pendente">Recuperação indisponível</span>
            </div>
            <button className="login-botao" type="submit" disabled={submitting}>{submitting ? <><LoaderCircle size={15} className="loading-icon" aria-hidden="true" /> Entrando...</> : "Entrar"}</button>
            {feedback && <p className="login-mensagem" role="alert">{feedback}</p>}
          </form>
          <p className="login-aviso">Ainda não tem conta? <Link to="/cadastro">Cadastre-se</Link></p>
        </section>
      </main>

      <footer className="login-rodape"><span>GymTune · Seu treino, no seu ritmo.</span><Link to="/">Voltar ao início</Link></footer>
    </div>
  );
}

export default LoginPage;