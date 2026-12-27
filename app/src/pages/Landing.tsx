import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Check,
  ChevronDown,
  Hash,
  Headphones,
  Menu,
  MonitorDown,
  Radio,
  ShieldCheck,
  Terminal,
  Volume2,
  X,
} from "lucide-react";
import { NexoraAppIcon } from "@/components/NexoraBrand";
import VoiceStage from "@/components/landing/VoiceStage";
import { trpc } from "@/providers/trpc";
import { Seo } from "@/lib/seo";
import "./Landing.css";

const faqs = [
  [
    "O que é o Nexora?",
    "Um lugar para trocar mensagens, criar comunidades com canais de texto e voz, fazer chamadas de vídeo e compartilhar arquivos.",
  ],
  [
    "Preciso criar uma conta?",
    "Para guardar conversas e participar de comunidades, sim. No Nexora Live, você pode entrar em uma sala temporária usando apenas um apelido.",
  ],
  [
    "Usar o Nexora é gratuito?",
    "Sim. Criar uma conta, conversar e participar de comunidades é gratuito.",
  ],
  [
    "Funciona no celular?",
    "Sim. Você pode acessar o Nexora pelo navegador do celular ou do computador.",
  ],
  [
    "Como controlo quem pode falar comigo?",
    "Você pode bloquear pessoas e denunciar mensagens. Em uma comunidade, os cargos e permissões definem quem pode acessar cada canal.",
  ],
];

const faqSchema = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map(([name, text]) => ({
    "@type": "Question",
    name,
    acceptedAnswer: { "@type": "Answer", text },
  })),
});

function Brand() {
  return (
    <Link to="/" className="nx-brand" aria-label="Nexora, início">
      <NexoraAppIcon decorative />
      Nexora
    </Link>
  );
}

function Features() {
  return (
    <section id="recursos" className="nx-section nx-wrap">
      <p className="nx-label">
        <span />
        Recursos
      </p>
      <h2>Tem lugar pra todo papo.</h2>
      <div className="nx-features">
        <article className="nx-feature nx-chat">
          <div className="nx-sample nx-chat-sample" aria-hidden="true">
            <div className="nx-bubble">
              Bora jogar hoje? <span>20:14</span>
            </div>
            <div className="nx-bubble">
              Tô por aqui! <Check size={14} />
            </div>
          </div>
          <div className="nx-feature-copy">
            <h3>Mensagens</h3>
            <p>
              Chame no privado ou converse em grupo. Respostas, reações e
              arquivos ficam juntos.
            </p>
          </div>
        </article>
        <article className="nx-feature nx-audio" id="voz">
          <div className="nx-sample nx-audio-sample" aria-hidden="true">
            <span className="nx-headset">
              <Headphones />
            </span>
            <span className="nx-wave">
              {[
                11, 20, 32, 16, 38, 52, 27, 40, 18, 31, 48, 34, 15, 24, 37, 19,
                12,
              ].map((h, i) => (
                <i key={i} style={{ height: h }} />
              ))}
            </span>
          </div>
          <div className="nx-feature-copy">
            <h3>Voz e vídeo</h3>
            <p>
              Entre em um canal de voz, ligue a câmera ou compartilhe sua tela
              com a galera.
            </p>
            <Link to="/live">
              Experimentar o Live <ArrowUpRight />
            </Link>
          </div>
        </article>
        <article className="nx-feature nx-rooms" id="comunidades">
          <div className="nx-sample nx-rooms-sample" aria-hidden="true">
            <span>
              <Hash /> geral
            </span>
            <span>
              <Volume2 /> sala de jogos
            </span>
          </div>
          <div className="nx-feature-copy">
            <h3>Comunidades</h3>
            <p>
              Monte seu servidor com canais, convites e cargos para quem
              compartilha seus interesses.
            </p>
            <Link to="/explore">
              Explorar comunidades <ArrowUpRight />
            </Link>
          </div>
        </article>
      </div>
    </section>
  );
}

export default function Landing() {
  const { data: user } = trpc.auth.me.useQuery(undefined, {
    staleTime: 300_000,
    retry: false,
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const destination = user ? "/channels/@me" : "/register";
  const action = user ? "Abrir Nexora" : "Criar conta grátis";

  useEffect(() => {
    if (!menuOpen) return;
    function close(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menuOpen]);

  useEffect(() => {
    const section = window.location.hash.slice(1);
    if (section) document.getElementById(section)?.scrollIntoView();
  }, []);

  return (
    <div className="nexora-landing">
      <Seo
        canonicalPath="/"
        description="Mensagens, canais de voz e comunidades para reunir sua galera. Conheça o Nexora e converse direto do navegador."
      />
      <a href="#conteudo" className="nx-skip">
        Pular para o conteúdo
      </a>
      <header className="nx-header">
        {menuOpen ? (
          <button
            type="button"
            className="nx-menu-scrim"
            aria-label="Fechar menu"
            onClick={() => setMenuOpen(false)}
          />
        ) : null}
        <div className="nx-wrap nx-nav">
          <Brand />
          <nav
            id="nx-site-menu"
            className={menuOpen ? "nx-links is-open" : "nx-links"}
            aria-label="Principal"
            onClick={() => setMenuOpen(false)}
          >
            <a href="#recursos">Recursos</a>
            <a href="#comunidades">Comunidades</a>
            <a href="#seguranca">Segurança</a>
            <Link to="/live" className="nx-live">
              <i />
              Nexora Live
            </Link>
            <a
              href="https://github.com/Gatinho-Dev/Nexora/releases/latest"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Baixar Nexora Desktop no GitHub (abre em nova aba)"
            >
              <MonitorDown size={16} aria-hidden="true" />
              Baixar Desktop
            </a>
          </nav>
          <div className="nx-nav-end">
            <Link className="nx-login" to={user ? "/channels/@me" : "/login"}>
              {user ? "Abrir Nexora" : "Entrar"}
              <ArrowUpRight size={16} />
            </Link>
            <button
              className="nx-menu"
              type="button"
              ref={menuButton}
              aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
              aria-expanded={menuOpen}
              aria-controls="nx-site-menu"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <section className="nx-hero">
          <div className="nx-wrap nx-hero-grid">
            <div className="nx-hero-copy">
              <p className="nx-label">
                <AudioLines />
                Texto, voz e vídeo
              </p>
              <h1>
                Sua galera,
                <br />
                no mesmo <em>canal.</em>
              </h1>
              <p className="nx-lead">
                Mande uma mensagem, abra o microfone e puxe uma cadeira. Aqui
                tem espaço para você e sua comunidade.
              </p>
              <div className="nx-actions">
                <Link className="nx-primary" to={destination}>
                  {action}
                  <ArrowRight />
                </Link>
                <Link className="nx-secondary" to="/live">
                  <Radio />
                  Conhecer o Live
                </Link>
              </div>
            </div>
            <div className="nx-hero-art">
              <VoiceStage />
            </div>
          </div>
        </section>
        <Features />
        <section id="seguranca" className="nx-trust">
          <div className="nx-wrap nx-trust-grid">
            <div>
              <p className="nx-label">
                <ShieldCheck />
                Segurança
              </p>
              <h2>Você decide quem entra na conversa.</h2>
              <Link className="nx-text-link" to="/legal/guidelines">
                Diretrizes da comunidade <ArrowUpRight />
              </Link>
            </div>
            <ul>
              {[
                [
                  "Controle de acesso",
                  "Organize quem entra, fala e modera com cargos e permissões por canal.",
                ],
                [
                  "Denúncias e bloqueios",
                  "Bloqueie um contato ou denuncie uma mensagem direto da conversa.",
                ],
                [
                  "Sessões da conta",
                  "Veja seus dispositivos conectados e encerre sessões que você não reconhece.",
                ],
              ].map(([label, body]) => (
                <li key={label}>
                  <ShieldCheck />
                  <div>
                    <h3>{label}</h3>
                    <p>{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section id="faq" className="nx-wrap nx-section nx-faq">
          <h2>Perguntas frequentes</h2>
          <div>
            <script type="application/ld+json">{faqSchema}</script>
            {faqs.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <ChevronDown />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="nx-end">
          <div className="nx-wrap">
            <h2>Chame sua galera.</h2>
            <Link className="nx-primary" to={destination}>
              {action}
              <ArrowRight />
            </Link>
          </div>
        </section>
      </main>
      <footer className="nx-wrap nx-footer">
        <div className="nx-footer-top">
          <Brand />
          <nav aria-label="Rodapé">
            <Link to="/cli">
              <Terminal size={15} />
              Nexora CLI
            </Link>
            <Link to="/privacy">Privacidade</Link>
            <Link to="/legal/terms">Termos</Link>
            <Link to="/legal/guidelines">Diretrizes</Link>
            <a href="mailto:suporte@nexorachat.cloud">Contato</a>
          </nav>
        </div>
        <div className="nx-credit">
          <img src="/furrys.png" width="32" height="32" alt="" loading="lazy" />
          © {new Date().getFullYear()} Furry's Life Inc.
        </div>
      </footer>
    </div>
  );
}
