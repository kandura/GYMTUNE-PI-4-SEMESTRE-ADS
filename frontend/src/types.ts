export interface DashboardResponse {
  user: {
    fullName: string;
    academyName: string;
    unitName: string;
  };
  radio: {
    name: string;
    style: string;
    currentTrack: string | null;
    online: boolean;
  } | null;
  session: {
    elapsedSeconds: number;
    blockMinutes: number;
    pointsPerBlock: number;
    pendingPoints: number;
  } | null;
  todayCheckin: {
    checkedInAt: string;
    points: number;
    streakDays: number;
  } | null;
  weeklyPoints: {
    total: number;
    music: number;
    checkins: number;
  };
  weeklyRanking: Array<{
    position: number;
    displayName: string;
    checkins: number;
    musicMinutes: number;
    points: number;
    currentUser: boolean;
  }>;
  activeChallenge: {
    groupName: string;
    title: string;
    criterion: string;
    currentDay: number;
    durationDays: number;
    daysRemaining: number;
    userPosition: number;
    userCheckins: number;
    memberInitials: string[];
  } | null;
}

export interface LoginRequest {
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface CadastroRequest {
  nome_completo: string;
  email: string;
  senha: string;
}

export type CampoCadastro = keyof CadastroRequest;

export interface ValidacaoCadastro {
  campos: Partial<Record<CampoCadastro, string>>;
  outros: boolean;
}