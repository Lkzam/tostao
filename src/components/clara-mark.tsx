/** Lia, assistente do Tostão: cabelo chanel, franja de lado e presilha de moeda. */
const BASE =
  "M7 0h8v1h-8zM5 1h12v1h-12zM4 2h14v1h-14zM3 3h16v1h-16zM2 4h13v1h-13zM18 4h2v1h-2zM2 5h13v1h-13zM16 5h1v1h-1zM18 5h2v1h-2zM1 6h14v1h-14zM18 6h3v1h-3zM1 7h20v1h-20zM1 8h9v1h-9zM18 8h3v1h-3zM1 9h7v1h-7zM18 9h3v1h-3zM1 10h5v1h-5zM18 10h3v1h-3zM1 11h3v1h-3zM18 11h3v1h-3zM1 12h3v1h-3zM18 12h3v1h-3zM1 13h3v1h-3zM18 13h3v1h-3zM1 14h3v1h-3zM18 14h3v1h-3zM1 15h3v1h-3zM8 15h1v1h-1zM13 15h1v1h-1zM18 15h3v1h-3zM1 16h3v1h-3zM9 16h4v1h-4zM18 16h3v1h-3zM1 17h3v1h-3zM18 17h3v1h-3zM1 18h4v1h-4zM17 18h4v1h-4zM1 19h3v1h-3zM5 19h1v1h-1zM16 19h1v1h-1zM18 19h3v1h-3zM1 20h3v1h-3zM6 20h2v1h-2zM14 20h2v1h-2zM18 20h3v1h-3zM1 21h3v1h-3zM8 21h6v1h-6zM18 21h3v1h-3zM1 22h2v1h-2zM19 22h2v1h-2zM1 23h1v1h-1zM20 23h1v1h-1z";

const EYES_OPEN =
  "M6 12h2v1h-2zM14 12h2v1h-2zM6 13h2v1h-2zM14 13h2v1h-2z";

const EYES_SHUT = "M5 13h4v1h-4zM13 13h4v1h-4z";

export function ClaraMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 22 26"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={BASE} />
      <path className="brand-mark-eyes-open" d={EYES_OPEN} />
      <path className="brand-mark-eyes-shut" d={EYES_SHUT} />
    </svg>
  );
}
