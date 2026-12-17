/** Marca do Tostão: moeda em pixel art com um T vazado, na cor do texto. */
export const TOSTAO_MARK_PATH =
  "M5 0h6v1h-6zM3 1h2v1h-2zM11 1h2v1h-2zM2 2h1v1h-1zM5 2h6v1h-6zM13 2h1v1h-1zM1 3h1v1h-1zM4 3h8v1h-8zM14 3h1v1h-1zM1 4h1v1h-1zM3 4h10v1h-10zM14 4h1v1h-1zM0 5h1v1h-1zM3 5h2v1h-2zM11 5h2v1h-2zM15 5h1v1h-1zM0 6h1v1h-1zM2 6h3v1h-3zM11 6h3v1h-3zM15 6h1v1h-1zM0 7h1v1h-1zM2 7h5v1h-5zM9 7h5v1h-5zM15 7h1v1h-1zM0 8h1v1h-1zM2 8h5v1h-5zM9 8h5v1h-5zM15 8h1v1h-1zM0 9h1v1h-1zM2 9h5v1h-5zM9 9h5v1h-5zM15 9h1v1h-1zM0 10h1v1h-1zM3 10h4v1h-4zM9 10h4v1h-4zM15 10h1v1h-1zM1 11h1v1h-1zM3 11h4v1h-4zM9 11h4v1h-4zM14 11h1v1h-1zM1 12h1v1h-1zM4 12h8v1h-8zM14 12h1v1h-1zM2 13h1v1h-1zM5 13h6v1h-6zM13 13h1v1h-1zM3 14h2v1h-2zM11 14h2v1h-2zM5 15h6v1h-6z";

export function TostaoMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TOSTAO_MARK_PATH} />
    </svg>
  );
}
