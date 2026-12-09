/** Porta vista de frente: a folha gira sobre a dobradiça esquerda quando abre. */
export function Door({ open }: { open: boolean }) {
  return (
    <div className="door-wrap" aria-hidden="true">
      <div className={`door-frame${open ? " is-open" : ""}`}>
        <div className="door-leaf">
          <span className="door-panel" />
          <span className="door-panel" />
          <span className="door-handle" />
        </div>
      </div>
      <div className="door-floor" />
    </div>
  );
}
