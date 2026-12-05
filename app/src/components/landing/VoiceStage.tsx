import { Radio, UsersRound } from "lucide-react";
import landscape from "@/assets/landing/observatorio.webp";
import smallLandscape from "@/assets/landing/observatorio-small.webp";
import "./VoiceStage.css";

const participants = [
  { name: "Luna", speaking: true },
  { name: "Bia", speaking: false },
  { name: "Theo", speaking: false },
];

export default function VoiceStage() {
  return (
    <figure className="voice-stage" role="img" aria-label="Prévia do canal de voz Observatório, do Clube da Meia-Noite. Luna conversa com Bia e Theo.">
      <img
        className="voice-stage__art"
        src={landscape}
        srcSet={`${smallLandscape} 550w, ${landscape} 920w`}
        sizes="(max-width: 760px) 94vw, (max-width: 1100px) 52vw, 650px"
        width="920"
        height="690"
        fetchPriority="high"
        alt=""
      />
      <div className="voice-stage__top" aria-hidden="true">
        <span className="voice-stage__badge"><i />Canal de voz</span>
        <Radio size={24} strokeWidth={1.6} />
      </div>
      <figcaption className="voice-stage__caption" aria-hidden="true">
        <div className="voice-stage__room">
          <span className="voice-stage__server">Clube da Meia-Noite</span>
          <strong>Observatório</strong>
        </div>
        <div className="voice-stage__members">
          <ul className="voice-stage__list">
            {participants.map((person, index) => (
              <li className={person.speaking ? "is-speaking" : ""} key={person.name}>
                <span className={`voice-stage__avatar voice-stage__avatar--${index}`} />
                <span>{person.name}</span>
                {person.speaking && <span className="voice-stage__wave"><i /><i /><i /><i /></span>}
              </li>
            ))}
          </ul>
          <span className="voice-stage__count"><UsersRound size={16} />3</span>
        </div>
      </figcaption>
    </figure>
  );
}
