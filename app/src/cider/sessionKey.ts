// O armazenamento por aba permite retomar a sessão sem disputar a vaga entre abas.
export const LISTEN_SESSION_KEY = "cider:listen";

export function hasStoredListenSession(): boolean {
  try {
    return Boolean(window.sessionStorage.getItem(LISTEN_SESSION_KEY));
  } catch {
    return false;
  }
}
