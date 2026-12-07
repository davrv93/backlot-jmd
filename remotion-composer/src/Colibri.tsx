import React from "react";
import {
  AbsoluteFill, Audio, OffthreadVideo, Sequence, interpolate,
  staticFile, useCurrentFrame,
} from "remotion";

const FPS = 30;
const W = 1920, H = 1080;
const CLARO = "#f4f4f6";
const TINTA = "#17171c";
const TINTA_NOCHE = "#f2f2f4";

const f = (s: number) => Math.round(s * FPS);

const Escena: React.FC<{
  desde: number; hasta: number; src: string; rate?: number;
  trimBefore?: number; trimAfter?: number; fondo: string; children?: React.ReactNode;
}> = ({ desde, hasta, src, rate = 1, trimBefore, trimAfter, fondo, children }) => (
  <Sequence from={f(desde)} durationInFrames={f(hasta - desde)} layout="none">
    <AbsoluteFill style={{ backgroundColor: fondo }}>
      <OffthreadVideo
        muted src={staticFile(src)} playbackRate={rate}
        trimBefore={trimBefore !== undefined ? f(trimBefore) : undefined}
        trimAfter={trimAfter !== undefined ? f(trimAfter) : undefined}
        style={{ width: "100%", height: "100%", objectFit: "cover" }}
      />
    </AbsoluteFill>
    {children}
  </Sequence>
);

const Rotulo: React.FC<{
  children: React.ReactNode; color?: string; size?: number; x?: number; y?: number;
  peso?: number; aparece?: number; desaparece?: number; ancho?: number;
}> = ({ children, color = TINTA, size = 56, x = 120, y = 860, peso = 600,
        aparece = 0.35, desaparece = 99, ancho = 1200 }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const op = interpolate(t, [aparece, aparece + 0.35, desaparece - 0.3, desaparece], [0, 1, 1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });
  return (
    <div style={{
      position: "absolute", left: x, top: y, width: ancho, opacity: op,
      color, fontFamily: "Inter, Helvetica, Arial, sans-serif", fontSize: size,
      fontWeight: peso, letterSpacing: "-0.01em", lineHeight: 1.12,
      textShadow: color === TINTA_NOCHE ? "0 2px 24px rgba(0,0,0,0.55)" : "none",
    }}>{children}</div>
  );
};

const Contador: React.FC = () => {
  const frame = useCurrentFrame();
  const inicio = f(0.55);
  const paso = f(1.15);
  const n = Math.min(6, Math.max(1, Math.floor((frame - inicio) / paso) + 1));
  const local = (frame - inicio) % paso;
  const op = interpolate(local, [0, 6, paso - 8, paso], [0, 1, 1, 0.55], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });
  if (frame < inicio) return null;
  return (
    <div style={{
      position: "absolute", right: 150, top: 120, opacity: op, textAlign: "center",
      fontFamily: "Inter, Helvetica, Arial, sans-serif", color: TINTA,
    }}>
      <div style={{ fontSize: 150, fontWeight: 700, lineHeight: 1 }}>{n}</div>
      <div style={{ fontSize: 28, fontWeight: 500, letterSpacing: "0.08em", color: "#6b6b74" }}>
        BATIDAS
      </div>
    </div>
  );
};

const Barras: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const crece = (desde: number) => interpolate(t, [desde, desde + 0.8], [0, 1], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });
  const fila = (etiqueta: string, pct: number, desde: number, color: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 14 }}>
      <div style={{ width: 90, fontSize: 32, fontWeight: 600, color: TINTA }}>{etiqueta}</div>
      <div style={{ width: 420 * crece(desde), height: 34, backgroundColor: color, borderRadius: 4 }} />
      <div style={{ fontSize: 34, fontWeight: 600, color: TINTA, opacity: crece(desde) }}>{pct} %</div>
    </div>
  );
  return (
    <div style={{ position: "absolute", left: 1200, bottom: 150 }}>
      {fila("Sube", 25, 0.9, "#7fbf9a")}
      {fila("Baja", 75, 1.6, "#2f5d46")}
    </div>
  );
};

export const Colibri: React.FC = () => {
  const frame = useCurrentFrame();
  const negroEntrada = interpolate(frame, [0, 12], [1, 0], { extrapolateRight: "clamp" });
  const negroSalida = interpolate(frame, [f(29.4), f(30)], [0, 1], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });
  return (
    <AbsoluteFill style={{ backgroundColor: CLARO }}>
      <Escena desde={0} hasta={4} src="colibri/apertura.mp4" rate={0.5} fondo={CLARO}>
        <Rotulo aparece={0.45} desaparece={3.7} y={110} size={50}>40 batidas por segundo: solo ves una mancha.</Rotulo>
      </Escena>

      <Escena desde={4} hasta={9} src="colibri/e2.mp4" rate={0.8} fondo={CLARO}>
        <div style={{
          position: "absolute", left: 110, top: 170,
          fontFamily: "Inter, Helvetica, Arial, sans-serif", color: TINTA,
        }}>
          <div style={{ fontSize: 210, fontWeight: 700, lineHeight: 0.95 }}>38,5</div>
          <div style={{ fontSize: 44, fontWeight: 500, color: "#5f5f68", marginTop: 8 }}>
            batidas por segundo
          </div>
        </div>
        <Rotulo aparece={0.7} desaparece={4.6} y={930} size={34}>
          El colibrí de Anna, medido en Caltech.
        </Rotulo>
      </Escena>

      <Escena desde={9} hasta={17} src="colibri/ala-lenta-limpio.mp4" rate={0.375} fondo={CLARO}>
        <Contador />
        <Rotulo aparece={0.6} desaparece={7.6} y={850}>
          Cámara lenta: 6 batidas por segundo. Cuéntalas.
        </Rotulo>
      </Escena>

      <Escena desde={17} hasta={23} src="colibri/ala-real-limpio.mp4" rate={0.5} fondo={CLARO}>
        <Rotulo aparece={0.5} desaparece={5.6} y={110}>Velocidad real: 38 batidas por segundo.</Rotulo>
      </Escena>

      <Escena desde={23} hasta={27.5} src="colibri/e5.mp4" rate={0.889} fondo={CLARO}>
        <Barras />
        <Rotulo aparece={0.4} desaparece={4.2} y={110} size={44}>
          Sube 25 %, baja 75 %: ahí está la sustentación.
        </Rotulo>
      </Escena>

      <Escena desde={27.5} hasta={30} src="colibri/noche.mp4" rate={0.8} fondo={"#000000"}>
        <Rotulo color={TINTA_NOCHE} aparece={0.5} desaparece={2.6} y={800} size={52}>
          Un ciclo que se puede contar.
        </Rotulo>
        <div style={{
          position: "absolute", left: 120, bottom: 80, color: "#8a8a92",
          fontFamily: "Inter, Helvetica, Arial, sans-serif", fontSize: 24,
        }}>
          Taller Diseño y Edición con IA · fuentes: Caltech, PMC6157961
        </div>
      </Escena>

      <Audio
        src={staticFile("colibri/music.mp3")} loop
        volume={(fr) => interpolate(fr, [f(28.4), f(30)], [0.5, 0], {
          extrapolateLeft: "clamp", extrapolateRight: "clamp",
        })}
      />

      <AbsoluteFill style={{ backgroundColor: "#000", opacity: negroEntrada, pointerEvents: "none" }} />
      <AbsoluteFill style={{ backgroundColor: "#000", opacity: negroSalida, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};
