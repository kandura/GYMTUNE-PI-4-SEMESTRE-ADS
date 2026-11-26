import type { CadastroRequest, CampoCadastro, DashboardResponse, LoginRequest, ValidacaoCadastro } from "./types";

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly validacao?: ValidacaoCadastro) {
    super(`Request failed with status ${status}`);
    this.name = "ApiError";
  }
}

const mensagensValidacao: Record<CampoCadastro, Partial<Record<string, string>>> = {
  nome_completo: {
    missing: "Informe o nome completo.",
    string_type: "Informe o nome completo em texto.",
    string_too_short: "O nome deve ter pelo menos 2 caracteres, sem contar espaços nas extremidades.",
    string_too_long: "O nome deve ter no máximo 150 caracteres, sem contar espaços nas extremidades.",
  },
  email: {
    missing: "Informe o e-mail.",
    string_type: "Informe o e-mail em texto.",
    string_too_short: "O e-mail é menor que o permitido pelo servidor.",
    string_too_long: "O e-mail deve ter no máximo 254 caracteres.",
    value_error: "O servidor recusou este e-mail. Verifique o endereço informado.",
  },
  senha: {
    missing: "Informe a senha.",
    string_type: "Informe a senha em texto.",
    string_too_short: "A senha deve ter pelo menos 12 caracteres.",
    string_too_long: "A senha deve ter no máximo 128 caracteres.",
  },
};

const mensagensEmail: Record<string, string> = {
  "value is not a valid email address: The part after the @-sign is not valid. It should have a period.":
    "O domínio do e-mail deve conter um ponto.",
  "value is not a valid email address: An email address cannot have two periods in a row.":
    "O e-mail não pode conter dois pontos consecutivos.",
  "value is not a valid email address: An email address cannot have a hyphen immediately after the @-sign.":
    "O domínio do e-mail não pode começar com hífen.",
};

function detalhesValidacao(data: unknown): ValidacaoCadastro | undefined {
  if (typeof data !== "object" || data === null || !("detail" in data) || !Array.isArray(data.detail) || !data.detail.length) {
    return undefined;
  }
  const campos: Partial<Record<CampoCadastro, string>> = {};
  let outros = false;
  for (const item of data.detail) {
    if (
      typeof item !== "object" || item === null ||
      !("loc" in item) || !Array.isArray(item.loc) || item.loc.length !== 2 ||
      item.loc[0] !== "body" || !("type" in item) || typeof item.type !== "string" ||
      !("msg" in item) || typeof item.msg !== "string"
    ) {
      outros = true;
      continue;
    }
    const campo: unknown = item.loc[1];
    if (campo === "nome_completo" || campo === "email" || campo === "senha") {
      const mensagens = mensagensValidacao[campo];
      let mensagem = Object.hasOwn(mensagens, item.type) ? mensagens[item.type] : undefined;
      if (campo === "email" && item.type === "value_error" && Object.hasOwn(mensagensEmail, item.msg)) {
        mensagem = mensagensEmail[item.msg];
      }
      if (mensagem) {
        campos[campo] = mensagem;
      } else {
        outros = true;
      }
    } else {
      outros = true;
    }
  }
  return { campos, outros };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    let validacao: ValidacaoCadastro | undefined;
    if (response.status === 422) {
      try {
        validacao = detalhesValidacao(await response.json() as unknown);
      } catch {
        validacao = undefined;
      }
    }
    throw new ApiError(response.status, validacao);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export function getDashboard(): Promise<DashboardResponse> {
  return request<DashboardResponse>("/dashboard", { cache: "no-store" });
}

export function login(credentials: LoginRequest): Promise<void> {
  return request<void>("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });
}

export function cadastrar(dados: CadastroRequest): Promise<void> {
  return request<void>("/users", {
    method: "POST",
    body: JSON.stringify(dados),
  });
}