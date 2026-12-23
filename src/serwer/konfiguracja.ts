export type Konfiguracja = {
  grampsUrl: string;
  port: number;
  katalog: string;
  sekret: string;
  access: { zespol: string; aud: string } | null;
};

/** Czyta ustawienia. Przy braku czegoś ważnego przerywa start i mówi, której zmiennej brakuje. */
export function wczytaj(env: Record<string, string | undefined>): Konfiguracja {
  const wymagana = (nazwa: string) => {
    const v = env[nazwa]?.trim();
    if (!v) throw new Error(`Brakuje zmiennej ${nazwa}. Opis jest w docs/uruchomienie.md.`);
    return v;
  };
  const sekret = wymagana('SESSION_SECRET');
  if (sekret.length < 32) throw new Error('SESSION_SECRET musi mieć co najmniej 32 znaki.');
  return {
    grampsUrl: (env.GRAMPS_URL?.trim() || 'http://grampsweb:5000').replace(/\/+$/, ''),
    port: Number(env.PORT || 80),
    katalog: env.KATALOG?.trim() || '/data',
    sekret,
    access: env.CF_ACCESS === 'wylaczone'
      ? null
      : { zespol: wymagana('CF_ACCESS_TEAM'), aud: wymagana('CF_ACCESS_AUD') },
  };
}
