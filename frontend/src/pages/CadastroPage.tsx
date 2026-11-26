import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { ApiError, cadastrar } from "../api";
import type { CampoCadastro, CadastroRequest } from "../types";

const mensagensCampos: Record<CampoCadastro, string> = {
  nome_completo: "Informe um nome com 2 a 150 caracteres, sem contar espaços nas extremidades.",
  email: "Informe um e-mail válido com até 254 caracteres.",
  senha: "Informe uma senha com 12 a 128 caracteres.",
};

function CadastroPage() {
  const [dados, setDados] = useState<CadastroRequest>({ nome_completo: "", email: "", senha: "" });
  const [enviando, setEnviando] = useState(false);
  const [sucesso, setSucesso] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [erros, setErros] = useState<Partial<Record<CampoCadastro, string>>>({});
  const envioEmAndamento = useRef(false);

  useEffect(() => {
    document.title = "Cadastro | GymTune";
  }, []);

  function atualizarCampo(campo: CampoCadastro, valor: string) {
    setDados((atual) => ({ ...atual, [campo]: valor }));
    setErros((atuais) => ({ ...atuais, [campo]: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (envioEmAndamento.current) return;
    const errosLocais: Partial<Record<CampoCadastro, string>> = {};
    const tamanhoNome = Array.from(dados.nome_completo.trim()).length;
    const tamanhoSenha = Array.from(dados.senha).length;
    if (tamanhoNome < 2 || tamanhoNome > 150) errosLocais.nome_completo = mensagensCampos.nome_completo;
    if (tamanhoSenha < 12 || tamanhoSenha > 128) errosLocais.senha = mensagensCampos.senha;
    if (Object.keys(errosLocais).length) {
      setErros(errosLocais);
      setFeedback("Revise os campos indicados.");
      return;
    }
    envioEmAndamento.current = true;
    setEnviando(true);
    setFeedback(null);
    setErros({});
    try {
      await cadastrar(dados);
      setDados((atual) => ({ ...atual, senha: "" }));
      setSucesso(true);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 409) {
          setErros({ email: "Este e-mail já está cadastrado." });
          setFeedback("Este e-mail já está cadastrado.");
        } else if (error.status === 422 && error.validacao && Object.keys(error.validacao.campos).length) {
          setErros(error.validacao.campos);
          setFeedback(error.validacao.outros
            ? "Revise os campos indicados. Não foi possível validar outros dados."
            : "Revise os campos indicados.");
        } else if (error.status === 422) {
          setFeedback("Não foi possível validar os dados. Revise as informações e tente novamente.");
        } else if (error.status === 503) {
          setFeedback("Serviço indisponível. Não foi possível confirmar o cadastro; a conta pode ter sido criada. Tente entrar ou verifique antes de enviar novamente.");
        } else if (error.status >= 500 && error.status < 600) {
          setFeedback("Não foi possível confirmar o cadastro. A conta pode ter sido criada; tente entrar ou verifique antes de enviar novamente.");
        } else {
          setFeedback("Não foi possível concluir o cadastro. Tente novamente mais tarde.");
        }
      } else {
        setFeedback("Não foi possível confirmar o cadastro. A conta pode ter sido criada; tente entrar ou verifique antes de enviar novamente.");
      }
    } finally {
      envioEmAndamento.current = false;
      setEnviando(false);
    }
  }

  return (
    <div className="pagina-login pagina-cadastro">
      <header className="login-cabecalho">
        <Link className="marca" to="/" aria-label="GymTune, início"><span className="marca-icone" aria-hidden="true">GT</span><span>Gym<span className="marca-destaque">Tune</span></span></Link>
        <Link className="login-voltar" to="/login">Voltar ao login <ArrowRight size={14} aria-hidden="true" /></Link>
      </header>

      <main className="login-layout">
        <section className="login-apresentacao" aria-labelledby="cadastro-chamada">
          <img src="https://images.unsplash.com/photo-1579758629938-03607ccdbaba?auto=format&fit=crop&w=1100&q=85" alt="Atleta treinando em uma academia" className="login-foto" />
          <div className="login-copy"><p className="login-kicker">COMECE NO SEU RITMO</p><h1 id="cadastro-chamada">Sua jornada começa aqui.</h1><p>Crie sua conta para acompanhar seus treinos e conquistas.</p>
            <div className="login-metricas"><span>Treino conectado</span><span>Conquistas do grupo</span></div>
          </div>
        </section>

        <section className="login-conteudo" aria-labelledby="cadastro-titulo">
          <span className="login-etiqueta">ÁREA DO ALUNO</span>
          <h2 id="cadastro-titulo">Crie sua conta</h2>
          {sucesso ? (
            <div role="status">
              <p className="login-subtitulo">Cadastro realizado com sucesso. Faça login para continuar.</p>
              <p className="login-aviso"><Link to="/login">Ir para login</Link></p>
            </div>
          ) : (
            <>
              <p className="login-subtitulo">Preencha seus dados para começar.</p>
              <form className="login-formulario" onSubmit={handleSubmit} noValidate>
                <label htmlFor="nome_completo">Nome completo</label>
                <input id="nome_completo" name="nome_completo" autoComplete="name" value={dados.nome_completo} onChange={(event) => atualizarCampo("nome_completo", event.target.value)} required aria-invalid={Boolean(erros.nome_completo)} aria-describedby={`nome-ajuda${erros.nome_completo ? " nome-erro" : ""}`} />
                <p id="nome-ajuda" className="cadastro-ajuda">De 2 a 150 caracteres, sem contar espaços nas extremidades.</p>
                {erros.nome_completo && <p id="nome-erro" className="cadastro-erro">{erros.nome_completo}</p>}

                <label htmlFor="email">E-mail</label>
                <input id="email" name="email" type="email" autoComplete="email" value={dados.email} onChange={(event) => atualizarCampo("email", event.target.value)} required aria-invalid={Boolean(erros.email)} aria-describedby={`email-ajuda${erros.email ? " email-erro" : ""}`} />
                <p id="email-ajuda" className="cadastro-ajuda">Informe um e-mail válido de até 254 caracteres.</p>
                {erros.email && <p id="email-erro" className="cadastro-erro">{erros.email}</p>}

                <label htmlFor="senha">Senha</label>
                <input id="senha" name="senha" type="password" autoComplete="new-password" value={dados.senha} onChange={(event) => atualizarCampo("senha", event.target.value)} required aria-invalid={Boolean(erros.senha)} aria-describedby={`senha-ajuda${erros.senha ? " senha-erro" : ""}`} />
                <p id="senha-ajuda" className="cadastro-ajuda">De 12 a 128 caracteres.</p>
                {erros.senha && <p id="senha-erro" className="cadastro-erro">{erros.senha}</p>}

                <button className="login-botao" type="submit" disabled={enviando}>{enviando ? <><LoaderCircle size={15} className="loading-icon" aria-hidden="true" /> Enviando...</> : "Criar conta"}</button>
                {feedback && <p className="login-mensagem" role="alert">{feedback}</p>}
              </form>
              <p className="login-aviso">Já tem conta? <Link to="/login">Entrar</Link></p>
            </>
          )}
        </section>
      </main>

      <footer className="login-rodape"><span>GymTune · Seu treino, no seu ritmo.</span><Link to="/">Voltar ao início</Link></footer>
    </div>
  );
}

export default CadastroPage;
